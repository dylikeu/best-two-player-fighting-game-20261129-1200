// main.ts — ASHFALL ARENA's hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file into /output and
// writes /output/dossier.json with the vendored make.fun library, so the
// grader can read the game, its screenshots and a summary of its source.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// (Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.)

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's caps: only text_max_bytes shapes the dossier's bytes; the
// rest refuse an entry the scorer would refuse anyway (too many screenshots,
// one too big, too many files or bytes under game/, a path too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`dossier written to ${join(outDir, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first problem it meets; list every problem
  // this entry has, so a local run shows them all at once.
  console.error(refusalReport(outDir, caps, err));
  process.exitCode = 1;
}

// ---- local refusal report: every cap this entry breaks, one line each ----

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const problems: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');

  // game/: walk the tree, count entries and bytes, flag long paths and links.
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const walk = (rel: string) => {
    let items;
    try {
      items = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      problems.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const item of items) {
      const path = rel === '' ? item.name : `${rel}/${item.name}`;
      entries++;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        problems.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      const full = join(gameDir, path);
      const st = lstatSync(full);
      if (st.isDirectory()) walk(path);
      else if (st.isFile()) {
        bytes += st.size;
        if (path === 'index.html') indexBytes = st.size;
      } else {
        problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  if (!existsSync(gameDir)) problems.push('dossier: game/ is missing or not a directory');
  else walk('');
  if (entries > (caps.game_max_files ?? Infinity)) {
    problems.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files ?? 0)})`);
  }
  if (bytes > (caps.game_max_bytes ?? Infinity)) {
    problems.push(`dossier cap: game/'s files come to ${fmt(bytes)} bytes (max ${fmt(caps.game_max_bytes ?? 0)})`);
  }
  if (indexBytes === -1) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: plain files, 3 or 4 of them, each a PNG or JPEG under the cap.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
