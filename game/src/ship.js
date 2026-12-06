// ship.js — the survey skiff Mothlight: thrust, drift, fuel, hull and cargo.
// Physics are simple Newtonian with drag, so thrust and drift are visible:
// cut the engines and the skiff keeps gliding, trailing dust.
import { CONFIG } from './config.js';

export function createShip() {
  return {
    x: 300, y: 850,            // starts docked at the Lantern Beacon
    vx: 0, vy: 0,
    angle: -Math.PI / 2,       // nose up
    fuel: CONFIG.fuelTank,
    hull: CONFIG.hullMax,
    minerals: 0,
    credits: 0,
    data: 0,
    thrusting: false,
    thrustDir: 0,              // -1 left, 0 none, +1 right (turning)
    speed: 0,
  };
}

// Apply one physics step. input: {up, down, left, right} booleans.
// Returns true while the main engine is burning.
export function stepShip(ship, input, dt) {
  const c = CONFIG;
  let burning = false;
  if (input.up && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * c.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * c.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - c.fuelBurnPerThrust * dt);
    burning = true;
  }
  if (input.left) ship.angle -= 2.6 * dt;
  if (input.right) ship.angle += 2.6 * dt;
  if (input.down && ship.fuel > 0) {
    // Retro burn: kill velocity at half thrust cost.
    ship.vx *= Math.max(0, 1 - 2.2 * dt);
    ship.vy *= Math.max(0, 1 - 2.2 * dt);
    ship.fuel = Math.max(0, ship.fuel - c.fuelBurnPerThrust * 0.5 * dt);
    burning = true;
  }
  // Drag: the skiff always drifts a little, never stops dead.
  const drag = Math.exp(-c.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > c.maxSpeed) {
    ship.vx = (ship.vx / speed) * c.maxSpeed;
    ship.vy = (ship.vy / speed) * c.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft world bounds: the sector edge pushes you back, it never kills you.
  const m = 40;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > c.worldWidth - m) { ship.x = c.worldWidth - m; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > c.worldHeight - m) { ship.y = c.worldHeight - m; ship.vy = -Math.abs(ship.vy) * 0.5; }
  ship.fuel = Math.max(0, ship.fuel - c.fuelIdleDrain * dt);
  ship.thrusting = burning;
  ship.speed = Math.hypot(ship.vx, ship.vy);
  return burning;
}

// Steer the nose toward a point (used by the autopilot and click-to-fly).
export function steerToward(ship, tx, ty, dt) {
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = 2.6 * dt;
  if (Math.abs(diff) <= turn) ship.angle = want;
  else ship.angle += Math.sign(diff) * turn;
  return Math.abs(diff) < 0.5; // roughly facing the target
}

// Trade minerals for fuel at a depot. Returns a message for the log.
export function buyFuel(ship) {
  const c = CONFIG;
  if (ship.minerals < c.fuelPriceMinerals) {
    return 'Not enough minerals to buy fuel — survey a site first.';
  }
  if (ship.fuel >= c.fuelTank - 1) return 'Fuel tank already full.';
  ship.minerals -= c.fuelPriceMinerals;
  ship.fuel = Math.min(c.fuelTank, ship.fuel + c.fuelBuyAmount);
  return `Traded ${c.fuelPriceMinerals} minerals for ${c.fuelBuyAmount} fuel.`;
}

// Scoop fuel from a gas giant's skirts: slow, free, and it costs hull.
export function scoopFuel(ship, dt) {
  const gained = 6 * dt;
  ship.fuel = Math.min(CONFIG.fuelTank, ship.fuel + gained);
  ship.hull = Math.max(0, ship.hull - 1.0 * dt);
  return gained;
}
