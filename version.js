// Which version of the game this is, shown in the ? screen, and the button that offers a newer one

// Run from your own computer, the page is not stamped: read the commit from the repository itself
(async () => {
  const label = document.getElementById('appVersion');
  if (label.textContent !== 'local') return;
  try {
    const read = async (path) => {
      const res = await fetch(path, { cache: 'no-cache' });
      if (!res.ok) throw new Error();
      return (await res.text()).trim();
    };
    const head = await read('.git/HEAD');
    const hash = head.startsWith('ref: ') ? await read(`.git/${head.slice(5)}`) : head;
    label.textContent = `local · ${hash.slice(0, 7)}`;
  } catch (_) { /* no repository to ask */ }
})();

// GitHub Pages lets a browser keep the page for a while, and a phone can keep a tab for days.
// So the published game asks which version is current, when it opens and when you come back to it.
(() => {
  const running = document.getElementById('appVersion').textContent.split(' ')[0];
  if (running === 'local') return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'update-btn';
  ChalkLang.label(button, 'New version · tap to update');
  let latest = '';
  // A new address, so no cached copy can answer. A shared map in it is kept.
  button.addEventListener('click', () => location.replace(`${location.pathname}?v=${latest}${location.hash}`));
  async function check() {
    if (document.hidden) return;
    try {
      const res = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      latest = (await res.text()).trim();
      if (latest && latest !== running) document.getElementById('phoneFrame').append(button);
    } catch (_) { /* offline */ }
  }
  document.addEventListener('visibilitychange', check);
  check();
})();
