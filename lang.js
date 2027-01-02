/* Chalk — the language of the game. It is written in English, and that is what it speaks at first: every text on screen goes
 * through T, which looks it up by its English words among those of the language you chose (es.js). What is not there stays in
 * English. To add a language: its own file like es.js, and a line in LANGUAGES.
 */
(function (global) {
  'use strict';
  const LANGUAGES = {
    en: {
      name: 'English',
      flag: '<path fill="#1e3a8a" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="M0 0l60 40M60 0L0 40"/><path stroke="#dc2626" stroke-width="3" d="M0 0l60 40M60 0L0 40"/>'
        + '<path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60"/><path stroke="#dc2626" stroke-width="7.5" d="M30 0v40M0 20h60"/>',
    },
    es: {
      name: 'Español',
      words: global.ChalkSpanish,
      flag: '<path fill="#c81e1e" d="M0 0h60v40H0z"/><path fill="#facc15" d="M0 10h60v20H0z"/>',
    },
  };
  const STORE = 'chalk.language';
  const { document } = global;

  let code = 'en';
  try {
    const kept = global.localStorage.getItem(STORE);
    if (LANGUAGES[kept]) code = kept;
  } catch (_) { /* not remembered: English */ }

  // Colours for the colour-blind: what is green turns blue (ChalkPhysics.bands and signals), and these texts say so
  const BLUE = {
    Green: 'Blue',
    'Start with both hands on the green holds': 'Start with both hands on the dark blue holds',
    'It has no start: light one green': 'It has no start: light one dark blue',
    '*green* recovers, *yellow* holds, *orange* tires, *red* slips soon. See how my arm changes.':
      '*blue* recovers, *yellow* holds, *orange* tires, *red* slips soon. See how my arm changes.',
    'This edge has its lip on the right. Lean left and the line goes green. Hang straight and it gets worse.':
      'This edge has its lip on the right. Lean left and the line goes blue. Hang straight and it gets worse.',
    'Colours show how hard a limb is working right now. Shaking shows how tired it is: the more it shakes, the closer it is to slipping. Rest: hips over your feet, legs straight, arms long. A green limb recovers. Dashed line: where your hips hang. Black bar: your feet.':
      'Colours show how hard a limb is working right now. Shaking shows how tired it is: the more it shakes, the closer it is to slipping. Rest: hips over your feet, legs straight, arms long. A blue limb recovers. Dashed line: where your hips hang. Black bar: your feet.',
    'It is the way you load the hold. <b>Move your hips until it is green.</b> A foot on a sloper has one too: stand right over it.':
      'It is the way you load the hold. <b>Move your hips until it is blue.</b> A foot on a sloper has one too: stand right over it.',
  };
  const BLIND_STORE = 'chalk.colourblind';
  let blind = false;
  try { blind = global.localStorage.getItem(BLIND_STORE) === 'on'; } catch (_) { /* not remembered: the usual ones */ }

  const find = (text) => {
    if (blind && Object.hasOwn(BLUE, text)) text = BLUE[text];
    const { words } = LANGUAGES[code];
    return words && Object.hasOwn(words, text) ? words[text] : text;
  };

  // T('words'), or T`words with ${values}`: in the list, each value is {}, or {0}, {1}... to put them in another order
  function T(text, ...values) {
    if (!Array.isArray(text)) return find(text);
    let next = 0;
    return find(text.join('{}')).replace(/\{(\d*)\}/g, (_, n) => values[n === '' ? next++ : n]);
  }

  // What is on the page for good, to put in the new language when you change it: a function for each
  const kept = [];
  function keep(show) {
    kept.push(show);
    show();
  }
  // An element that always says the same
  function label(element, text) {
    keep(() => { element.textContent = T(text); });
    return element;
  }

  // The words written in index.html
  const all = LANGUAGES.es.words || {}; // one list is enough to know what is a text of the game
  for (const element of document.querySelectorAll('body *')) {
    for (const node of element.childNodes) {
      const text = node.nodeType === 3 ? node.data.trim() : '';
      if (Object.hasOwn(all, text)) {
        const [before, after] = [/^\s*/, /\s*$/].map((edge) => node.data.match(edge)[0]);
        keep(() => { node.data = before + T(text) + after; });
      }
    }
    for (const name of ['title', 'aria-label', 'placeholder']) {
      const text = element.getAttribute(name);
      if (text && Object.hasOwn(all, text)) keep(() => element.setAttribute(name, T(text)));
    }
  }

  function set(to) {
    code = to;
    try { global.localStorage.setItem(STORE, code); } catch (_) { /* not remembered, but still applied */ }
    for (const show of kept) show();
  }

  // The flags to choose with: in the settings, and with the offer of the first lesson
  for (const place of document.querySelectorAll('.languages')) {
    for (const [id, { name, flag }] of Object.entries(LANGUAGES)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.lang = id;
      button.innerHTML = `<svg viewBox="0 0 60 40" aria-hidden="true">${flag}</svg><span>${name}</span>`;
      button.addEventListener('click', () => set(id));
      keep(() => button.setAttribute('aria-pressed', String(id === code)));
      place.append(button);
    }
  }
  keep(() => { document.documentElement.lang = code; });

  const blindToggle = document.getElementById('blindToggle');
  if (blindToggle) { // not in poses.html
    blindToggle.checked = blind;
    blindToggle.addEventListener('change', () => {
      blind = blindToggle.checked;
      try { global.localStorage.setItem(BLIND_STORE, blind ? 'on' : 'off'); } catch (_) { /* not remembered, but still applied */ }
      for (const show of kept) show();
    });
    keep(() => document.body.classList.toggle('colour-blind', blind));
  }

  global.ChalkLang = { T, set, keep, label, get code() { return code; }, get blind() { return blind; } };
})(typeof window === 'undefined' ? globalThis : window);
