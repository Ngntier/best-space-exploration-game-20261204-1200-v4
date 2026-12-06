// main.ts — hand the game in: copy game/ and screenshots/ from beside this
// file to /output and write /output/dossier.json with buildDossier from
// vendor/makefun-game.ts, the kit's copy, unchanged.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB
// of game files, in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list the plain reasons so a
  // local run shows what the scorer would refuse, then exit 1.
  console.error(`dossier refused: ${err.message}`);
  for (const line of dossierRefusals(out, caps)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of `dir` under `caps`, one line
// each: screenshot count and size, game file count and size, path length.
function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    const maxShots = caps.screenshots?.max ?? 8;
    if (shots.length > maxShots) found.push(`screenshots: ${shots.length} images, over the max of ${maxShots}`);
    const maxBytes = caps.screenshots?.max_bytes ?? 4 * 1024 * 1024;
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > maxBytes) found.push(`screenshots/${name}: ${size} bytes, over ${maxBytes}`);
    }
  }
  const gameDir = join(dir, 'game');
  let files = 0;
  let bytes = 0;
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else {
        files += 1;
        bytes += st.size;
        const rel = p.slice(gameDir.length + 1);
        if (Buffer.byteLength(rel, 'utf8') > (caps.game_path_max_bytes ?? 1000)) {
          found.push(`game/${rel}: path over ${caps.game_path_max_bytes} bytes`);
        }
      }
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  if (files > (caps.game_max_files ?? 993)) found.push(`game: ${files} files, over ${caps.game_max_files}`);
  if (bytes > (caps.game_max_bytes ?? 50331648)) found.push(`game: ${bytes} bytes, over ${caps.game_max_bytes}`);
  return found;
}
