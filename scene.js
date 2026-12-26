import { addFrameTask } from './frame-loop.js';

/* The 3D glass: liquid, ice, pour stream, straw, beans.
   app.js talks to it through window.Cup. Classic script + dynamic import,
   so index.html also works when opened straight from disk. */

  const Cup = window.Cup;
  const drink = { ...Cup.drink };
  function startScene() {
    return Promise.all([
      import('three'),
      import('three/addons/environments/RoomEnvironment.js'),
      import('three/addons/geometries/RoundedBoxGeometry.js')
    ]).then(([T, env, box]) => build(T, env.RoomEnvironment, box.RoundedBoxGeometry));
  }
  window.startSloshScene = startScene;
  function build(THREE, RoomEnvironment, RoundedBoxGeometry) {
    const canvas = document.getElementById('scene');
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 1.6, 12);
    camera.lookAt(0, 0, 0);

    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.75;
    const key = new THREE.DirectionalLight('#fff1dc', 2.2);
    key.position.set(-4, 5, 6);
    const rim = new THREE.DirectionalLight('#ff8a4a', 2.5);
    rim.position.set(5, 1, -4);
    scene.add(key, rim);

    const cup = new THREE.Group();
    scene.add(cup);

    const R0 = 0.72, R1 = 1.04, BOT = -1.5, TOP = 1.5;
    const radiusAt = y => R0 + (R1 - R0) * (y - BOT) / (TOP - BOT);
    const Y0 = -1.42, SPAN = 2.62;   // liquid floor and full height

    // uniforms shared by everything that has to respect the liquid surface
    const U = {
      uTime: { value: 0 },
      uLevel: { value: 0 },
      uTilt: { value: new THREE.Vector2() },
      uWave: { value: 0.02 },
      uInv: { value: new THREE.Matrix4() }
    };
    const surfaceGLSL = `
      uniform float uTime, uLevel, uWave; uniform vec2 uTilt;
      float surfaceY(vec2 p){
        return uLevel + dot(uTilt, p)
          + uWave * (sin(p.x*5.0 + uTime*4.0) + sin(p.y*6.0 - uTime*3.1)) * .5;
      }`;
    const noiseGLSL = `
      float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float noise(vec3 x){
        vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
      float fbm(vec3 p){ return noise(p)*.55 + noise(p*2.1)*.3 + noise(p*4.3)*.15; }`;

    /* ---------- liquid ---------- */
    const icePos = Array.from({ length: 6 }, () => new THREE.Vector3(0, -9, 0));
    const liquidMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...U,
        uCoffee: { value: new THREE.Color(drink.coffee) },
        uMid: { value: new THREE.Color(drink.mid) },
        uMilk: { value: new THREE.Color(drink.milk) },
        uFoam: { value: new THREE.Color(drink.foam) },
        uRatio: { value: 0.5 }, uFoamAmt: { value: 0.5 }, uSwirl: { value: 1 },
        uIce: { value: icePos }
      },
      vertexShader: `
        varying vec3 vP; varying vec3 vN; varying vec3 vView;
        void main(){
          vP = position;
          vN = normalize(normalMatrix*normal);
          vec4 mv = modelViewMatrix*vec4(position,1.0);
          vView = -mv.xyz;
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform vec3 uCoffee, uMid, uMilk, uFoam, uIce[6];
        uniform float uRatio, uFoamAmt, uSwirl;
        uniform mat4 uInv;
        varying vec3 vP; varying vec3 vN; varying vec3 vView;
        ${surfaceGLSL}
        ${noiseGLSL}
        void main(){
          float top = surfaceY(vP.xz);
          if (vP.y > top || uLevel < ${(Y0 + 0.02).toFixed(3)}) discard;
          vec3 col;
          if (gl_FrontFacing) {
            float h = clamp((vP.y - (${Y0})) / max(uLevel - (${Y0}), .05), 0.0, 1.0);
            float ang = atan(vP.x, vP.z);
            vec3 q = vec3(cos(ang + vP.y*.9)*1.6, vP.y*1.3 - uTime*.05, sin(ang + vP.y*.9)*1.6);
            float warp = fbm(q + fbm(q*1.7 + uTime*.07)*1.8);
            float b = uRatio*1.3 - .3;
            float m = smoothstep(b - .26, b + .26, h + (warp - .5)*1.7*uSwirl);
            col = m < .5 ? mix(uMilk, uMid, m*2.0) : mix(uMid, uCoffee, m*2.0 - 1.0);
            // milk ribbons falling through the coffee
            float rib = smoothstep(.14, .0, abs(fbm(q*vec3(1.3,.9,1.3) + warp*2.2 + 4.0) - .5));
            col = mix(col, uMilk, rib * m * uSwirl * step(.02, uRatio) * .28);
            // ice ghosting through the liquid
            for (int i=0;i<6;i++){
              float d = distance(vP, uIce[i]);
              col = mix(col, vec3(1.0,.86,.64), smoothstep(.6,.25,d)*.34);
            }
            float foamH = .02 + uFoamAmt*.24;
            float edge = top - foamH + (noise(vP*7.0) - .5)*.09;
            float f = smoothstep(edge - .03, edge + .03, vP.y) * step(.01, uFoamAmt);
            col = mix(col, uFoam*(.9 + .14*noise(vP*26.0)), f);
            vec3 n = normalize(vN), v = normalize(vView);
            float facing = clamp(dot(n, v), 0.0, 1.0);
            col *= .42 + .68*pow(facing, .55);
            col += uMid * pow(1.0 - facing, 2.0) * .35;
          } else {
            // seen from above: find where the view ray crosses the surface, paint latte art there
            vec3 cam = (uInv*vec4(cameraPosition,1.0)).xyz;
            vec3 d = normalize(vP - cam);
            float t = (uLevel + dot(uTilt, cam.xz) - cam.y) / (d.y - dot(uTilt, d.xz));
            vec2 p = (cam + d*t).xz;
            float r = length(p), a = atan(p.y, p.x);
            float swirl = sin(a*2.0 + r*11.0 - uTime*.6 + fbm(vec3(p*3.0, uTime*.1))*4.0);
            vec3 base = mix(uCoffee, uMid, .55 + .45*uRatio);
            base = mix(base, uFoam, uFoamAmt);
            col = mix(base, mix(uMid, uFoam, .5), smoothstep(.2,.9,swirl)*.55*smoothstep(1.0,.2,r));
            col *= 1.0 - .18*smoothstep(.65,1.0,r);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`
    });
    const liqH = 2.85;
    const liqGeo = new THREE.CylinderGeometry(radiusAt(Y0 + liqH) * 0.945, radiusAt(Y0) * 0.945, liqH, 96, 1, false);
    liqGeo.translate(0, Y0 + liqH / 2, 0);
    const liquid = new THREE.Mesh(liqGeo, liquidMat);
    cup.add(liquid);

    /* ---------- glass ---------- */
    const glassMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime },
      vertexShader: liquidMat.vertexShader,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vP; varying vec3 vN; varying vec3 vView;
        ${noiseGLSL}
        void main(){
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 v = normalize(vView);
          float fr = pow(1.0 - abs(dot(n,v)), 2.4);
          float ang = atan(vP.x, vP.z);
          float s = smoothstep(.09,.0,abs(ang+.78))*.55 + smoothstep(.025,.0,abs(ang+.56))*.8 + smoothstep(.2,.0,abs(ang-1.05))*.2;
          s *= smoothstep(-1.5,-1.0,vP.y)*smoothstep(1.5,.9,vP.y);
          // condensation beads
          vec2 g = vec2(ang*17.0, vP.y*15.0);
          vec2 id = floor(g), f = fract(g) - .5;
          float h = hash(vec3(id, 2.0));
          f += (vec2(hash(vec3(id,5.0)), hash(vec3(id,9.0))) - .5)*.55;
          float rad = .08 + .2*h;
          float bead = step(.55, h) * smoothstep(rad, rad*.6, length(f)) * smoothstep(.95,.3,vP.y);
          float glint = step(.55, h) * smoothstep(rad*.45, .0, length(f - vec2(-.35,.35)*rad));
          float alpha = fr*.55 + s*.75 + bead*.16 + glint*.8*smoothstep(.95,.3,vP.y) + .025;
          if (!gl_FrontFacing) alpha *= .35;
          vec3 col = mix(vec3(1.0,.93,.83), vec3(1.0), clamp(s + glint,0.0,1.0));
          col = mix(col, vec3(.55,.28,.12), fr*.45*(1.0 - s));
          gl_FragColor = vec4(col, clamp(alpha,0.0,.92));
          #include <colorspace_fragment>
        }`
    });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(R1, R0, TOP - BOT, 96, 1, true), glassMat);
    shell.renderOrder = 10;
    cup.add(shell);
    const plastic = new THREE.MeshPhysicalMaterial({ color: '#fff6ea', roughness: 0.08, transparent: true, opacity: 0.42, clearcoat: 1 });
    const lip = new THREE.Mesh(new THREE.TorusGeometry(R1, 0.034, 16, 96), plastic);
    lip.rotation.x = Math.PI / 2; lip.position.y = TOP; lip.renderOrder = 11;
    const foot = new THREE.Mesh(new THREE.TorusGeometry(R0 - 0.015, 0.045, 12, 96), plastic);
    foot.rotation.x = Math.PI / 2; foot.position.y = BOT; foot.renderOrder = 11;
    cup.add(lip, foot);

    /* ---------- printed label ---------- */
    const lc = document.createElement('canvas'); lc.width = 1024; lc.height = 640;
    const g = lc.getContext('2d');
    const labelTex = new THREE.CanvasTexture(lc);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.anisotropy = 4;
    Cup._label = function () {
      g.clearRect(0, 0, 1024, 640);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#FFF6E6';
      g.shadowColor = 'rgba(40,10,0,.55)'; g.shadowBlur = 18;
      g.save(); g.translate(512, 190); g.rotate(0.5);
      g.beginPath(); g.ellipse(0, 0, 82, 118, 0, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0; g.globalCompositeOperation = 'destination-out';
      g.lineWidth = 22; g.lineCap = 'round'; g.beginPath();
      g.moveTo(6, -120); g.bezierCurveTo(-60, -40, 62, 40, -6, 120); g.stroke();
      g.restore();
      const name = Cup.name;
      let size = 150;
      g.font = `${size}px Shrikhand, Georgia, serif`;
      while (g.measureText(name).width > 760 && size > 50) g.font = `${size -= 6}px Shrikhand, Georgia, serif`;
      g.shadowBlur = 18; g.fillText(name, 512, 440);
      g.font = '500 46px "DM Mono", monospace';
      g.fillText('POURED BY YOU', 512, 565);
      labelTex.needsUpdate = true;
    };
    Cup._label();
    document.fonts.ready.then(Cup._label);
    const labelGeo = new THREE.CylinderGeometry(radiusAt(0.55) + 0.006, radiusAt(-0.85) + 0.006, 1.4, 64, 1, true, -1.05, 2.1);
    labelGeo.translate(0, -0.15, 0);
    const label = new THREE.Mesh(labelGeo, new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, depthWrite: false, toneMapped: false }));
    label.renderOrder = 12;
    cup.add(label);

    /* ---------- ice (clipped at the liquid surface) ---------- */
    function clipBelow(mat) {
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = 'uniform mat4 uInv; varying vec3 vCupP;\n' + sh.vertexShader.replace('#include <project_vertex>',
          `#include <project_vertex>
           vec4 wp = vec4(transformed,1.0);
           #ifdef USE_INSTANCING
             wp = instanceMatrix*wp;
           #endif
           vCupP = (uInv*modelMatrix*wp).xyz;`);
        sh.fragmentShader = 'varying vec3 vCupP;\n' + surfaceGLSL + '\n' + sh.fragmentShader.replace('void main() {',
          `void main() {
           if (uLevel > ${(Y0 + 0.02).toFixed(3)} && vCupP.y < surfaceY(vCupP.xz) - .015) discard;`);
      };
      return mat;
    }
    const iceMat = clipBelow(new THREE.MeshPhysicalMaterial({
      color: '#fffaf2', roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true,
      opacity: 0.62, envMapIntensity: 2.6, emissive: '#d9b08a', emissiveIntensity: 0.3
    }));
    const iceGeo = new RoundedBoxGeometry(0.58, 0.58, 0.58, 5, 0.13);
    const iceSpots = [[-0.42, 0.18], [0.36, 0.34], [0.12, -0.42], [-0.3, -0.34], [0.46, -0.14], [-0.04, 0.12]];
    const ices = iceSpots.map(([x, z], i) => {
      const m = new THREE.Mesh(iceGeo, iceMat);
      m.userData = { x, z, seed: i * 1.7, y: 5, v: 0, on: false };
      m.visible = false;
      cup.add(m);
      return m;
    });

    /* ---------- straw ---------- */
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d');
    sg.fillStyle = '#FFF4E0'; sg.fillRect(0, 0, 128, 128);
    sg.fillStyle = '#FF5A1F'; sg.fillRect(0, 0, 128, 64);
    const strawTex = new THREE.CanvasTexture(sc);
    strawTex.colorSpace = THREE.SRGBColorSpace;
    strawTex.wrapS = strawTex.wrapT = THREE.RepeatWrapping;
    strawTex.repeat.set(1, 9);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 3.6, 20), clipBelow(new THREE.MeshStandardMaterial({ map: strawTex, roughness: 0.35 })));
    cup.add(straw);

    /* ---------- pour stream + droplets ---------- */
    const streamMat = new THREE.MeshStandardMaterial({ color: drink.coffee, roughness: 0.12, metalness: 0.05 });
    streamMat.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float w = 1.0 + .22*sin(position.y*9.0 + uTime*22.0) + .12*sin(position.y*23.0 + uTime*31.0);
         transformed.xz *= w;
         transformed.x += sin(position.y*2.2 + uTime*7.0)*.025;`);
    };
    const streamGeo = new THREE.CylinderGeometry(0.075, 0.055, 1, 20, 60, true);
    streamGeo.translate(0, 0.5, 0);
    const stream = new THREE.Mesh(streamGeo, streamMat);
    stream.visible = false;
    cup.add(stream);

    const DROPS = 90;
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.12 }), DROPS);
    drops.frustumCulled = false;
    const dp = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0 }));
    cup.add(drops);
    const dummy = new THREE.Object3D();
    let dropCursor = 0;
    function emit(n, y, color, power) {
      for (let k = 0; k < n; k++) {
        const i = dropCursor = (dropCursor + 1) % DROPS;
        const d = dp[i], a = Math.random() * Math.PI * 2, r = Math.random() * 0.45 * power;
        d.p.set(Math.cos(a) * r, y, Math.sin(a) * r);
        d.v.set(Math.cos(a) * (0.4 + Math.random()) * power, (1.8 + Math.random() * 2.6) * power, Math.sin(a) * (0.4 + Math.random()) * power);
        d.life = 1; d.s = 0.016 + Math.random() * 0.032;
        drops.setColorAt(i, color);
      }
      drops.instanceColor.needsUpdate = true;
    }

    /* ---------- soft contact shadow ---------- */
    const hc = document.createElement('canvas'); hc.width = hc.height = 128;
    const hg = hc.getContext('2d');
    const grd = hg.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(30,8,0,.55)'); grd.addColorStop(1, 'rgba(30,8,0,0)');
    hg.fillStyle = grd; hg.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = BOT - 0.06;
    shadow.renderOrder = -1;
    cup.add(shadow);

    /* ---------- coffee beans ---------- */
    const beanGeo = new THREE.SphereGeometry(1, 48, 36);
    const bp = beanGeo.attributes.position;
    const colors = [];
    for (let i = 0; i < bp.count; i++) {
      let x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      let crease = 0;
      if (z > 0) {
        const dx = x - 0.16 * Math.sin(y * 3.1);
        crease = Math.exp(-dx * dx / 0.011) * Math.max(0, 1 - Math.pow(Math.abs(y), 6));
        z = z * 0.62 - crease * 0.34;
      }
      bp.setXYZ(i, x * 0.74, y, z * 0.58);
      const c = new THREE.Color('#6a3418').lerp(new THREE.Color('#1d0a03'), crease);
      colors.push(c.r, c.g, c.b);
    }
    beanGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    beanGeo.computeVertexNormals();
    const BEANS = 34;
    const beans = new THREE.InstancedMesh(beanGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35 }), BEANS);
    beans.frustumCulled = false;
    scene.add(beans);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bd = Array.from({ length: BEANS }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: side * (0.24 + rnd() * 0.78), y: rnd() * 2 - 1, z: -3.5 + rnd() * 5.5,
        s: 0.1 + rnd() * 0.12, rx: rnd() * 6, ry: rnd() * 6, spin: 0.15 + rnd() * 0.6, ph: rnd() * 6,
        ox: 0, oy: 0
      };
    });

    let origin = null, originLoading = false, originFailed = false;
    function loadOrigin() {
      if (origin || originLoading || originFailed) return;
      originLoading = true;
      import('./origin.js').then(() => {
        origin = window.buildOrigin(THREE, RoundedBoxGeometry, beanGeo, beans.material);
        scene.add(origin.group);
        Cup.showFarm = (list, i) => origin.select(list, i);
        Cup.setOriginViewing = active => origin.setViewing(active);
        if (Cup.farm) origin.select(...Cup.farm);
      }).catch(() => { originLoading = false; originFailed = true; });
    }

    /* ---------- sizing, pointer ---------- */
    let W = 1, H = 1, halfW = 1, halfH = 1;
    function resize() {
      W = innerWidth; H = innerHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      halfH = Math.tan(THREE.MathUtils.degToRad(15)) * camera.position.length();
      halfW = halfH * camera.aspect;
    }
    addEventListener('resize', resize);
    resize();

    const mouse = { x: 0, y: 0, px: 9, py: 9 };
    let dragging = false, lastX = 0, spinV = 0, spin = 0;
    const screen = { x: 0, y: 0, r: 0 };
    const overGlass = e => Math.abs(e.clientX - screen.x) < screen.r && Math.abs(e.clientY - screen.y) < screen.r * 1.5;
    addEventListener('pointermove', e => {
      mouse.px = e.clientX / W * 2 - 1;
      mouse.py = -(e.clientY / H * 2 - 1);
      if (dragging) {
        const dx = e.clientX - lastX; lastX = e.clientX;
        spinV += dx * 0.0016;
        Cup.shake(dx * 0.0035);
      }
      canvas.dataset.over = overGlass(e) ? '1' : '';
    });
    addEventListener('pointerdown', e => {
      if (e.target.closest('a,button,input,.receipt,.drawer') || Cup.mode === 'off' || Cup.mode === 'origins' || !overGlass(e)) return;
      dragging = true; lastX = e.clientX;
      Cup.shake(0.12); Cup.splash();
    });
    addEventListener('pointerup', () => dragging = false);
    addEventListener('pointercancel', () => dragging = false);
    let lastScroll = scrollY, scrollActiveUntil = 0;
    addEventListener('scroll', () => { scrollActiveUntil = performance.now() + 90; }, { passive: true });

    /* ---------- where the glass sits in each section ---------- */
    const heroElement = document.querySelector('.hero');
    const labGrid = document.querySelector('.lab-grid');
    const labStage = document.getElementById('labStage');
    function stagePose(el, topOverride) {
      const r = el.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(el).paddingTop) || 0;
      const h = r.height - pad;
      const top = topOverride ?? r.top;
      const cx = (r.left + r.width / 2) / W * 2 - 1;
      const cy = -((top + pad + h * 0.56) / H * 2 - 1);
      return [cx, cy, Math.min(h * 0.62, r.width * 1.1, H * 0.62) / H];
    }
    function pose() {
      const narrow = W < 760, m = Cup.mode;
      // x, y in half-viewport units, height as a fraction of the viewport
      // One continuous scroll path crosses the ticker and menu heading.
      // Use the same endpoints in both directions, including before lab becomes active.
      const heroBottom = heroElement.getBoundingClientRect().bottom;
      const gridTop = labGrid.getBoundingClientRect().top;
      const startLine = H * 0.78, endLine = H * (narrow ? 0.08 : 0.20);
      if (heroBottom <= startLine && gridTop >= endLine) {
        const distance = gridTop - heroBottom + startLine - endLine;
        const progress = Math.min(1, Math.max(0, (startLine - heroBottom) / Math.max(1, distance)));
        const eased = progress * progress * (3 - 2 * progress);
        const from = narrow ? [0, 0, 0.34] : [0, -0.14, 0.53];
        const to = stagePose(labStage, endLine);
        const result = from.map((v, i) => v + (to[i] - v) * eased);
        // Match the menu stage's scroll velocity at the handoff. Its top moves
        // one pixel per scroll pixel until the sticky stage reaches its edge.
        result[1] += (progress ** 3 - progress ** 2) * (2 * distance / H);
        return result;
      }
      if (m === 'hero') return narrow ? [0, 0.0, 0.34] : [0, -0.14, 0.53];
      if (m === 'ritual') return narrow ? [0, 0.2, 0.34] : [0.2, -0.1, 0.55];
      if (m === 'lab' || m === 'visit') {
        const el = document.getElementById(m === 'lab' ? 'labStage' : 'visitStage');
        if (m === 'lab') return stagePose(el);
        const r = el.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(el).paddingTop) || 0;   // room for the nav
        const h = r.height - pad;
        const cx = (r.left + r.width / 2) / W * 2 - 1;
        const cy = -((r.top + pad + h * 0.56) / H * 2 - 1);
        if (m === 'visit' && !narrow) {   // big enough to hold its own beside the headline
          return [cx, -((r.top + h * 0.58) / H * 2 - 1), Math.min(h * 0.69, r.width * 1.15, H * 0.64) / H];
        }
        return [cx, cy, Math.min(h * 0.62, r.width * 1.1, H * 0.62) / H];
      }
      return [1.9, 0, 0.5];
    }

    const cur = { x: 0, y: -1.8, s: 0.4, fill: 0, ratio: 0.5, foam: 0, straw: 0 };
    const cols = {
      coffee: new THREE.Color(drink.coffee), mid: new THREE.Color(drink.mid),
      milk: new THREE.Color(drink.milk), foam: new THREE.Color(drink.foam)
    };
    const tmpC = new THREE.Color();
    let tx = 0, txv = 0, tz = 0, tzv = 0, agit = 0;
    let prevMode = 'hero', t = 0, last = performance.now(), lastIce = 0, beanAlpha = 1;
    const beanTextZones = [...document.querySelectorAll('.hero-note, .nav, .stamp')];
    const beanPoint = new THREE.Vector3();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    function want() {
      const d = Cup.drink;
      if (Cup.mode !== 'ritual') return { fill: d.fill, ratio: d.milkRatio, foam: d.foamAmt, ice: d.ice, straw: d.straw, pour: null, swirl: 1 };
      const p = Cup.ritual, seg = (a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
      const ice = Math.min(6, Math.floor(seg(0.01, 0.2) * 6.99));
      const coffee = seg(0.26, 0.47), milk = seg(0.52, 0.72), top = seg(0.77, 0.9);
      return {
        fill: coffee * 0.44 + milk * 0.42 + top * 0.04,
        ratio: milk * 0.6,
        foam: top * 0.85,
        ice, straw: p > 0.86 ? 1 : 0,
        pour: coffee > 0 && coffee < 1 ? 'coffee' : milk > 0 && milk < 1 ? 'milk' : null,
        swirl: 1
      };
    }

    let stopFrame = null, lost = false, quality = 0, slow = 0, lastDraw = 0;
    const fullDropGeometry = drops.geometry;
    const lowDropGeometry = new THREE.SphereGeometry(1, 6, 4);
    function schedule() {
      if (!stopFrame && !document.hidden && !lost && Cup.mode !== 'off') {
        last = performance.now();
        stopFrame = addFrameTask(frame);
      }
    }
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault(); lost = true; Cup.ready = false;
      stopFrame?.(); stopFrame = null; window.sloshFallback();
    });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; schedule(); });
    addEventListener('slosh-mode', () => {
      if (Cup.mode === 'off') { stopFrame?.(); stopFrame = null; }
      else schedule();
    });
    function frame(now) {
      if (document.hidden || lost || Cup.mode === 'off') { stopFrame = null; return false; }
      if (quality && now - lastDraw < 32) return;
      const elapsed = lastDraw ? now - lastDraw : 0;
      lastDraw = now;
      if (!quality && elapsed > 24 && elapsed < 500) slow++;
      else if (!quality) slow = Math.max(0, slow - 2);
      if (!quality && slow > 45) {
        quality = 1;
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
        renderer.setSize(W, H, false);
        beans.count = 12;
        drops.geometry = lowDropGeometry;
        const shellParams = shell.geometry.parameters;
        shell.geometry.dispose();
        shell.geometry = new THREE.CylinderGeometry(shellParams.radiusTop, shellParams.radiusBottom,
          shellParams.height, 48, shellParams.heightSegments, shellParams.openEnded,
          shellParams.thetaStart, shellParams.thetaLength);
        for (const rim of [lip, foot]) {
          const p = rim.geometry.parameters;
          rim.geometry.dispose();
          rim.geometry = new THREE.TorusGeometry(p.radius, p.tube, 8, 48, p.arc);
        }
      }
      const real = Math.max(0, Math.min(0.25, (now - last) / 1000)), dt = Math.min(0.05, real); last = now;
      if (document.hidden) return;
      t += dt; U.uTime.value = t;
      const k = 1 - Math.exp(-dt * 6), kp = 1 - Math.exp(-dt * 4.2);
      const w = want();

      // placement
      const [px, py, frac] = pose();
      const gx = px * halfW, gy = py * halfH, gs = frac * 2 * halfH / 3.15;
      // Scroll-driven placement follows the DOM slot directly; reserve easing for mode changes.
      const follow = performance.now() < scrollActiveUntil ? 1 : kp;
      cur.x += (gx - cur.x) * follow;
      cur.y += (gy - cur.y) * follow;
      cur.s += (gs - cur.s) * follow;
      mouse.x += (mouse.px - mouse.x) * k * 0.6;
      mouse.y += (mouse.py - mouse.y) * k * 0.6;
      if (Math.abs(mouse.px) > 1.5) mouse.x = mouse.y = 0;
      cup.position.set(cur.x, cur.y + (reduce || Cup.mode === 'visit' ? 0 : Math.sin(t * 1.2) * 0.04), 0);
      cup.scale.setScalar(cur.s);

      // shake + slosh spring
      const dScroll = scrollY - lastScroll; lastScroll = scrollY;
      let imp = (Cup._impulse || 0) + Math.max(-60, Math.min(60, dScroll)) * 0.0004;
      Cup._impulse = 0;
      if (prevMode !== Cup.mode) { imp += 0.12; prevMode = Cup.mode; }
      txv += imp * 2.2; tzv += imp * 0.7;
      agit = Math.min(1, agit * Math.exp(-dt * 1.8) + Math.abs(imp) * 1.6);
      txv += (-tx * 70 - txv * 3.2) * dt; tx += txv * dt;
      tzv += (-tz * 55 - tzv * 3.0) * dt; tz += tzv * dt;
      tx = Math.max(-0.45, Math.min(0.45, tx)); tz = Math.max(-0.3, Math.min(0.3, tz));
      U.uTilt.value.set(tx, tz);
      U.uWave.value = 0.012 + agit * 0.07 + (w.pour ? 0.035 : 0);

      spinV *= Math.exp(-dt * 4);
      spin += spinV;
      if (!dragging) spin += -spin * k * 0.35;
      cup.rotation.set(0.02 - mouse.y * 0.05, spin + mouse.x * 0.22 + Math.sin(t * 0.5) * 0.07, -tx * 0.22 + (Cup.mode === 'hero' ? -0.07 : 0));
      cup.updateMatrixWorld();
      U.uInv.value.copy(cup.matrixWorld).invert();

      // drink recipe easing
      cur.fill += (w.fill - cur.fill) * kp;
      cur.ratio += (w.ratio - cur.ratio) * kp;
      cur.foam += (w.foam - cur.foam) * kp;
      cur.straw += (w.straw - cur.straw) * kp;
      const level = Y0 + cur.fill * SPAN;
      U.uLevel.value = cur.fill < 0.012 ? -3 : level;
      for (const key in cols) cols[key].lerp(tmpC.set(Cup.mode === 'ritual' ? drink[key] : Cup.drink[key]), kp);
      const lu = liquidMat.uniforms;
      lu.uCoffee.value.copy(cols.coffee); lu.uMid.value.copy(cols.mid);
      lu.uMilk.value.copy(cols.milk); lu.uFoam.value.copy(cols.foam);
      lu.uRatio.value = cur.ratio; lu.uFoamAmt.value = cur.foam;

      // ice: falls in, then floats
      ices.forEach((m, i) => {
        const u = m.userData, on = i < w.ice;
        if (on && !u.on && now - lastIce > 90) { u.on = true; u.y = 3.4; u.v = 0; m.visible = true; lastIce = now; u.hit = false; }
        if (!on && u.on) { u.on = false; }
        if (!m.visible) { icePos[i].set(0, -9, 0); return; }
        const layer = i < 3 ? 0 : 1;
        const rest = Math.max(Y0 + 0.35 + layer * 0.5 + (i % 3) * 0.08, level - 0.14 + (i % 3) * 0.09 + (layer ? 0.12 : 0));
        if (u.on) {
          if (u.y > rest + 0.02 && !u.hit) { u.v -= 14 * real; u.y = Math.max(rest, u.y + u.v * real); }
          else {
            if (!u.hit) {
              u.hit = true; agit = Math.min(1, agit + 0.4); txv += u.x * 0.6;
              if (cur.fill > 0.12) emit(8, level, cols.mid, 0.6);
              Cup.onClink && Cup.onClink();
            }
            u.y += (rest - u.y) * k;
          }
        } else { u.y += 14 * real; if (u.y > 4.5) m.visible = false; }
        const bob = u.hit ? Math.sin(t * 2 + u.seed) * 0.025 + tx * u.x + tz * u.z : 0;
        const rr = Math.min(1, (radiusAt(Math.min(1.3, u.y)) - 0.34) / 0.6);
        m.position.set(u.x * rr, u.y + bob, u.z * rr);
        m.rotation.set(u.seed + (u.hit ? tz * 1.2 + Math.sin(t + u.seed) * 0.08 : t * 3), u.seed * 2, u.seed * 0.7 + (u.hit ? tx * 1.4 : t * 2));
        icePos[i].set(u.x * 1.45, u.y + bob, u.z * 1.45);
      });

      // straw drops in
      straw.visible = cur.straw > 0.02;
      straw.position.set(0.3 + tx * 0.2, 0.62 + (1 - cur.straw) * 4.5, -0.12);
      straw.rotation.set(-0.08, 0, -0.24 - tx * 0.35);

      // pour
      stream.visible = !!w.pour;
      if (w.pour) {
        const col = w.pour === 'coffee' ? tmpC.set('#3a1606') : tmpC.set('#f2dcb6');
        streamMat.color.lerp(col, k * 2);
        const from = Math.max(level, Y0);
        stream.position.set(0, from, 0);
        stream.scale.set(1, 7 - from, 1);
        if (Math.random() < 0.7) emit(2, from + 0.02, streamMat.color, 0.55);
      }
      if (Cup._splash) { Cup._splash = false; if (cur.fill > 0.1) emit(28, level, tmpC.copy(cols.mid).lerp(cols.foam, 0.45), 1); }

      dp.forEach((d, i) => {
        if (d.life > 0) {
          d.v.y -= 11 * dt;
          d.p.addScaledVector(d.v, dt);
          d.life -= dt * 0.9;
          const inside = Math.hypot(d.p.x, d.p.z) < radiusAt(Math.min(TOP, d.p.y));
          if (d.v.y < 0 && inside && d.p.y < level) d.life = 0;
          if (d.p.y < BOT) d.life = 0;
        }
        dummy.position.copy(d.p);
        dummy.scale.setScalar(d.life > 0 ? d.s * Math.min(1, d.life * 2.5) : 0);
        dummy.updateMatrix();
        drops.setMatrixAt(i, dummy.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;

      shadow.material.opacity = Cup.mode === 'ritual' ? 0.9 : 0.6;

      // beans drift, scatter from the cursor, and ride the scroll
      const heroRect = heroElement.getBoundingClientRect();
      const protectedRects = heroRect.bottom > 0 && heroRect.top < H ? beanTextZones.map(el => el.getBoundingClientRect()) : [];
      const wantBeans = Math.max(0, Math.min(1, (heroRect.bottom / H - 0.35) / 0.4));
      beanAlpha += (wantBeans - beanAlpha) * kp;
      beans.visible = heroRect.bottom > 0 && heroRect.top < H;
      const scrollT = scrollY / H;
      bd.forEach((b, i) => {
        if (i >= beans.count) return;
        const depth = (12 - b.z) / 12;
        let x = b.x * halfW * depth;
        let y = ((((b.y + scrollT * (0.25 + b.s * 1.6) + (reduce ? 0 : t * 0.012)) + 1.2) % 2.4 + 2.4) % 2.4 - 1.2) * halfH * depth;
        y += Math.sin(t * 0.8 + b.ph) * 0.12;
        const dx = x - mouse.px * halfW * depth, dy = y - mouse.py * halfH * depth;
        const dist = Math.hypot(dx, dy) + 0.001, push = Math.max(0, 1.3 - dist);
        b.ox += ((dx / dist) * push - b.ox) * k;
        b.oy += ((dy / dist) * push - b.oy) * k;
        dummy.position.set(x + b.ox, y + b.oy, b.z);
        dummy.rotation.set(b.rx + t * b.spin * 0.6 + b.oy, b.ry + t * b.spin + b.ox * 2, b.ph);
        beanPoint.set(x + b.ox, y + b.oy, b.z).project(camera);
        const beanX = (beanPoint.x + 1) * W / 2, beanY = (1 - beanPoint.y) * H / 2;
        const margin = Math.max(18, b.s * H / 4);
        const overlapsText = protectedRects.some(r => beanX > r.left - margin && beanX < r.right + margin
          && beanY > r.top - margin && beanY < r.bottom + margin);
        const inHero = beanY > Math.max(0, heroRect.top) + 24 && beanY < heroRect.bottom - 24;
        dummy.scale.setScalar(inHero && !overlapsText ? b.s * beanAlpha * (W < 760 ? 0.7 : 1) : 0);
        dummy.updateMatrix();
        beans.setMatrixAt(i, dummy.matrix);
      });
      beans.instanceMatrix.needsUpdate = true;

      if (Cup.mode === 'origins') loadOrigin();
      if (origin) origin.update(dt, t, W, H, halfW, halfH, mouse, reduce);

      // glass hit area in screen pixels
      screen.x = (cur.x / halfW + 1) / 2 * W;
      screen.y = (1 - cur.y / halfH) / 2 * H;
      screen.r = cur.s * 1.1 / (2 * halfH) * H;
      Cup.level = cur.fill;
      renderer.render(scene, camera);
      if (!Cup.ready) {
        Cup.ready = true;
        document.body.classList.remove('scene-fallback');
        document.body.classList.add('scene-ready');
      }
    }
    schedule();
  }

export { startScene };
