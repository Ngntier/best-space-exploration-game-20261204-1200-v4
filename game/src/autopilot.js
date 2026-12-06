// autopilot.js — the self-play pilot: a deterministic greedy surveyor.
// It flies the route a careful player would: nearest unscanned site it can
// reach and still get back to a depot, refuel when low, then fly home once
// the chart is full. It proves the game can be won end to end.
import { CONFIG } from './config.js';
import { dist, legFuelCost } from './sector.js';

// Pick the next destination for the ship. Returns a site, or null.
export function pickDestination(game) {
  const { ship, sector, clock } = game;
  const sites = sector.sites;

  // Won already? Fly home and stop.
  if (ship.data >= CONFIG.winData) {
    return sites[0]; // Lantern Beacon
  }

  // Fuel emergency: nearest refuel point (a depot or Bluehour's scoop),
  // whatever else is planned.
  const nearestRefuel = nearestRefuelPoint(ship, sector);
  const reserve = nearestRefuel ? legFuelCost(ship, nearestRefuel) + 12 : 40;
  if (ship.fuel < reserve + 8) return nearestRefuel;

  // Unscanned sites, nearest first, skipping the comet outside its pass
  // and skipping a site we cannot reach and still get back to a refuel
  // point from. "Back" is measured from the site to ITS nearest refuel
  // point — a site on the Beacon side is cheap to leave, even when the
  // ship set out from Port Ember — and a scoop site counts as a refuel
  // point, which is how the far Wonders become reachable at all.
  const open = sites.filter((s) => !s.surveyed && s.kind !== 'home');
  open.sort((a, b) => dist(ship.x, ship.y, a.x, a.y) - dist(ship.x, ship.y, b.x, b.y));
  for (const site of open) {
    if (site.timed && !cometIsPassing(clock)) continue;
    const cost = legFuelCost(ship, site);
    const back = legFuelCost(site, nearestRefuelPoint(site, sector));
    if (ship.fuel > cost + back + 8) return site;
  }
  // Nothing affordable: refuel, then reconsider.
  if (nearestRefuel) return nearestRefuel;
  return null;
}

// Cheapest round trip (out and back to a refuel point, plus margin) over
// every unscanned site, or Infinity when nothing is left to survey.
export function cheapestRoundTrip(game) {
  const { ship, sector, clock } = game;
  let best = Infinity;
  for (const site of sector.sites) {
    if (site.surveyed || site.kind === 'home') continue;
    if (site.timed && !cometIsPassing(clock)) continue;
    const cost = legFuelCost(ship, site) + legFuelCost(site, nearestRefuelPoint(site, sector)) + 8;
    if (cost < best) best = cost;
  }
  return best;
}

// Nearest place the ship can refuel: a depot, or Bluehour's hydrogen scoop.
export function nearestRefuelPoint(from, sector) {
  const points = sector.sites.filter((s) => s.depot || s.scoop);
  return nearestSite(from, points);
}

// Is the comet inside its scannable window right now?
export function cometIsPassing(clock) {
  const frac = (clock.solTime % 1);
  return frac >= CONFIG.cometPassStart && frac <= CONFIG.cometPassEnd;
}

// One autopilot step: returns movement keys plus scan/trade wishes.
// target is kept on the game object so the renderer can draw the route.
export function autopilotStep(game, dt) {
  const { ship, sector } = game;
  if (!game.autoTarget || game.autoTarget.surveyed) {
    game.autoTarget = pickDestination(game);
  }
  const target = game.autoTarget;
  if (!target) return { up: false, down: false, left: false, right: false, scan: false, trade: false };

  const d = dist(ship.x, ship.y, target.x, target.y);
  const arriveR = target.r + CONFIG.scanRange * 0.55;

  // At a depot: first survey it if it is still uncharted (a depot is a
  // survey target too — but the depot block runs before the scan branch,
  // so without this the pilot would sit on an unscanned depot forever,
  // re-picking it as its next survey and re-clearing it as a fuel stop).
  if (target.depot && d < target.r + 60) {
    if (!target.surveyed && target.kind !== 'home' && ship.speed < 40) {
      return { up: false, down: false, left: false, right: false, scan: true, trade: false };
    }
    // Top the tank up exactly while no survey is affordable: buying fuel
    // at 71 when the next leg costs 54 wastes minerals, and sitting at 73
    // when the cheapest leg costs 82 strands the ship. Trade until the
    // cheapest round trip fits, then stop and fly.
    const cheapest = cheapestRoundTrip(game);
    if (ship.fuel < cheapest && ship.fuel < CONFIG.fuelTank - 10
        && ship.minerals >= CONFIG.fuelPriceMinerals) {
      return { up: false, down: false, left: false, right: false, scan: false, trade: true };
    }
    if (ship.fuel < cheapest) {
      // Broke at a depot with nothing to buy: fly to the nearest
      // mineral-bearing site anyway. Sitting still only burns idle fuel
      // and loses for certain; a survey is the only way back.
      const mineralSite = nearestUnsurveyedWithMinerals(game);
      if (mineralSite) {
        game.autoTarget = mineralSite;
        return autopilotStep(game, dt);
      }
    }
    // A survey is affordable, or nothing is left: hold still, re-plan.
    game.autoTarget = null;
    return {
      up: false, down: ship.speed > 20, left: false, right: false, scan: false, trade: false,
    };
  }
  // In scan range and slow: hold still and scan.
  if (d < arriveR && ship.speed < 40 && !target.surveyed && target.kind !== 'home') {
    return { up: false, down: false, left: false, right: false, scan: true, trade: false };
  }
  // Too fast near the target: retro-burn to settle. The threshold is low
  // on purpose — a skiff arriving at 80 still looks slow, but it can
  // never get slow enough to scan, so it orbits the site forever, burning
  // fuel and (at Bluehour) hull. Within two and a half scan-rings, any
  // speed over 40 gets braked first; thrust resumes once slow.
  if (d < arriveR * 2.5 && ship.speed > 40) {
    return { up: false, down: true, left: false, right: false, scan: false, trade: false };
  }
  // Fly: turn toward the target, thrust once facing it.
  const want = Math.atan2(target.y - ship.y, target.x - ship.x);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = 2.6 * dt;
  if (Math.abs(diff) > turn) {
    ship.angle += Math.sign(diff) * turn;
    return { up: false, down: false, left: diff < 0, right: diff > 0, scan: false, trade: false };
  }
  ship.angle = want;
  return { up: true, down: false, left: false, right: false, scan: false, trade: false };
}

function nearestSite(ship, sites) {
  let best = null;
  let bestD = Infinity;
  for (const s of sites) {
    const d = dist(ship.x, ship.y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

// Nearest site that is still unscanned and yields minerals — the rescue
// destination when the autopilot is broke at a depot.
function nearestUnsurveyedWithMinerals(game) {
  let best = null;
  let bestD = Infinity;
  for (const s of game.sector.sites) {
    if (s.surveyed || s.minerals <= 0 || s.kind === 'home') continue;
    if (s.timed && !cometIsPassing(game.clock)) continue;
    const d = dist(game.ship.x, game.ship.y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}
