// Lets the bot try maps from the command line, for as many seconds as you give it:
//   node bot/try.mjs [map id or path] [seconds] [rope]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const [name = 'pebbles', seconds = '15', gear] = process.argv.slice(2);
const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(root + file, 'utf8');
const map = JSON.parse(name.endsWith('.json') ? readFileSync(name, 'utf8') : read(`maps/${name}.json`));
delete map.climbs;

const world = vm.createContext({ console, structuredClone, URLSearchParams, performance });
const run = (file) => vm.runInContext(read(file), world, { filename: file });
run('bot/page.js');
run('bot/attempts.js');
const { GAME, BOT, storeFor, better, attempt } = world.ChalkBotAttempts;
const page = world.ChalkBotPage.install(read('index.html'), storeFor(map, gear === 'rope'));
[...GAME, ...BOT].forEach(run);
page.open();

const until = Date.now() + seconds * 1000;
let best = null;
let topped = 0;
let n = 0;
const why = {};
for (; Date.now() < until; n++) {
  const go = attempt(page, 0, n, () => Date.now() > until + 5000);
  if (go.ok) topped++;
  else why[go.why] = (why[go.why] || 0) + 1;
  if (better(go, best)) best = { ...go, n };
}
console.log((map.name || name.split('/').pop()).padEnd(24), `${topped}/${n} topped`, best.ok
  ? `best: go ${best.n}, ${best.time.toFixed(0)}s, effort ${best.effort.toFixed(0)}, ${best.slips} slips, looks ${best.real}% real`
  : `highest ${best.height.toFixed(2)} m`, `film ${best.climb ? 'yes' : 'NO'}`, JSON.stringify(why));
