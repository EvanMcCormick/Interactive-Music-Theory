/**
 * Turns a folder of saved takes into `real-takes.fixture.ts` (Mode Workout W6).
 *
 * **Save takes**, on a run under review, downloads a `take-*.json`: each response's audio, what Basic Pitch reported,
 * the marks listening gave and the marks as the player says they played - the truth. The audio is the player's and
 * stays out of the repository. What Basic Pitch reported is enough to judge a take again, so this keeps everything but
 * the audio, and `real-takes.spec.ts` judges every take against its truth with no audio, model or GPU.
 *
 *     cd client
 *     node tools/workout-takes-fixture.cjs <folder of take-*.json> [--note "what was played, on what, through what"]
 *
 * Every take in the folder goes in, in file-name order, and the fixture is written whole: it is derived data, made
 * again from the folder, never edited by hand.
 */

const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'src', 'app', 'services', 'workout-listen', 'real-takes.fixture.ts');
const FORMAT = 'mode-workout-take';
const VERSION = 1;

function main() {
  const args = process.argv.slice(2);
  const noteAt = args.indexOf('--note');
  const note = noteAt >= 0 ? args[noteAt + 1] : null;
  const folder = args.find((arg, index) => index !== noteAt && index !== noteAt + 1);
  if (!folder) {
    console.error('Usage: node tools/workout-takes-fixture.cjs <folder of take-*.json> [--note "..."]');
    process.exit(1);
  }
  const files = fs
    .readdirSync(folder)
    .filter(file => /^take-.*\.json$/.test(file))
    .sort();
  if (files.length === 0) {
    console.error(`No take-*.json in ${folder}.`);
    process.exit(1);
  }

  const takes = files.map(file => {
    const take = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    if (take.format !== FORMAT || take.version !== VERSION) throw new Error(`${file} is not a version ${VERSION} take.`);
    return { file, take: { ...take, bars: take.bars.map(({ audio, ...bar }) => bar) } };
  });

  const lines = takes.map(({ file, take }) => {
    const { inputs, exercise } = take.run;
    const notes = take.bars.reduce((sum, bar) => sum + bar.truth.length, 0);
    const corrected = take.bars.reduce((sum, bar) => sum + bar.truth.filter((mark, index) => mark !== bar.heard[index]).length, 0);
    return `- ${file}: ${inputs.modeId} on ${inputs.instrument}, exercise ${exercise} at ${inputs.tempo} BPM, ${take.bars.length} responses, ${notes} notes, ${corrected} corrected; ${take.device ?? 'an unnamed mic'}.`;
  });

  const header = [
    '/**',
    ' * Real takes of the Mode Workout, frozen (W6): what Basic Pitch reported for each response, the marks listening gave,',
    " * and the marks as the player says they played - the truth. Written by `tools/workout-takes-fixture.cjs` from a folder",
    " * of saved takes; the audio is the player's and is not in the repository. Do not edit: write it again from the folder.",
    ' *',
    ...(note ? [...wrapped(note, ' * '), ' *'] : []),
    ...lines.flatMap(line => wrapped(line, ' * ', '   ')),
    ' */'
  ];
  const body = `export const REAL_TAKES: RealTake[] = ${formatted(takes, 0)};\n`;
  const source = [
    ...header,
    "import { WorkoutTake } from '../workout-runs/workout-take';",
    '',
    '/** A take, and the file it was saved as. */',
    'export interface RealTake {',
    '  file: string;',
    '  take: WorkoutTake;',
    '}',
    '',
    body
  ].join('\n');
  fs.writeFileSync(FIXTURE, source);
  console.log(`Wrote ${takes.length} ${takes.length === 1 ? 'take' : 'takes'} to ${path.relative(process.cwd(), FIXTURE)}.`);
}

/** `text` as comment lines of at most 120 characters, each begun with `lead`, and after the first with `hang` too. */
function wrapped(text, lead, hang = '') {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const prefix = lines.length === 0 ? lead : lead + hang;
    if (line && prefix.length + line.length + 1 + word.length > 120) {
      lines.push(prefix + line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push((lines.length === 0 ? lead : lead + hang) + line);
  return lines;
}

/** JSON, but an array of numbers or strings on one line: a note Basic Pitch reported reads as a row. */
function formatted(value, depth) {
  const pad = '  '.repeat(depth + 1);
  const close = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every(item => item === null || typeof item !== 'object')) return `[${value.map(item => JSON.stringify(item)).join(', ')}]`;
    return `[\n${value.map(item => pad + formatted(item, depth + 1)).join(',\n')}\n${close}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (entries.length === 0) return '{}';
    return `{\n${entries.map(([key, item]) => `${pad}${/^[A-Za-z_]\w*$/.test(key) ? key : JSON.stringify(key)}: ${formatted(item, depth + 1)}`).join(',\n')}\n${close}}`;
  }
  return JSON.stringify(value);
}

main();
