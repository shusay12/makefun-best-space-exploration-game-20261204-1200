// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, win and lose.
//
// ?seed=N fixes the sky. ?shot=cover|title|scan|win (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot. ?test=1&seed=N runs the headless self-checks instead and
// writes their JSON to the page title and window.__testResult.
import { CLOCK, SCAN, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DOCKED, EVENT_LOSE_FUEL, EVENT_LOSE_TIME, EVENT_REVEAL, EVENT_SCAN_DONE, EVENT_SCAN_START, EVENT_UPGRADE, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const testMode = params.get('test') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed));

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

async function runTests() {
  const { runSelfTests } = await import('./test.js');
  const summary = runSelfTests(seed);
  window.__testResult = summary;
  document.title = JSON.stringify(summary);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey launched. Chart all 7 worlds, then dock at Haven Ring before Day 12 ends.');
  }

  function endGame(outcome) {
    screen = outcome === 'win' ? SCREEN_WIN : SCREEN_LOSE;
    if (outcome === 'win') {
      audio.win();
      announce(`Survey complete. ${world.state.ore} credits of ore aboard.`);
    } else {
      audio.lose();
      announce(outcome === 'time' ? 'Time up. The survey is over.' : 'Adrift. The tanks ran dry.');
    }
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN_START) audio.scanStart();
    if (events & EVENT_SCAN_DONE) {
      audio.discovery();
      const entries = world.state.log.entries;
      announce(entries[entries.length - 1].text);
    }
    if (events & EVENT_UPGRADE) audio.upgrade();
    if (events & EVENT_REVEAL) announce('The Veil revealed the whole Reach.');
    if (events & EVENT_DOCKED) audio.dock();
    if (events & EVENT_WIN) endGame('win');
    else if (events & EVENT_LOSE_FUEL) endGame('adrift');
    else if (events & EVENT_LOSE_TIME) endGame('time');
  }

  /** Resolve a mouse click: a world in range scans, any other point sets a course. */
  function handleClick(click) {
    audio.ensure();
    if (screen !== SCREEN_PLAY) return;
    // Clicks on the HUD bar, the log panel or the minimap are not map clicks.
    if (click.y < 56) return;
    if (click.x > canvas.width - 320 && click.y > 56 && click.y < 550) return;
    if (click.x < 270 && click.y > canvas.height - 180) return;
    const point = renderer.screenToWorld(click.x, click.y);
    const state = world.state;
    // A world clicked: scan it if close enough, else fly to it.
    for (const target of state.worlds) {
      if (Math.hypot(point.x - target.x, point.y - target.y) <= target.radius + 30) {
        if (!target.charted && Math.hypot(state.ship.x - target.x, state.ship.y - target.y) <= SCAN.range) {
          const events = world.startScan(target);
          handleEvents(events);
        } else {
          state.course = { x: target.x, y: target.y, label: target.name };
          audio.tick();
          announce(`Course set for ${target.name}.`);
        }
        return;
      }
    }
    // Empty space: a waypoint course.
    state.course = { x: point.x, y: point.y, label: 'waypoint' };
    audio.tick();
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const click of input.takeClicks()) {
      if (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_LOSE) {
        startGame();
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else {
        handleClick(click);
      }
    }
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_LOSE)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false }, true);
      return;
    }
    const actions = input.takeActions();
    const manual = input.turn() !== 0 || input.thrusting() || input.braking();
    let controls;
    if (state.course && !manual && !state.scanning) {
      // Hands off the keys: follow the clicked course until arrival.
      controls = world.courseControls(state.course.x, state.course.y);
      const dist = Math.hypot(state.ship.x - state.course.x, state.ship.y - state.course.y);
      if (dist < 90) state.course = null;
      // Arriving at an uncharted world starts its scan.
      for (const target of state.worlds) {
        if (!target.charted && state.course && state.course.label === target.name
          && Math.hypot(state.ship.x - target.x, state.ship.y - target.y) <= SCAN.range * 0.9) {
          state.course = null;
          controls.scan = true;
        }
      }
    } else {
      if (manual) state.course = null;
      controls = {
        turn: input.turn(),
        thrust: input.thrusting(),
        brake: input.braking(),
        scan: !!(actions & ACTION_SCAN),
      };
    }
    const events = world.step(STEP, controls, false);
    audio.setThrust(state.ship.thrusting && screen === SCREEN_PLAY);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // The first gesture unlocks sound.
  window.addEventListener('pointerdown', () => audio.ensure(), { once: true });
  window.addEventListener('keydown', () => audio.ensure(), { once: true });

  announce('Vela Reach. Press Space or click to launch the survey.');
  requestAnimationFrame(frame);
}

if (testMode) runTests();
else if (shot) runShot(shot);
else runGame();
