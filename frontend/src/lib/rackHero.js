/**
 * Home hero art: a clothing rack. Garments on hangers slide in once their
 * models have loaded; hovering one turns it to face the viewer while its
 * neighbours make room. Ported from the design file (acrhi/rack-hero.js) to
 * the project's three.js, without the product panel.
 *
 * mountRack(el, { items, onReady, onEnter, onPick, minWait }) -> destroy()
 *   items: [{ model, hex, design? }]; onReady(done, total) as models load;
 *   onEnter() when the garments start sliding in (at least minWait s).
 *   onPick(item) when a garment is clicked (a second tap on touch), as the
 *   view closes in on it while the others slide away.
 */
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const MODEL_URL = {
  tshirt: '/models-lite/tshirt.glb',
  hoodie: '/models-lite/hoodie.glb',
  polo: '/models-lite/polo.glb',
  longsleeve: '/models-lite/longsleeve.glb',
  'polo-ls': '/models-lite/polo-ls.glb',
  bomber: '/models-lite/bomber.glb',
};

// Browsers keep models-lite for a day or more (vercel.json): bump this when
// the files change so visitors fetch the new ones.
const LITE_VERSION = 2;

const ROD_Y = 1.12;

// Physics of the rack (scene units: a garment is 1.7 tall, about 0.7 m).
const FRICTION = 5; // hook sliding on the rod: constant deceleration
const G_OVER_L = 26; // pendulum stiffness: gravity over arm length (a ~1.2 s swing)
const ARM = 0.9; // hook to the garment's centre of mass
const DAMPING = 2.6; // air and hook friction on the swing
const MAX_SWING = 0.5;
const CLEARANCE = 0.25; // how far hems swing before touching the next garment
const BUMP = 60; // stiffness of that soft cloth contact
const HEM = 1.7;
const STAGGER = 0.2;
const L = (a, b, k) => a + (b - a) * k;

export function mountRack(el, { items, onReady = () => {}, onEnter = () => {}, onPick = null, minWait = 0, festive = false }) {
  let dead = false;

  const r = new T.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.outputColorSpace = T.SRGBColorSpace;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y';
  el.appendChild(r.domElement);

  const scene = new T.Scene();
  // Straight-on view with no perspective: every garment looks the same size
  // and angle wherever it hangs. layout() sets the framing.
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 7, 13);
  cam.position.set(0, 0.2, 10);
  scene.add(new T.HemisphereLight(0xffffff, 0xe8ddd2, 1.6));
  const key = new T.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 5, 6);
  scene.add(key);
  const rim = new T.DirectionalLight(0xffe4ea, 0.8);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  // Rod (light metal, to read on the dark hero) and its end caps.
  const metal = new T.MeshStandardMaterial({ color: 0xa7afbd, metalness: 0.8, roughness: 0.3 });
  const rod = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 1, 24), metal);
  rod.rotation.z = Math.PI / 2;
  rod.position.y = ROD_Y;
  scene.add(rod);
  const caps = [0, 1].map(() => {
    const c = new T.Mesh(new T.SphereGeometry(0.04, 20, 20), metal);
    c.position.y = ROD_Y;
    scene.add(c);
    return c;
  });

  // Hanger: wooden bar, chrome stem and hook (bar and stem refit per garment).
  const hangerGeo = (() => {
    const bar = new T.CatmullRomCurve3([
      new T.Vector3(-0.36, -0.2, 0), new T.Vector3(-0.16, -0.12, 0), new T.Vector3(0, -0.07, 0),
      new T.Vector3(0.16, -0.12, 0), new T.Vector3(0.36, -0.2, 0),
    ]);
    const stem = new T.CylinderGeometry(0.008, 0.008, 0.11, 10);
    stem.translate(0, -0.015, 0);
    const hook = new T.TorusGeometry(0.045, 0.008, 10, 32, Math.PI * 1.35);
    hook.rotateZ(-Math.PI * 0.18);
    hook.translate(0, 0.085, 0);
    return [new T.TubeGeometry(bar, 40, 0.018, 10, false), stem, hook];
  })();
  const wood = new T.MeshStandardMaterial({ color: 0xc49a6c, roughness: 0.55 });
  const chrome = new T.MeshStandardMaterial({ color: 0xb9bec7, metalness: 0.9, roughness: 0.25 });
  const hitMat = new T.MeshBasicMaterial({ visible: false });
  const hitGeo = new T.BoxGeometry(0.75, 2, 0.75);

  const slots = items.map((it, i) => {
    const g = new T.Group(), pivot = new T.Group(), hang = new T.Group();
    g.add(pivot);
    pivot.add(hang);
    hangerGeo.forEach((geo, k) => hang.add(new T.Mesh(geo.clone(), k === 0 ? wood : chrome)));
    hang.position.y = -0.1;
    const hit = new T.Mesh(hitGeo, hitMat);
    hit.position.y = -1.1;
    hit.userData.i = i;
    g.add(hit);
    g.position.y = ROD_Y - 0.02;
    scene.add(g);
    return { it, g, pivot, hang, hit, model: null, mats: [], x: 0, ry: Math.PI / 2, drop: 0, seed: Math.random() * 6, fw: 1, sw: 0.5, sway: 0, av: 0, ax: 0, vx: 0 };
  });

  // Hangers keep a fixed distance. The view widens to show the whole rack,
  // but only so far (garments stay readable); where it still doesn't fit
  // (narrow screens) the camera pans slowly along the rack instead.
  const SPACING = 1.05, MIN_H = 2.29, MAX_H = 3;
  const spacing = SPACING;
  let visW = 8, pan = 0;
  const layout = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    const aspect = w / h;
    // The canvas may run wider than its box (to the screen edges, so
    // garments slide in from there); the rack is sized to fit the box.
    const frameW = Math.min(w, el.parentElement?.clientWidth || w);
    const n = slots.length;
    rod.scale.y = SPACING * (n - 1) + 1.1;
    const needW = rod.scale.y + 1.3;
    const visH = Math.max(MIN_H, Math.min(MAX_H, needW / (frameW / h)));
    visW = visH * aspect;
    pan = Math.max(0, (needW - visW) / 2);
    cam.left = -visW / 2;
    cam.right = visW / 2;
    cam.top = visH / 2;
    cam.bottom = -visH / 2;
    caps[0].position.x = -rod.scale.y / 2;
    caps[1].position.x = rod.scale.y / 2;
    cam.updateProjectionMatrix();
  };
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(el);

  // New Year mode: a string of lights wound around the rod.
  const garland = festive ? addGarland(scene, SPACING * (slots.length - 1) + 1.1) : null;

  // Fabric takes the garment colour, ribs a shade darker, buttons/zips stay dark.
  const tint = (s, hex) => {
    const c = new T.Color(hex);
    s.mats.forEach(({ m, kind }) => {
      if (kind === 'fabric') m.color.copy(c);
      else if (kind === 'rib') m.color.copy(c).multiplyScalar(0.82);
    });
  };

  const rc = new T.Raycaster();
  const cast = (obj, o, d) => {
    rc.set(o, d);
    rc.far = 3;
    return rc.intersectObject(obj, true).filter((x) => x.object.visible)[0] || null;
  };

  // Shapes the hanger to the garment's shoulders (cached per model).
  const FC = {};
  const fitHanger = (s, wrap) => {
    const id = s.it.model, fc = FC[id];
    const [bar, stem] = s.hang.children;
    if (fc) {
      if (fc.sh) { wrap.children[0].position.z -= fc.sh; wrap.updateMatrixWorld(true); }
      bar.geometry = fc.bar;
      stem.geometry = fc.stem;
      return;
    }
    FC[id] = { sh: 0 };
    // Centre the hanger in the neck opening, front to back.
    const deep = [];
    for (let z = -0.4; z <= 0.4; z += 0.02) {
      const hh = cast(wrap, new T.Vector3(0, 0.4, z), new T.Vector3(0, -1, 0));
      deep.push([z, hh ? hh.point.y : -9]);
    }
    const mn = Math.min(...deep.map((d) => d[1]));
    const zs = deep.filter((d) => d[1] <= mn + 0.05).map((d) => d[0]);
    if (zs.length && mn < -0.25) {
      const sh = Math.max(-0.15, Math.min(0.15, (Math.min(...zs) + Math.max(...zs)) / 2));
      FC[id].sh = sh;
      wrap.children[0].position.z -= sh;
      wrap.updateMatrixWorld(true);
    }
    // Width: a little inside the shoulders.
    const side = (dir) => {
      let best = null;
      for (const y of [-0.75, -0.85, -0.95]) {
        const hh = cast(wrap, new T.Vector3(0, y, 0), new T.Vector3(dir, 0, 0));
        if (hh && (best === null || hh.distance < best)) best = hh.distance;
      }
      return best;
    };
    const half = Math.min(side(-1) ?? 0.4, side(1) ?? 0.4);
    const hw = Math.max(0.16, Math.min(0.5, half * 0.86));
    // Bar follows the inside of the shoulder line.
    const pts = [];
    for (let i = 0; i < 11; i++) {
      const x = -hw + (2 * hw * i) / 10;
      if (Math.abs(x) < 0.06) continue;
      const hh = cast(wrap, new T.Vector3(x, -0.6, 0), new T.Vector3(0, 1, 0));
      let y = hh ? hh.point.y - 0.03 : null;
      if (y !== null && y > -0.02) y = -0.02;
      pts.push([x, y]);
    }
    if (!pts.some((p) => p[1] !== null)) { delete FC[id]; return; }
    pts.forEach((p) => {
      if (p[1] !== null) return;
      const nb = pts.filter((q) => q[1] !== null).sort((a, b) => Math.abs(a[0] - p[0]) - Math.abs(b[0] - p[0]))[0];
      p[1] = nb[1];
    });
    for (let it = 0; it < 2; it++) {
      for (let i = 1; i < pts.length - 1; i++) pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4;
    }
    const mid = (pts.length / 2) | 0, cy = Math.max(pts[mid - 1][1], pts[mid][1]) + 0.02;
    const curve = new T.CatmullRomCurve3([
      ...pts.slice(0, mid).map((p) => new T.Vector3(p[0], p[1], 0)),
      new T.Vector3(0, cy, 0),
      ...pts.slice(mid).map((p) => new T.Vector3(p[0], p[1], 0)),
    ]);
    bar.geometry = new T.TubeGeometry(curve, 48, 0.016, 10, false);
    const top = 0.06, len = top - cy;
    const sg = new T.CylinderGeometry(0.008, 0.008, len, 10);
    sg.translate(0, cy + len / 2, 0);
    stem.geometry = sg;
    Object.assign(FC[id], { bar: bar.geometry, stem: sg });
  };

  // Paints a design on the garment's front print zone. UVs differ from model to
  // model (some are flipped), so the zone is mapped from its shape, seen from
  // the front. The canvas holds the garment colour and the image.
  const applyDesign = (s, wrap) => {
    const all = [];
    wrap.traverse((o) => { if (o.isMesh && /print/i.test(o.name) && /front/i.test(o.name)) all.push(o); });
    // The T-shirt's front_print has ragged edges and holes; front_print_fabric is
    // the same zone, complete, so that one carries the design (as in the constructor).
    const whole = all.filter((o) => /fabric/i.test(o.name));
    const zones = whole.length ? whole : all;
    if (whole.length) all.filter((o) => !whole.includes(o)).forEach((o) => { o.visible = false; });
    if (!zones.length || !s.img) return;
    wrap.updateMatrixWorld(true);
    const box = new T.Box3();
    zones.forEach((o) => box.expandByObject(o));
    const size = box.getSize(new T.Vector3());

    const W = 1024, H = Math.round(W * (size.y / size.x));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = s.it.hex;
    ctx.fillRect(0, 0, W, H);
    const { x, y, scale } = s.it.design;
    const dw = scale * W, dh = dw * (s.img.naturalHeight / s.img.naturalWidth);
    ctx.drawImage(s.img, x * W - dw / 2, y * H - dh / 2, dw, dh);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;

    const v = new T.Vector3();
    zones.forEach((o) => {
      // Own geometry: another garment of this model may have no design.
      o.geometry = o.geometry.clone();
      const p = o.geometry.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        uv[i * 2] = (v.x - box.min.x) / size.x;
        uv[i * 2 + 1] = (v.y - box.min.y) / size.y;
      }
      o.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
      o.material.map = tex;
      o.material.normalMap = null;
      // The zone shares its surface with the fabric: keep it drawn on top.
      o.material.polygonOffset = true;
      o.material.polygonOffsetFactor = -2;
      o.material.polygonOffsetUnits = -4;
      o.material.color.set(0xffffff);
      o.material.needsUpdate = true;
      const entry = s.mats.find(({ m }) => m === o.material);
      if (entry) entry.kind = 'print';
    });
  };

  // Puts one copy of a loaded model on its hanger: own materials, upright,
  // 1.7 units tall, hanging from the top centre.
  const build = (src, s) => {
    const m = src.clone(true);
    m.traverse((o) => {
      if (!o.isMesh) return;
      const om = Array.isArray(o.material) ? o.material[0] : o.material;
      const mn = om?.name || '';
      const kind = /button|zipper|zip_pull|slider|tip|metal|eyelet|aglet|^Material\d/i.test(mn)
        ? 'detail'
        : /rib|cuff|collar|cord|string/i.test(`${mn} ${o.name}`) ? 'rib' : 'fabric';
      const nm = new T.MeshStandardMaterial({
        color: kind === 'detail' ? 0x2b2b2b : 0xffffff,
        roughness: kind === 'detail' ? 0.4 : 0.92,
        metalness: kind === 'detail' ? 0.4 : 0,
        normalMap: om?.normalMap || null,
        side: T.DoubleSide,
      });
      o.material = nm;
      s.mats.push({ m: nm, kind });
    });
    const wrap = new T.Group();
    wrap.add(m);
    let b = new T.Box3().setFromObject(wrap), sz = b.getSize(new T.Vector3());
    if (sz.z > sz.y * 1.15) {
      // Exported lying down: stand it up.
      m.rotation.x = -Math.PI / 2;
      b = new T.Box3().setFromObject(wrap);
      sz = b.getSize(new T.Vector3());
    }
    m.scale.multiplyScalar(1.7 / sz.y);
    b = new T.Box3().setFromObject(wrap);
    const fsz = b.getSize(new T.Vector3());
    s.fw = fsz.x;
    s.sw = fsz.z;
    const c = b.getCenter(new T.Vector3());
    m.position.x -= c.x;
    m.position.z -= c.z;
    m.position.y -= b.max.y;
    wrap.position.y = -0.035;
    wrap.updateMatrixWorld(true);
    fitHanger(s, wrap);
    // Before it joins the hanger: the zone is measured facing front, unrotated.
    if (s.it.design) applyDesign(s, wrap);
    s.hang.add(wrap);
    s.model = wrap;
    tint(s, s.it.hex);
  };

  // Hover: the garment under the pointer turns to the front.
  let hover = -1;
  const pick = (e) => {
    const b = r.domElement.getBoundingClientRect();
    const p = new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    const ray = new T.Raycaster();
    ray.setFromCamera(p, cam);
    const h = ray.intersectObjects(slots.filter((s) => s.model).map((s) => s.hit))[0];
    return h ? h.object.userData.i : -1;
  };
  // Picking a garment: it stays in front, the others slide off both ways and
  // the view closes in on it; onPick fires part way through.
  const PICK_S = 0.9, PICK_CALL = 0.55;
  let picked = -1, pickT = 0, pickCalled = false;
  const ready = () => slots.every((s) => s.inDone);
  const choose = (i) => {
    if (!onPick || picked >= 0 || i < 0 || !ready()) return;
    picked = i;
    hover = i;
    pickT = clock;
    clearTimeout(touchTimer);
    r.domElement.style.cursor = '';
  };
  // Touch has no "leave": a tap turns a garment, a second tap on it opens it
  // (a tap elsewhere, or 3 s, turns it back).
  let touchTimer = 0, down = null;
  const pm = (e) => {
    if (e.pointerType === 'touch' || picked >= 0) return;
    hover = pick(e);
    r.domElement.style.cursor = onPick && hover >= 0 && ready() ? 'pointer' : '';
  };
  const pl = (e) => { if (e.pointerType !== 'touch' && picked < 0) hover = -1; };
  const pd = (e) => {
    if (picked >= 0) return;
    if (e.pointerType !== 'touch') { down = { x: e.clientX, y: e.clientY }; return; }
    const i = pick(e);
    if (i >= 0 && i === hover) { choose(i); return; }
    hover = i;
    clearTimeout(touchTimer);
    if (hover >= 0) touchTimer = setTimeout(() => { hover = -1; }, 3000);
  };
  // A mouse click (not a drag) opens the garment under it.
  const pu = (e) => {
    if (e.pointerType === 'touch' || !down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved < 6 && e.button === 0) choose(pick(e));
  };
  r.domElement.addEventListener('pointermove', pm);
  r.domElement.addEventListener('pointerleave', pl);
  r.domElement.addEventListener('pointerdown', pd);
  r.domElement.addEventListener('pointerup', pu);

  // The first draw of a garment compiles shaders and uploads its mesh, which
  // stalls the page. Doing it here, drawn into a single pixel, keeps that stall
  // before the loader leaves, so its exit and the slide-in both stay smooth.
  const warmUp = () => {
    slots.forEach((s) => { s.g.position.x = 0; s.g.visible = !!s.model; });
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    r.render(scene, cam);
    r.setScissorTest(false);
    slots.forEach((s) => { s.g.visible = false; });
  };

  let raf = 0, tmo = 0, visible = true, clock = 0, prev = performance.now(), enterT = -1, started = false, errored = false;
  let camX = 0, panPhase = 0;
  const step = (dt, draw) => {
    clock += dt;
    const t = clock;
    garland?.update(t);
    const kh = 1 - Math.pow(0.025, dt);
    const n = slots.length;

    // Hover only begins once every garment has come to rest on the rod.
    if (!ready()) hover = -1;
    if (picked >= 0) hover = picked;
    // 0 → 1 over the pick, eased.
    const pk = picked >= 0 ? Math.min(1, (t - pickT) / PICK_S) : 0;
    const pe = pk * pk * (3 - 2 * pk);
    if (picked >= 0 && !pickCalled && t - pickT >= PICK_CALL) { pickCalled = true; onPick(slots[picked].it); }

    // Resting positions; around a hovered garment the others shift to make room.
    const base = slots.map((s, i) => (i - (n - 1) / 2) * spacing), TX = base.slice();
    if (hover >= 0) {
      const wd = (j) => (j === hover ? slots[j].fw * 0.5 : slots[j].sw * 0.5), gap = 0.05;
      for (let j = hover + 1; j < n; j++) TX[j] = Math.max(base[j], TX[j - 1] + wd(j - 1) + wd(j) + gap);
      for (let j = hover - 1; j >= 0; j--) TX[j] = Math.min(base[j], TX[j + 1] - wd(j + 1) - wd(j) - gap);
      const lim = rod.scale.y / 2 - 0.05, lo = TX[0] - wd(0), hi = TX[n - 1] + wd(n - 1);
      let sh = 0;
      if (lo < -lim) sh = -lim - lo;
      if (hi + sh > lim) sh -= hi + sh - lim;
      if (hi - lo > 2 * lim) {
        const sc = (2 * lim - wd(0) - wd(n - 1)) / (TX[n - 1] - TX[0] || 1), c0 = TX[0];
        for (let j = 0; j < n; j++) TX[j] = -lim + wd(0) + (TX[j] - c0) * sc;
      } else {
        for (let j = 0; j < n; j++) TX[j] += sh;
      }
    }
    if (picked >= 0) for (let j = 0; j < n; j++) if (j !== picked) TX[j] += Math.sign(j - picked) * pe * (visW + 2);

    if (!started) { slots.forEach((s) => { s.x = -visW / 2 - 1.2; }); started = true; }
    const allIn = slots.every((s) => s.model);
    if (enterT < 0 && ((allIn && t > minWait) || t > 9)) { warmUp(); enterT = t + 0.5; onEnter(); }

    // Slow pan along a rack wider than the view; holds while a garment is hovered.
    if (pan > 0 && enterT >= 0 && t > enterT + STAGGER * n + 2 && hover < 0) panPhase += dt * Math.max(0.05, 0.3 / pan);
    camX = L(camX, picked >= 0 ? TX[picked] : pan * Math.sin(panPhase), kh);
    cam.position.x = camX;
    cam.lookAt(camX, 0.2, 0);
    if (picked >= 0) { cam.zoom = 1 + pe * 0.45; cam.updateProjectionMatrix(); }

    slots.forEach((s, i) => {
      const entered = enterT >= 0 && t > enterT + (n - 1 - i) * STAGGER;
      const front = i === hover;
      s.ax = 0;
      if (entered && !s.inDone) {
        // Pushed in off screen, with just the speed that friction uses up
        // exactly at its place on the rod.
        s.v ??= Math.sqrt(2 * FRICTION * Math.max(0, base[i] - s.x));
        const v = Math.max(0, s.v - FRICTION * dt);
        s.x += ((s.v + v) / 2) * dt;
        s.v = v;
        s.ax = -FRICTION;
        if (v === 0) { s.x = base[i]; s.inDone = true; s.ax = 0; s.vx = 0; }
      } else if (s.inDone) {
        const px = s.x;
        s.x = L(s.x, TX[i], kh);
        const v = (s.x - px) / Math.max(dt, 1e-3);
        // Once on the rod, hover moves it gently: only a slight sway.
        s.ax = Math.max(-1.5, Math.min(1.5, ((v - s.vx) / Math.max(dt, 1e-3)) * 0.0054));
        s.vx = v;
      }
      s.g.position.x = s.x;
      s.g.position.z = L(s.g.position.z, front ? 0.05 : 0, kh);
      s.ry = L(s.ry, front ? 0 : Math.PI / 2, kh * 0.85);
      s.pivot.rotation.y = s.ry;
      s.g.visible = !!s.model && entered;
    });

    // Each garment is a damped pendulum driven by its hook's acceleration;
    // hems that swing into a neighbour push it, so a stop ripples down the rack.
    const sub = dt / 3;
    for (let k = 0; k < 3; k++) {
      const force = slots.map((s) => -G_OVER_L * Math.sin(s.sway) - (s.ax / ARM) * Math.cos(s.sway) - DAMPING * s.av);
      for (let i = 0; i < n - 1; i++) {
        if (!slots[i].g.visible || !slots[i + 1].g.visible) continue;
        const overlap = HEM * (slots[i].sway - slots[i + 1].sway) - CLEARANCE;
        if (overlap > 0) { force[i] -= BUMP * overlap; force[i + 1] += BUMP * overlap; }
      }
      slots.forEach((s, i) => {
        s.av += force[i] * sub;
        s.sway = Math.max(-MAX_SWING, Math.min(MAX_SWING, s.sway + s.av * sub));
      });
    }
    slots.forEach((s) => { s.pivot.rotation.z = s.sway + Math.sin(t * 1.1 + s.seed) * 0.012; });
    if (draw) r.render(scene, cam);
  };

  // The entrance runs to the end even in a background tab: there the browser
  // stops animation frames, so a slow timer catches the scene up in small
  // steps (without drawing). Once the garments have settled, a hidden tab
  // simply waits; the scene is drawn again when the tab comes back.
  const settled = () => enterT >= 0 && clock > enterT + STAGGER * slots.length + 2.5;
  const advance = () => {
    const nowMs = performance.now();
    const hidden = document.hidden;
    let left = Math.min(hidden ? 4 : 0.05, (nowMs - prev) / 1000);
    prev = nowMs;
    while (left > 1e-4) {
      const d = Math.min(0.05, left);
      left -= d;
      step(d, !hidden && left <= 1e-4);
    }
  };
  const schedule = () => {
    cancelAnimationFrame(raf);
    clearTimeout(tmo);
    raf = tmo = 0;
    if (dead || !visible) return;
    if (!document.hidden) raf = requestAnimationFrame(loop);
    else if (!settled()) tmo = setTimeout(loop, 100);
  };
  const loop = () => {
    raf = tmo = 0;
    try { advance(); } catch (e) { if (!errored) { errored = true; console.error('rack loop', e); } }
    schedule();
  };
  loop();
  const onVis = () => { if (!document.hidden) prev = performance.now() - 16; schedule(); };
  document.addEventListener('visibilitychange', onVis);

  // Pause while the hero is scrolled out of view.
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !raf && !tmo) { prev = performance.now(); schedule(); }
  });
  io.observe(el);

  // Designs load first, so garments are built complete. A failed image just
  // leaves its garment plain.
  const imagesReady = Promise.all(slots.map((s) => new Promise((done) => {
    if (!s.it.design) { done(); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { s.img = img; done(); };
    img.onerror = () => done();
    img.src = s.it.design.url;
  })));

  (async () => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const ids = [...new Set(items.map((x) => x.model))];
    let done = 0;
    await Promise.all(ids.map(async (id) => {
      try {
        const [g] = await Promise.all([loader.loadAsync(`${MODEL_URL[id]}?v=${LITE_VERSION}`), imagesReady]);
        const list = slots.filter((s) => s.it.model === id);
        for (let i = 0; i < list.length; i++) {
          if (dead) return;
          build(g.scene, list[i]);
          // One garment per frame, so the page doesn't stall.
          // (A background tab gets no frames, so a timer stands in there.)
          if (i < list.length - 1) await new Promise((res) => (document.hidden ? setTimeout(res, 0) : requestAnimationFrame(res)));
        }
      } catch (e) {
        console.warn('rack model', id, e);
      }
      if (dead) return;
      done++;
      onReady(done, ids.length);
    }));
  })();

  return () => {
    dead = true;
    clearTimeout(touchTimer);
    cancelAnimationFrame(raf);
    clearTimeout(tmo);
    document.removeEventListener('visibilitychange', onVis);
    ro.disconnect();
    io.disconnect();
    r.domElement.removeEventListener('pointermove', pm);
    r.domElement.removeEventListener('pointerleave', pl);
    r.domElement.removeEventListener('pointerdown', pd);
    r.domElement.removeEventListener('pointerup', pu);
    scene.traverse((o) => {
      o.geometry?.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose());
    });
    garland?.dispose();
    r.dispose();
    r.domElement.remove();
  };
}

// Bulb colours of the New Year garland: warm white, red, gold, green, blue.
const BULB_COLORS = [0xfff1c9, 0xff3b4e, 0xffc53d, 0x3ddc84, 0x4aa8ff];

/**
 * A string of lights wound around the rod (length `len`, centred at x = 0):
 * a dark wire in a loose spiral, bulbs on its front turns and a soft glow
 * behind each. update(t) makes them twinkle; dispose() frees the glow texture.
 */
function addGarland(scene, len) {
  const group = new T.Group();
  const R0 = 0.034, PITCH = 0.36;
  const turns = len / PITCH;
  const pts = [];
  const steps = Math.ceil(turns * 24);
  for (let i = 0; i <= steps; i++) {
    const x = -len / 2 + (len * i) / steps;
    const a = (2 * Math.PI * (x + len / 2)) / PITCH;
    pts.push(new T.Vector3(x, ROD_Y + R0 * Math.cos(a), R0 * Math.sin(a)));
  }
  const wire = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(pts), steps, 0.0045, 6, false),
    new T.MeshStandardMaterial({ color: 0x1f3b2a, roughness: 0.6 }),
  );
  group.add(wire);

  // Soft round glow, drawn once.
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const glowTex = new T.CanvasTexture(c);

  const bulbGeo = new T.SphereGeometry(0.017, 12, 10);
  bulbGeo.scale(1, 1.35, 1);
  const bulbs = [];
  // Two bulbs per turn, both on the side facing the viewer.
  for (let k = 0; k < turns * 2; k++) {
    const a = Math.PI / 4 + (k % 2) * (Math.PI / 2) + Math.floor(k / 2) * 2 * Math.PI;
    const x = -len / 2 + (a * PITCH) / (2 * Math.PI);
    if (x > len / 2 - 0.03) break;
    const base = new T.Color(BULB_COLORS[k % BULB_COLORS.length]);
    const out = R0 + 0.016;
    const mat = new T.MeshBasicMaterial({ color: base.clone(), toneMapped: false });
    const bulb = new T.Mesh(bulbGeo, mat);
    bulb.position.set(x, ROD_Y + out * Math.cos(a), out * Math.sin(a));
    bulb.rotation.z = (k % 2 ? -1 : 1) * 0.5;
    const glow = new T.Sprite(new T.SpriteMaterial({
      map: glowTex, color: base, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, toneMapped: false,
    }));
    glow.position.copy(bulb.position);
    glow.position.z += 0.02;
    glow.scale.setScalar(0.2);
    group.add(bulb, glow);
    bulbs.push({ mat, glow, base, phase: Math.random() * Math.PI * 2, speed: 1.4 + Math.random() * 1.6, k });
  }
  scene.add(group);

  const dim = new T.Color();
  return {
    update(t) {
      // A slow chase along the string, with each bulb's own twinkle on top.
      for (const b of bulbs) {
        const chase = 0.5 + 0.5 * Math.sin(t * 2.2 - b.k * 0.55);
        const tw = 0.5 + 0.5 * Math.sin(t * b.speed + b.phase);
        const on = 0.3 + 0.7 * Math.max(chase * chase, tw * 0.6);
        b.mat.color.copy(dim.copy(b.base).multiplyScalar(0.35 + 0.65 * on));
        b.glow.material.opacity = 0.15 + 0.75 * on;
        b.glow.scale.setScalar(0.14 + 0.1 * on);
      }
    },
    dispose() {
      glowTex.dispose();
      bulbGeo.dispose();
    },
  };
}
