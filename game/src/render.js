// Drawing only: the world's state and the current screen in, pixels out. A
// camera follows the ship across the 3600x2400 Reach; the HUD (fuel, ore, day
// clock, charted count), the discovery log panel and the minimap are drawn in
// screen space. All art is procedural canvas: seeded stars, nebulae, planets
// with craters and bands, and the ship's silhouette. Animation phases read
// state.elapsed, never the wall clock, so a staged scene renders identically
// every time.
import { CLOCK, FUEL, HOME, SCAN, WIN_ORE_TARGET, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const TAU = Math.PI * 2;

// Per-kind planet palettes: base, deep shade, light, accent.
const KIND_COLORS = {
  volcanic: ['#e2603a', '#7a2a12', '#ffb347', '#ff7a3c'],
  ocean: ['#2e7fb8', '#123a5c', '#7fd4ff', '#4db2e8'],
  derelict: ['#8a93a0', '#3c4149', '#c8cfd8', '#ffd166'],
  ice: ['#bfe3f2', '#5d8aa8', '#ffffff', '#8fd0f0'],
  anomaly: ['#8b5cf6', '#3b1d7a', '#e9d5ff', '#d946ef'],
  desert: ['#d9a05b', '#8a5a28', '#f2d49b', '#e8b04b'],
  aurora: ['#2fae7d', '#0d4d38', '#8ff5c8', '#3ddc97'],
  station: ['#c9a227', '#5c4a12', '#f5d76e', '#ffd166'],
};

const HUD = { top: 56, logWidth: 288, logMargin: 16, minimapWidth: 240, minimapHeight: 152 };

function wrapText(context, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (context.measureText(trial).width <= maxWidth) line = trial;
    else {
      if (line !== '') lines.push(line);
      line = word;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  // Decoration, fixed once from the seed: three star layers and six nebulae.
  const starLayers = [0.25, 0.5, 1].map((parallax, layer) => {
    const count = 520 - layer * 120;
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random() * WORLD_WIDTH,
        y: random() * WORLD_HEIGHT,
        r: 0.8 + random() * (layer === 2 ? 1.6 : 1.1),
        a: 0.5 + random() * 0.5,
        tint: random() < 0.12 ? '#ffd9a0' : random() < 0.24 ? '#a0c8ff' : '#ffffff',
      });
    }
    return { parallax, stars };
  });
  const nebulae = [];
  const nebulaColors = ['#1d2f5e', '#3d1d5e', '#0f3d33', '#5e2a1d', '#243a6e', '#4d1d3d'];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: random() * WORLD_WIDTH, y: random() * WORLD_HEIGHT,
      r: 380 + random() * 320, color: nebulaColors[i % nebulaColors.length],
    });
  }

  const camera = { x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function font(size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function updateCamera(state) {
    const ship = state.ship;
    const w = canvas.width;
    const h = canvas.height;
    camera.x = Math.max(0, Math.min(WORLD_WIDTH - w, ship.x - w / 2));
    camera.y = Math.max(0, Math.min(WORLD_HEIGHT - h, ship.y - h / 2));
  }

  function screenToWorld(x, y) {
    return { x: x + camera.x, y: y + camera.y };
  }

  function drawBackground(state) {
    context.fillStyle = '#04060f';
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Nebulae, far behind everything.
    for (const nebula of nebulae) {
      const sx = nebula.x - camera.x;
      const sy = nebula.y - camera.y;
      if (sx < -nebula.r || sx > canvas.width + nebula.r || sy < -nebula.r || sy > canvas.height + nebula.r) continue;
      const gradient = context.createRadialGradient(sx, sy, 0, sx, sy, nebula.r);
      gradient.addColorStop(0, `${nebula.color}88`);
      gradient.addColorStop(1, '#04060f00');
      context.fillStyle = gradient;
      context.fillRect(sx - nebula.r, sy - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    // Star layers, parallaxed against the camera.
    for (const layer of starLayers) {
      for (const star of layer.stars) {
        const sx = star.x - camera.x * layer.parallax;
        const sy = star.y - camera.y * layer.parallax;
        const wrappedX = ((sx % WORLD_WIDTH) + WORLD_WIDTH) % WORLD_WIDTH;
        const wrappedY = ((sy % WORLD_HEIGHT) + WORLD_HEIGHT) % WORLD_HEIGHT;
        if (wrappedX > canvas.width || wrappedY > canvas.height) continue;
        context.globalAlpha = star.a;
        context.fillStyle = star.tint;
        context.fillRect(wrappedX, wrappedY, star.r, star.r);
      }
    }
    context.globalAlpha = 1;
    // The Reach's edge, a faint dotted boundary.
    context.strokeStyle = 'rgba(127,231,255,0.18)';
    context.setLineDash([6, 10]);
    context.lineWidth = 1;
    context.strokeRect(20 - camera.x, 20 - camera.y, WORLD_WIDTH - 40, WORLD_HEIGHT - 40);
    context.setLineDash([]);
  }

  function labelBlocked(box, blocked) {
    if (!blocked) return false;
    for (const rect of blocked) {
      if (box.x + box.w > rect.x - 8 && box.x < rect.x + rect.w + 8
        && box.y + box.h > rect.y - 8 && box.y < rect.y + rect.h + 8) return true;
    }
    return false;
  }

  function drawPlanet(world, state, blocked, hideBodyInBlocked) {
    const sx = world.x - camera.x;
    const sy = world.y - camera.y;
    if (sx < -world.radius - 160 || sx > canvas.width + world.radius + 160
      || sy < -world.radius - 160 || sy > canvas.height + world.radius + 160) return;
    // A world whose centre sits under a HUD panel is not drawn at all there:
    // its body showing through the panel reads as a rendering bug.
    if (hideBodyInBlocked && labelBlocked({ x: sx - 4, y: sy - 4, w: 8, h: 8 }, blocked)) return;
    const colors = KIND_COLORS[world.kind];
    const r = world.radius;
    // Atmosphere glow.
    const glow = context.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.9);
    glow.addColorStop(0, `${colors[3]}33`);
    glow.addColorStop(1, '#00000000');
    context.fillStyle = glow;
    context.fillRect(sx - r * 2, sy - r * 2, r * 4, r * 4);
    // Body, lit from the top-left.
    const body = context.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
    body.addColorStop(0, colors[2]);
    body.addColorStop(0.45, colors[0]);
    body.addColorStop(1, colors[1]);
    context.fillStyle = body;
    context.beginPath();
    context.arc(sx, sy, r, 0, TAU);
    context.fill();
    // Bands and craters from the world's seeded detail.
    context.save();
    context.beginPath();
    context.arc(sx, sy, r, 0, TAU);
    context.clip();
    for (const band of world.bands) {
      context.fillStyle = world.kind === 'aurora' ? 'rgba(143,245,200,0.35)' : 'rgba(0,0,0,0.18)';
      context.fillRect(sx - r, sy + band.y * r, r * 2, band.h * r);
    }
    for (const spot of world.spots) {
      const px = sx + Math.cos(spot.a) * spot.r * r;
      const py = sy + Math.sin(spot.a) * spot.r * r;
      context.fillStyle = world.kind === 'volcanic' ? 'rgba(255,150,50,0.55)' : 'rgba(0,0,0,0.22)';
      context.beginPath();
      context.arc(px, py, spot.s * r * 0.5, 0, TAU);
      context.fill();
    }
    // The anomaly swirls; the derelict wears a broken ring.
    if (world.kind === 'anomaly') {
      context.strokeStyle = 'rgba(233,213,255,0.7)';
      context.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const a0 = state.elapsed * (0.5 + i * 0.2) + (i * TAU) / 3;
        context.beginPath();
        context.arc(sx, sy, r * (0.35 + i * 0.2), a0, a0 + Math.PI * 1.2);
        context.stroke();
      }
    }
    if (world.kind === 'derelict') {
      context.strokeStyle = '#c8cfd8';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(sx, sy, r * 1.7, r * 0.45, -0.4, 0.3, Math.PI * 1.1);
      context.stroke();
      context.fillStyle = (Math.floor(state.elapsed * 2) % 2 === 0) ? '#ffd166' : '#7a2a12';
      context.beginPath();
      context.arc(sx + r * 0.6, sy - r * 0.5, 3, 0, TAU);
      context.fill();
    }
    context.restore();
    // Charted marker.
    if (world.charted) {
      context.strokeStyle = '#3ddc97';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(sx, sy, r + 9, 0, TAU);
      context.stroke();
    }
    // Name label, and what is there when the survey knows. Skipped when it
    // would fall under a screen panel (title, pause, win, lose) or a HUD panel.
    const dist = Math.hypot(state.ship.x - world.x, state.ship.y - world.y);
    const labelY = sy - r - 12;
    const labelHidden = labelBlocked({ x: sx - 150, y: labelY - 22, w: 300, h: 46 }, blocked);
    if (!labelHidden) {
      text(world.name, sx, labelY, 17, '#eef4ff', 'center', '700');
      // While this world is being scanned the SCANNING callout above says
      // what is happening; the distance line would sit under its ring.
      if (state.scanning !== world) {
        const sub = world.charted ? 'CHARTED ✓' : state.revealed ? world.blurb : `${Math.round(dist)} u — UNCHARTED`;
        text(sub, sx, labelY + 19, 13, world.charted ? '#3ddc97' : '#ffb347', 'center');
      }
    }
  }

  function drawHome(state, blocked, hideBodyInBlocked) {
    const sx = HOME.x - camera.x;
    const sy = HOME.y - camera.y;
    const r = HOME.radius;
    if (sx < -r - 200 || sx > canvas.width + r + 200 || sy < -r - 200 || sy > canvas.height + r + 200) return;
    if (hideBodyInBlocked && labelBlocked({ x: sx - 4, y: sy - 4, w: 8, h: 8 }, blocked)) return;
    const glow = context.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 2.1);
    glow.addColorStop(0, 'rgba(255,209,102,0.25)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = glow;
    context.fillRect(sx - r * 2.2, sy - r * 2.2, r * 4.4, r * 4.4);
    // Ring station: outer ring, spokes, hub.
    context.strokeStyle = '#c9a227';
    context.lineWidth = 7;
    context.beginPath();
    context.arc(sx, sy, r, 0, TAU);
    context.stroke();
    context.strokeStyle = '#8a7a3a';
    context.lineWidth = 4;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + 0.4;
      context.beginPath();
      context.moveTo(sx + Math.cos(a) * r * 0.3, sy + Math.sin(a) * r * 0.3);
      context.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      context.stroke();
    }
    context.fillStyle = '#f5d76e';
    context.beginPath();
    context.arc(sx, sy, r * 0.28, 0, TAU);
    context.fill();
    context.fillStyle = (Math.floor(state.elapsed * 1.5) % 2 === 0) ? '#3ddc97' : '#1d7a4d';
    context.beginPath();
    context.arc(sx, sy - r - 6, 3.5, 0, TAU);
    context.fill();
    const labelHidden = labelBlocked({ x: sx - 110, y: sy - r - 34, w: 220, h: 42 }, blocked);
    if (!labelHidden) {
      text('Haven Ring', sx, sy - r - 16, 17, '#ffe9a8', 'center', '700');
      const dist = Math.hypot(state.ship.x - HOME.x, state.ship.y - HOME.y);
      text(state.docked ? 'DOCKED — refuelling' : `Home · ${Math.round(dist)} u`, sx, sy - r + 3, 13, '#cbb26a', 'center');
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    context.save();
    context.translate(sx, sy);
    context.rotate(ship.angle);
    context.scale(1.3, 1.3);
    // Engine flame, flickering with the mission clock.
    if (ship.thrusting) {
      const flicker = 14 + Math.sin(state.elapsed * 31) * 5 + Math.sin(state.elapsed * 47) * 3;
      const flame = context.createLinearGradient(-14, 0, -14 - flicker - 16, 0);
      flame.addColorStop(0, 'rgba(255,200,90,0.95)');
      flame.addColorStop(0.5, 'rgba(255,120,40,0.75)');
      flame.addColorStop(1, 'rgba(255,60,20,0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-13, -6);
      context.lineTo(-14 - flicker - 14, 0);
      context.lineTo(-13, 6);
      context.closePath();
      context.fill();
    }
    // Hull: a survey dart, cyan-white with an amber stripe, cockpit glass.
    context.fillStyle = '#dfe9f5';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-8, -11);
    context.lineTo(-16, -5);
    context.lineTo(-16, 5);
    context.lineTo(-8, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#f2a541';
    context.fillRect(-14, -2, 18, 4);
    context.fillStyle = '#7fe7ff';
    context.beginPath();
    context.ellipse(6, 0, 6, 3.4, 0, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(127,231,255,0.5)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-16, -5);
    context.lineTo(-24, -13);
    context.moveTo(-16, 5);
    context.lineTo(-24, 13);
    context.stroke();
    context.restore();
    // Course line to the clicked target, and the target marker.
    if (state.course) {
      const tx = state.course.x - camera.x;
      const ty = state.course.y - camera.y;
      context.strokeStyle = 'rgba(127,231,255,0.55)';
      context.setLineDash([8, 8]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(tx, ty);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = '#7fe7ff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(tx, ty, 12, 0, TAU);
      context.stroke();
      context.beginPath();
      context.moveTo(tx - 18, ty);
      context.lineTo(tx + 18, ty);
      context.moveTo(tx, ty - 18);
      context.lineTo(tx, ty + 18);
      context.stroke();
    }
    // Scan in progress: a closing ring around the world being scanned.
    if (state.scanning) {
      const target = state.scanning;
      const tx = target.x - camera.x;
      const ty = target.y - camera.y;
      context.strokeStyle = 'rgba(127,231,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(tx, ty, target.radius + 16, -Math.PI / 2, -Math.PI / 2 + TAU * state.scanProgress);
      context.stroke();
      context.strokeStyle = 'rgba(127,231,255,0.25)';
      context.beginPath();
      context.arc(tx, ty, target.radius + 16, 0, TAU);
      context.stroke();
      text(`SCANNING ${target.name}… ${Math.round(state.scanProgress * 100)}%`, tx, ty - target.radius - 58, 16, '#7fe7ff', 'center', '700');
    }
  }

  function drawHud(state) {
    const w = canvas.width;
    context.fillStyle = 'rgba(6,12,24,0.88)';
    context.fillRect(0, 0, w, HUD.top);
    context.fillStyle = '#1d3a52';
    context.fillRect(0, HUD.top - 1, w, 1);
    // Left: ship name + fuel gauge.
    text('SS KESTREL · VELA REACH', 16, 24, 15, '#8fb8d8', 'left', '700');
    const fuelX = 16;
    const fuelY = 32;
    const fuelW = 230;
    text('FUEL', fuelX, fuelY + 13, 14, '#eef4ff', 'left', '700');
    context.fillStyle = '#12283a';
    context.fillRect(fuelX + 44, fuelY, fuelW, 14);
    const fuelFrac = state.fuel / FUEL.max;
    context.fillStyle = fuelFrac < 0.25 ? '#ff5a4e' : fuelFrac < 0.5 ? '#ffb347' : '#3ddc97';
    context.fillRect(fuelX + 44, fuelY, fuelW * fuelFrac, 14);
    context.strokeStyle = '#3a5a76';
    context.lineWidth = 1;
    context.strokeRect(fuelX + 44, fuelY, fuelW, 14);
    text(`${Math.ceil(state.fuel)}`, fuelX + 44 + fuelW + 8, fuelY + 13, 15, '#eef4ff', 'left', '700');
    // Middle: ore + charted.
    const midX = 340;
    text(`ORE  ${state.ore} CR`, midX, 24, 19, '#ffd166', 'left', '700');
    text(`of ${WIN_ORE_TARGET} CR goal`, midX + 8, 44, 13, '#8fb8d8', 'left');
    text(`CHARTED  ${state.chartedCount} / 7`, midX + 260, 24, 19, '#3ddc97', 'left', '700');
    text(state.chartedCount === 7 ? 'All charted — dock at Haven Ring!' : 'Scan each world to chart it', midX + 268, 44, 13, '#8fb8d8', 'left');
    // Right: the mission clock + deadline bar.
    const clock = { day: Math.min(CLOCK.days, 1 + Math.floor(state.elapsed / CLOCK.daySeconds)) };
    const secondsInDay = state.elapsed % CLOCK.daySeconds;
    const hours = Math.floor((secondsInDay / CLOCK.daySeconds) * 24);
    const minutes = Math.floor((((secondsInDay / CLOCK.daySeconds) * 24) % 1) * 60);
    const clockText = `DAY ${clock.day} · ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    text(clockText, w - 16, 24, 19, state.elapsed > CLOCK.days * CLOCK.daySeconds * 0.8 ? '#ff8a7a' : '#eef4ff', 'right', '700');
    const barW = 200;
    const barX = w - 16 - barW;
    context.fillStyle = '#12283a';
    context.fillRect(barX, 34, barW, 8);
    context.fillStyle = '#7fe7ff';
    context.fillRect(barX, 34, barW * (state.elapsed / (CLOCK.days * CLOCK.daySeconds)), 8);
    text(`deadline: end of Day ${CLOCK.days}`, w - 16, 56, 12, '#8fb8d8', 'right');
    // Low-fuel warning, flashing on the mission clock.
    if (state.fuel < 25 && !state.outcome && Math.floor(state.elapsed * 2) % 2 === 0) {
      text('⚠ LOW FUEL — dock at Haven Ring', w / 2, 84, 17, '#ff5a4e', 'center', '700');
    }
    if (state.fuel <= 0 && !state.outcome) {
      text(`TANKS EMPTY — drifting… ${Math.max(0, FUEL.adriftSeconds - state.adriftTimer).toFixed(1)}s`, w / 2, 84, 17, '#ff5a4e', 'center', '700');
    }
  }

  function drawLogPanel(state) {
    const w = canvas.width;
    const x = w - HUD.logMargin - HUD.logWidth;
    const y = HUD.top + 12;
    const height = 470;
    context.fillStyle = 'rgba(6,12,24,0.82)';
    context.fillRect(x, y, HUD.logWidth, height);
    context.strokeStyle = '#1d3a52';
    context.lineWidth = 1;
    context.strokeRect(x, y, HUD.logWidth, height);
    text('DISCOVERY LOG', x + 14, y + 26, 15, '#7fe7ff', 'left', '700');
    context.fillStyle = '#1d3a52';
    context.fillRect(x + 14, y + 34, HUD.logWidth - 28, 1);
    const entries = state.log.recent(6);
    let lineY = y + 58;
    context.font = font(14);
    for (const entry of entries) {
      text(`${entry.clock}`, x + 14, lineY, 12, '#8fb8d8', 'left', '700');
      lineY += 16;
      const lines = wrapText(context, entry.text, HUD.logWidth - 28);
      for (const line of lines) {
        context.fillStyle = '#dbe7f2';
        context.fillText(line, x + 14, lineY);
        lineY += 17;
      }
      lineY += 8;
      if (lineY > y + height - 20) break;
    }
    if (entries.length === 0) {
      text('Nothing found yet — fly to a', x + 14, y + 70, 14, '#8fb8d8', 'left');
      text('world and press E to scan it.', x + 14, y + 88, 14, '#8fb8d8', 'left');
    }
  }

  function drawMinimap(state) {
    const x = 16;
    const y = canvas.height - HUD.minimapHeight - 16;
    const mw = HUD.minimapWidth;
    const mh = HUD.minimapHeight;
    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;
    context.fillStyle = 'rgba(6,12,24,0.82)';
    context.fillRect(x, y, mw, mh);
    context.strokeStyle = '#1d3a52';
    context.lineWidth = 1;
    context.strokeRect(x, y, mw, mh);
    text('STAR MAP', x + 8, y + 16, 12, '#7fe7ff', 'left', '700');
    // Viewport rectangle.
    context.strokeStyle = 'rgba(127,231,255,0.4)';
    context.strokeRect(x + camera.x * sx, y + camera.y * sy, canvas.width * sx, canvas.height * sy);
    // Home.
    context.fillStyle = '#ffd166';
    context.beginPath();
    context.arc(x + HOME.x * sx, y + HOME.y * sy, 4, 0, TAU);
    context.fill();
    for (const world of state.worlds) {
      const px = x + world.x * sx;
      const py = y + world.y * sy;
      if (!world.charted && !state.revealed && world.id !== 'emberfall') {
        // Uncharted worlds are dim dots until the Veil reveals them — Emberfall
        // is marked from the start as the survey's first waypoint.
        context.fillStyle = 'rgba(139,147,163,0.7)';
        context.fillRect(px - 1.5, py - 1.5, 3, 3);
        continue;
      }
      context.fillStyle = world.charted ? '#3ddc97' : KIND_COLORS[world.kind][0];
      context.beginPath();
      context.arc(px, py, world.charted ? 4 : 3, 0, TAU);
      context.fill();
    }
    // The ship.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x + state.ship.x * sx, y + state.ship.y * sy, 3.5, 0, TAU);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.beginPath();
    context.arc(x + state.ship.x * sx, y + state.ship.y * sy, 6, 0, TAU);
    context.stroke();
  }

  function drawControlsHint() {
    const w = canvas.width;
    const hint = 'W thrust · A/D turn · S brake · E scan · Click a world to fly there / scan · P pause · R restart · M mute';
    context.font = font(13);
    const width = context.measureText(hint).width;
    const x = Math.max(280, (w - width) / 2);
    const y = canvas.height - 22;
    context.fillStyle = 'rgba(6,12,24,0.7)';
    context.fillRect(x - 10, y - 16, width + 20, 22);
    text(hint, x, y, 13, '#8fb8d8', 'left');
  }

  /** The centred panel's rectangle for a given set of lines. */
  function panelRectFor(lines) {
    const panelWidth = 660;
    const height = 150 + lines.length * 26 + 70;
    return {
      x: (canvas.width - panelWidth) / 2,
      y: (canvas.height - height) / 2,
      w: panelWidth,
      h: height,
    };
  }

  function drawPanel(title, lines, prompt, accent) {
    const rect = panelRectFor(lines);
    const w = canvas.width;
    const h = canvas.height;
    context.fillStyle = 'rgba(4,8,18,0.55)';
    context.fillRect(0, 0, w, h);
    context.fillStyle = 'rgba(6,12,24,0.94)';
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
    context.strokeStyle = accent || '#1d3a52';
    context.lineWidth = 2;
    context.strokeRect(rect.x, rect.y, rect.w, rect.h);
    text(title, w / 2, rect.y + 74, 46, '#eef4ff', 'center', '800');
    let lineY = rect.y + 118;
    context.font = font(17);
    for (const line of lines) {
      context.fillStyle = '#c8d8e8';
      context.textAlign = 'center';
      context.fillText(line, w / 2, lineY);
      lineY += 26;
    }
    text(prompt, w / 2, rect.y + rect.h - 28, 18, '#ffd166', 'center', '700');
  }

  /** Paint one frame: space, worlds, ship, then HUD/log/minimap, then a screen panel. */
  function draw(state, screen) {
    // The panel's lines first: world labels that would fall under the panel
    // are skipped, so no text ever peeks out from behind its border.
    let panelLines = null;
    let panelTitle = '';
    let panelPrompt = '';
    let panelAccent = '#7fe7ff';
    if (screen === SCREEN_TITLE) {
      panelTitle = 'VELA REACH';
      panelLines = [
        'A surveyor’s voyage across seven original worlds.',
        'Chart them all, then dock home at Haven Ring before Day 12 ends.',
        '',
        'W / ↑ thrust · A / D turn · S brake · E scan · Click a world to fly there',
        'Fuel is spent on every burn — Tidemere hides a cache, home refuels.',
        'The Veil reveals the whole map. Hollowspire fits a better engine.',
      ];
      panelPrompt = 'Press Space or click to launch';
    } else if (screen === SCREEN_PAUSED) {
      panelTitle = 'PAUSED';
      panelLines = ['The Reach waits for no one — except right now.', 'Your fuel, ore and clock are exactly where you left them.'];
      panelPrompt = 'Press P or Space to resume';
    } else if (screen === SCREEN_WIN) {
      const daysUsed = (state.elapsed / CLOCK.daySeconds).toFixed(1);
      panelTitle = 'SURVEY COMPLETE';
      panelLines = [
        `All 7 worlds charted in ${daysUsed} days — ${state.ore} CR of ore aboard.`,
        state.upgraded ? 'Ion thruster fitted at Hollowspire. The Veil showed the way.' : 'The Veil showed the way home.',
        'The Kestrel docks at Haven Ring. The Reach is mapped.',
        '',
        `Fuel left: ${Math.ceil(state.fuel)} · Discoveries logged: ${state.log.entries.length}`,
      ];
      panelPrompt = 'Press R or Space to fly again';
      panelAccent = '#3ddc97';
    } else if (screen === SCREEN_LOSE) {
      panelTitle = state.outcome === 'time' ? 'TIME UP' : 'ADRIFT';
      panelLines = state.outcome === 'time'
        ? ['Day 12 ended with worlds still uncharted.', `You charted ${state.chartedCount} of 7 worlds and gathered ${state.ore} CR of ore.`, 'The Reach keeps its secrets — for now.']
        : ['The tanks ran dry far from home.', `You charted ${state.chartedCount} of 7 worlds and gathered ${state.ore} CR of ore.`, 'Next time, watch the gauge — and remember Tidemere.'];
      panelPrompt = 'Press R or Space to try again';
      panelAccent = '#ff5a4e';
    }
    // Rects that hide world labels (and, during play, whole worlds): the
    // centred panel on title/pause/win/lose, the HUD panels during play.
    const blocked = [];
    if (panelLines) blocked.push(panelRectFor(panelLines));
    if (screen === SCREEN_PLAY) {
      blocked.push({ x: 0, y: 0, w: canvas.width, h: HUD.top });
      blocked.push({ x: canvas.width - HUD.logMargin - HUD.logWidth, y: HUD.top + 12, w: HUD.logWidth, h: 470 });
      blocked.push({ x: 16, y: canvas.height - HUD.minimapHeight - 16, w: HUD.minimapWidth, h: HUD.minimapHeight });
    }
    const hideBodyInBlocked = screen === SCREEN_PLAY;

    updateCamera(state);
    drawBackground(state);
    drawHome(state, blocked, hideBodyInBlocked);
    for (const world of state.worlds) drawPlanet(world, state, blocked, hideBodyInBlocked);
    drawShip(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(panelTitle, panelLines, panelPrompt, panelAccent);
      return;
    }
    drawHud(state);
    drawLogPanel(state);
    drawMinimap(state);
    drawControlsHint();
    if (panelLines) drawPanel(panelTitle, panelLines, panelPrompt, panelAccent);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld, get camera() { return camera; } };
}
