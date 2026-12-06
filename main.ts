// Starlight Atlas, a best-space-exploration-game entry (Node 22, standard
// library only): the game is this directory's game/ folder, plain static files a
// desktop browser loads offline (game/index.html and its ES modules, no library
// and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB;
// more than 993 files in game/ or 48 MiB of game files in all).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function refusalLines() {
  const lines = [];
  const gameDir = join(out, 'game');
  const shotsDir = join(out, 'screenshots');
  let entries = 0;
  let bytes = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      entries += 1;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) bytes += statSync(p).size;
      else lines.push(`dossier: game/${p.slice(gameDir.length + 1)} is not a plain file`);
    }
  };
  try {
    walk(gameDir);
  } catch {
    lines.push('dossier: game/ is missing or cannot be read');
  }
  if (entries > caps.game_max_files) lines.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) lines.push(`dossier cap: game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  try {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) lines.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) lines.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    }
  } catch {
    lines.push('dossier: screenshots/ is missing or cannot be read');
  }
  return lines;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = refusalLines();
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error([
      `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
      ...found.map((line) => `  ${line}`),
      `(buildDossier stopped at the first it met: ${err.message})`,
    ].join('\n'));
  }
  process.exitCode = 1;
}
