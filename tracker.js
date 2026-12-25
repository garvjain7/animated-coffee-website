import { notify } from './notices.js';
const KEY = 'slosh-virtual-tracks-v1';
const SPEED = 5;
const DURATION = 600;
// Demo credential. Replace with the café's guest-network password for a real deployment.
const WIFI_PASSWORD = 'SLOSH-Guest-2026';
const STAGES = [
  { title: 'Ticket received', short: 'Ticket' },
  { title: 'Grinding beans', short: 'Grind' },
  { title: 'Pulling the shot', short: 'Extract' },
  { title: 'Finishing your cup', short: 'Finish' },
  { title: 'Ready at the counter', short: 'Ready' }
];

// Stable per-order variation also survives refreshes and older saved previews.
function makeTimings(number, items) {
  let seed = [...number].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const quantity = items.reduce((n, i) => n + i.qty, 0);
  // The helper finishes at a variable time. DURATION is only the upper bound.
  const total = Math.min(DURATION, Math.round(45 + random() * 450 + Math.min(105, (quantity - 1) * 18)));
  const weights = [0.35 + random() * 0.45, 0.7 + random(), 0.8 + random() * 1.2, 0.7 + random()];
  const sum = weights.reduce((a, b) => a + b, 0);
  const times = weights.map(w => Math.floor(total * w / sum));
  times[3] += total - times.reduce((a, b) => a + b, 0);
  return times;
}

export function initTracker() {
  const $ = s => document.querySelector(s);
  const dialog = $('#tracker'), studio = $('.barista-studio'), picker = $('#trackOrder');
  const progress = $('.track-progress');
  const wifiToggle = $('#wifiToggle'), wifiPanel = $('#wifiPanel');
  const wifiEye = $('#wifiEye'), wifiPassword = $('#wifiPassword'), wifiFeedback = $('#wifiFeedback');
  let revealed = false;
  function revealWifi(show) {
    revealed = show;
    wifiPassword.textContent = show ? WIFI_PASSWORD : '••••••••••••';
    wifiPassword.setAttribute('aria-label', show ? 'Wi-Fi password: ' + WIFI_PASSWORD : 'Password hidden');
    wifiEye.setAttribute('aria-pressed', String(show));
    wifiEye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    wifiEye.title = show ? 'Hide password' : 'Show password';
  }
  function openWifi(open) {
    $('.wifi-ticket').classList.toggle('is-open', open);
    wifiToggle.setAttribute('aria-expanded', String(open));
    wifiPanel.inert = !open;
    if (!open) { revealWifi(false); wifiFeedback.textContent = 'Demo credentials'; }
  }
  wifiToggle.addEventListener('click', () => openWifi(wifiToggle.getAttribute('aria-expanded') !== 'true'));
  wifiEye.addEventListener('click', () => revealWifi(!revealed));
  $('#wifiCopy').addEventListener('click', async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(WIFI_PASSWORD);
      wifiFeedback.textContent = 'Password copied ✓';
      notify('Wi-Fi copied', 'Guest password is on your clipboard.', 'success');
    } catch {
      revealWifi(true);
      wifiFeedback.textContent = 'Copy unavailable. Select the password to copy it.';
      notify('Copy unavailable', 'Select the visible password to copy.', 'error');
    }
  });
  let orders = [], selected = '', interval = 0, liveInterval = 0, currentStage = -1, liveNumber = '';
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(saved)) orders = saved.filter(o => o && typeof o.number === 'string'
        && Number.isFinite(o.started) && Array.isArray(o.items)
        && o.items.every(i => i && typeof i.name === 'string' && Number.isInteger(i.qty) && i.qty > 0))
        .slice(0, 20).map(o => ({ ...o, timings: validTimings(o.timings) ? o.timings : makeTimings(o.number, o.items) }));
    } catch { /* Tracking still works for this tab. */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(orders)); } catch { /* Keep the in-memory preview. */ }
  }
  function validTimings(t) {
    return Array.isArray(t) && t.length === 4 && t.every(n => Number.isInteger(n) && n > 0)
      && t.reduce((a, b) => a + b, 0) <= DURATION;
  }
  const duration = o => o.timings.reduce((a, b) => a + b, 0);
  const elapsed = o => Math.max(0, Math.min(duration(o), Math.floor((Date.now() - o.started) / 1000 * SPEED)));
  function stageFor(seconds, order) {
    let end = 0;
    const i = order.timings.findIndex(t => seconds < (end += t));
    return i < 0 ? 4 : i;
  }
  const live = $('#coffeeLive'), liveToggle = $('#liveToggle');
  function expandLive(open) {
    live.classList.toggle('is-expanded', open);
    liveToggle.setAttribute('aria-expanded', String(open));
    $('#liveDetails').hidden = !open;
  }
  function updateLive() {
    const pending = orders.filter(o => !o.dismissed);
    const ready = pending.filter(o => elapsed(o) >= duration(o)).sort((a, b) => a.started - b.started);
    const order = ready[0] || pending[0];
    live.hidden = !order;
    if (!order) { liveNumber = ''; expandLive(false); }
    else {
      const seconds = elapsed(order), remaining = duration(order) - seconds;
      const stage = stageFor(seconds, order), changedOrder = liveNumber !== order.number;
      const becameReady = !changedOrder && remaining === 0 && !live.classList.contains('is-ready');
      liveNumber = order.number;
      live.classList.toggle('is-ready', remaining === 0);
      if (changedOrder) expandLive(false);
      if (becameReady) {
        expandLive(true);
        notify('Coffee ready', order.number + ' · collect at the counter', 'success');
      }
      $('#liveNumber').textContent = order.number + (pending.length > 1 ? ' · ' + pending.length + ' updates' : '');
      const title = STAGES[stage].title;
      if ($('#liveStage').textContent !== title) $('#liveStage').textContent = title;
      const limitLeft = Math.max(0, DURATION - seconds);
      $('#liveTime').textContent = remaining === 0 ? 'Ready' : String(Math.floor(limitLeft / 60)).padStart(2, '0') + ':' + String(limitLeft % 60).padStart(2, '0');
      $('#liveProgress').style.width = Math.round(seconds / duration(order) * 100) + '%';
      $('#liveDismiss').hidden = remaining > 0;
    }
    if (pending.some(o => elapsed(o) < duration(o))) {
      if (!liveInterval) liveInterval = setInterval(updateLive, 1000);
    } else { clearInterval(liveInterval); liveInterval = 0; }
  }
  liveToggle.addEventListener('click', () => expandLive(liveToggle.getAttribute('aria-expanded') !== 'true'));
  $('#liveOpen').addEventListener('click', () => { expandLive(false); open(liveNumber); });
  $('#liveDismiss').addEventListener('click', () => {
    const order = orders.find(o => o.number === liveNumber);
    if (order && elapsed(order) >= duration(order)) { order.dismissed = true; save(); expandLive(false); updateLive(); }
  });
  function drawClock() {
    const order = orders.find(o => o.number === selected);
    if (!order) return;
    const seconds = elapsed(order), remaining = duration(order) - seconds;
    if (!remaining && interval) { clearInterval(interval); interval = 0; }
    const stage = stageFor(seconds, order), pct = Math.round(seconds / duration(order) * 100);
    const limitLeft = Math.max(0, DURATION - seconds);
    $('#trackTimer').textContent = remaining === 0 ? 'Ready' : String(Math.floor(limitLeft / 60)).padStart(2, '0') + ':' + String(limitLeft % 60).padStart(2, '0');
    $('#trackProgress').style.width = pct + '%';
    progress.setAttribute('aria-valuenow', String(pct));
    if (stage !== currentStage) {
      const previousStage = currentStage;
      currentStage = stage;
      studio.dataset.step = stage;
      $('#studioStation').textContent = String(stage + 1).padStart(2, '0') + ' / 05';
      document.querySelectorAll('.studio-art-step').forEach(el => el.classList.toggle('is-current', +el.dataset.art === stage));
      $('#trackStageLabel').textContent = 'Stage ' + (stage + 1) + ' of ' + STAGES.length;
      $('#trackStageTitle').textContent = STAGES[stage].title;
      if (previousStage >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('#trackStageTitle').animate([
          { opacity: 0, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 450, easing: 'cubic-bezier(.22,.7,.25,1)' });
      }
      document.querySelectorAll('#trackStages li').forEach((el, i) => {
        el.classList.toggle('is-done', i < stage);
        el.classList.toggle('is-current', i === stage);
        if (i === stage) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
      });
    }
  }
  function renderOrder() {
    const order = orders.find(o => o.number === selected);
    currentStage = -1;
    $('#trackReference').textContent = order ? 'Order ' + order.number : '';
    $('#trackItems').textContent = order ? order.items.map(i => i.qty + ' × ' + i.name).join(' · ') : '';
    drawClock();
  }
  function renderList() {
    if (!orders.some(o => o.number === selected)) selected = orders[0]?.number || '';
    $('#trackerEmpty').hidden = !!orders.length;
    $('#trackerContent').hidden = !orders.length;
    picker.replaceChildren();
    orders.forEach(o => {
      const option = document.createElement('option');
      option.value = o.number; option.textContent = o.number;
      picker.append(option);
    });
    picker.value = selected;
    $('.tracker-picker').hidden = orders.length < 2;
    renderOrder();
  }
  $('#trackStages').replaceChildren(...STAGES.map((s, i) => {
    const li = document.createElement('li'), num = document.createElement('b'), label = document.createElement('span');
    num.textContent = String(i + 1).padStart(2, '0'); label.textContent = s.short;
    li.append(num, label); return li;
  }));
  function open(number) {
    read();
    selected = number || orders[0]?.number || '';
    renderList();
    if (!dialog.open) dialog.showModal();
    startClock();
  }
  function startClock() {
    clearInterval(interval);
    const order = orders.find(o => o.number === selected);
    interval = order && elapsed(order) < duration(order) ? setInterval(drawClock, 200) : 0;
  }
  $('#trackCoffee').addEventListener('click', () => open());
  $('#viewTracking').addEventListener('click', () => open());
  $('#closeTracker').addEventListener('click', () => dialog.close());
  $('#trackerMenu').addEventListener('click', () => {
    dialog.close();
    $('#drinks').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => { clearInterval(interval); interval = 0; openWifi(false); });
  picker.addEventListener('change', () => { selected = picker.value; renderOrder(); startClock(); });
  addEventListener('storage', e => {
    if (e.key === KEY || e.key === null) { read(); updateLive(); if (dialog.open) { renderList(); startClock(); } }
  });
  read();
  updateLive();
  return {
    open,
    record({ number, items }) {
      read();
      orders = [{ number, items, started: Date.now(), timings: makeTimings(number, items) }, ...orders.filter(o => o.number !== number)].slice(0, 20);
      save();
      updateLive();
    }
  };
}

