// render.js — everything the player sees: the starfield, the sector, the
// skiff with its thrust flame and drift trail, and the HUD with the fuel
// gauge, the cargo figures and the discovery log. All canvas, no assets.
import { CONFIG } from './config.js';
import { dist } from './sector.js';

const P = CONFIG.palette;
const HUD_W = 300;

// Camera: follows the ship, clamped to the world.
export function cameraFor(ship, viewW, viewH) {
  const w = viewW - HUD_W;
  const cx = Math.max(w / 2, Math.min(CONFIG.worldWidth - w / 2, ship.x));
  const cy = Math.max(viewH / 2, Math.min(CONFIG.worldHeight - viewH / 2, ship.y));
  return { x: cx - w / 2, y: cy - viewH / 2, w, h: viewH };
}

export function renderGame(ctx, game, viewW, viewH, time) {
  const { ship, sector, log } = game;
  const cam = cameraFor(ship, viewW, viewH);
  ctx.fillStyle = P.space;
  ctx.fillRect(0, 0, viewW, viewH);

  // ---- world layer ----
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawStars(ctx, sector, cam, time);
  drawDust(ctx, sector, cam);
  drawRoute(ctx, game, cam);
  for (const site of sector.sites) drawSite(ctx, site, game, time);
  drawShipTrail(ctx, game);
  drawShip(ctx, ship, time);
  ctx.restore();

  // ---- HUD layer ----
  drawHud(ctx, game, viewW, viewH, cam);
  drawLogPanel(ctx, log, viewW, viewH);
  drawBottomBar(ctx, game, viewW, viewH);
  if (game.phase === 'title') drawTitle(ctx, viewW, viewH);
  if (game.phase === 'won') drawEndCard(ctx, viewW, viewH, game, true);
  if (game.phase === 'lost') drawEndCard(ctx, viewW, viewH, game, false);
  if (game.scan) drawScanRing(ctx, game, cam);
}

function drawStars(ctx, sector, cam, time) {
  for (const s of sector.stars) {
    if (s.x < cam.x - 10 || s.x > cam.x + cam.w + 10) continue;
    if (s.y < cam.y - 10 || s.y > cam.y + cam.h + 10) continue;
    const a = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = s.tint;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDust(ctx, sector, cam) {
  ctx.fillStyle = 'rgba(180, 200, 255, 0.25)';
  for (const d of sector.dust) {
    if (d.x < cam.x || d.x > cam.x + cam.w) continue;
    if (d.y < cam.y || d.y > cam.y + cam.h) continue;
    ctx.fillRect(d.x, d.y, 2, 2);
  }
}

function drawRoute(ctx, game, cam) {
  const target = game.autoTarget || game.navTarget;
  if (!target || game.phase !== 'playing') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.55)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(game.ship.x, game.ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawSite(ctx, site, game, time) {
  const { ship } = game;
  const d = dist(ship.x, ship.y, site.x, site.y);
  const inRange = d < site.r + CONFIG.scanRange;
  ctx.save();
  ctx.translate(site.x, site.y);

  // Glow for wonders and for the site currently in scan range.
  if (site.wonder || inRange) {
    const pulse = site.wonder ? 0.25 + 0.15 * Math.sin(time * 2) : 0.12;
    const g = ctx.createRadialGradient(0, 0, site.r * 0.5, 0, 0, site.r * 2.1);
    g.addColorStop(0, hexA(site.color, pulse + 0.25));
    g.addColorStop(1, hexA(site.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, site.r * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  if (site.kind === 'belt') {
    // A rubble ring: many small rocks around a hollow centre.
    ctx.fillStyle = site.color;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + site.id;
      const rr = site.r * (0.55 + 0.45 * Math.abs(Math.sin(i * 7.3)));
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 3 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'station' || site.kind === 'home') {
    // A lantern beacon / depot: a ringed hub with spokes.
    ctx.strokeStyle = site.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, site.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, site.r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + time * 0.15;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * site.r * 0.45, Math.sin(a) * site.r * 0.45);
      ctx.lineTo(Math.cos(a) * site.r, Math.sin(a) * site.r);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff2cf';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'comet') {
    // A bright head with a long fading tail.
    const tail = ctx.createLinearGradient(0, 0, -140, 40);
    tail.addColorStop(0, hexA(site.color, 0.8));
    tail.addColorStop(1, hexA(site.color, 0));
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-140, 26);
    ctx.lineTo(-140, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#eafff5';
    ctx.beginPath();
    ctx.arc(0, 0, site.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Planets and wonders: a shaded disc with a band and a highlight.
    const g = ctx.createRadialGradient(-site.r * 0.35, -site.r * 0.35, site.r * 0.1, 0, 0, site.r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, site.color);
    g.addColorStop(1, '#0a0e24');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, site.r, 0, Math.PI * 2);
    ctx.fill();
    // A band across the disc, for silhouette variety.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, site.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-site.r, -site.r * 0.15, site.r * 2, site.r * 0.3);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(-site.r, site.r * 0.45, site.r * 2, site.r * 0.25);
    ctx.restore();
    if (site.kind === 'wonder') {
      ctx.strokeStyle = hexA('#ffffff', 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, site.r + 8 + 3 * Math.sin(time * 2), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Surveyed tick: a green ring and check, so progress reads at a glance.
  if (site.surveyed) {
    ctx.strokeStyle = P.green;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, site.r + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = P.green;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', site.r + 16, -site.r - 6);
  }

  // Label: name above, and a hint when in range.
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = site.surveyed ? P.green : P.text;
  ctx.fillText(site.name.toUpperCase(), 0, -site.r - 16);
  if (inRange && !site.surveyed && game.phase === 'playing') {
    ctx.font = '13px sans-serif';
    ctx.fillStyle = P.amber;
    ctx.fillText(site.timed && !game.cometPassing ? 'COMET OUT OF RANGE — WAIT FOR THE PASS' : 'HOLD SPACE TO SCAN', 0, site.r + 30);
  }
  ctx.restore();
}

function drawShipTrail(ctx, game) {
  const trail = game.trail;
  if (!trail || trail.length < 2) return;
  ctx.save();
  for (let i = 1; i < trail.length; i++) {
    const a = (i / trail.length) * 0.5;
    ctx.strokeStyle = `rgba(255, 179, 71, ${a})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
    ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  // Lantern glow around the skiff.
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  g.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
  g.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(ship.angle);
  // Thrust flame: flickers, longer when burning — big enough to read at a glance.
  if (ship.thrusting) {
    const flick = 22 + 8 * Math.sin(time * 40);
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(-12, 9);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, -9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.lineTo(-12 - flick * 0.55, 0);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();
  }
  // The skiff: a long amber dart with a lantern-white cockpit.
  ctx.fillStyle = P.amber;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, 10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff2cf';
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScanRing(ctx, game, cam) {
  const { scan, ship } = game;
  const x = ship.x - cam.x;
  const y = ship.y - cam.y;
  ctx.save();
  ctx.strokeStyle = P.cyan;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, 64, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scan.progress);
  ctx.stroke();
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = P.cyan;
  ctx.fillText(`SCANNING… ${Math.round(scan.progress * 100)}%`, x, y - 78);
  ctx.restore();
}

// ---- HUD ----

function drawHud(ctx, game, viewW, viewH, cam) {
  const { ship, clock } = game;
  const x0 = viewW - HUD_W + 12;
  ctx.save();
  // Panel background.
  ctx.fillStyle = P.panel;
  ctx.fillRect(viewW - HUD_W, 0, HUD_W, viewH);
  ctx.strokeStyle = P.panelBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(viewW - HUD_W, 0);
  ctx.lineTo(viewW - HUD_W, viewH);
  ctx.stroke();

  ctx.textAlign = 'left';
  let y = 30;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = P.amber;
  ctx.fillText('SS MOTHLIGHT', x0, y);
  y += 22;
  ctx.font = '13px sans-serif';
  ctx.fillStyle = P.textDim;
  ctx.fillText(`SOL ${clock.sol} · ${clock.clockText} · ${clock.season}`, x0, y);

  y += 30;
  y = drawGauge(ctx, x0, y, HUD_W - 24, 'FUEL', ship.fuel, CONFIG.fuelTank, P.amber);
  y = drawGauge(ctx, x0, y, HUD_W - 24, 'HULL', ship.hull, CONFIG.hullMax, ship.hull < 30 ? P.red : P.green);
  y += 14;
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = P.text;
  ctx.fillText(`⛏ MINERALS  ${ship.minerals}`, x0, y);
  y += 28;
  ctx.fillText(`◈ DATA  ${ship.data} / ${CONFIG.winData}`, x0, y);
  y += 28;
  ctx.fillText(`✦ CREDITS  ${ship.credits}`, x0, y);

  y += 30;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = P.cyan;
  ctx.fillText('OBJECTIVE', x0, y);
  y += 20;
  ctx.font = '13px sans-serif';
  ctx.fillStyle = P.text;
  const wonders = game.sector.sites.filter((s) => s.wonder && s.surveyed).length;
  const lines = wrapText(ctx, objectiveText(game, wonders), HUD_W - 24);
  for (const line of lines) { ctx.fillText(line, x0, y); y += 17; }

  y += 16;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = P.cyan;
  const nextSite = game.autoTarget || game.navTarget;
  ctx.fillText('NEXT: ' + (nextSite ? nextSite.name.toUpperCase() : '—'), x0, y);
  y += 6;
  ctx.strokeStyle = P.panelBorder;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(viewW - 12, y);
  ctx.stroke();

  // Autopilot / flare banners live just under the HUD top area.
  ctx.restore();
  drawBanners(ctx, game, viewW, viewH);
}

function objectiveText(game, wonders) {
  if (game.phase === 'won') return 'Sector charted. Fly home, cartographer.';
  if (game.ship.data >= CONFIG.winData) return 'Chart complete! Return to the Lantern Beacon.';
  return `Survey the 3 Wonders (${wonders}/3) and gather ${CONFIG.winData} data, then fly home.`;
}

function drawGauge(ctx, x, y, w, label, value, max, color) {
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = P.textDim;
  ctx.fillText(label, x, y);
  ctx.fillStyle = P.text;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(value)}`, x + w, y);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y + 6, w, 12);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + 6, (w * Math.max(0, value)) / max, 12);
  return y + 34;
}

function drawLogPanel(ctx, log, viewW, viewH) {
  const x0 = viewW - HUD_W + 12;
  let y = viewH - 250;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(viewW - HUD_W, y - 18, HUD_W, 268);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = P.cyan;
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', x0, y);
  y += 22;
  ctx.font = '13px sans-serif';
  const shown = log.slice(-9);
  for (const entry of shown) {
    ctx.fillStyle = entry.kind === 'wonder' ? '#ff9ff3' : entry.kind === 'warn' ? P.red : P.text;
    const lines = wrapText(ctx, entry.text, HUD_W - 24);
    for (const line of lines) {
      if (y > viewH - 14) break;
      ctx.fillText(line, x0, y);
      y += 16;
    }
    y += 2;
  }
  ctx.restore();
}

function drawBottomBar(ctx, game, viewW, viewH) {
  ctx.save();
  ctx.font = '13px sans-serif';
  ctx.fillStyle = P.textDim;
  ctx.textAlign = 'left';
  const hint = game.autopilot
    ? 'AUTOPILOT ON — P to take the helm · R restart'
    : 'WASD / arrows thrust · click a world to fly there · SPACE scan · E trade at a depot · P autopilot · R restart';
  ctx.fillText(hint, 14, viewH - 12);
  ctx.restore();
}

function drawBanners(ctx, game, viewW, viewH) {
  const cx = (viewW - HUD_W) / 2;
  let y = 18;
  ctx.save();
  ctx.textAlign = 'center';
  if (game.autopilot) {
    banner(ctx, cx, y, 'AUTOPILOT — CHARTING THE SECTOR', P.amber);
    y += 34;
  }
  if (game.flareWarning) {
    banner(ctx, cx, y, '⚠ SOLAR FLARE — SHELTER AT A DEPOT OR TAKE HULL DAMAGE', P.red);
    y += 34;
  }
  if (game.cometPassing) {
    banner(ctx, cx, y, '☄ COMET HALCYON IS CROSSING — SCAN IT NOW', '#8dffd8');
  }
  ctx.restore();
}

function banner(ctx, cx, y, text, color) {
  ctx.font = 'bold 15px sans-serif';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(8, 12, 32, 0.85)';
  ctx.fillRect(cx - w / 2, y, w, 26);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - w / 2, y, w, 26);
  ctx.fillStyle = color;
  ctx.fillText(text, cx, y + 18);
}

function drawTitle(ctx, viewW, viewH) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 18, 0.72)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  const cx = (viewW - HUD_W) / 2;
  ctx.fillStyle = P.amber;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('HOLLOW LIGHT', cx, 250);
  ctx.fillStyle = P.text;
  ctx.font = '26px sans-serif';
  ctx.fillText('A survey of the drowned stars', cx, 292);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = P.textDim;
  const lines = [
    'You are the cartographer of the survey skiff Mothlight.',
    'Chart the Hollow Reaches: survey worlds, trade minerals for fuel,',
    'and find the three Wonders — then bring your chart home.',
    '',
    'Fuel is finite. Time is not free. The comet only passes once.',
  ];
  let y = 350;
  for (const line of lines) { ctx.fillText(line, cx, y); y += 26; }
  ctx.fillStyle = P.amber;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO LAUNCH', cx, 560);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = P.textDim;
  ctx.fillText('WASD / arrows to fly · SPACE to scan · E to trade · P for autopilot', cx, 592);
  ctx.restore();
}

function drawEndCard(ctx, viewW, viewH, game, won) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 18, 0.78)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  const cx = (viewW - HUD_W) / 2;
  ctx.fillStyle = won ? P.amber : P.red;
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(won ? 'SECTOR CHARTED' : 'THE LIGHT GOES OUT', cx, 280);
  ctx.fillStyle = P.text;
  ctx.font = '20px sans-serif';
  const wonders = game.sector.sites.filter((s) => s.wonder && s.surveyed).length;
  ctx.fillText(
    won
      ? `All three Wonders found. ${game.ship.data} data brought home.`
      : game.ship.fuel <= 0
        ? 'Out of fuel, adrift among the drowned stars.'
        : 'The hull gave out under the dark.',
    cx, 330,
  );
  ctx.font = '17px sans-serif';
  ctx.fillStyle = P.textDim;
  ctx.fillText(`Wonders ${wonders}/3 · Data ${game.ship.data} · Minerals ${game.ship.minerals} · Sol ${game.clock.sol}`, cx, 368);
  ctx.fillStyle = P.amber;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PRESS R TO FLY AGAIN', cx, 440);
  ctx.restore();
}

function wrapText(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? cur + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
