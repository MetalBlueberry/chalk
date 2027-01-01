/* Chalk — the menu of the light board: its routes, the ones you saved, and sharing them (RULES.md LB4, LB9, LB10). Picking one
 * lights it and sets the tilt. It opens from the board, standing on the mat, and the climb is paused meanwhile.
 */
(function (global) {
  'use strict';
  const { T } = global.ChalkLang;
  const Board = global.ChalkLightBoard;
  const M = global.ChalkMaps;
  const $ = (id) => document.getElementById(id);
  const overlay = $('boardOverlay');
  const YOURS = 'Yours';
  const BATCH = 60; // rows added each time you get near the end of the list, so that it opens at once
  const LEVELS = ['Easy', 'Medium', 'Hard'];

  let only = null;  // YOURS or one of LEVELS
  let found = [];   // the rows of the list, as [route, whether it is yours]...
  let shown = BATCH; // ...and how many of them are there already
  let holds = [];   // of the board, in the coordinates of its map

  const plain = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const wordsOf = (r) => plain(`${r.name} ${r.level ? `${r.level} ${T(r.level)}` : ''} ${Board.decode(r.code).tilt}°`);
  // Every word has to be there. A tilt has to be just that: 5° is not 45°
  function sifted(list) {
    const words = plain($('boardSearch').value).split(/\s+/).filter(Boolean);
    if (!words.length) return list;
    return list.filter((r) => {
      r.words ||= wordsOf(r);
      const whole = r.words.split(/\s+/);
      return words.every((w) => (/^\d+°$/.test(w) ? whole.includes(w) : r.words.includes(w)));
    });
  }

  // A small picture of the route: its lights where they are on the board
  function picture(lit) {
    const canvas = document.createElement('canvas');
    const [w, h, sharp] = [46, 50, Math.min(3, global.devicePixelRatio || 1)];
    Object.assign(canvas, { className: 'board-picture', width: w * sharp, height: h * sharp });
    const c = canvas.getContext('2d');
    c.scale(sharp, sharp);
    c.fillStyle = '#2b3444';
    c.fillRect(0, 0, w, h);
    for (const [i, role] of Object.entries(lit)) {
      c.fillStyle = Board.LIGHTS[role];
      c.beginPath();
      c.arc(w / 2 + holds[i].x * 8.8, h - 1 - holds[i].y * 9, role === 'foot' ? 1.1 : role === 'hand' ? 1.9 : 2.6, 0, Math.PI * 2);
      c.fill();
    }
    return canvas;
  }

  const namedNow = (code) => (code === Board.code && Board.name !== 'Your own lights' ? Board.name : '');

  function pick(route) {
    Board.put(route, route.code);
    global.ChalkGame.relight();
    close();
  }

  function row(route, own) {
    const setup = Board.decode(route.code);
    const el = document.createElement('div');
    el.className = `map-row${own ? '' : ' builtin'}`;
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'map-name';
    name.addEventListener('click', () => pick(route));
    const tag = document.createElement('small');
    const done = global.ChalkClimbs.climbed({ holds: Board.dress(holds.map((h) => ({ ...h })), setup), belays: [], bolts: [], anchors: [] });
    if (done) tag.append(Object.assign(document.createElement('b'), { className: 'done', textContent: T('✓ climbed') }), ' · ');
    tag.append(`${own ? '' : `${T(route.level)} · `}${setup.tilt}°`);
    name.append(Object.assign(document.createElement('span'), { textContent: route.unsaved ? T(route.name) : route.name }), tag);
    el.append(picture(setup.lit), name, M.iconButton('share', 'Share a link', () => M.shareLights(route.unsaved ? '' : route.name, route.code)));
    if (own) {
      el.append(M.iconButton(route.unsaved ? 'save' : 'remove', route.unsaved ? 'Save' : 'Delete', () => {
        if (route.unsaved) return save(route.code);
        if (!global.confirm(T`Delete "${route.name}"?`)) return;
        Board.forget(route.code);
        render();
      }));
    }
    return el;
  }

  function save(code) {
    const title = (global.prompt(T('Name of the route'), namedNow(code) || T`Route ${Board.mine.length + 1}`) || '').trim().slice(0, 40);
    if (!title) return;
    if (!Board.saveRoute(title, code)) global.alert(T('The route could not be saved in this browser: there may be no room left. Share it to keep its link.'));
    render();
  }

  function render() {
    const { code, mine } = Board;
    const none = code.length < 2;
    $('boardNow').textContent = none ? T('No lights on. Pick a route, or close this and tap the holds.')
      : T`On the board: ${T(Board.name)}, at ${Board.tilt}°.`;
    for (const id of ['boardSaveBtn', 'boardShareBtn']) $(id).disabled = none;
    const routes = Board.routes();
    if (only === YOURS && !mine.length) only = null;
    $('boardKinds').replaceChildren(...[...(mine.length ? [YOURS] : []), ...LEVELS].map((kind) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: T(kind) });
      b.classList.toggle('on', kind === only);
      b.setAttribute('aria-pressed', kind === only);
      b.addEventListener('click', () => { only = only === kind ? null : kind; shown = BATCH; render(); });
      return b;
    }));
    found = [
      ...(only && only !== YOURS ? [] : sifted([...mine].reverse()).map((r) => [r, true])),
      ...(only === YOURS ? [] : sifted(routes.filter((r) => !only || r.level === only)).map((r) => [r, false])),
    ];
    $('boardList').replaceChildren(...found.slice(0, shown).map(([r, own]) => row(r, own)));
    atEnd();
  }

  // The line under the list: seeing it come brings more rows
  const more = new IntersectionObserver(([end]) => {
    if (!end.isIntersecting || shown >= found.length) return;
    $('boardList').append(...found.slice(shown, shown + BATCH).map(([r, own]) => row(r, own)));
    shown += BATCH;
    atEnd();
  }, { root: overlay, rootMargin: '600px' });
  function atEnd() {
    $('boardMore').textContent = found.length ? '…' : T('No route like that.');
    $('boardMore').classList.toggle('hidden', found.length > 0 && shown >= found.length);
    more.unobserve($('boardMore'));
    more.observe($('boardMore')); // looks again, in case it is still in view
  }

  function open() {
    holds = M.mapAt(global.ChalkGame.x).holds;
    $('boardSearch').value = '';
    shown = BATCH;
    render();
    overlay.classList.remove('hidden');
  }
  const close = () => overlay.classList.add('hidden');

  $('boardCloseBtn').addEventListener('click', close);
  $('boardSearch').addEventListener('input', () => { shown = BATCH; render(); });
  $('boardSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }); // puts the phone keyboard away
  $('boardSaveBtn').addEventListener('click', () => save(Board.code));
  $('boardShareBtn').addEventListener('click', () => M.shareLights(namedNow(Board.code), Board.code));

  global.ChalkLightMenu = { open };
})(window);
