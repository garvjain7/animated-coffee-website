const KEY = 'slosh-virtual-tracks-v1';
const SPEED = 5;
const DURATION = 600;
// Demo credential. Replace with the café's guest-network password for a real deployment.
const WIFI_PASSWORD = 'SLOSH-Guest-2026';
const STAGES = [
  { end: 60, title: 'Ticket received', short: 'Ticket' },
  { end: 210, title: 'Grinding beans', short: 'Grind' },
  { end: 410, title: 'Pulling the shot', short: 'Extract' },
  { end: 600, title: 'Finishing your cup', short: 'Finish' },
  { end: Infinity, title: 'Ready at the counter', short: 'Ready' }
];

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
    } catch {
      revealWifi(true);
      wifiFeedback.textContent = 'Copy unavailable. Select the password to copy it.';
    }
  });
  let orders = [], selected = '', interval = 0, currentStage = -1;
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(saved)) orders = saved.filter(o => o && typeof o.number === 'string'
        && Number.isFinite(o.started) && Array.isArray(o.items)
        && o.items.every(i => i && typeof i.name === 'string' && Number.isInteger(i.qty) && i.qty > 0)).slice(0, 20);
    } catch { /* Tracking still works for this tab. */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(orders)); } catch { /* Keep the in-memory preview. */ }
  }
  const elapsed = o => Math.max(0, Math.min(DURATION, Math.floor((Date.now() - o.started) / 1000 * SPEED)));
  const stageFor = seconds => STAGES.findIndex(s => seconds < s.end);
  function drawClock() {
    const order = orders.find(o => o.number === selected);
    if (!order) return;
    const seconds = elapsed(order), remaining = DURATION - seconds;
    if (!remaining && interval) { clearInterval(interval); interval = 0; }
    const stage = stageFor(seconds), pct = Math.round(seconds / DURATION * 100);
    $('#trackTimer').textContent = String(Math.floor(remaining / 60)).padStart(2, '0') + ':' + String(remaining % 60).padStart(2, '0');
    $('#trackProgress').style.width = pct + '%';
    progress.setAttribute('aria-valuenow', String(pct));
    if (stage !== currentStage) {
      currentStage = stage;
      studio.dataset.step = stage;
      $('#studioStation').textContent = String(stage + 1).padStart(2, '0') + ' / 05';
      document.querySelectorAll('.studio-art-step').forEach(el => el.classList.toggle('is-current', +el.dataset.art === stage));
      $('#trackStageLabel').textContent = 'Stage ' + (stage + 1) + ' of ' + STAGES.length;
      $('#trackStageTitle').textContent = STAGES[stage].title;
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
    interval = order && elapsed(order) < DURATION ? setInterval(drawClock, 200) : 0;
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
    if (e.key === KEY || e.key === null) { read(); if (dialog.open) { renderList(); startClock(); } }
  });
  read();
  return {
    open,
    record({ number, items }) {
      read();
      orders = [{ number, items, started: Date.now() }, ...orders.filter(o => o.number !== number)].slice(0, 20);
      save();
    }
  };
}
