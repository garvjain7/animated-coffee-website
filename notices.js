const mobile = matchMedia('(max-width: 760px)');
let island, timer = 0, queue = [];

export function notify(title, detail = '', kind = 'info') {
  if (!mobile.matches) return;
  dispatchEvent(new CustomEvent('slosh-notice', { detail: { title, detail, kind } }));
}

export function initNotices() {
  if (island) return;
  island = document.createElement('aside');
  island.className = 'notice-island';
  island.hidden = true;
  island.innerHTML = '<span class="notice-mark" aria-hidden="true">✦</span><div class="notice-copy" role="status" aria-live="polite"><b></b><small></small></div><button type="button" aria-label="Dismiss notification">✕</button>';
  document.body.append(island);
  const host = () => document.querySelector('#tracker[open]') || document.querySelector('#drawer[open]') || document.body;
  function next() {
    clearTimeout(timer);
    const item = queue.shift();
    if (!item || !mobile.matches) {
      island.hidden = true; document.body.classList.remove('notice-active'); return;
    }
    host().append(island);
    island.dataset.kind = item.kind;
    island.querySelector('b').textContent = item.title;
    island.querySelector('small').textContent = item.detail;
    island.hidden = false;
    document.body.classList.add('notice-active');
    timer = setTimeout(next, item.kind === 'error' ? 6000 : 3800);
  }
  addEventListener('slosh-notice', e => {
    if (!island.hidden) host().append(island);
    queue = queue.filter(n => n.title !== e.detail.title);
    queue.push(e.detail);
    queue = queue.slice(-4);
    if (island.hidden) next();
  });
  island.querySelector('button').addEventListener('click', next);
  document.addEventListener('close', () => {
    if (!island.hidden) host().append(island);
  }, true);
  mobile.addEventListener('change', () => {
    if (!mobile.matches) { queue = []; next(); document.body.append(island); }
  });
}
