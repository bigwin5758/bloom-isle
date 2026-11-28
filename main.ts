// Bloom Isle's hand-in program (Node 22, standard library only). The game is game/: plain static
// files a desktop browser loads offline (index.html, its ES modules, no library, no network).
// Copy game/ and screenshots/ beside this file into the output directory, then write
// dossier.json with the kit's vendored make.fun library, which is the summary the judge reads.
//
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(output, { recursive: true });
cpSync(join(root, 'game'), join(output, 'game'), { recursive: true });
mkdirSync(join(output, 'screenshots'), { recursive: true });
cpSync(join(root, 'screenshots'), join(output, 'screenshots'), { recursive: true });

// The limits the scorer's gate.json holds us to; buildDossier takes them as its options.
const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

writeFileSync(join(output, 'dossier.json'), dossier);

const written = ['game/', 'screenshots/', 'dossier.json'].filter((name) => existsSync(join(output, name)));
console.log(`Bloom Isle packed into ${output}: ${written.join(', ')} (${dossier.length} bytes of dossier)`);
