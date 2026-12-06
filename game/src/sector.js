// sector.js — builds the Hollow Reaches: every planet, station, belt and
// Wonder, placed once from the seed so the map is the same every run.
// Going further out pays more: outer sites hold more minerals and data,
// and the three Wonders sit at the far edges of the sector.
import { CONFIG } from './config.js';
import { mulberry32, range, pick } from './random.js';

// A site is a place worth reaching: a planet, a station, a belt, a comet,
// or one of the three Wonders. kind drives its colour, label and reward.
export function buildSector(seed) {
  const rng = mulberry32(seed);
  const sites = [];
  const add = (site) => {
    site.id = sites.length;
    site.surveyed = false;
    site.visited = false;
    sites.push(site);
    return site;
  };

  // Home: the lantern beacon you must return to with your chart complete.
  add({
    name: 'Lantern Beacon', kind: 'home', x: 300, y: 850, r: 26,
    color: '#ffb347', blurb: 'Home beacon. Return here with a full chart.',
    minerals: 0, data: 0, depot: true,
  });
  // Inner ring: cheap, close, low reward — the warm-up loop.
  add({
    name: 'Cinder', kind: 'planet', x: 620, y: 560, r: 34,
    color: '#e2725b', blurb: 'A scorched rock world, rich in iron grit.',
    minerals: 10, data: 10, depot: false,
  });
  add({
    name: 'Tidepool', kind: 'planet', x: 700, y: 1150, r: 40,
    color: '#4fb3a9', blurb: 'Shallow seas under a thin sky. Easy survey.',
    minerals: 10, data: 10, depot: false,
  });
  add({
    name: 'Gravel Belt', kind: 'belt', x: 950, y: 850, r: 46,
    color: '#b8a88a', blurb: 'A loose ring of ore-rich rubble. Mine it.',
    minerals: 16, data: 10, depot: false,
  });
  // Mid ring: the first fuel depot and the first real choice of route.
  add({
    name: 'Port Ember', kind: 'station', x: 1180, y: 420, r: 30,
    color: '#ffd166', blurb: 'Fuel depot. Trade 6 minerals for 25 fuel.',
    minerals: 0, data: 5, depot: true,
  });
  add({
    name: 'Vermilion', kind: 'planet', x: 1300, y: 1080, r: 44,
    color: '#c94f7c', blurb: 'Red dunes that sing when the wind rises.',
    minerals: 14, data: 10, depot: false,
  });
  add({
    name: 'The Pale Sisters', kind: 'planet', x: 1420, y: 760, r: 30,
    color: '#dfe6ff', blurb: 'Twin ice moons locked in a slow dance.',
    minerals: 14, data: 10, depot: false,
  });
  add({
    name: 'Rust Garden', kind: 'belt', x: 1650, y: 560, r: 48,
    color: '#a8763e', blurb: 'Derelict freighters grown over with rust.',
    minerals: 18, data: 15, depot: false,
  });
  // Outer ring: far, costly, and worth it.
  add({
    name: 'Bluehour', kind: 'planet', x: 1750, y: 1250, r: 48,
    color: '#5b8def', blurb: 'A gas giant. Scoop fuel from its skirts.',
    minerals: 16, data: 15, depot: false, scoop: true,
  });
  add({
    name: 'Marrow Deep', kind: 'planet', x: 1980, y: 900, r: 42,
    color: '#7a5fd0', blurb: 'A hollow world. Something hums inside.',
    minerals: 20, data: 15, depot: false,
  });
  add({
    name: 'Comet Halcyon', kind: 'comet', x: 2150, y: 420, r: 24,
    color: '#8dffd8', blurb: 'Scannable only while it crosses the sector.',
    minerals: 12, data: 20, depot: false, timed: true,
  });
  // The three Wonders: the far edges, the reason to keep going.
  add({
    name: 'The Singing Reef', kind: 'wonder', x: 2350, y: 1450, r: 52,
    color: '#ff9ff3', blurb: 'A coral of frozen light that sings in radio.',
    minerals: 10, data: 40, depot: false, wonder: true,
  });
  add({
    name: 'The Glass Monolith', kind: 'wonder', x: 2400, y: 250, r: 52,
    color: '#6ee7ff', blurb: 'A perfect slab, older than the stars around it.',
    minerals: 10, data: 40, depot: false, wonder: true,
  });
  add({
    name: 'The Frozen Choir', kind: 'wonder', x: 2200, y: 1650 - 160, r: 52,
    color: '#c5f6ff', blurb: 'Ice spires that answer your scan in harmony.',
    minerals: 10, data: 40, depot: false, wonder: true,
  });

  // A drifting starfield for the background, fixed by the same seed.
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({
      x: range(rng, 0, CONFIG.worldWidth),
      y: range(rng, 0, CONFIG.worldHeight),
      r: range(rng, 0.6, 2.2),
      tw: range(rng, 0, Math.PI * 2),
      tint: pick(rng, ['#e8ecff', '#ffd9a0', '#a8c8ff', '#ffffff']),
    });
  }
  // A few drifting dust motes near the belts, for visible drift.
  const dust = [];
  for (let i = 0; i < 160; i++) {
    dust.push({
      x: range(rng, 0, CONFIG.worldWidth),
      y: range(rng, 0, CONFIG.worldHeight),
      vx: range(rng, -6, 6),
      vy: range(rng, -4, 4),
    });
  }

  return { sites, stars, dust, seed };
}

// Distance between two points in world units.
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Fuel a straight burn between two sites costs, roughly: distance / 18.
// (A pulse-thrust crossing burns about one unit of fuel per 18 of distance;
// the planner keeps a margin on top of this estimate.)
export function legFuelCost(a, b) {
  return Math.ceil(dist(a.x, a.y, b.x, b.y) / 18);
}
