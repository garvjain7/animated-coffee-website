import { initTracker } from './tracker.js';
import { initNotices, notify } from './notices.js';
import { addFrameTask, wakeFrameLoop } from './frame-loop.js';
/* Page behaviour: loader, scroll, drink lab, flavour shapes, receipts, bag. */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const Cup = window.Cup;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = n => '$' + n.toFixed(2);
  initNotices();
  const tracker = initTracker();
  const journeyDialog = $('#journeyDialog'), journeyVideo = $('#journeyVideo');
  const originWrap = $('.origin-wrap'), journeyTimeline = $('#journeyTimeline');
  let journeyMotion = null, journeyClosing = false, ringTimer = 0;
  function updateJourneyTimeline() {
    const duration = Number.isFinite(journeyVideo.duration) ? journeyVideo.duration : 59;
    const time = journeyVideo.currentTime || 0;
    const chapters = [...journeyTimeline.querySelectorAll('button')];
    chapters.forEach((button, i) => {
      const start = +button.dataset.start;
      const end = i + 1 < chapters.length ? +chapters[i + 1].dataset.start : duration;
      const progress = Math.max(0, Math.min(100, (time - start) / Math.max(1, end - start) * 100));
      button.querySelector('b').style.width = progress + '%';
      if (time >= start && (i === chapters.length - 1 || time < end)) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }
  function seekJourney(time) {
    if (journeyVideo.readyState >= 1) journeyVideo.currentTime = Math.min(time, journeyVideo.duration || time);
    else journeyVideo.addEventListener('loadedmetadata', () => { journeyVideo.currentTime = Math.min(time, journeyVideo.duration || time); }, { once: true });
  }
  journeyTimeline.addEventListener('click', e => {
    const chapter = e.target.closest('button[data-start]');
    if (chapter) seekJourney(+chapter.dataset.start);
  });
  journeyVideo.addEventListener('timeupdate', updateJourneyTimeline);
  journeyVideo.addEventListener('loadedmetadata', updateJourneyTimeline);
  function journeyPlayerMotion(triggerRect) {
    const box = journeyDialog.getBoundingClientRect();
    const x = triggerRect.left + triggerRect.width / 2 - (box.left + box.width / 2);
    const y = triggerRect.top + triggerRect.height / 2 - (box.top + box.height / 2);
    const sx = Math.max(.08, triggerRect.width / box.width), sy = Math.max(.08, triggerRect.height / box.height);
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    journeyMotion = journeyDialog.animate(
      reduceMotion
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
          { opacity: .6, transform: `translate(${x}px,${y}px) scale(${sx},${sy}) rotateY(-62deg)` },
          { opacity: 1, transform: 'translate(0,0) scale(1,1) rotateY(0deg)' }
        ],
      { duration: reduceMotion ? 180 : 720, easing: reduceMotion ? 'ease-out' : 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }
    );
  }
  function closeJourney() {
    if (!journeyDialog.open || journeyClosing) return;
    journeyClosing = true;
    journeyVideo.pause();
    Cup.setOriginViewing?.(false);
    if (journeyMotion) {
      try {
        journeyMotion.reverse();
        journeyMotion.finished.catch(() => {}).then(() => journeyDialog.open && journeyDialog.close());
      } catch { journeyDialog.close(); }
    } else journeyDialog.close();
  }
  $('#watchJourney').addEventListener('click', () => {
    if (journeyDialog.open) return;
    $('#journeyPlayerOrigin').textContent = 'SLOSH / ' + $('#fName').textContent;
    originWrap.classList.add('is-playing');
    Cup.setOriginViewing?.(true);
    journeyVideo.src = '/media/coffee-journey-v2.mp4';
    journeyDialog.showModal();
    journeyPlayerMotion($('#watchJourney').getBoundingClientRect());
    updateJourneyTimeline();
    journeyVideo.play().catch(() => { /* Native controls remain available. */ });
  });
  $('#closeJourney').addEventListener('click', closeJourney);
  journeyDialog.addEventListener('cancel', e => { e.preventDefault(); closeJourney(); });
  journeyDialog.addEventListener('close', () => {
    journeyVideo.pause();
    journeyVideo.removeAttribute('src');
    journeyVideo.load();
    Cup.setOriginViewing?.(false);
    originWrap.classList.remove('is-playing');
    journeyClosing = false;
    journeyMotion?.cancel();
    journeyMotion = null;
  });
  journeyDialog.addEventListener('click', e => {
    if (e.target !== journeyDialog) return;
    const r = journeyDialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeJourney();
  });

  /* Compact navigation on narrow screens */
  const header = $('.nav');
  const menuToggle = $('.menu-toggle');
  const primaryNav = $('#primary-navigation');
  function setMenuOpen(open) {
    header.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  }
  menuToggle.addEventListener('click', () => setMenuOpen(!header.classList.contains('is-open')));
  $('#trackCoffee').addEventListener('click', () => setMenuOpen(false));
  primaryNav.addEventListener('click', e => { if (e.target.closest('a')) setMenuOpen(false); });
  document.addEventListener('pointerdown', e => { if (!header.contains(e.target)) setMenuOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && header.classList.contains('is-open')) {
      setMenuOpen(false);
      menuToggle.focus();
    }
  });
  matchMedia('(max-width: 760px)').addEventListener('change', () => setMenuOpen(false));

  /* ---------- split headline into letters ---------- */
  let ci = 0;
  $$('.split').forEach(el => {
    el.innerHTML = [...el.textContent].map(c => `<span class="ch" style="--i:${ci++}" aria-hidden="true">${c}</span>`).join('');
  });

  /* ---------- section theme + 3D mode ---------- */
  const sections = $$('[data-scene]');
  let farmTheme = null, current = null;
  function theme(sec) {
    const farmSec = sec.dataset.scene === 'origins' && farmTheme;
    const bg = farmSec ? farmTheme.bg : sec.dataset.bg;
    document.body.style.setProperty('--bg', bg);
    document.body.style.setProperty('--ink', farmSec ? farmTheme.ink : sec.dataset.ink);
    document.body.classList.toggle('lab-active', sec.dataset.scene === 'lab');
    document.body.classList.toggle('hero-active', sec.dataset.scene === 'hero');
  }

  const steps = $$('.step');
  let stepNow = 0;
  let navigationJumping = false;
  function finishNavigationJump() {
    if (!navigationJumping) return;
    navigationJumping = false;
    document.body.classList.remove('nav-jump');
    onScroll();
  }
  function navigateTo(target, hash) {
    if (!target) return;
    navigationJumping = true;
    document.body.classList.add('nav-jump');
    if (hash && location.hash !== hash) {
      const nextUrl = new URL(location.href);
      nextUrl.hash = hash;
      history.pushState(null, '', nextUrl);
    }
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = Math.max(0, scrollY + target.getBoundingClientRect().top);
    window.scrollTo(0, top);
    finishNavigationJump();
    if (!reducedMotion) {
      target.animate(
        [{ transform: 'translateY(7px)' }, { transform: 'translateY(0)' }],
        { duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    }
  }
  window.sloshNavigateTo = navigateTo;
  $$('a[href^="#"]').forEach(link => link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    let id;
    try { id = decodeURIComponent(link.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    navigateTo(target, link.hash);
  }));
  function onScroll() {
    header.classList.toggle('has-backdrop', scrollY > 18);
    if (navigationJumping) return;
    const mid = innerHeight * 0.5;
    const sec = sections.find(s => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (sec && sec !== current) { current = sec; theme(sec); }
    let mode = current ? current.dataset.scene : 'hero';
    // hand the glass over as soon as the next section starts covering it
    const o = $('#guests').getBoundingClientRect(), v = $('#visit').getBoundingClientRect();
    if (o.top < innerHeight * 0.75 && v.top > mid) mode = 'off';
    if (Cup.mode !== mode) {
      Cup.mode = mode;
      dispatchEvent(new Event('slosh-mode'));
    }

    const r = $('#ritual').getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    Cup.ritual = p;
    $('#ritualBar').style.transform = `scaleX(${p})`;
    const s = Math.min(3, Math.floor(p * 3.98));
    if (s !== stepNow) {
      stepNow = s;
      steps.forEach((el, i) => el.classList.toggle('on', i === s));
      say(['clink', 'glug', 'swirl', 'ta-da!'][s]);
    }
  }
  const giant = $('#ritualGiant');
  function say(word) {
    giant.textContent = word;
    giant.classList.add('bump');
    setTimeout(() => giant.classList.remove('bump'), 220);
  }
  Cup.onClink = () => Cup.mode === 'ritual' && stepNow === 0 && say('clink');
  addEventListener('scroll', () => {
    onScroll();
  }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- gauges + marquee + mega type ---------- */
  const track = $('[data-ticker]');
  track.innerHTML += track.innerHTML;
  let tx = 0, lastY = scrollY, boost = 0;
  let tickerTransform = '';
  const megaSpans = $$('.mega span');
  let tickerVisible = false, gaugeVisible = false, visitVisible = false, receiptVisible = false;
  let visitDocumentTop = $('#visit').getBoundingClientRect().top + scrollY;
  addEventListener('resize', () => { visitDocumentTop = $('#visit').getBoundingClientRect().top + scrollY; }, { passive: true });
  const motionIO = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.target === track) tickerVisible = e.isIntersecting;
    else if (e.target.id === 'ritual') gaugeVisible = e.isIntersecting;
    else if (e.target.id === 'visit') visitVisible = e.isIntersecting;
    else if (e.target.id === 'guests') receiptVisible = e.isIntersecting;
    wakeFrameLoop();
  }));
  motionIO.observe(track); motionIO.observe($('#ritual')); motionIO.observe($('#visit')); motionIO.observe($('#guests'));
  const gaugeMl = $('#gMl'), gaugeTemp = $('#gTemp'), gaugeStr = $('#gStr');
  let gaugeValues = '';
  const tickerHalf = track.scrollWidth / 2;
  addFrameTask(() => {
    if (gaugeVisible) {
      const p = Cup.ritual;
      const values = [Math.max(0, Math.round((Cup.level || 0) * 420)), p < 0.26 ? -6 : Math.round(-6 + 11 * Math.min(1, (p - 0.26) / 0.2) - Math.max(0, p - 0.5) * 4), Math.round(Math.min(1, Math.max(0, (p - 0.26) / 0.21)) * (100 - Math.min(1, Math.max(0, (p - 0.52) / 0.2)) * 42))].join('|');
      if (values !== gaugeValues) { [gaugeMl.textContent, gaugeTemp.textContent, gaugeStr.textContent] = values.split('|'); gaugeValues = values; }
    }
    if (tickerVisible && !reduce) {
      boost += (Math.abs(scrollY - lastY) - boost) * 0.08; lastY = scrollY;
      tx -= 0.8 + boost * 0.35; if (-tx > tickerHalf) tx += tickerHalf;
      const transform = `translateX(${tx}px)`;
      if (transform !== tickerTransform) { track.style.transform = transform; tickerTransform = transform; }
    }
    if (visitVisible && !reduce) {
      const d = Math.max(0, (visitDocumentTop - scrollY) / innerHeight);
      megaSpans.forEach((el, i) => { const value = `${d * (i % 2 ? -1 : 1) * 30}vw 0`; if (el.style.translate !== value) el.style.translate = value; });
    }
    return tickerVisible || gaugeVisible || visitVisible;
  });

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
  document.body.classList.add('enhanced');
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- cursor + magnetic buttons ---------- */
  const cursor = $('#cursor');
  addEventListener('pointermove', e => {
    cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    cursor.classList.toggle('hot', !!e.target.closest('a,button,.receipt,input') || $('#scene').dataset.over === '1');
  });
  $$('.magnetic').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
    el.addEventListener('pointerleave', () => el.style.transform = '');
  });

  /* ---------- drink lab ---------- */
  const DRINKS = [
    { name: 'Monsoon Latte', price: 5.6, wash: '#FF5A1F', desc: 'Double ristretto, jaggery syrup and cold dairy milk. Smooth, sweet and cocoa-forward.', coffee: '#2b0f04', mid: '#a8521c', milk: '#f0d3a6', foam: '#fbeacb', milkRatio: 0.55, foamAmt: 0.6 },
    { name: 'Midnight Tonic', price: 5.2, wash: '#7184B9', desc: '18-hour cold brew, sparkling tonic and blood orange. Crisp and lightly bitter.', coffee: '#160500', mid: '#7a2a06', milk: '#e8892c', foam: '#ffd9a0', milkRatio: 0.42, foamAmt: 0.05 },
    { name: 'Matcha Eclipse', price: 6.1, wash: '#91A84E', desc: 'Ceremonial matcha and an espresso shot. Earthy, rich and caffeinated.', coffee: '#33170a', mid: '#8d9b35', milk: '#cfe08a', foam: '#eef5c9', milkRatio: 0.7, foamAmt: 0.35 },
    { name: 'Berry Riot', price: 5.9, wash: '#D66E83', desc: 'Strawberry compote, oat milk and espresso. Fruity and creamy.', coffee: '#3a0d10', mid: '#c2314a', milk: '#ffc9c4', foam: '#ffe9e4', milkRatio: 0.66, foamAmt: 0.55 },
    { name: 'Ube Dusk', price: 6.0, wash: '#9A79C4', desc: 'Purple yam cream, coconut and dark-roast coffee. Mellow and nutty.', coffee: '#24100f', mid: '#6b3d8f', milk: '#c7a6ee', foam: '#efe3ff', milkRatio: 0.68, foamAmt: 0.7 }
  ];
  const extras = new Set();
  let pick = 0;
  let size = 'regular';
  const list = $('#drinks');
  list.innerHTML = DRINKS.map((d, i) => `<li role="none"><button role="radio" tabindex="${i === 0 ? 0 : -1}" data-i="${i}" aria-checked="${i === 0}" style="--c:${d.mid}"><span class="dot"></span><strong>${d.name}</strong><span class="price">${money(d.price)}</span></button></li>`).join('');

  const price = () => DRINKS[pick].price + (size === 'large' ? 1.25 : 0) + $$('#extras [aria-pressed="true"]').reduce((a, b) => a + +b.dataset.p, 0);
  let addFeedbackTimer = 0;
  function resetAddFeedback() {
    clearTimeout(addFeedbackTimer);
    $('#addBtn').classList.remove('is-added');
    $('#addLabel').textContent = 'Add to order';
  }
  function moveRadio(container, selector, event) {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const options = [...container.querySelectorAll(selector)];
    const current = options.indexOf(document.activeElement);
    if (current < 0 || !options.length) return;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (current + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
    event.preventDefault();
    options[next].focus();
    options[next].click();
  }
  list.addEventListener('keydown', e => moveRadio(list, '[role="radio"]', e));
  $('.size-options').addEventListener('keydown', e => moveRadio(e.currentTarget, '[role="radio"]', e));
  function apply() {
    resetAddFeedback();
    const d = DRINKS[pick];
    const oatButton = $('#extras [data-x="oat"]');
    const oatBase = d.name === 'Berry Riot';
    oatButton.disabled = oatBase || d.name === 'Midnight Tonic';
    oatButton.textContent = oatBase ? 'Oat milk included' : d.name === 'Midnight Tonic' ? 'Oat milk unavailable' : 'Oat milk +$0.60';
    if (oatButton.disabled && extras.has('oat')) {
      extras.delete('oat');
      oatButton.setAttribute('aria-pressed', 'false');
    }
    const oat = extras.has('oat');
    Object.assign(Cup.drink, {
      coffee: d.coffee, mid: d.mid, milk: oat && pick === 0 ? '#e3bd84' : d.milk, foam: d.foam,
      milkRatio: Math.max(0.05, d.milkRatio - (extras.has('shot') ? 0.25 : 0) + (oat ? 0.06 : 0)),
      foamAmt: Math.min(1, d.foamAmt + (extras.has('foam') ? 0.45 : 0)),
      fill: extras.has('foam') ? 0.92 : 0.86,
      ice: extras.has('ice') ? 6 : 4
    });
    $('#tName').textContent = d.name;
    $('#tDesc').textContent = d.desc;
    $('#tPrice').textContent = money(price());
    $('#addPrice').textContent = money(price());
  }
  list.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const next = +b.dataset.i;
    if (next !== pick) {
      extras.clear();
      $$('#extras button').forEach(x => x.setAttribute('aria-pressed', 'false'));
    }
    pick = next;
    $$('#drinks button').forEach(x => {
      const selected = x === b;
      x.setAttribute('aria-checked', String(selected));
      x.tabIndex = selected ? 0 : -1;
    });
    $('#labStage').style.setProperty('--drink-wash', DRINKS[pick].wash);
    apply();
    Cup.shake(0.18); setTimeout(() => Cup.splash(), 120);
  });
  $('#extras').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    on ? extras.add(b.dataset.x) : extras.delete(b.dataset.x);
    apply(); Cup.shake(0.1);
  });
  $$('.size-options button').forEach(b => b.addEventListener('click', () => {
    size = b.dataset.size;
    $$('.size-options button').forEach(x => {
      const selected = x === b;
      x.setAttribute('aria-checked', String(selected));
      x.tabIndex = selected ? 0 : -1;
    });
    apply();
    Cup.shake(0.08);
  }));
  $('#cupName').addEventListener('input', e => { Cup.setName(e.target.value.trim()); Cup.shake(0.02); });
  apply();

  /* ---------- bag and order review ---------- */
  const hoursFor = date => [0, 6].includes(date.getDay()) ? [8, 21] : [7, 19];
  function openingWindow(date) {
    const [open, close] = hoursFor(date);
    const start = new Date(date), end = new Date(date);
    start.setHours(open, 0, 0, 0); end.setHours(close, 0, 0, 0);
    return [start, end];
  }
  function pickupSlots(now = new Date()) {
    const slots = [];
    const earliest = +now + 15 * 60 * 1000;
    for (let day = 0; day < 7; day++) {
      const date = new Date(now);
      date.setDate(date.getDate() + day);
      const [start, end] = openingWindow(date);
      const first = Math.max(+start, Math.ceil(earliest / 900000) * 900000);
      for (let time = first; time < +end; time += 900000) slots.push(time);
    }
    return slots;
  }
  function pickupLabel(time, now = new Date()) {
    const date = new Date(time), tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sameDay = (a, b) => a.toDateString() === b.toDateString();
    const day = sameDay(date, now) ? 'Today' : sameDay(date, tomorrow) ? 'Tomorrow'
      : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return day + ' · ' + date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  let availableSlots = [];
  function renderPickupTimes(previous = '') {
    const select = $('#pickupTime'), day = $('#pickupDay').value;
    select.replaceChildren(...availableSlots.filter(time => {
      const date = new Date(time); date.setHours(0, 0, 0, 0);
      return String(+date) === day;
    }).map(time => {
      const option = document.createElement('option');
      option.value = String(time);
      option.textContent = new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return option;
    }));
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
  }
  function fillPickupTimes() {
    const daySelect = $('#pickupDay'), previousDay = daySelect.value;
    const previousTime = $('#pickupTime').value, now = new Date();
    availableSlots = pickupSlots(now);
    const days = new Map();
    availableSlots.forEach(time => {
      const date = new Date(time); date.setHours(0, 0, 0, 0);
      if (!days.has(+date)) days.set(+date, pickupLabel(time, now).split(' · ')[0]);
    });
    daySelect.replaceChildren(...[...days].map(([value, label]) => {
      const option = document.createElement('option');
      option.value = String(value); option.textContent = label; return option;
    }));
    if ([...daySelect.options].some(o => o.value === previousDay)) daySelect.value = previousDay;
    renderPickupTimes(previousTime);
  }
  $('#pickupDay').addEventListener('change', () => renderPickupTimes());
  function refreshHours() {
    const now = new Date(), [start, end] = openingWindow(now);
    const isOpen = now >= start && now < end;
    let next = start;
    if (!isOpen && now >= end) {
      const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
      [next] = openingWindow(tomorrow);
    }
    const closeTime = end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const text = isOpen ? 'Open now · until ' + closeTime : 'Closed · opens ' + pickupLabel(next, now);
    for (const el of [$('#menuStatus'), $('#status')]) {
      el.textContent = text;
      el.classList.toggle('is-closed', !isOpen);
    }
  }
  refreshHours();
  setInterval(refreshHours, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshHours(); });
  $('#pickupName').addEventListener('input', e => e.target.setCustomValidity(''));
  const storageKey = 'slosh-bag-v1';
  let bag = [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) bag = saved.filter(x => x && DRINKS.some(d => d.name === x.name)
      && typeof x.price === 'number' && Number.isFinite(x.price) && x.price > 0
      && Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 20 && typeof x.detail === 'string');
  } catch { /* Storage can be unavailable. */ }
  addEventListener('storage', e => {
    if (e.key !== storageKey && e.key !== null) return;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      bag = Array.isArray(saved) ? saved.filter(x => x && DRINKS.some(d => d.name === x.name)
        && Number.isFinite(x.price) && x.price > 0 && Number.isInteger(x.qty)
        && x.qty > 0 && x.qty <= 20 && typeof x.detail === 'string') : [];
      drawBag();
      if (drawer.open) showView('bag');
    } catch { /* Keep the current bag if storage is unavailable. */ }
  });
  const drawer = $('#drawer');
  function saveBag() {
    try { localStorage.setItem(storageKey, JSON.stringify(bag)); } catch { /* Keep the in-memory bag. */ }
  }
  addEventListener('slosh-reorder', e => {
    for (const item of e.detail) {
      let left = item.qty;
      for (const existing of bag.filter(x => x.name === item.name && x.detail === item.detail && x.price === item.price)) {
        const amount = Math.min(20 - existing.qty, left);
        existing.qty += amount; left -= amount;
      }
      while (left > 0) {
        const qty = Math.min(20, left);
        bag.push({ ...item, qty }); left -= qty;
      }
    }
    saveBag(); drawBag(); openBag(true);
    notify('Coffee restored', 'Your previous selection is in the bag.', 'success');
  });
  function showView(view) {
    $('#bagView').hidden = view !== 'bag';
    $('#reviewForm').hidden = view !== 'review';
    $('#confirmation').hidden = view !== 'confirmation';
    $('#bagTitle').textContent = view === 'review' ? 'Pickup details' : view === 'confirmation' ? 'Thank you' : 'Your order';
  }
  function openBag(open) {
    if (open) { showView('bag'); if (!drawer.open) drawer.showModal(); }
    if (!open && drawer.open) drawer.close();
  }
  const bagTotal = () => bag.reduce((sum, item) => sum + item.price * item.qty, 0);
  function drawBag() {
    $('#bagCount').textContent = bag.reduce((sum, item) => sum + item.qty, 0);
    $('#bagTotal').textContent = money(bagTotal());
    $('#checkout').disabled = !bag.length;
    const ul = $('#bagList');
    ul.replaceChildren();
    if (!bag.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Your order is empty. Choose a drink from the menu.';
      ul.append(empty);
    }
    bag.forEach((item, i) => {
      const li = document.createElement('li');
      const info = document.createElement('div');
      const title = document.createElement('strong');
      const detail = document.createElement('small');
      title.textContent = item.name;
      detail.textContent = item.detail;
      info.append(title, detail);
      const controls = document.createElement('div');
      controls.className = 'quantity';
      for (const [label, delta] of [['−', -1], ['+', 1]]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.i = i;
        button.dataset.delta = delta;
        button.setAttribute('aria-label', (delta < 0 ? 'Remove one ' : 'Add one ') + item.name);
        if (delta > 0 && item.qty >= 20) button.disabled = true;
        controls.append(button);
        if (delta < 0) {
          const count = document.createElement('span');
          count.textContent = item.qty;
          controls.append(count);
        }
      }
      const amount = document.createElement('b');
      amount.textContent = money(item.price * item.qty);
      const right = document.createElement('div');
      right.className = 'bag-item-right';
      right.append(amount, controls);
      li.append(info, right);
      ul.append(li);
    });
  }
  $('#addBtn').addEventListener('click', () => {
    const who = $('#cupName').value.trim();
    const labels = { shot: 'Extra shot', foam: 'Cold foam', ice: 'Extra ice', oat: 'Oat milk' };
    const detail = [size === 'large' ? 'Large · 500 ml' : 'Regular · 350 ml',
      ...Object.keys(labels).filter(x => extras.has(x)).map(x => labels[x]), who && 'For ' + who].filter(Boolean).join(' · ');
    const name = DRINKS[pick].name;
    const existing = bag.find(x => x.name === name && x.detail === detail && x.qty < 20);
    if (existing) existing.qty++;
    else bag.push({ name, detail, price: price(), qty: 1 });
    saveBag(); drawBag();
    Cup.shake(0.3); Cup.splash();
    const button = $('#bagBtn');
    button.classList.remove('pop'); void button.offsetWidth; button.classList.add('pop');
    $('#addBtn').classList.add('is-added');
    $('#addLabel').textContent = 'Added ✓';
    $('#addFeedback').textContent = `${name} added to your order. New cup total ${money(price())}.`;
    clearTimeout(addFeedbackTimer);
    addFeedbackTimer = setTimeout(resetAddFeedback, 1600);
    notify('Added to your order', name + ' · ' + money(price()), 'success');
  });
  $('#bagBtn').addEventListener('click', () => openBag(true));
  $('#closeBag').addEventListener('click', () => openBag(false));
  $('#continueShop').addEventListener('click', () => { openBag(false); navigateTo($('#drinks'), '#drinks'); });
  $('#bagList').addEventListener('click', e => {
    const button = e.target.closest('button[data-delta]');
    if (!button) return;
    const i = +button.dataset.i;
    bag[i].qty += +button.dataset.delta;
    if (bag[i].qty <= 0) bag.splice(i, 1);
    saveBag(); drawBag();
    $('#closeBag').focus();
  });
  $('#checkout').addEventListener('click', () => {
    if (!bag.length) return;
    fillPickupTimes();
    const list = $('#reviewList');
    list.replaceChildren();
    bag.forEach(item => {
      const li = document.createElement('li');
      li.textContent = item.qty + ' × ' + item.name + ' · ' + money(item.price * item.qty);
      list.append(li);
    });
    $('#reviewTotal').textContent = money(bagTotal());
    showView('review');
    $('#pickupName').focus();
  });
  $('#backBag').addEventListener('click', () => showView('bag'));
  $('#reviewForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!bag.length) { showView('bag'); return; }
    const name = $('#pickupName'), time = $('#pickupTime');
    name.setCustomValidity(name.value.trim() ? '' : 'Enter a pickup name.');
    if (!e.currentTarget.reportValidity()) return;
    if (!pickupSlots().includes(Number(time.value))) {
      fillPickupTimes();
      $('#pickupHelp').textContent = 'That time has passed. Please select an available pickup time.';
      notify('Pickup time expired', 'Choose another available time.', 'error');
      time.focus(); return;
    }
    const number = (Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5)).toUpperCase();
    const trackingNumber = '#S-' + number;
    tracker.record({ number: trackingNumber, pickupAt: Number(time.value), items: bag.map(item => ({ ...item })) });
    $('#confirmNumber').textContent = '#S-' + number;
    $('#confirmDetails').textContent = name.value.trim() + ' · ' + pickupLabel(Number(time.value));
    $('#pickupHelp').textContent = 'Pay at the counter. This frontend preview does not send orders.';
    bag = []; saveBag(); drawBag();
    $('#reviewForm').reset();
    showView('confirmation');
    notify('Order confirmed', trackingNumber + ' · virtual preview', 'success');
  });
  $('#finishOrder').addEventListener('click', () => { openBag(false); navigateTo($('#drinks'), '#drinks'); });
  drawBag();

  /* ---------- farms ---------- */
  const AXES = ['Cocoa', 'Fruit', 'Floral', 'Honey', 'Spice', 'Nutty', 'Citrus', 'Body'];
  const FARMS = [
    { place: 'Huila', land: 'Colombia', alt: '1,750 m · washed', name: 'Red Cherry Hour', bg: '#A92318', ink: '#FFF1DC', bag: '#d8402a', v: [6, 9, 3, 7, 3, 5, 5, 7], story: 'Picked in two passes, so only the deep-red fruit makes it. Tastes like cherry pie with the crust left dark.' },
    { place: 'Yirgacheffe', land: 'Ethiopia', alt: '2,050 m · natural', name: 'Jasmine Static', bg: '#BCA8F4', ink: '#22103F', bag: '#5b35b0', v: [2, 7, 10, 5, 2, 2, 9, 3], story: 'Sun-dried on raised beds for three weeks. Floral enough that people ask if we added something. We didn’t.' },
    { place: 'Antigua', land: 'Guatemala', alt: '1,600 m · washed', name: 'Volcano Toffee', bg: '#F0A33A', ink: '#2A1200', bag: '#7a3a10', v: [10, 3, 2, 9, 7, 6, 2, 8], story: 'Grown in ash-rich soil. Cocoa up front, a little smoke, and a toffee finish that hangs around.' },
    { place: 'Aceh', land: 'Sumatra', alt: '1,400 m · wet-hulled', name: 'Forest Floor', bg: '#14452F', ink: '#EAF3D8', bag: '#2f7a52', v: [8, 2, 2, 3, 10, 9, 1, 10], story: 'Heavy, earthy and spiced. The one for people who think coffee should put up some resistance.' }
  ];
  $('#farms').innerHTML = FARMS.map((f, i) => `<button data-i="${i}" aria-pressed="${i === 0}" style="--c:${f.bag}"><span class="num">0${i + 1}</span><span>${f.place}<small>${f.land}</small></span></button>`).join('');
  $('#meters').innerHTML = Array.from({ length: 4 }, () => `<li><span></span><i>${'<b></b>'.repeat(10)}</i></li>`).join('');
  function showFarm(i, pulse = false) {
    const f = FARMS[i];
    farmTheme = f;
    $('#journeyButtonText').textContent = `See how ${f.place} reached you · 59s`;
    $('#journeyPlayerOrigin').textContent = `SLOSH / ${f.place}, ${f.land}`;
    $('#journeyPlayerOrigin').textContent = 'SLOSH / ' + f.place + ', ' + f.land;
    $('#fAlt').textContent = f.alt;
    $('#fName').textContent = f.name;
    $('#fStory').textContent = f.story;
    const giant = $('#farmGiant');
    giant.textContent = f.place;
    giant.style.setProperty('--len', f.place.length);
    giant.animate(
      reduce
        ? [{ opacity: .05 }, { opacity: .16 }]
        : [{ opacity: 0, translate: '0 60px' }, { opacity: 1, translate: '0 0' }],
      { duration: reduce ? 180 : 700, easing: reduce ? 'ease-out' : 'cubic-bezier(.2,.8,.2,1)' }
    );
    // the four loudest notes
    f.v.map((v, n) => [AXES[n], v]).sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([label, v], row) => {
      const li = $('#meters').children[row];
      li.firstChild.textContent = label;
      li.setAttribute('aria-label', `${label} ${v} of 10`);
      [...li.lastChild.children].forEach((bean, n) => bean.classList.toggle('on', n < v));
    });
    Cup.farm = [FARMS, i];
    Cup.showFarm && Cup.showFarm(FARMS, i);
    if (current && current.dataset.scene === 'origins') theme(current);
    if (pulse) {
      clearTimeout(ringTimer);
      originWrap.classList.remove('ring-pulse');
      void originWrap.offsetWidth;
      originWrap.classList.add('ring-pulse');
      ringTimer = setTimeout(() => originWrap.classList.remove('ring-pulse'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 320 : 850);
    }
  }
  $('#farms').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#farms button').forEach(x => x.setAttribute('aria-pressed', x === b));
    showFarm(+b.dataset.i, true);
  });
  showFarm(0);

  /* ---------- receipts on a string (little pendulums) ---------- */
  const NOTES = [
    ['Priya', 'Monsoon Latte', 'Came for one. It is now a personality trait.'],
    ['Theo', 'Midnight Tonic', 'Fizzy coffee sounded wrong. I was the wrong one.'],
    ['Amara', 'Ube Dusk', 'My cup had my name AND a tiny doodle. Unreasonably happy.'],
    ['Jonas', 'Aceh pour-over', 'Tastes like a walk in wet woods, in the good way.'],
    ['Mei', 'Berry Riot', 'Drank it too fast. No regrets, some brain freeze.']
  ];
  const wrap = $('#receipts');
  wrap.innerHTML = NOTES.map(([who, what, note], i) => `<div class="receipt"><span>nº 0${311 + i * 17}</span><h4>${who}</h4>1 × ${what}<hr>“${note}”<div class="bars"></div></div>`).join('');
  const cards = $$('.receipt').map((el, i) => {
    const c = { el, a: (i % 2 ? 1 : -1) * 0.08, v: 0, x: 0, held: false };
    el.addEventListener('pointerenter', e => { c.v += e.movementX >= 0 ? -0.9 : 0.9; });
    el.addEventListener('pointerdown', e => { c.held = true; c.x = e.clientX; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => {
      if (!c.held) return;
      c.a = Math.max(-0.9, Math.min(0.9, c.a - (e.clientX - c.x) * 0.006)); c.x = e.clientX; c.v = 0;
    });
    el.addEventListener('pointerup', () => c.held = false);
    el.addEventListener('pointercancel', () => c.held = false);
    return c;
  });
  function hang() {
    // follow the sagging string
    cards.forEach(c => {
      const u = (c.el.offsetLeft + c.el.offsetWidth / 2) / Math.max(1, $('.string').getBoundingClientRect().width);
      c.el.style.marginTop = (6 + 112 * u * (1 - u)) + 'px';
    });
  }
  addEventListener('resize', hang);
  document.fonts.ready.then(hang);
  hang();
  let last = performance.now(), sy = scrollY;
  addFrameTask(now => {
    if (!receiptVisible) return false;
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const push = Math.max(-0.12, Math.min(0.12, (scrollY - sy) * 0.002)); sy = scrollY;
    cards.forEach((c, i) => {
      if (!c.held) {
        c.v += (-c.a * 18 - c.v * 1.1 + Math.sin(now / 900 + i) * 0.25 * !reduce) * dt + push * (i % 2 ? 1 : -1) * 0.3;
        c.a = Math.max(-0.3, Math.min(0.3, c.a + c.v * dt));
      }
      const transform = `rotate(${c.a}rad)`;
      if (c.el.style.transform !== transform) c.el.style.transform = transform;
    });
    return true;
  });

  /* ---------- visit: open/closed + coffee rings ---------- */
  const rings = [];
  $('#visit').addEventListener('click', e => {
    if (e.target.closest('a')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const ring = document.createElement('i');
    ring.className = 'ring';
    ring.style.left = e.clientX - r.left + 'px';
    ring.style.top = e.clientY - r.top + 'px';
    ring.style.rotate = Math.random() * 360 + 'deg';
    ring.style.borderTopColor = 'transparent';
    e.currentTarget.append(ring);
    rings.push(ring);
    if (rings.length > 14) rings.shift().remove();
  });
})();
