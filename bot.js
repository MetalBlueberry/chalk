/* Chalk — the bot's screen (RULES.md M10): ask it to try a route, see every attempt, watch any of them and keep the
 * good ones. It climbs in the background (bot/worker.js), a few attempts at once.
 */
(function (global) {
  'use strict';

  const BATCH = 6;       // attempts each time you ask
  const PATIENCE = 240;  // seconds a batch may take, on a slow phone
  const OFF_THE_MAT = 0.5; // an attempt that got no higher (m) is not worth watching
  const version = new URL(document.currentScript.src).search;

  const { T } = global.ChalkLang;
  const $ = (id) => document.getElementById(id);
  const { ChalkLevel: L, ChalkMaps: M, ChalkClimbs: C, ChalkBotAttempts: A } = global;

  const tried = new Map(); // what it did on each route, until the game is closed: { attempts, next, best }
  let route = null;        // the one on screen: { key, map, finish, index, rope, did }
  let job = null;          // the search under way

  let wish = false;        // on rope, if the route allows it: as you climb yourself, until you choose here

  // How you climb: your setting, or in the editor's test mode what you test with
  const yourRope = () => (global.ChalkGame.testing ? global.ChalkGame.level.rope : M.rope);
  const over = (finish, list) => list.some((p) => L.beside(finish, p));

  const ropeOver = (map, finish) => L.canRope(map) && over(finish, map.anchors);

  // Rope needs bolts, and an anchor over the finish. Without them it takes the auto belay, and the other way round
  function routeOf(map, finish, index, wanted) {
    const rope = ropeOver(map, finish) && (wanted || !over(finish, map.belays));
    const key = `${L.mapHash(map)} ${index} ${rope}`;
    if (!tried.has(key)) tried.set(key, { attempts: [], next: 0, best: null });
    return { key, map, finish, index, rope, did: tried.get(key) };
  }

  const make = (tag, className, ...inside) => {
    const el = document.createElement(tag);
    el.className = className;
    el.append(...inside);
    return el;
  };
  function button(className, action, ...inside) {
    const b = make('button', className, ...inside);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  // ---------------------------------------------------------------------------
  // The list
  // ---------------------------------------------------------------------------
  const watchable = (a) => a.climb && (a.ok || a.height >= OFF_THE_MAT);
  const capital = (text) => text[0].toUpperCase() + text.slice(1);

  const slipsOf = (a) => (a.slips > 1 ? T`${a.slips} slips` : T(a.slips ? '1 slip' : 'no slips'));

  function rowOf(a, number) {
    const title = a.ok ? T`Effort ${Math.round(a.effort)} · ${a.time.toFixed(1)}s` : T`${a.height.toFixed(1)} m up`;
    const note = a.ok ? T`${slipsOf(a)} · looks ${a.real}% real` : capital(T(a.why));
    const name = button('map-name', () => watch(a), `▶ ${title}`, make('small', '', T`Attempt ${number} · ${note}`));
    const row = make('div', a.ok ? 'map-row topped' : 'map-row', name);
    if (a.ok) {
      const save = M.iconButton('save', 'Save to the recordings of this map', () => {
        M.stake(C.add(a.climb)); // if you are editing the map, a change to it ends this climb too
        mark();
      });
      const mark = () => {
        const kept = C.has(a.climb.id);
        save.disabled = kept;
        save.classList.toggle('kept', kept);
        save.title = T(kept ? 'Saved' : 'Save to the recordings of this map');
        save.setAttribute('aria-label', save.title);
      };
      mark();
      row.append(save);
    }
    a.row = row;
    return row;
  }

  // Rows are only added, never made again, so nothing moves away from under a finger more than it has to
  function list(a) {
    const number = route.did.attempts.indexOf(a) + 1;
    if (watchable(a)) $(a.ok ? 'botTopped' : 'botFailed').append(rowOf(a, number));
  }

  // How it is going to climb, and the other way if the route has both
  function showGear() {
    const { map, finish, index, rope } = route;
    const can = { rope: ropeOver(map, finish), belay: over(finish, map.belays) };
    const boulder = L.isBoulder(map, finish);
    $('botGear').replaceChildren(...(boulder ? [] : ['rope', 'belay']).map((kind) => {
      const on = rope === (kind === 'rope');
      const b = button(on ? 'on' : '', () => {
        wish = kind === 'rope';
        show(map, finish, index);
      }, M.styleIcons([kind]), T(kind === 'rope' ? 'On rope' : 'On auto belay'));
      b.firstElementChild.setAttribute('aria-hidden', 'true');
      b.setAttribute('aria-pressed', on);
      b.disabled = !can[kind];
      return b;
    }));
    const why = boulder ? 'A boulder: it climbs without rope or belay.'
      : !can.rope ? over(finish, map.anchors) ? 'No rope here: there are no bolts to clip.' : 'No rope here: there is no anchor over this finish.'
        : !can.belay ? 'Only on rope: there is no auto belay over this finish.' : '';
    $('botGearWhy').textContent = T(why);
    $('botGearWhy').classList.toggle('hidden', !why);
  }

  function refresh() {
    const { attempts, best } = route.did;
    const tops = attempts.filter((a) => a.ok).length;
    const flat = attempts.filter((a) => !watchable(a)).length;
    const running = job?.key === route.key;
    $('botToppedTitle').classList.toggle('hidden', !tops);
    $('botFailedTitle').classList.toggle('hidden', attempts.length - tops - flat === 0);
    for (const a of attempts) a.row?.classList.toggle('best', a === best && a.ok);
    $('botFlat').textContent = flat > 1 ? T`${flat} attempts never got off the mat.` : flat ? T('1 attempt never got off the mat.') : '';
    $('botFlat').classList.toggle('hidden', !flat);

    const { map, finish } = route;
    const missing = L.isBoulder(map, finish) ? L.boulderNeeds(map, finish)
      : !route.rope && !over(finish, map.belays) ? T('put bolts to clip on the way up.') : '';
    $('botGoBtn').disabled = Boolean(missing);

    let text = T('It plays the real game out of sight. Then you can watch every attempt.');
    if (missing) text = T`This route cannot be climbed yet: ${missing}`;
    else if (running) text = T`Climbing… ${job.tries} of ${BATCH} attempts done`;
    else if (tops) text = T`Topped ${tops} of ${attempts.length}. Tap one to watch it.`;
    else if (attempts.length) {
      const far = best.height >= OFF_THE_MAT ? T`: ${best.height.toFixed(1)} m up, of ${route.finish.y.toFixed(1)} m` : '';
      text = T`Not one of ${attempts.length} made it${far}. That does not mean it is impossible: try it yourself.`;
    } else if (route.did.broken) text = T('The bot could not finish one attempt here. Try again, or on a faster device.');
    $('botStatus').textContent = text;
    $('botGoBtn').textContent = running ? T('Stop') : attempts.length ? T`Try ${BATCH} more` : T('Let it try');
    $('botGoBtn').classList.toggle('on', !running);
    $('botProgress').classList.toggle('hidden', !running);
    if (running) $('botProgress').firstElementChild.style.width = `${Math.max(4, job.tries / BATCH * 100)}%`;
  }

  function show(map, finish, index) {
    route = routeOf(map, finish, index, wish);
    if (job && job.key !== route.key) stop();
    const ends = L.ends(map);
    $('botRoute').textContent = C.routeName(map, finish);
    // Which route, if the map has more than one
    $('botRoutes').replaceChildren(...(ends.length < 2 ? [] : ends.map((end, i) => {
      const b = button(i === index ? 'on' : '', () => show(map, end, i), C.routeName(map, end));
      b.setAttribute('aria-pressed', i === index);
      return b;
    })));
    showGear();
    $('botTopped').replaceChildren();
    $('botFailed').replaceChildren();
    route.did.attempts.forEach(list);
    refresh();
    $('botOverlay').classList.remove('hidden');
  }

  // The map you stand on, or the one in the editor's test mode
  function open() {
    const map = M.mapAt(global.ChalkGame.x);
    const ends = L.ends(map);
    if (!ends.length) {
      global.alert(T('Give the map a finish first, so the bot knows where to go.'));
      return;
    }
    const near = ends.reduce((a, b) => (Math.abs(b.x - global.ChalkGame.x) < Math.abs(a.x - global.ChalkGame.x) ? b : a));
    wish = yourRope();
    show(map, near, ends.indexOf(near));
  }

  // It goes on climbing while you watch, and you come back to the list
  function watch(a) {
    const [climb] = C.clean([a.climb]);
    if (!climb) return;
    $('botOverlay').classList.add('hidden');
    C.watch(climb, { back: 'Back to the bot', then: () => $('botOverlay').classList.remove('hidden') });
  }

  // ---------------------------------------------------------------------------
  // The search
  // ---------------------------------------------------------------------------
  function stop() {
    if (!job) return;
    job.workers.forEach((w) => w.terminate());
    if (!job.did.attempts.length) job.did.broken = true;
    job = null;
    refresh();
  }

  function start() {
    stop();
    const { map, index, rope, key, did } = route;
    const { climbs, ...plain } = map; // it has to find its own way
    const many = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    const mine = { key, did, workers: [], running: many, tries: 0 };
    job = mine;
    const first = did.next; // more attempts are other attempts
    did.next += BATCH;
    const over = () => { if (job === mine && !--mine.running) stop(); };
    for (let i = 0; i < many; i++) {
      const worker = new Worker(new URL(`bot/worker.js${version}`, document.baseURI));
      mine.workers.push(worker);
      worker.onerror = over;
      worker.onmessage = ({ data }) => {
        if (job !== mine) return;
        if (data.over) return over();
        did.attempts.push(data);
        if (A.better(data, did.best)) did.best = data;
        mine.tries++;
        if (route.key === key) list(data);
        if (mine.tries >= BATCH) stop();
        else refresh();
      };
      worker.postMessage({ map: plain, index, rope, first: first + i, every: many, end: did.next, until: Date.now() + PATIENCE * 1000 });
    }
    refresh();
  }

  $('botGoBtn').addEventListener('click', () => (job ? stop() : start()));
  $('botCloseBtn').addEventListener('click', () => {
    stop();
    $('botOverlay').classList.add('hidden');
  });

  // The way in from "Show me how", under each route
  function askButton(map, finish, index) {
    const { attempts } = routeOf(map, finish, index, yourRope()).did;
    return button('bot-ask', () => {
      $('howOverlay').classList.add('hidden');
      wish = yourRope();
      show(map, finish, index);
    }, M.icon('bot'), attempts.length ? T`Bot attempts (${attempts.length})` : T('Ask the bot'));
  }

  global.ChalkBot = { open, askButton };
})(window);
