/* Page behaviour: loader, scroll, drink lab, flavour shapes, receipts, bag. */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const Cup = window.Cup;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = n => '$' + n.toFixed(2);

  /* ---------- split headline into letters ---------- */
  let ci = 0;
  $$('.split').forEach(el => {
    el.innerHTML = [...el.textContent].map(c => `<span class="ch" style="--i:${ci++}" aria-hidden="true">${c}</span>`).join('');
  });

  /* ---------- loader ---------- */
  const start = performance.now();
  (function load() {
    const t = performance.now() - start;
    const done = Cup.ready || Cup.failed || t > 7000;
    const pct = done && t > 900 ? 100 : Math.min(92, Math.round(t / 14));
    $('#loaderPct').textContent = pct;
    $('#loaderFill').style.height = pct + '%';
    if (pct === 100) {
      setTimeout(() => { $('#loader').classList.add('done'); document.body.classList.add('ready'); }, 250);
    } else setTimeout(load, 60);
  })();

  /* ---------- section theme + 3D mode ---------- */
  const sections = $$('[data-scene]');
  let labColor = null, farmTheme = null, current = null;
  function theme(sec) {
    const farmSec = sec.dataset.scene === 'origins' && farmTheme;
    const bg = sec.dataset.scene === 'lab' && labColor ? labColor : farmSec ? farmTheme.bg : sec.dataset.bg;
    document.body.style.setProperty('--bg', bg);
    document.body.style.setProperty('--ink', farmSec ? farmTheme.ink : sec.dataset.ink);
    document.body.classList.toggle('lab-active', sec.dataset.scene === 'lab');
  }

  const steps = $$('.step');
  let stepNow = 0;
  function onScroll() {
    const mid = innerHeight * 0.5;
    const sec = sections.find(s => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (sec && sec !== current) { current = sec; theme(sec); }
    let mode = current ? current.dataset.scene : 'hero';
    // hand the glass over as soon as the next section starts covering it
    const o = $('#guests').getBoundingClientRect(), v = $('#visit').getBoundingClientRect();
    if (o.top < innerHeight * 0.75 && v.top > mid) mode = 'off';
    Cup.mode = mode;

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
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- gauges + marquee + mega type ---------- */
  const track = $('[data-ticker]');
  track.innerHTML += track.innerHTML;
  let tx = 0, lastY = scrollY, boost = 0;
  const megaSpans = $$('.mega span');
  (function tick() {
    const lvl = Cup.level || 0;
    $('#gMl').textContent = Math.round(lvl * 420);
    const p = Cup.ritual;
    $('#gTemp').textContent = p < 0.26 ? -6 : Math.round(-6 + 11 * Math.min(1, (p - 0.26) / 0.2) - 1 * Math.max(0, p - 0.5) * 4);
    const coffee = Math.min(1, Math.max(0, (p - 0.26) / 0.21)), milk = Math.min(1, Math.max(0, (p - 0.52) / 0.2));
    $('#gStr').textContent = Math.round(coffee * (100 - milk * 42));

    boost += (Math.abs(scrollY - lastY) - boost) * 0.08; lastY = scrollY;
    if (!reduce) tx -= 0.8 + boost * 0.35;
    const half = track.scrollWidth / 2;
    if (-tx > half) tx += half;
    track.style.transform = `translateX(${tx}px)`;

    const v = $('#visit').getBoundingClientRect();
    if (v.top < innerHeight && !reduce) {
      const d = Math.max(0, v.top / innerHeight);
      megaSpans.forEach((el, i) => el.style.translate = `${d * (i % 2 ? -1 : 1) * 30}vw 0`);
    }
    requestAnimationFrame(tick);
  })();

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.15 });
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
    { name: 'Monsoon Latte', price: 5.6, bg: '#FF5A1F', desc: 'Double ristretto, jaggery syrup and cold milk in a slow storm.', coffee: '#2b0f04', mid: '#a8521c', milk: '#f0d3a6', foam: '#fbeacb', milkRatio: 0.55, foamAmt: 0.6 },
    { name: 'Midnight Tonic', price: 5.2, bg: '#7D8CFF', desc: '18-hour cold brew over sparkling tonic with a blood-orange edge.', coffee: '#160500', mid: '#7a2a06', milk: '#e8892c', foam: '#ffd9a0', milkRatio: 0.42, foamAmt: 0.05 },
    { name: 'Matcha Eclipse', price: 6.1, bg: '#F2B8C6', desc: 'Ceremonial matcha under a floating shot. Half sunrise, half 3 a.m.', coffee: '#33170a', mid: '#8d9b35', milk: '#cfe08a', foam: '#eef5c9', milkRatio: 0.7, foamAmt: 0.35 },
    { name: 'Berry Riot', price: 5.9, bg: '#FFC857', desc: 'Strawberry compote, oat milk and an espresso that picks a fight.', coffee: '#3a0d10', mid: '#c2314a', milk: '#ffc9c4', foam: '#ffe9e4', milkRatio: 0.66, foamAmt: 0.55 },
    { name: 'Ube Dusk', price: 6.0, bg: '#B9E3C6', desc: 'Purple yam cream, coconut and a dark roast sinking through it.', coffee: '#24100f', mid: '#6b3d8f', milk: '#c7a6ee', foam: '#efe3ff', milkRatio: 0.68, foamAmt: 0.7 }
  ];
  const extras = new Set();
  let pick = 0;
  const list = $('#drinks');
  list.innerHTML = DRINKS.map((d, i) => `<li><button data-i="${i}" aria-pressed="${i === 0}" style="--c:${d.mid}"><span class="dot"></span><strong>${d.name}</strong><span class="price">${money(d.price)}</span></button></li>`).join('');

  const price = () => DRINKS[pick].price + $$('#extras [aria-pressed="true"]').reduce((a, b) => a + +b.dataset.p, 0);
  function apply() {
    const d = DRINKS[pick];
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
  }
  list.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    pick = +b.dataset.i;
    $$('#drinks button').forEach(x => x.setAttribute('aria-pressed', x === b));
    labColor = DRINKS[pick].bg;
    if (current && current.dataset.scene === 'lab') theme(current);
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
  $('#cupName').addEventListener('input', e => { Cup.setName(e.target.value.trim()); Cup.shake(0.02); });
  apply();

  /* ---------- bag ---------- */
  const bag = [];
  const drawer = $('#drawer');
  const openBag = o => { drawer.classList.toggle('open', o); drawer.setAttribute('aria-hidden', !o); };
  function drawBag() {
    $('#bagCount').textContent = bag.length;
    $('#bagTotal').textContent = money(bag.reduce((a, b) => a + b.price, 0));
    const ul = $('#bagList');
    ul.textContent = '';
    if (!bag.length) ul.innerHTML = '<li>Nothing poured yet.</li>';
    bag.forEach((item, i) => {
      const li = document.createElement('li');
      const left = document.createElement('div'), right = document.createElement('div');
      left.innerHTML = '<strong></strong><small></small>';
      left.firstChild.textContent = item.name;
      left.lastChild.textContent = item.detail;
      right.innerHTML = `${money(item.price)}<br><button data-i="${i}">remove</button>`;
      li.append(left, right);
      ul.append(li);
    });
  }
  $('#addBtn').addEventListener('click', e => {
    const who = $('#cupName').value.trim();
    bag.push({ name: DRINKS[pick].name, price: price(), detail: [who && 'for ' + who, ...extras].filter(Boolean).join(' · ') });
    $('#orderNo').textContent = String(427 + bag.length).padStart(4, '0');
    $('#checkNote').textContent = '';
    Cup.shake(0.3); Cup.splash();
    // a bean hops from the button into the bag
    const from = e.currentTarget.getBoundingClientRect(), to = $('#bagBtn').getBoundingClientRect();
    const bean = document.createElement('i');
    bean.className = 'fly';
    document.body.append(bean);
    const x0 = from.left + from.width / 2, y0 = from.top, x1 = to.left + to.width / 2, y1 = to.top;
    bean.animate([
      { transform: `translate(${x0}px,${y0}px) rotate(0)` },
      { transform: `translate(${(x0 + x1) / 2}px,${Math.min(y0, y1) - 140}px) rotate(360deg)`, offset: 0.5 },
      { transform: `translate(${x1}px,${y1}px) rotate(720deg) scale(.4)` }
    ], { duration: 750, easing: 'cubic-bezier(.4,0,.6,1)' }).onfinish = () => {
      bean.remove(); drawBag();
      const b = $('#bagBtn'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    };
  });
  $('#bagBtn').addEventListener('click', () => openBag(!drawer.classList.contains('open')));
  $('#closeBag').addEventListener('click', () => openBag(false));
  addEventListener('keydown', e => e.key === 'Escape' && openBag(false));
  $('#bagList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    bag.splice(+b.dataset.i, 1); drawBag();
  });
  $('#checkout').addEventListener('click', () => {
    $('#checkNote').textContent = bag.length ? 'Demo site — no payment is taken.' : 'Add a drink first.';
  });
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
  function showFarm(i) {
    const f = FARMS[i];
    farmTheme = f;
    $('#fAlt').textContent = f.alt;
    $('#fName').textContent = f.name;
    $('#fStory').textContent = f.story;
    const giant = $('#farmGiant');
    giant.textContent = f.place;
    giant.style.setProperty('--len', f.place.length);
    giant.animate([{ opacity: 0, translate: '0 60px' }, { opacity: 1, translate: '0 0' }], { duration: 700, easing: 'cubic-bezier(.2,1.4,.4,1)' });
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
  }
  $('#farms').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#farms button').forEach(x => x.setAttribute('aria-pressed', x === b));
    showFarm(+b.dataset.i);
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
  (function swing(now = performance.now()) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const push = Math.max(-0.12, Math.min(0.12, (scrollY - sy) * 0.002)); sy = scrollY;
    cards.forEach((c, i) => {
      if (!c.held) {
        c.v += (-c.a * 18 - c.v * 1.1 + Math.sin(now / 900 + i) * 0.25 * !reduce) * dt + push * (i % 2 ? 1 : -1) * 0.3;
        c.a = Math.max(-0.3, Math.min(0.3, c.a + c.v * dt));
      }
      c.el.style.transform = `rotate(${c.a}rad)`;
    });
    requestAnimationFrame(swing);
  })();

  /* ---------- visit: open/closed + coffee rings ---------- */
  const d = new Date(), weekend = d.getDay() % 6 === 0;
  const [o, c] = weekend ? [8, 21] : [7, 19];
  const open = d.getHours() >= o && d.getHours() < c;
  const st = $('#status');
  st.textContent = open ? `Open now — last pour at ${c}:00` : `Closed right now — kettle’s back on at ${d.getHours() < o ? o : ([5, 6].includes(d.getDay()) ? 8 : 7)}:00`;
  if (!open) st.style.setProperty('--dot', '#d8431f');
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
