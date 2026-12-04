// The game's rules and state, with no drawing and no browser in it: the ship's
// Newtonian flight, fuel, the mission clock, the seven worlds and their
// discoveries, scanning, docking, and the win and lose conditions. step()
// advances one fixed step and returns what happened as bit flags, so the caller
// can react (and play sounds) without the world knowing about screens or sound.
import { CLOCK, FUEL, HOME, SCAN, SHIP, WORLDS, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { createLog } from './log.js';

export const EVENT_SCAN_START = 1;
export const EVENT_SCAN_DONE = 2;
export const EVENT_DOCKED = 4;
export const EVENT_REFUEL = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE_FUEL = 32;
export const EVENT_LOSE_TIME = 64;
export const EVENT_UPGRADE = 128;
export const EVENT_REVEAL = 256;

const TAU = Math.PI * 2;

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angleDifference(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  return diff;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function createWorld(random) {
  const log = createLog();
  const ship = {
    x: HOME.x + 130, y: HOME.y + 40, vx: 0, vy: 0,
    angle: -Math.PI / 2, thrusting: false, braking: false,
  };
  const worlds = WORLDS.map((def) => ({
    ...def,
    charted: false,
    // Surface detail, fixed per world from the seed: crater/band offsets the renderer reads.
    spots: Array.from({ length: 9 }, () => ({ a: random() * TAU, r: 0.25 + random() * 0.6, s: 0.12 + random() * 0.22 })),
    bands: Array.from({ length: 4 }, () => ({ y: -0.7 + random() * 1.4, h: 0.08 + random() * 0.16 })),
  }));
  const state = {
    ship, worlds, log,
    fuel: FUEL.start,
    ore: 0,
    elapsed: 0,          // mission seconds
    chartedCount: 0,
    revealed: false,     // the Veil's chart reveal
    upgraded: false,     // Hollowspire's ion thruster
    scanning: null,      // the world being scanned, or null
    scanProgress: 0,     // 0..1
    docked: false,
    adriftTimer: 0,
    outcome: null,       // 'win' | 'adrift' | 'time' once the voyage ends
    course: null,        // {x, y, label} autopilot target set by clicking, or null
    thrustLevel: 1,      // 1, or 1.35 once upgraded
    burnLevel: 1,        // 1, or 0.8 once upgraded
  };

  function clockText() {
    const day = Math.min(CLOCK.days, 1 + Math.floor(state.elapsed / CLOCK.daySeconds));
    const secondsInDay = state.elapsed % CLOCK.daySeconds;
    const hours = Math.floor((secondsInDay / CLOCK.daySeconds) * 24);
    const minutes = Math.floor((((secondsInDay / CLOCK.daySeconds) * 24) % 1) * 60);
    return { day, text: `Day ${day} · ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}` };
  }

  function reset() {
    ship.x = HOME.x + 130;
    ship.y = HOME.y + 40;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.braking = false;
    for (const world of worlds) world.charted = false;
    state.fuel = FUEL.start;
    state.ore = 0;
    state.elapsed = 0;
    state.chartedCount = 0;
    state.revealed = false;
    state.upgraded = false;
    state.scanning = null;
    state.scanProgress = 0;
    state.docked = false;
    state.adriftTimer = 0;
    state.outcome = null;
    state.course = null;
    state.thrustLevel = 1;
    state.burnLevel = 1;
    log.clear();
    log.add(1, 'Day 1 · 00:00', 'Survey launched from Haven Ring. Chart all 7 worlds, then dock home before Day 12 ends.');
  }

  /** The nearest uncharted world to the ship, or null when all are charted. */
  function nearestUncharted() {
    let best = null;
    let bestDistance = Infinity;
    for (const world of worlds) {
      if (world.charted) continue;
      const d = distance(ship.x, ship.y, world.x, world.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = world;
      }
    }
    return best;
  }

  /** Apply a world's discovery once its scan completes. Returns event flags. */
  function applyDiscovery(world) {
    let events = EVENT_SCAN_DONE;
    state.fuel = Math.max(0, state.fuel - FUEL.scanCost);
    world.charted = true;
    state.chartedCount += 1;
    const clock = clockText();
    log.add(clock.day, clock.text, `${world.name}: ${world.logText}`);
    if (world.discovery === 'ore' || world.discovery === 'relic') {
      state.ore += world.ore;
    } else if (world.discovery === 'fuel') {
      state.fuel = Math.min(FUEL.max, state.fuel + world.fuel);
    } else if (world.discovery === 'upgrade') {
      state.upgraded = true;
      state.thrustLevel = 1.35;
      state.burnLevel = 0.8;
      events |= EVENT_UPGRADE;
    } else if (world.discovery === 'anomaly') {
      state.fuel = Math.min(FUEL.max, state.fuel + world.fuel);
      state.revealed = true;
      events |= EVENT_REVEAL;
    }
    return events;
  }

  function startScan(world) {
    if (state.scanning || world.charted || state.outcome) return 0;
    if (distance(ship.x, ship.y, world.x, world.y) > SCAN.range) return 0;
    state.scanning = world;
    state.scanProgress = 0;
    return EVENT_SCAN_START;
  }

  /** Steer the ship toward a point: turn, thrust when lined up, brake when close. */
  function steerToward(targetX, targetY, arriveDistance) {
    const dist = distance(ship.x, ship.y, targetX, targetY);
    const speed = Math.hypot(ship.vx, ship.vy);
    const wanted = angleTo(ship.x, ship.y, targetX, targetY);
    const diff = angleDifference(wanted, ship.angle);
    const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
    // Brake once close and fast, so the ship settles instead of overshooting.
    const stopDistance = (speed * speed) / (2 * SHIP.brakeAccel * 0.9) + 30;
    const brake = dist < Math.max(arriveDistance, stopDistance) && speed > 40;
    const thrust = !brake && Math.abs(diff) < 0.6 && dist > arriveDistance * 0.5;
    return { turn, thrust, brake };
  }

  /**
   * The course autopilot: pick the next place worth going (nearest uncharted
   * world, or home when fuel runs low), fly there, and scan on arrival.
   * Returns {turn, thrust, brake, scan} for this step.
   */
  function autopilot() {
    if (state.outcome) return { turn: 0, thrust: false, brake: false, scan: false };
    if (state.scanning) return { turn: 0, thrust: false, brake: true, scan: false };
    const homeDistance = distance(ship.x, ship.y, HOME.x, HOME.y);
    const lowFuel = state.fuel < 25 || (state.fuel < 45 && homeDistance > 500);
    let target = null;
    let targetKind = 'world';
    if (lowFuel && !state.docked) {
      target = HOME;
      targetKind = 'home';
    } else if (state.chartedCount === worlds.length) {
      target = HOME;
      targetKind = 'home';
    } else {
      target = nearestUncharted();
    }
    if (!target) return { turn: 0, thrust: false, brake: false, scan: false };
    const arrive = targetKind === 'home' ? SCAN.dockRange * 0.7 : SCAN.range * 0.75;
    const dist = distance(ship.x, ship.y, target.x, target.y);
    if (targetKind === 'world' && dist <= SCAN.range * 0.9) {
      return { turn: 0, thrust: false, brake: true, scan: true };
    }
    const steer = steerToward(target.x, target.y, arrive);
    return { ...steer, scan: false };
  }

  /**
   * One fixed step. `controls` is {turn (-1|0|1), thrust, brake, scan, course}
   * — keyboard, mouse course, or the autopilot. `attract` steps the title
   * screen's backdrop: the ship drifts, nothing scores, nothing ends.
   */
  function step(dt, controls, attract) {
    let events = 0;
    if (state.outcome) return events;
    state.elapsed += dt;

    if (attract) {
      // Title backdrop: slow drift across the Reach, no fuel, no clock pressure.
      ship.angle += 0.12 * dt;
      ship.vx += Math.cos(ship.angle) * 24 * dt;
      ship.vy += Math.sin(ship.angle) * 24 * dt;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 60) {
        ship.vx = (ship.vx / speed) * 60;
        ship.vy = (ship.vy / speed) * 60;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (ship.x < 200) ship.x = WORLD_WIDTH - 200;
      if (ship.x > WORLD_WIDTH - 200) ship.x = 200;
      if (ship.y < 200) ship.y = WORLD_HEIGHT - 200;
      if (ship.y > WORLD_HEIGHT - 200) ship.y = 200;
      return events;
    }

    // Deadline: the mission ends at the end of day 12.
    if (state.elapsed >= CLOCK.days * CLOCK.daySeconds) {
      state.outcome = 'time';
      return EVENT_LOSE_TIME;
    }

    const turn = controls.turn || 0;
    ship.angle += turn * SHIP.turnRate * dt;
    ship.thrusting = !!controls.thrust && state.fuel > 0;
    ship.braking = !!controls.brake && state.fuel > 0;

    if (ship.thrusting) {
      const a = SHIP.accel * state.thrustLevel;
      ship.vx += Math.cos(ship.angle) * a * dt;
      ship.vy += Math.sin(ship.angle) * a * dt;
      state.fuel = Math.max(0, state.fuel - FUEL.thrustBurn * state.burnLevel * dt);
    }
    if (ship.braking) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const decel = Math.min(speed, SHIP.brakeAccel * dt);
        ship.vx -= (ship.vx / speed) * decel;
        ship.vy -= (ship.vy / speed) * decel;
        state.fuel = Math.max(0, state.fuel - FUEL.brakeBurn * state.burnLevel * dt);
      }
    }
    // Gentle drag, then clamp to top speed.
    const damp = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= damp;
    ship.vy *= damp;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The Reach has edges: bounce softly off them.
    if (ship.x < 60) { ship.x = 60; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD_WIDTH - 60) { ship.x = WORLD_WIDTH - 60; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 60) { ship.y = 60; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD_HEIGHT - 60) { ship.y = WORLD_HEIGHT - 60; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // A scan in progress: hold station; drifting out of range cancels it.
    if (state.scanning) {
      const target = state.scanning;
      const d = distance(ship.x, ship.y, target.x, target.y);
      if (d > SCAN.range) {
        state.scanning = null;
        state.scanProgress = 0;
      } else {
        state.scanProgress += dt / SCAN.seconds;
        if (state.scanProgress >= 1) {
          state.scanning = null;
          state.scanProgress = 0;
          events |= applyDiscovery(target);
        }
      }
    } else if (controls.scan) {
      // Scan the nearest world in range.
      let nearest = null;
      let nearestDistance = Infinity;
      for (const world of worlds) {
        if (world.charted) continue;
        const d = distance(ship.x, ship.y, world.x, world.y);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = world;
        }
      }
      if (nearest && nearestDistance <= SCAN.range) events |= startScan(nearest);
    }

    // Docking at Haven Ring: slow and close refuels; with every world charted it wins.
    const homeDistance = distance(ship.x, ship.y, HOME.x, HOME.y);
    const currentSpeed = Math.hypot(ship.vx, ship.vy);
    if (homeDistance <= SCAN.dockRange && currentSpeed <= SCAN.dockSpeed) {
      if (!state.docked) {
        state.docked = true;
        events |= EVENT_DOCKED;
        if (state.chartedCount === worlds.length) {
          state.outcome = 'win';
          const clock = clockText();
          log.add(clock.day, clock.text, `Survey complete — all 7 worlds charted, ${state.ore} CR of ore, docked at Haven Ring.`);
          return events | EVENT_WIN;
        }
      }
      if (state.fuel < FUEL.max) {
        state.fuel = Math.min(FUEL.max, state.fuel + 18 * dt);
        if (state.fuel >= FUEL.max) events |= EVENT_REFUEL;
      }
    } else {
      state.docked = false;
    }

    // Out of fuel: the ship drifts, and after a few seconds the voyage ends.
    if (state.fuel <= 0 && !state.docked) {
      state.adriftTimer += dt;
      if (state.adriftTimer >= FUEL.adriftSeconds) {
        state.outcome = 'adrift';
        const clock = clockText();
        log.add(clock.day, clock.text, 'Tanks empty — the Kestrel drifts dark among the stars.');
        return events | EVENT_LOSE_FUEL;
      }
    } else {
      state.adriftTimer = 0;
    }
    return events;
  }

  /**
   * Steer toward an arbitrary clicked point (a world or a waypoint): the same
   * turn/thrust/brake logic the autopilot uses, without picking a target.
   */
  function courseControls(targetX, targetY) {
    const steer = steerToward(targetX, targetY, 90);
    return { ...steer, scan: false };
  }

  reset();
  return { state, reset, step, startScan, autopilot, courseControls, nearestUncharted, clockText, HOME, WORLDS: worlds };
}
