// Headless self-checks behind ?test=1&seed=N. Runs the real rules with no
// rendering: movement, fuel burn, scanning, the log, the win path (full
// autopilot survey), both lose paths, pause/restart. Writes the result JSON to
// document.title and window.__testResult so a headless run can read it.
import { CLOCK, FUEL, SCAN, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_LOSE_FUEL, EVENT_LOSE_TIME, EVENT_SCAN_DONE, EVENT_WIN } from './world.js';

function near(a, b, tolerance) {
  return Math.abs(a - b) <= tolerance;
}

export function runSelfTests(seed) {
  const results = {};
  const check = (name, passed, detail) => {
    results[name] = { pass: !!passed, detail: detail ?? '' };
  };

  // 1. Boot: a fresh world starts at Haven Ring with full tanks and an empty chart.
  const world = createWorld(createRandom(seed));
  const state = world.state;
  check('boot', state.fuel === FUEL.start && state.chartedCount === 0 && state.ore === 0 && state.outcome === null,
    `fuel=${state.fuel} charted=${state.chartedCount} ore=${state.ore}`);

  // 2. Thrust moves the ship and burns fuel.
  const startX = state.ship.x;
  const startY = state.ship.y;
  const fuelBefore = state.fuel;
  for (let i = 0; i < 120; i += 1) world.step(STEP, { turn: 0, thrust: true, brake: false, scan: false }, false);
  const moved = Math.hypot(state.ship.x - startX, state.ship.y - startY);
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  check('thrustMovesShip', moved > 100 && speed > 50, `moved=${moved.toFixed(1)}u speed=${speed.toFixed(1)}`);
  check('thrustBurnsFuel', state.fuel < fuelBefore - 2, `fuel ${fuelBefore} -> ${state.fuel.toFixed(1)}`);

  // 3. Turning changes the heading; braking slows the ship.
  const angleBefore = state.ship.angle;
  for (let i = 0; i < 60; i += 1) world.step(STEP, { turn: 1, thrust: false, brake: false, scan: false }, false);
  check('turnChangesHeading', Math.abs(state.ship.angle - angleBefore) > 1, `angle ${angleBefore.toFixed(2)} -> ${state.ship.angle.toFixed(2)}`);
  const speedBeforeBrake = Math.hypot(state.ship.vx, state.ship.vy);
  for (let i = 0; i < 120; i += 1) world.step(STEP, { turn: 0, thrust: false, brake: true, scan: false }, false);
  const speedAfterBrake = Math.hypot(state.ship.vx, state.ship.vy);
  check('brakeSlowsShip', speedAfterBrake < speedBeforeBrake * 0.5, `speed ${speedBeforeBrake.toFixed(1)} -> ${speedAfterBrake.toFixed(1)}`);

  // 4. A scan fires: park by Emberfall, scan, and the world charts with ore + a log line.
  const emberfall = state.worlds.find((w) => w.id === 'emberfall');
  state.ship.x = emberfall.x + SCAN.range * 0.6;
  state.ship.y = emberfall.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  const logBefore = state.log.entries.length;
  const oreBefore = state.ore;
  let scanDone = false;
  for (let i = 0; i < Math.floor(6 / STEP); i += 1) {
    const events = world.step(STEP, { turn: 0, thrust: false, brake: true, scan: true }, false);
    if (events & EVENT_SCAN_DONE) { scanDone = true; break; }
  }
  check('scanFires', scanDone && emberfall.charted, `charted=${emberfall.charted}`);
  check('scanGivesOre', state.ore === oreBefore + 120, `ore ${oreBefore} -> ${state.ore}`);
  check('scanLogsDiscovery', state.log.entries.length === logBefore + 1
    && state.log.entries[state.log.entries.length - 1].text.includes('Emberfall'),
    `log entries ${logBefore} -> ${state.log.entries.length}`);
  check('scanCostsFuel', state.fuel <= FUEL.start - FUEL.scanCost, `fuel=${state.fuel.toFixed(1)}`);

  // 5. The clock advances: one day passes in CLOCK.daySeconds of steps.
  const elapsedBefore = state.elapsed;
  for (let i = 0; i < Math.floor(CLOCK.daySeconds / STEP); i += 1) {
    world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false }, false);
  }
  check('clockAdvancesOneDay', near(state.elapsed - elapsedBefore, CLOCK.daySeconds, 0.5),
    `elapsed +${(state.elapsed - elapsedBefore).toFixed(1)}s`);

  // 6. Reset restarts a fresh voyage.
  world.reset();
  check('resetRestarts', state.fuel === FUEL.start && state.chartedCount === 0 && state.ore === 0
    && state.outcome === null && state.log.entries.length === 1,
    `fuel=${state.fuel} charted=${state.chartedCount} log=${state.log.entries.length}`);

  // 7. Win path: the autopilot flies the whole survey and docks home.
  const winWorld = createWorld(createRandom(seed));
  let won = false;
  let winSteps = 0;
  for (let i = 0; i < Math.floor(600 / STEP); i += 1) {
    const events = winWorld.step(STEP, winWorld.autopilot(), false);
    winSteps = i + 1;
    if (events & EVENT_WIN) { won = true; break; }
    if (events & (EVENT_LOSE_FUEL | EVENT_LOSE_TIME)) break;
  }
  const winState = winWorld.state;
  check('winPath', won && winState.outcome === 'win' && winState.chartedCount === 7,
    `won=${won} outcome=${winState.outcome} charted=${winState.chartedCount}/7 ore=${winState.ore} fuel=${winState.fuel.toFixed(1)} days=${(winState.elapsed / CLOCK.daySeconds).toFixed(2)} steps=${winSteps}`);

  // 8. Lose path, fuel: drain the tanks and the ship goes adrift.
  const fuelWorld = createWorld(createRandom(seed));
  fuelWorld.state.fuel = 0.5;
  let adrift = false;
  for (let i = 0; i < Math.floor(30 / STEP); i += 1) {
    const events = fuelWorld.step(STEP, { turn: 0, thrust: true, brake: false, scan: false }, false);
    if (events & EVENT_LOSE_FUEL) { adrift = true; break; }
  }
  check('loseByFuel', adrift && fuelWorld.state.outcome === 'adrift', `outcome=${fuelWorld.state.outcome}`);

  // 9. Lose path, time: run the clock to the deadline.
  const timeWorld = createWorld(createRandom(seed));
  timeWorld.state.elapsed = CLOCK.days * CLOCK.daySeconds - 1;
  let timedOut = false;
  for (let i = 0; i < Math.floor(5 / STEP); i += 1) {
    const events = timeWorld.step(STEP, { turn: 0, thrust: false, brake: false, scan: false }, false);
    if (events & EVENT_LOSE_TIME) { timedOut = true; break; }
  }
  check('loseByTime', timedOut && timeWorld.state.outcome === 'time', `outcome=${timeWorld.state.outcome}`);

  // 10. Docking refuels: park at Haven Ring slow and the tanks fill.
  const dockWorld = createWorld(createRandom(seed));
  dockWorld.state.fuel = 20;
  dockWorld.state.ship.x = 320 + 100;
  dockWorld.state.ship.y = 1200;
  dockWorld.state.ship.vx = 0;
  dockWorld.state.ship.vy = 0;
  for (let i = 0; i < Math.floor(5 / STEP); i += 1) {
    dockWorld.step(STEP, { turn: 0, thrust: false, brake: true, scan: false }, false);
  }
  check('dockRefuels', dockWorld.state.fuel > 90 && dockWorld.state.docked, `fuel=${dockWorld.state.fuel.toFixed(1)} docked=${dockWorld.state.docked}`);

  const failures = Object.entries(results).filter(([, r]) => !r.pass).map(([name]) => name);
  const summary = { pass: failures.length === 0, failed: failures, checks: results };
  return summary;
}
