import { notify } from './notices.js';
import { addFrameTask, wakeFrameLoop } from './frame-loop.js';
const DURATION = 600;
const PREP_WINDOW = DURATION * 1000;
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
  // Orders and receipts live only for this page session.
  let orders = [], selected = '', clockActive = false, liveActive = false, liveVisible = false, trackerVisible = false, currentStage = -3, liveNumber = '';
  let lastClockDraw = 0, lastLiveDraw = 0;
  const historyView = $('#historyView');
  const waitFeature = $('#waitFeature'), waitToggle = $('#waitVideoToggle');
  const waitPanel = $('#waitVideoPanel'), waitVideo = $('#waitVideo');
  function closeWaitVideo() {
    waitVideo.pause();
    waitFeature.classList.remove('is-open');
    waitToggle.setAttribute('aria-expanded', 'false');
    waitPanel.inert = true;
    if (waitVideo.hasAttribute('src')) {
      waitVideo.removeAttribute('src');
      waitVideo.load();
    }
  }
  waitToggle.addEventListener('click', () => {
    if (waitToggle.getAttribute('aria-expanded') === 'true') { closeWaitVideo(); return; }
    waitFeature.classList.add('is-open');
    waitToggle.setAttribute('aria-expanded', 'true');
    waitPanel.inert = false;
    waitVideo.src = '/media/coffee-journey-v2.mp4';
    waitVideo.play().catch(() => { /* The player controls remain available. */ });
  });
  function showJourney(history) {
    historyView.hidden = !history;
    $('#journeyHistory').setAttribute('aria-pressed', String(history));
    $('#journeyTrack').setAttribute('aria-pressed', String(!history));
    if (history) {
      closeWaitVideo();
      $('#trackerEmpty').hidden = true;
      $('#trackerContent').hidden = true;
      clockActive = false;
      renderHistory();
    } else {
      renderList(); startClock();
    }
  }
  function renderHistory() {
    const list = $('#historyList');
    list.replaceChildren();
    if (!orders.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Your coffee receipts will appear here after checkout.';
      list.append(empty); return;
    }
    orders.forEach(order => {
      const card = document.createElement('article');
      card.className = 'history-receipt';
      const meta = document.createElement('p');
      meta.className = 'mono';
      meta.textContent = order.number + ' · ' + (stageFor(elapsed(order), order) === 4 ? 'Ready' : 'Active');
      const title = document.createElement('h3');
      title.textContent = order.items.map(i => i.qty + ' × ' + i.name).join(', ');
      const actions = document.createElement('div');
      actions.className = 'receipt-actions';
      const track = document.createElement('button');
      track.type = 'button'; track.textContent = 'View order';
      track.addEventListener('click', () => { selected = order.number; showJourney(false); });
      const reorder = document.createElement('button');
      reorder.type = 'button'; reorder.textContent = 'Reorder ↗';
      reorder.addEventListener('click', () => {
        dialog.close();
        dispatchEvent(new CustomEvent('slosh-reorder', { detail: order.items.map(i => ({ ...i })) }));
      });
      actions.append(track, reorder); card.append(meta, title, actions); list.append(card);
    });
  }
  $('#journeyTrack').addEventListener('click', () => showJourney(false));
  $('#journeyHistory').addEventListener('click', () => showJourney(true));
  const duration = o => o.timings.reduce((a, b) => a + b, 0);
  const scheduled = o => Date.now() < o.started;
  const elapsed = o => Math.max(0, Math.min(duration(o), Math.floor((Date.now() - o.started) / 1000)));
  const clockText = seconds => String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  const untilStart = o => Math.max(0, Math.ceil((o.started - Date.now()) / 1000));
  function scheduledText(order) {
    const seconds = untilStart(order);
    if (seconds > 24 * 3600) {
      const at = new Date(order.pickupAt);
      return at.toLocaleDateString(undefined, { weekday: 'short' }) + ', ' + at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours) return `in ${hours}h ${minutes}m`;
    if (minutes) return `in ${minutes}m`;
    return `in ${seconds}s`;
  }
  function stageFor(seconds, order) {
    if (scheduled(order)) return Number.isFinite(order.pickupAt) && order.pickupAt - Date.now() > 3600000 ? -2 : -1;
    let end = 0;
    const i = order.timings.findIndex(t => seconds < (end += t));
    return i < 0 ? 4 : i;
  }
  const live = $('#coffeeLive'), liveToggle = $('#liveToggle');
  const liveObserver = new IntersectionObserver(entries => {
    liveVisible = entries.some(entry => entry.isIntersecting);
    wakeFrameLoop();
  });
  liveObserver.observe(live);
  const trackerObserver = new IntersectionObserver(entries => {
    trackerVisible = entries.some(entry => entry.isIntersecting);
    wakeFrameLoop();
  });
  trackerObserver.observe(dialog);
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
      const title = stage === -2 ? 'Scheduled' : stage === -1 ? 'In the queue' : STAGES[stage].title;
      if ($('#liveStage').textContent !== title) $('#liveStage').textContent = title;
      const limitLeft = Math.max(0, DURATION - seconds);
      $('#liveTime').textContent = remaining === 0 ? 'Ready' : stage < 0 ? scheduledText(order) : clockText(limitLeft);
      $('#liveTimeLabel').textContent = stage === -2 ? 'pickup time' : stage === -1 ? 'until preparation' : 'max prep time left';
      $('#liveOpen').textContent = stage === 4 ? 'Show pickup pass ↗' : 'Open tracker ↗';
      $('#liveProgress').style.width = Math.round(seconds / duration(order) * 100) + '%';
      $('#liveDismiss').hidden = remaining > 0;
    }
    liveActive = pending.some(o => elapsed(o) < duration(o));
    wakeFrameLoop();
  }
  addFrameTask(now => {
    if (!liveActive || !liveVisible) return false;
    if (now - lastLiveDraw >= 1000) { lastLiveDraw = now; updateLive(); }
    return liveActive && liveVisible;
  });
  liveToggle.addEventListener('click', () => expandLive(liveToggle.getAttribute('aria-expanded') !== 'true'));
  $('#liveOpen').addEventListener('click', () => { expandLive(false); open(liveNumber); });
  $('#liveDismiss').addEventListener('click', () => {
    const order = orders.find(o => o.number === liveNumber);
    if (order && elapsed(order) >= duration(order)) { order.dismissed = true; expandLive(false); updateLive(); }
  });
  function drawClock() {
    const order = orders.find(o => o.number === selected);
    if (!order) return;
    const seconds = elapsed(order), remaining = duration(order) - seconds;
    if (!remaining) clockActive = false;
    const stage = stageFor(seconds, order), pct = Math.round(seconds / duration(order) * 100);
    if (stage === 4 && !waitFeature.hidden) {
      const focusWasInFeature = waitFeature.contains(document.activeElement);
      closeWaitVideo();
      waitFeature.hidden = true;
      if (focusWasInFeature) { $('#trackStageTitle').tabIndex = -1; $('#trackStageTitle').focus({ preventScroll: true }); }
    } else if (stage !== 4) waitFeature.hidden = false;
    $('#trackerContent').classList.toggle('has-pickup-pass', stage === 4);
    $('#pickupPass').hidden = stage !== 4;
    if (stage === 4) {
      $('#passNumber').textContent = order.number;
      $('#passItems').textContent = order.items.map(i => i.qty + ' × ' + i.name).join(' · ');
    }
    const limitLeft = Math.max(0, DURATION - seconds);
    const clock = $('.track-clock');
    clock.classList.toggle('is-finished', stage === 4);
    clock.setAttribute('aria-hidden', String(stage === 4));
    $('#trackClockLabel').textContent = stage === -2 ? 'Scheduled · pickup' : stage === -1 ? 'Starts in' : 'Max prep time left';
    if (stage !== 4) $('#trackTimer').textContent = stage < 0 ? scheduledText(order) : clockText(limitLeft);
    $('#trackProgress').style.width = pct + '%';
    progress.setAttribute('aria-valuenow', String(pct));
    if (stage !== currentStage) {
      const previousStage = currentStage;
      currentStage = stage;
      studio.dataset.step = Math.max(0, stage);
      $('#studioStation').textContent = String(Math.max(0, stage) + 1).padStart(2, '0') + ' / 05';
      document.querySelectorAll('.studio-art-step').forEach(el => el.classList.toggle('is-current', +el.dataset.art === Math.max(0, stage)));
      $('#trackStageLabel').textContent = stage < 0 ? 'Awaiting preparation' : 'Stage ' + (stage + 1) + ' of ' + STAGES.length;
      $('#trackStageTitle').textContent = stage === -2 ? 'Scheduled' : stage === -1 ? 'In the queue' : STAGES[stage].title;
      if (previousStage >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        $('#trackStageTitle').animate([
          { opacity: 0, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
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
    currentStage = -3;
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
    selected = number || orders[0]?.number || '';
    showJourney(false);
    if (!dialog.open) dialog.showModal();
    startClock();
  }
  function startClock() {
    const order = orders.find(o => o.number === selected);
    clockActive = !!order && elapsed(order) < duration(order);
    lastClockDraw = 0;
    wakeFrameLoop();
  }
  addFrameTask(now => {
    if (!clockActive || !trackerVisible || !dialog.open) return false;
    if (now - lastClockDraw >= 1000) { lastClockDraw = now; drawClock(); }
    return clockActive && trackerVisible && dialog.open;
  });
  $('#trackCoffee').addEventListener('click', () => open());
  $('#viewTracking').addEventListener('click', () => {
    $('#drawer').close();
    open();
  });
  $('#closeTracker').addEventListener('click', () => dialog.close());
  $('#trackerMenu').addEventListener('click', () => {
    dialog.close();
    if (window.sloshNavigateTo) window.sloshNavigateTo($('#drinks'), '#drinks');
    else $('#drinks').scrollIntoView({ behavior: 'smooth' });
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => { clockActive = false; openWifi(false); closeWaitVideo(); });
  picker.addEventListener('change', () => { closeWaitVideo(); selected = picker.value; renderOrder(); startClock(); });
  updateLive();
  return {
    open,
    record({ number, items, pickupAt }) {
      const now = Date.now();
      const started = Number.isFinite(pickupAt) ? Math.max(now, pickupAt - PREP_WINDOW) : now;
      orders = [{ number, items, started, pickupAt, timings: makeTimings(number, items) }, ...orders.filter(o => o.number !== number)].slice(0, 20);
      updateLive();
    }
  };
}

