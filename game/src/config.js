// Vela Reach: every number that tunes the game and every world on the star map.
// One clear job: constants and the map. Nothing here draws or steps the game.
export const STEP = 1 / 60;
export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2400;

export const SHIP = {
  accel: 175,          // thrust acceleration, units / s^2
  turnRate: 3.4,       // radians / s
  maxSpeed: 330,
  drag: 0.06,          // gentle velocity damping per second
  brakeAccel: 220,     // retro thrust
  radius: 14,
};

export const FUEL = {
  start: 100,
  max: 100,
  thrustBurn: 2.8,     // per second of main thrust
  brakeBurn: 1.2,      // per second of retro thrust
  scanCost: 2,         // flat, when a scan completes
  cacheBonus: 45,      // Tidemere fuel cache
  anomalyBonus: 30,    // the Veil siphons plasma into the tanks
  adriftSeconds: 4,    // out of fuel this long and the voyage ends
};

export const CLOCK = {
  daySeconds: 40,      // one mission day in real seconds
  days: 12,            // the deadline: end of day 12
};

export const SCAN = {
  range: 290,          // must be this close to a world to scan it
  seconds: 2.5,        // a scan takes this long, ship holding station
  dockRange: 170,      // this close to Haven Ring, slow, and you dock
  dockSpeed: 45,       // max speed that still counts as docking
};

export const WIN_ORE_TARGET = 700; // the survey's ore goal, shown in the HUD; the win is charting all worlds + docking home

// The star map: Haven Ring (home) plus seven original worlds, each with one
// discovery that changes the next move. Positions are fixed so every run and
// every screenshot stages the same map.
export const HOME = {
  id: 'haven',
  name: 'Haven Ring',
  kind: 'station',
  x: 320,
  y: 1200,
  radius: 58,
  blurb: 'Home station. Dock here to refuel.',
};

export const WORLDS = [
  {
    id: 'emberfall', name: 'Emberfall', kind: 'volcanic',
    x: 980, y: 470, radius: 58,
    discovery: 'ore', ore: 120,
    blurb: 'Ferric ore seams glow in the lava flows.',
    logText: 'Ferric ore +120 CR — lava seams run rich here.',
  },
  {
    id: 'tidemere', name: 'Tidemere', kind: 'ocean',
    x: 1580, y: 330, radius: 64,
    discovery: 'fuel', fuel: 45,
    blurb: 'A fuel cache floats in the tidal shallows.',
    logText: 'Fuel cache +45 — topped the tanks from the shallows.',
  },
  {
    id: 'hollowspire', name: 'Hollowspire', kind: 'derelict',
    x: 2470, y: 540, radius: 52,
    discovery: 'upgrade',
    blurb: 'A derelict spire holds a working ion thruster.',
    logText: 'Ion thruster fitted — thrust +35%, burn −20%.',
  },
  {
    id: 'glintshard', name: 'Glintshard', kind: 'ice',
    x: 3010, y: 1240, radius: 62,
    discovery: 'ore', ore: 150,
    blurb: 'Cryo-ore glints under the ice shelf.',
    logText: 'Cryo-ore +150 CR — the ice shelf hides a fortune.',
  },
  {
    id: 'veil', name: 'The Veil', kind: 'anomaly',
    x: 2640, y: 1960, radius: 70,
    discovery: 'anomaly', fuel: 30,
    blurb: 'A violet anomaly hums — it siphons plasma, and it shows the map.',
    logText: 'The Veil siphoned +30 fuel — and the whole Reach is revealed.',
  },
  {
    id: 'dusthollow', name: 'Dusthollow', kind: 'desert',
    x: 1690, y: 2060, radius: 66,
    discovery: 'relic', ore: 250,
    blurb: 'An ancient relic half-buried in the dunes.',
    logText: 'Ancient relic +250 CR — the dunes kept it for a thousand years.',
  },
  {
    id: 'auroral', name: 'Auroral', kind: 'aurora',
    x: 830, y: 1960, radius: 60,
    discovery: 'ore', ore: 180,
    blurb: 'Plasma ore hums under the aurora curtains.',
    logText: 'Plasma ore +180 CR — the aurora sings over the seams.',
  },
];

// The autopilot's fuel rule: below this, head home to refuel before charting on.
export const REFUEL_BELOW = 45;
export const REFUEL_URGENT = 25;
