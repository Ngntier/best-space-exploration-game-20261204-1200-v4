// config.js — every tunable number for Hollow Light, in one place.
// The sector is 2600 x 1700 world units; the camera follows the skiff.
export const CONFIG = {
  worldWidth: 2600,
  worldHeight: 1700,
  seed: 20261204,
  // Ship physics: thrust is a real decision because fuel is finite.
  thrustAccel: 260,
  maxSpeed: 340,
  drag: 0.35,            // per second, exponential — drift you can see
  fuelBurnPerThrust: 9,  // fuel per second of full thrust
  fuelIdleDrain: 0.35,   // fuel per second just keeping the lights on
  fuelTank: 100,
  hullMax: 100,
  // Survey: scanning takes time and only works in range.
  scanRange: 170,
  scanTime: 2.2,         // seconds of holding still-ish to complete a scan
  scanFuel: 2,
  // Economy: minerals buy fuel at depots; data is the score that wins.
  mineralPerSurvey: 12,
  dataPerSurvey: 10,
  dataPerWonder: 40,
  winData: 100,
  fuelPriceMinerals: 6,  // 6 minerals buys 25 fuel
  fuelBuyAmount: 25,
  // Time: one sol is 90 real seconds; the comet pass and the flare are
  // fixed points on the clock, so the route you pick depends on the time.
  solSeconds: 90,
  cometPassStart: 0.55,  // fraction of sol 1 when the comet is scannable
  cometPassEnd: 0.85,
  flareAt: 0.40,         // fraction of sol 1: solar flare, hull -12 if outside a depot
  // Colours: deep indigo space, warm lantern amber for the ship and UI.
  palette: {
    space: '#070a1a',
    star: '#e8ecff',
    amber: '#ffb347',
    amberDim: '#c47f2a',
    cyan: '#6ee7ff',
    green: '#8dff9e',
    red: '#ff6b6b',
    panel: 'rgba(8, 12, 32, 0.94)',
    panelBorder: '#2c3a6e',
    text: '#e8ecff',
    textDim: '#9aa5d6',
  },
};
