// main.js — the game loop and the rules that make a route a decision:
// fuel burns, the clock runs, the comet passes once, the flare hits at a
// fixed hour, and every survey changes what you can afford to do next.
import { CONFIG } from './config.js';
import { buildSector, dist } from './sector.js';
import { createShip, stepShip, buyFuel, scoopFuel } from './ship.js';
import { createInput, attachInput, moveInput, takePressed, takeClick } from './input.js';
import { autopilotStep, cometIsPassing, pickDestination } from './autopilot.js';
import { renderGame, cameraFor } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || CONFIG.seed);

export function createGame() {
  const sector = buildSector(seed);
  const game = {
    sector,
    ship: createShip(),
    clock: { sol: 1, solTime: 0.08, clockText: '02:00', season: 'Long Night' },
    log: [],
    phase: 'title',           // title | playing | won | lost
    autopilot: false,
    autoTarget: null,
    navTarget: null,
    scan: null,               // {site, progress} while a scan runs
    trail: [],
    flareDone: false,
    flareWarning: false,
    cometPassing: false,
    time: 0,
    flareHitAt: null,
  };
  addLog(game, 'Mothlight launched from the Lantern Beacon.', 'info');
  addLog(game, 'Chart the Reaches. Fuel is finite — spend it like it matters.', 'info');
  return game;
}

export function addLog(game, text, kind) {
  game.log.push({ text, kind: kind || 'info' });
  if (game.log.length > 40) game.log.shift();
}

let game = createGame();
const input = attachInput(canvas, createInput());

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Screenshot mode: ?shot=start|play|discovery|wonder puts the game into a
// fixed, deterministic scene before the first frame is drawn.
const shot = params.get('shot');
if (shot) {
  applyShot(game, shot);
  game.phase = 'playing';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(game, dt);
  renderGame(ctx, game, canvas.width, canvas.height, game.time);
  updateStatusLine();
  requestAnimationFrame(frame);
}

function update(game, dt) {
  game.time += dt;
  if (game.phase === 'title') {
    if (takePressed(input, 'confirm') || takeClick(input)) {
      game.phase = 'playing';
      addLog(game, 'Engines warm. The Reaches are open.', 'info');
    }
    return;
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    if (takePressed(input, 'restart')) restart();
    return;
  }

  // ---- clock: one sol is 90 seconds; events are fixed on it ----
  const clock = game.clock;
  clock.solTime += dt / CONFIG.solSeconds;
  if (clock.solTime >= 1) {
    clock.solTime -= 1;
    clock.sol += 1;
    addLog(game, `Sol ${clock.sol} begins. The Long Night holds.`, 'info');
  }
  const hours = Math.floor(clock.solTime * 24);
  clock.clockText = `${String(hours).padStart(2, '0')}:${String(Math.floor((clock.solTime * 24 - hours) * 60)).padStart(2, '0')}`;
  game.cometPassing = cometIsPassing(clock);

  // Solar flare at a fixed hour of sol 1: shelter at a depot or lose hull.
  if (!game.flareDone && clock.sol === 1 && clock.solTime >= CONFIG.flareAt) {
    game.flareDone = true;
    const nearDepot = game.sector.sites.some((s) => s.depot && dist(game.ship.x, game.ship.y, s.x, s.y) < s.r + 120);
    if (nearDepot) {
      addLog(game, 'Solar flare washed over the depot shields. You are safe.', 'info');
    } else {
      game.ship.hull = Math.max(0, game.ship.hull - 12);
      addLog(game, 'SOLAR FLARE — hull -12. A depot would have shielded you.', 'warn');
    }
  }
  game.flareWarning = !game.flareDone && clock.sol === 1
    && clock.solTime >= CONFIG.flareAt - 0.06 && clock.solTime < CONFIG.flareAt;

  // ---- input: autopilot, restart, clicks ----
  if (takePressed(input, 'autopilot')) {
    game.autopilot = !game.autopilot;
    game.autoTarget = null;
    addLog(game, game.autopilot ? 'Autopilot engaged. Mothlight flies herself.' : 'Autopilot off. The helm is yours.', 'info');
  }
  if (takePressed(input, 'restart')) { restart(); return; }

  const click = takeClick(input);
  if (click && !game.autopilot) {
    const cam = cameraFor(game.ship, canvas.width, canvas.height);
    const wx = click.x + cam.x;
    const wy = click.y + cam.y;
    // Clicking a site plots it as the nav target; anywhere else just flies.
    let best = null;
    let bestD = 90;
    for (const site of game.sector.sites) {
      const d = dist(wx, wy, site.x, site.y);
      if (d < site.r + 40 && d < bestD) { bestD = d; best = site; }
    }
    if (best) {
      game.navTarget = best;
      addLog(game, `Course plotted to ${best.name}.`, 'info');
    } else {
      game.navTarget = { x: wx, y: wy, r: 10, name: 'Open space' };
    }
  }

  // ---- movement ----
  let move = moveInput(input);
  let wantScan = takePressed(input, 'scan');
  let wantTrade = takePressed(input, 'trade');
  if (game.autopilot) {
    const auto = autopilotStep(game, dt);
    move = auto;
    wantScan = wantScan || auto.scan;
    wantTrade = wantTrade || auto.trade;
  } else if (game.navTarget) {
    // Click-to-fly: steer toward the plotted point until close.
    const d = dist(game.ship.x, game.ship.y, game.navTarget.x, game.navTarget.y);
    if (d < 30) {
      game.navTarget = null;
    } else if (!move.up && !move.left && !move.right) {
      const want = Math.atan2(game.navTarget.y - game.ship.y, game.navTarget.x - game.ship.x);
      let diff = want - game.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.12) {
        move = { up: false, down: false, left: diff < 0, right: diff > 0 };
      } else {
        move = { up: true, down: false, left: false, right: false };
      }
    }
  }
  stepShip(game.ship, move, dt);

  // Trail: keep the last 40 positions for the drift line.
  game.trail.push({ x: game.ship.x, y: game.ship.y });
  if (game.trail.length > 40) game.trail.shift();

  // ---- scanning ----
  const near = nearestSiteInRange(game);
  if (wantScan && near && !game.scan) {
    if (near.timed && !game.cometPassing) {
      addLog(game, 'Comet Halcyon is out of the pass window. Wait for it.', 'warn');
    } else if (near.surveyed) {
      addLog(game, `${near.name} is already charted.`, 'info');
    } else if (game.ship.speed > 60) {
      addLog(game, 'Too fast to scan — kill your drift first (S / retro).', 'warn');
    } else {
      game.scan = { site: near, progress: 0 };
    }
  }
  if (game.scan) {
    const s = game.scan;
    const stillNear = dist(game.ship.x, game.ship.y, s.site.x, s.site.y) < s.site.r + CONFIG.scanRange;
    if (!stillNear || game.ship.speed > 60) {
      addLog(game, 'Scan interrupted — hold position inside the ring.', 'warn');
      game.scan = null;
    } else {
      s.progress += dt / CONFIG.scanTime;
      if (s.progress >= 1) completeSurvey(game, s.site);
    }
  }

  // ---- trading / scooping at depots and gas giants ----
  if (wantTrade) {
    const depot = game.sector.sites.find((s) => s.depot && dist(game.ship.x, game.ship.y, s.x, s.y) < s.r + 80);
    if (depot) {
      addLog(game, buyFuel(game.ship), 'info');
      game.ship.credits += 2;
    } else {
      addLog(game, 'No depot in range. Fly to Port Ember or the Beacon.', 'warn');
    }
  }
  const giant = game.sector.sites.find((s) => s.scoop && dist(game.ship.x, game.ship.y, s.x, s.y) < s.r + 40);
  if (giant && game.ship.fuel < CONFIG.fuelTank) {
    scoopFuel(game.ship, dt);
    if (Math.random() < dt * 0.5) addLog(game, 'Scooping hydrogen from Bluehour — fuel up, hull down.', 'info');
  }

  // ---- win / lose ----
  if (game.ship.data >= CONFIG.winData
      && dist(game.ship.x, game.ship.y, game.sector.sites[0].x, game.sector.sites[0].y) < 90) {
    game.phase = 'won';
    addLog(game, 'Chart delivered. The Hollow Reaches are mapped.', 'wonder');
  }
  if (game.ship.fuel <= 0 && game.ship.speed < 5) {
    game.phase = 'lost';
    addLog(game, 'Fuel spent. Mothlight drifts, lights dimming.', 'warn');
  }
  if (game.ship.hull <= 0) {
    game.phase = 'lost';
    addLog(game, 'Hull breach. The dark takes the skiff.', 'warn');
  }

  // Dust drifts, always.
  for (const d of game.sector.dust) {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.x < 0) d.x += CONFIG.worldWidth;
    if (d.x > CONFIG.worldWidth) d.x -= CONFIG.worldWidth;
    if (d.y < 0) d.y += CONFIG.worldHeight;
    if (d.y > CONFIG.worldHeight) d.y -= CONFIG.worldHeight;
  }
}

function nearestSiteInRange(game) {
  let best = null;
  let bestD = Infinity;
  for (const site of game.sector.sites) {
    const d = dist(game.ship.x, game.ship.y, site.x, site.y);
    if (d < site.r + CONFIG.scanRange && d < bestD) { bestD = d; best = site; }
  }
  return best;
}

function completeSurvey(game, site) {
  game.scan = null;
  site.surveyed = true;
  site.visited = true;
  const ship = game.ship;
  ship.minerals += site.minerals;
  ship.data += site.data;
  ship.credits += site.wonder ? 25 : 5;
  ship.fuel = Math.max(0, ship.fuel - CONFIG.scanFuel);
  if (site.wonder) {
    addLog(game, `WONDER FOUND — ${site.name}: ${site.blurb} (+${site.data} data)`, 'wonder');
  } else {
    addLog(game, `Surveyed ${site.name}: ${site.blurb} (+${site.minerals} minerals, +${site.data} data)`, 'info');
  }
  if (ship.data >= CONFIG.winData) {
    addLog(game, 'Chart complete — fly home to the Lantern Beacon!', 'wonder');
  }
}

function restart() {
  game = createGame();
  game.phase = 'playing';
  game.trail = [];
}

function updateStatusLine() {
  if (!statusEl) return;
  const s = game.ship;
  statusEl.textContent = `Hollow Light — Sol ${game.clock.sol}, fuel ${Math.ceil(s.fuel)}, hull ${Math.ceil(s.hull)}, `
    + `minerals ${s.minerals}, data ${s.data} of ${CONFIG.winData}, ${game.phase}.`;
}

requestAnimationFrame(frame);
