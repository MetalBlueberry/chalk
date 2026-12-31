/* Chalk — a page that is not there. The bot plays the real game in a worker, or in Node, where there is no document,
 * no canvas and no clock: this stands in for them. Load it before the game's own scripts.
 */
(function (global) {
  'use strict';

  const SIZE = { width: 390, height: 800 };
  const STEP = 1 / 60; // seconds per frame

  // html: the game's index.html, for what is hidden at the start. store: what localStorage begins with
  function install(html, store = {}) {
    const set = (name, value) => Object.defineProperty(global, name, { value, writable: true, configurable: true });
    const listeners = {}; // of the window
    const listen = (map) => (type, f) => (map[type] ||= []).push(f);
    let nextFrame = null;

    const pen = new Proxy({}, {
      get: (own, name) => (name in own ? own[name]
        : name === 'measureText' ? () => ({ width: 40 })
          : String(name).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}),
      set: (own, name, value) => { own[name] = value; return true; },
    });

    function element(id) {
      const classes = new Set();
      const own = {};
      const el = {
        id, dataset: {}, textContent: '', value: '', offsetHeight: 40, children: [], style: { setProperty() {} },
        classList: {
          add: (...c) => c.forEach((x) => classes.add(x)),
          remove: (...c) => c.forEach((x) => classes.delete(x)),
          contains: (c) => classes.has(c),
          toggle(c, on = !classes.has(c)) {
            classes[on ? 'add' : 'delete'](c);
            return on;
          },
        },
        addEventListener: listen(own),
        removeEventListener() {},
        fire: (type, e = {}) => (own[type] || []).forEach((f) => f({ type, preventDefault() {}, stopPropagation() {}, target: el, ...e })),
        getBoundingClientRect: () => ({ left: 0, top: 0, right: SIZE.width, bottom: SIZE.height, ...SIZE }),
        getContext: () => pen,
        querySelector: () => element(''),
        querySelectorAll: () => [],
        closest: () => null,
        getAttribute: () => null,
      };
      for (const name of ['append', 'prepend', 'insertBefore', 'replaceChildren', 'remove', 'setAttribute', 'removeAttribute',
        'focus', 'blur', 'click', 'setPointerCapture']) el[name] = () => {};
      return el;
    }

    const elements = {};
    function get(id) {
      if (!elements[id]) {
        elements[id] = element(id);
        const [, classes] = html.match(new RegExp(`<[^>]*id="${id}"[^>]*>`))?.[0].match(/class="([^"]*)"/) || [];
        if (classes) elements[id].classList.add(...classes.split(/\s+/).filter(Boolean));
      }
      return elements[id];
    }

    set('window', global);
    set('ChalkHeadless', true); // game.js draws nothing
    set('document', {
      getElementById: get, createElement: () => element(''), querySelector: () => element(''), querySelectorAll: () => [],
      body: element('body'), documentElement: element('html'), addEventListener() {}, hidden: false, visibilityState: 'visible',
    });
    set('localStorage', {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    });
    set('addEventListener', listen(listeners));
    set('removeEventListener', () => {});
    set('requestAnimationFrame', (f) => { nextFrame = f; });
    set('setTimeout', () => 0); // the clock only moves with tick
    set('clearTimeout', () => {});
    set('setInterval', () => 0);
    set('fetch', () => Promise.reject(new Error('offline')));
    set('matchMedia', () => ({ matches: false, addEventListener() {} }));
    set('MutationObserver', class { observe() {} });
    set('Image', class {});
    set('alert', () => {});
    set('confirm', () => true);
    set('history', { replaceState() {} });
    set('innerWidth', SIZE.width);
    set('innerHeight', SIZE.height);
    set('devicePixelRatio', 1);
    if (!global.navigator) set('navigator', {});
    if (!global.location) set('location', { search: '', hash: '', origin: '', pathname: '' });

    let now = 1000;
    const finger = (f, type, x, y) => f({ type, pointerId: 1, isPrimary: true, clientX: x, clientY: y, target: get('gameCanvas') });
    const everywhere = (type) => (x, y) => (listeners[type] || []).forEach((f) => finger(f, type, x, y));
    return {
      STEP,
      get,
      tick() {
        now += STEP * 1000;
        const f = nextFrame;
        nextFrame = null;
        f(now);
      },
      down: (x, y) => finger((e) => get('gameCanvas').fire('pointerdown', e), 'pointerdown', x, y),
      move: everywhere('pointermove'),
      up: everywhere('pointerup'),
      shows: (id) => !get(id).classList.contains('hidden'),
      saved: () => JSON.parse(store['chalk.climbs'] || '[]'),
      open() { // once the game is loaded
        global.ChalkStrain.advise = () => ({}); // tips nobody reads
        global.ChalkClimbs.start();
        this.tick();
      },
      forget() { // the prompt and the recordings of the attempt before
        get('saveNoBtn').fire('click');
        const { ChalkClimbs, ChalkMaps, ChalkGame } = global;
        ChalkClimbs.forget(ChalkClimbs.yours(ChalkMaps.mapAt(ChalkGame.x)));
      },
      get state() { return global.ChalkGame.practice.state; },
      get view() { return global.ChalkGame.practice.view; },
    };
  }

  global.ChalkBotPage = { install };
})(typeof window === 'undefined' ? globalThis : window);
