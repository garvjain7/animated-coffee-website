/* Beans section: a 3D coffee bag per farm, orbited by what the cup tastes like.
   scene.js calls window.buildOrigin() and renders it with the same renderer. */
window.buildOrigin = function (THREE, RoundedBoxGeometry, beanGeo, beanMat) {
  const group = new THREE.Group();
  group.visible = false;
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const std = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, ...o });
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };

  /* ---------- ingredients ---------- */
  const sphere = new THREE.SphereGeometry(1, 32, 24);
  const red = std('#b5101f', { roughness: 0.14, clearcoat: 1 });
  const stemMat = std('#5b6b22', { roughness: 0.7 });
  const leafMat = std('#3f7d2c', { roughness: 0.45, side: THREE.DoubleSide });
  const honey = std('#ffae1f', { roughness: 0.05, clearcoat: 1, emissive: '#7a3a00', emissiveIntensity: 0.35 });
  const choc = std('#4a2210', { roughness: 0.3, clearcoat: 0.6 });
  const petal = std('#fffaf0', { roughness: 0.5, emissive: '#8a7a66', emissiveIntensity: 0.25 });
  const pollen = std('#ffc21a', { roughness: 0.6 });
  const bark = std('#8a451c', { roughness: 0.75, side: THREE.DoubleSide });
  const nut = std('#a8662c', { roughness: 0.35, clearcoat: 0.5 });
  const nutCap = std('#d8b58a', { roughness: 0.8 });
  const anise = std('#6b3214', { roughness: 0.55 });

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.5);
  leafShape.quadraticCurveTo(0.34, -0.1, 0, 0.55);
  leafShape.quadraticCurveTo(-0.34, -0.1, 0, -0.5);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 16);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setZ(i, Math.abs(lp.getX(i)) * 0.5 - lp.getY(i) * lp.getY(i) * 0.2);
  leafGeo.computeVertexNormals();

  const drop = [];
  for (let i = 0; i <= 24; i++) {
    const a = i / 24 * Math.PI;
    drop.push(new THREE.Vector2(Math.sin(a) * 0.5 * Math.pow(Math.sin(a / 2), 1.4) + 0.0001, Math.cos(a) * 0.62));
  }
  const dropGeo = new THREE.LatheGeometry(drop.reverse(), 32);

  const lemonTex = canvasTex(256, 256, g => {
    g.fillStyle = '#ffcf1f'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.fill();
    g.fillStyle = '#ffd84a';
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      g.beginPath(); g.moveTo(128 + Math.cos(a + 0.35) * 16, 128 + Math.sin(a + 0.35) * 16);
      g.arc(128, 128, 100, a + 0.07, a + 0.63); g.fill();
    }
  });

  const make = {
    cherry() {
      const g = new THREE.Group();
      [[-0.2, -0.18, 0.25], [0.22, -0.3, 0.23]].forEach(([x, y, r]) => {
        const b = mesh(sphere, red, x, y, 0); b.scale.set(r, r * 0.94, r); g.add(b);
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y + r * 0.8, 0), new THREE.Vector3(x * 0.5, 0.28, 0), new THREE.Vector3(0.05, 0.42, 0));
        g.add(mesh(new THREE.TubeGeometry(curve, 16, 0.022, 8), stemMat));
      });
      const l = mesh(leafGeo, leafMat, 0.25, 0.44, 0); l.rotation.z = -1.2; l.scale.setScalar(0.5); g.add(l);
      return g;
    },
    leaf() { const g = new THREE.Group(); const l = mesh(leafGeo, leafMat); l.scale.setScalar(0.85); g.add(l); return g; },
    honey() { const g = new THREE.Group(); const d = mesh(dropGeo, honey); d.scale.setScalar(0.62); g.add(d); return g; },
    cocoa() {
      const g = new THREE.Group();
      g.add(mesh(new RoundedBoxGeometry(0.58, 0.58, 0.16, 4, 0.04), choc));
      g.add(mesh(new RoundedBoxGeometry(0.4, 0.4, 0.1, 4, 0.04), choc, 0, 0, 0.09));
      return g;
    },
    jasmine() {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2, p = mesh(sphere, petal, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0);
        p.scale.set(0.22, 0.11, 0.035); p.rotation.set(0, -0.25, a, 'ZYX'); g.add(p);
      }
      const c = mesh(sphere, pollen, 0, 0, 0.05); c.scale.setScalar(0.075); g.add(c);
      return g;
    },
    lemon() {
      const g = new THREE.Group();
      const face = std('#ffffff', { map: lemonTex, roughness: 0.25, clearcoat: 1 });
      const m = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 40), [std('#f7c113'), face, face]);
      m.rotation.x = Math.PI / 2; g.add(m);
      return g;
    },
    cinnamon() {
      const g = new THREE.Group();
      [[-0.07, 0, 0.09], [0.09, 0.02, 0.075]].forEach(([x, y, r]) => {
        g.add(mesh(new THREE.CylinderGeometry(r, r, 0.95, 24, 1, true, 0, 5.6), bark, x, y, 0));
        g.add(mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.93, 20, 1, true, 2, 5), bark, x, y, 0));
      });
      return g;
    },
    hazelnut() {
      const g = new THREE.Group();
      const b = mesh(sphere, nut); b.scale.set(0.25, 0.27, 0.25); g.add(b);
      const c = mesh(sphere, nutCap, 0, -0.17, 0); c.scale.set(0.19, 0.12, 0.19); g.add(c);
      const t = mesh(new THREE.ConeGeometry(0.06, 0.1, 16), nut, 0, 0.28, 0); g.add(t);
      return g;
    },
    anise() {
      const g = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, p = mesh(sphere, anise, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0);
        p.scale.set(0.21, 0.065, 0.065); p.rotation.z = a; g.add(p);
      }
      const c = mesh(sphere, nut, 0, 0, 0.03); c.scale.setScalar(0.08); g.add(c);
      return g;
    },
    bean() { const g = new THREE.Group(); const b = mesh(beanGeo, beanMat); b.scale.setScalar(0.24); g.add(b); return g; }
  };

  const RECIPES = [
    ['cherry', 'cherry', 'honey', 'cherry', 'cocoa', 'leaf', 'bean'],
    ['jasmine', 'lemon', 'jasmine', 'leaf', 'jasmine', 'honey', 'bean'],
    ['cocoa', 'cinnamon', 'honey', 'cocoa', 'hazelnut', 'cocoa', 'bean'],
    ['cinnamon', 'anise', 'hazelnut', 'leaf', 'cocoa', 'anise', 'bean']
  ];
  const COUNT = 14;
  const sets = RECIPES.map(recipe => {
    const items = Array.from({ length: COUNT }, (_, i) => {
      const o = make[recipe[i % recipe.length]]();
      o.userData = {
        a: i / COUNT * Math.PI * 2 + rnd() * 0.1,
        r: 1.78 + (i % 2) * 0.34 + rnd() * 0.12,
        s: (i % 2 ? 0.72 : 0.9) + rnd() * 0.15,
        rx: rnd() * 6, ry: rnd() * 6, ph: rnd() * 6, k: 0, v: 0, delay: i * 0.025
      };
      o.scale.setScalar(0);
      group.add(o);
      return o;
    });
    return items;
  });

  /* ---------- the bag ---------- */
  const BW = 2.0, BH = 2.85, BD = 0.82;
  const bagGeo = new THREE.BoxGeometry(BW, BH, BD, 30, 40, 10);
  const p = bagGeo.attributes.position;
  const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = x / (BW / 2), v = y / (BH / 2);
    const seal = 1 - smooth((v - 0.35) / 0.55) * 0.93;                 // pinched, sealed top
    const belly = 1 - 0.42 * Math.pow(Math.abs(u), 4) + 0.12 * Math.max(0, -v) * (1 - u * u);
    const base = 1 - smooth((-v - 0.86) / 0.14) * 0.18;
    z *= seal * belly * base;
    x *= base * (1 - 0.035 * Math.sin(smooth((v + 0.2) / 0.9) * Math.PI));
    z += Math.sin(u * 7 + v * 3) * 0.008 * (1 - Math.abs(v));          // paper creases
    p.setXYZ(i, x, y, z);
  }
  bagGeo.computeVertexNormals();

  const sideMat = std('#b8281c', { roughness: 0.52, clearcoat: 0.25 });
  const frontMat = std('#ffffff', { roughness: 0.5, clearcoat: 0.3 });
  const bag = new THREE.Group();
  bag.add(new THREE.Mesh(bagGeo, [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat]));
  const gold = std('#e8b65a', { metalness: 0.85, roughness: 0.3 });
  bag.add(mesh(new RoundedBoxGeometry(BW * 0.99, 0.09, 0.11, 3, 0.03), gold, 0, BH / 2 - 0.1, 0));
  bag.add(mesh(new RoundedBoxGeometry(BW * 0.99, 0.035, 0.09, 3, 0.012), gold, 0, BH / 2 - 0.22, 0.01));
  group.add(bag);

  const labels = [];
  function drawLabel(f) {
    return canvasTex(720, 1024, g => {
      g.fillStyle = f.bag; g.fillRect(0, 0, 720, 1024);
      // contour lines of the farm's hills
      g.strokeStyle = 'rgba(255,246,230,.2)'; g.lineWidth = 3;
      for (let k = 0; k < 9; k++) {
        g.beginPath();
        for (let x = 0; x <= 720; x += 12) g.lineTo(x, 140 + k * 34 + Math.sin(x / 95 + k * 0.55) * (26 + k * 3));
        g.stroke();
      }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#FFF6E6';
      g.font = '110px Shrikhand, Georgia, serif'; g.fillText('SLOSH', 360, 250);
      // arched paper label
      g.beginPath(); g.moveTo(90, 930); g.lineTo(90, 640); g.arc(360, 640, 270, Math.PI, 0); g.lineTo(630, 930); g.closePath(); g.fill();
      g.fillStyle = '#2A130A';
      g.font = '500 30px "DM Mono", monospace'; g.fillText(f.land.toUpperCase(), 360, 500);
      let size = 96; g.font = `${size}px Shrikhand, Georgia, serif`;
      while (g.measureText(f.place).width > 470) g.font = `${size -= 4}px Shrikhand, Georgia, serif`;
      g.fillText(f.place, 360, 600);
      g.fillStyle = f.bag;
      g.save(); g.translate(360, 735); g.rotate(0.5);
      g.beginPath(); g.ellipse(0, 0, 45, 66, 0, 0, 7); g.fill();
      g.strokeStyle = '#FFF6E6'; g.lineWidth = 12; g.lineCap = 'round';
      g.beginPath(); g.moveTo(3, -64); g.bezierCurveTo(-32, -20, 34, 22, -3, 64); g.stroke();
      g.restore();
      g.fillStyle = '#2A130A';
      g.font = '500 28px "DM Mono", monospace';
      g.fillText(f.alt.toUpperCase(), 360, 845);
      g.fillText('WHOLE BEAN · 250 G', 360, 892);
    });
  }

  const shadowTex = canvasTex(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(20,5,0,.5)'); r.addColorStop(1, 'rgba(20,5,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const shadow = mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }), 0, -BH / 2 - 0.22, 0);
  shadow.rotation.x = -Math.PI / 2;
  group.add(shadow);

  /* ---------- state ---------- */
  let want = 0, shown = -1, turn = 0, turnTo = 0, drag = 0, dragV = 0, held = false, lastX = 0, since = 9;
  let viewing = 0, viewingTo = 0;
  const stage = document.getElementById('originStage');
  stage.addEventListener('pointerdown', e => { held = true; lastX = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => { if (held) { dragV = (e.clientX - lastX) * 0.008; drag += dragV; lastX = e.clientX; } });
  stage.addEventListener('pointerup', () => held = false);
  stage.addEventListener('pointercancel', () => held = false);

  let farms = [];
  function paint(i) {
    const f = farms[i];
    frontMat.map = labels[i] || (labels[i] = drawLabel(f));
    frontMat.needsUpdate = true;
    sideMat.color.set(f.bag);
  }
  document.fonts.ready.then(() => { labels.length = 0; if (shown >= 0) paint(shown); });

  function update(dt, t, W, H, halfW, halfH, pointer, reduce) {
    const rect = stage.getBoundingClientRect();
    group.visible = !!farms.length && rect.bottom > -100 && rect.top < H + 100;
    if (!group.visible) return;

    // sit on the stage element
    const cx = ((rect.left + rect.width / 2) / W * 2 - 1) * halfW;
    const cy = (1 - (rect.top + rect.height / 2) / H * 2) * halfH;
    const s = Math.min(rect.height / H * 2 * halfH / 4.6, rect.width / W * 2 * halfW / 4.9) * 0.88;
    group.position.set(cx, cy, 0);
    group.scale.setScalar(s);

    if (shown !== want) {
      if (shown < 0) { shown = want; paint(shown); }
      else if (turnTo - turn < Math.PI) { shown = want; paint(shown); }   // swap while the back faces us
      since = 0;
    }
    since += dt;
    turn += (turnTo - turn) * (1 - Math.exp(-dt * 5));
    viewing = reduce ? viewingTo : viewing + (viewingTo - viewing) * (1 - Math.exp(-dt * 7));
    if (!held) { drag += dragV; dragV *= Math.exp(-dt * 5); drag -= drag * (1 - Math.exp(-dt * 1.4)); }
    bag.rotation.set(0.02 - pointer.y * 0.06, turn + drag + pointer.x * 0.28 + Math.sin(t * 0.6) * 0.16 + viewing * Math.PI, Math.sin(t * 0.8) * 0.025);
    bag.scale.setScalar(1 - viewing * 0.38);
    bag.position.y = reduce ? 0 : Math.sin(t * 1.3) * 0.07;

    sets.forEach((items, n) => items.forEach(o => {
      const u = o.userData;
      const goal = n === shown && since > u.delay ? 1 : 0;
      u.v += ((goal - u.k) * 90 - u.v * 11) * dt;   // springy burst
      u.k = Math.max(0, u.k + u.v * dt);
      o.visible = u.k > 0.01;
      if (!o.visible) return;
      const a = u.a + (reduce ? 0 : t * 0.16) + drag * 0.6;
      const r = u.r * Math.min(1.15, u.k);
      // a ring around the bag in the viewing plane, so nothing ever covers the label
      o.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.94 + Math.sin(t * 1.4 + u.ph) * 0.07, Math.sin(a * 2 + u.ph) * 0.45);
      o.rotation.set(Math.sin(t * 0.7 + u.ph) * 0.5 + u.rx * 0.08, t * 0.45 + u.ry, Math.sin(t * 0.5 + u.rx) * 0.7);
      o.scale.setScalar(u.s * u.k);
    }));
  }

  return {
    group,
    update,
    setViewing(active) { viewingTo = active ? 1 : 0; },
    select(list, i) {
      farms = list;
      if (i !== want) turnTo += Math.PI * 2;
      want = i;
    }
  };
};
