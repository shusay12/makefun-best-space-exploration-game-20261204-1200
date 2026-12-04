// The screenshot scenes behind ?shot=cover|title|scan|win (with &seed=N). Each
// one plays the real rules forward from a fresh world, steered by the game's
// own autopilot, so the frame is what a real voyage looks like and the same
// seed always gives the same frame. The win scene flies the whole survey:
// every world charted, then home to dock.
import { STEP } from './config.js';
import { EVENT_LOSE_FUEL, EVENT_LOSE_TIME, EVENT_WIN } from './world.js';
import { SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const TITLE_SECONDS = 6;
const SCAN_HOLD_SECONDS = 1.4; // mid-scan when the scan shot is taken
const WIN_LIMIT_SECONDS = 600;

/** Step the world with the autopilot until `stop(state)` is true or the cap hits. */
function flyUntil(world, stop, limitSeconds) {
  const steps = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, world.autopilot(), false);
    if (stop(world.state, events)) return true;
    if (events & (EVENT_WIN | EVENT_LOSE_FUEL | EVENT_LOSE_TIME)) return false;
  }
  return false;
}

/** Fly toward a fixed point with the course steering until within `arrive` units. */
function flyToPoint(world, x, y, arrive, limitSeconds) {
  const steps = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const state = world.state;
    const dist = Math.hypot(state.ship.x - x, state.ship.y - y);
    if (dist <= arrive) return true;
    world.step(STEP, world.courseControls(x, y), false);
  }
  return false;
}

/** Hold station by `target` and scan it until it is charted. */
function scanWorld(world, target, limitSeconds) {
  const steps = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    world.step(STEP, { turn: 0, thrust: false, brake: true, scan: true }, false);
    if (target.charted) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (cover, title, scan, win; any other name is
 * title) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'title' || !name) {
    // Stage the title over open space at the map's centre, so no world's label
    // sits under the panel — just stars, nebulae and the drifting ship.
    world.state.ship.x = 1800;
    world.state.ship.y = 1200;
    world.state.ship.vx = 0;
    world.state.ship.vy = 0;
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false }, true);
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'scan') {
    // Fly to Emberfall and scan it first, then to Tidemere — hold the second
    // scan half-finished: ring, progress and the "SCANNING" callout visible,
    // the log already showing the first discovery.
    flyUntil(world, (state) => state.chartedCount >= 1, 300);
    flyUntil(world, (state) => state.scanning !== null, 300);
    const target = world.state.scanning;
    if (target) {
      const hold = Math.floor(SCAN_HOLD_SECONDS / STEP);
      for (let index = 0; index < hold; index += 1) {
        world.step(STEP, { turn: 0, thrust: false, brake: true, scan: false }, false);
      }
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'win') {
    const won = flyUntil(world, (state, events) => (events & EVENT_WIN) !== 0, WIN_LIMIT_SECONDS);
    return { screen: won ? SCREEN_WIN : SCREEN_LOSE };
  }
  // cover: fly to Emberfall and scan it, then burn toward Tidemere and catch
  // the ship mid-flight — engine lit, Emberfall big in frame, the log showing
  // the first discovery.
  const emberfall = world.state.worlds.find((w) => w.id === 'emberfall');
  const tidemere = world.state.worlds.find((w) => w.id === 'tidemere');
  flyToPoint(world, emberfall.x, emberfall.y, 240, 120);
  scanWorld(world, emberfall, 12);
  const burnSteps = Math.floor(1.6 / STEP);
  for (let index = 0; index < burnSteps; index += 1) {
    world.step(STEP, world.courseControls(tidemere.x, tidemere.y), false);
  }
  return { screen: SCREEN_PLAY };
}
