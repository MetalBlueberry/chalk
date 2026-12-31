/* Chalk — the bot off the screen: plays the real game in a worker, on a wall with just the map it was given.
 * In:  { map, index, rope, first, every, end, until }   the finish, the numbers of its attempts (first, first + every...
 *      below end), and when to give up (ms)
 * Out: { n, ok, time, effort, slips, height, why, climb } for each attempt, and { over: true }
 */
'use strict';

const realFetch = self.fetch.bind(self); // page.js replaces it
const version = self.location.search;

self.onmessage = async ({ data }) => {
  self.onmessage = null;
  const { map, index, rope, first, every, end, until } = data;
  const html = await (await realFetch(`../index.html${version}`)).text();
  importScripts(`page.js${version}`, `attempts.js${version}`);
  const { GAME, BOT, storeFor, attempt } = self.ChalkBotAttempts;
  const page = self.ChalkBotPage.install(html, storeFor(map, rope));
  importScripts(...[...GAME, ...BOT].map((file) => `../${file}${version}`));
  page.open();
  for (let n = first; n < end && Date.now() < until; n += every) {
    self.postMessage({ n, ...attempt(page, index, n, () => Date.now() > until) });
  }
  self.postMessage({ over: true });
};
