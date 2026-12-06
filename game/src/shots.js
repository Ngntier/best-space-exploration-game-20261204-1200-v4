// shots.js — deterministic screenshot scenes. ?shot=<name> puts the game
// into a fixed, staged state before the first frame, so each screenshot is
// a real render of the game's own code in a known, readable moment.
//   start     — the cover: skiff on the star map, full HUD, log open
//   play      — mid-flight with thrust, drift trail and a plotted route
//   discovery — the log filled with finds, a Wonder just surveyed
//   wonder    — docked at Port Ember, trading fuel for minerals
import { CONFIG } from './config.js';
import { dist } from './sector.js';
import { addLog } from './main.js';

function placeShip(game, x, y, angle, vx, vy, thrusting) {
  const s = game.ship;
  s.x = x; s.y = y;
  s.angle = angle;
  s.vx = vx || 0; s.vy = vy || 0;
  s.thrusting = !!thrusting;
  s.speed = Math.hypot(s.vx, s.vy);
}

function survey(game, name) {
  const site = game.sector.sites.find((s) => s.name === name);
  if (!site || site.surveyed) return;
  site.surveyed = true;
  site.visited = true;
  game.ship.minerals += site.minerals;
  game.ship.data += site.data;
  game.ship.credits += site.wonder ? 25 : 5;
  if (site.wonder) {
    addLog(game, `WONDER FOUND — ${site.name}: ${site.blurb} (+${site.data} data)`, 'wonder');
  } else {
    addLog(game, `Surveyed ${site.name}: ${site.blurb} (+${site.minerals} minerals, +${site.data} data)`, 'info');
  }
}

function fillTrail(game, fromX, fromY) {
  game.trail = [];
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    game.trail.push({ x: fromX + (game.ship.x - fromX) * t, y: fromY + (game.ship.y - fromY) * t });
  }
}

export function applyShot(game, shot) {
  const s = game.ship;
  if (shot === 'start') {
    // Cover: skiff mid-sector with planets, a belt and a depot in view,
    // one survey already done so the log is alive, fuel spent on the trip.
    survey(game, 'Cinder');
    survey(game, 'Tidepool');
    placeShip(game, 1000, 780, -0.4, 60, -20, false);
    s.fuel = 71;
    s.minerals = 20;
    s.credits = 10;
    game.navTarget = game.sector.sites.find((x) => x.name === 'Port Ember');
    game.clock.solTime = 0.22;
    game.clock.clockText = '05:16';
    addLog(game, 'Course plotted to Port Ember — fuel depot ahead.', 'info');
    fillTrail(game, 700, 900);
  } else if (shot === 'play') {
    // Mid-flight: burning toward Vermilion, trail behind, route dashed.
    survey(game, 'Cinder');
    survey(game, 'Gravel Belt');
    placeShip(game, 1120, 900, 0.5, 240, 120, true);
    s.fuel = 58;
    s.minerals = 26;
    s.credits = 10;
    game.navTarget = game.sector.sites.find((x) => x.name === 'Vermilion');
    game.clock.solTime = 0.31;
    game.clock.clockText = '07:26';
    addLog(game, 'Burning for Vermilion — drift is eating the fuel budget.', 'info');
    fillTrail(game, 900, 780);
  } else if (shot === 'discovery') {
    // Discovery moment: log full of finds, a Wonder just surveyed, scan
    // ring still closing on the next site.
    survey(game, 'Cinder');
    survey(game, 'Tidepool');
    survey(game, 'Gravel Belt');
    survey(game, 'Vermilion');
    survey(game, 'The Pale Sisters');
    survey(game, 'The Singing Reef');
    placeShip(game, 2230, 1340, -2.2, 0, 0, false);
    s.fuel = 44;
    s.minerals = 58;
    s.credits = 55;
    game.clock.solTime = 0.62;
    game.clock.clockText = '14:52';
    game.cometPassing = true;
    addLog(game, 'The Singing Reef sings in radio. Two Wonders remain.', 'wonder');
    const next = game.sector.sites.find((x) => x.name === 'The Frozen Choir');
    game.scan = { site: next, progress: 0.45 };
    game.navTarget = next;
  } else if (shot === 'wonder') {
    // Trading moment: docked at Port Ember, minerals in, fuel bought.
    survey(game, 'Cinder');
    survey(game, 'Tidepool');
    survey(game, 'Gravel Belt');
    survey(game, 'Vermilion');
    const depot = game.sector.sites.find((x) => x.name === 'Port Ember');
    placeShip(game, depot.x + 70, depot.y + 30, 2.6, 0, 0, false);
    s.fuel = 96;
    s.minerals = 8;
    s.credits = 22;
    game.clock.solTime = 0.36;
    game.clock.clockText = '08:38';
    game.flareWarning = true;
    addLog(game, 'Traded 6 minerals for 25 fuel at Port Ember.', 'info');
    addLog(game, 'Solar flare incoming — the depot shields hold.', 'warn');
  }
}
