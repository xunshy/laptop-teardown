// iPhone 14 Pro Max — teardown model.
// Inside the phone 1 unit = 1 mm; the phone is shown at 2.5× (1 mm = 0.25 scene units).
// Phone lies screen-up, top end toward −x, power-button side toward −z.

export function buildPhone(ctx, dev) {
  const { THREE, std, mesh, block, canvasTex, decal, stickerTex, addPart, addMover, FONT_C, FONT_B, ease, reduceMotion } = ctx;
  const { clamp, lerp } = THREE.MathUtils;

  const SCALE = 0.25;
  const L = 160.7, WD = 77.6, T = 7.85, R = 12.4;
  const HL = L / 2, HW = WD / 2;
  const Y_INK = 0.45, Y_MAG = 0.7, Y_MID0 = 1.3, Y_MID1 = 2.0, Y_DISP = 6.3;
  const STAND_TOP = 1.0;   // scene units

  const LENS = [
    { id: 'main', x: -66.4, z: -24.5, box: [15.6, 15.6], h: 4.2, r: 5.6, tag: '48MP' },
    { id: 'ultra', x: -47.6, z: -24.5, box: [11.8, 11.8], h: 3.6, r: 5.2, tag: '12MP UW' },
    { id: 'tele', x: -57, z: -7.8, box: [11.8, 12.8], h: 4.0, r: 5.2, tag: '12MP 3×' },
  ];
  const FLASH = [-69.6, -4.4], LIDAR = [-44.4, -4.4];

  const COLORS = {
    purple: { name: '暗紫色', back: '#5f5366', frame: '#5d5064', wall: ['#2a1d3d', '#6b3f86', '#e28fb0', 'rgba(255,170,205,0.38)'] },
    gold: { name: '金色', back: '#efe0c2', frame: '#e3c893', wall: ['#3a2a16', '#a7743c', '#f2cf92', 'rgba(255,232,185,0.38)'] },
    silver: { name: '银色', back: '#e8eae9', frame: '#cdd0d3', wall: ['#1d2a3a', '#5b7b99', '#d9e4ee', 'rgba(220,235,255,0.38)'] },
    black: { name: '深空黑色', back: '#3d3c40', frame: '#4a494e', wall: ['#0f1115', '#2e3644', '#7f8ea3', 'rgba(170,190,225,0.32)'] },
  };
  let colorKey = 'purple';

  /* ---------------- geometry helpers (mm) ---------------- */
  // shapes are drawn in (x, −z) so that after rotateX(−90°) they land at (x, z)
  function rrShape(w, d, r, cx = 0, cz = 0, P = new THREE.Shape()) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = -cz - d / 2, y1 = -cz + d / 2;
    r = Math.min(r, w / 2, d / 2);
    P.moveTo(x0 + r, y0); P.lineTo(x1 - r, y0); P.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
    P.lineTo(x1, y1 - r); P.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
    P.lineTo(x0 + r, y1); P.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
    P.lineTo(x0, y0 + r); P.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
    return P;
  }
  const rrHole = (w, d, r, cx, cz) => rrShape(w, d, r, cx, cz, new THREE.Path());
  function circHole(x, z, r) { const p = new THREE.Path(); p.absarc(x, -z, r, 0, Math.PI * 2, true); return p; }
  function polyShape(pts, r) {
    const s = new THREE.Shape(), n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const rr = Math.min(r, da / 2, db / 2);
      const p1 = [p[0] + ((a[0] - p[0]) / da) * rr, p[1] + ((a[1] - p[1]) / da) * rr];
      const p2 = [p[0] + ((b[0] - p[0]) / db) * rr, p[1] + ((b[1] - p[1]) / db) * rr];
      if (i === 0) s.moveTo(p1[0], -p1[1]); else s.lineTo(p1[0], -p1[1]);
      s.quadraticCurveTo(p[0], -p[1], p2[0], -p2[1]);
    }
    s.closePath();
    return s;
  }
  function slab(shape, h, mat, y0, bevel = 0, curveSegments = 24) {
    const bt = Math.min(bevel, h / 2 - 0.001);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h - 2 * Math.max(bt, 0), bevelEnabled: bt > 0, bevelThickness: bt, bevelSize: bt, bevelOffset: -bt, bevelSegments: 4, curveSegments,
    });
    geo.rotateX(-Math.PI / 2);
    const m = mesh(geo, mat);
    m.position.y = y0 + Math.max(bt, 0);
    return m;
  }
  // map a canvas texture onto the top cap of a slab spanning x0..x1, z0..z1 (canvas top = −z)
  function capTex(tex, x0, x1, z0, z1) {
    tex.repeat.set(1 / (x1 - x0), 1 / (z1 - z0));
    tex.offset.set(-x0 / (x1 - x0), z1 / (z1 - z0));
    return tex;
  }
  function cyl(r, h, mat, x, y0, z, seg = 32, rTop = r) {
    const m = mesh(new THREE.CylinderGeometry(rTop, r, h, seg), mat);
    m.position.set(x, y0 + h / 2, z);
    return m;
  }
  // a disc facing down (for lenses seen from the back)
  function downDisc(r, mat, x, y, z, inner = 0) {
    const g = inner ? new THREE.RingGeometry(inner, r, 64) : new THREE.CircleGeometry(r, 64);
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    return m;
  }
  function upDisc(r, mat, x, y, z, inner = 0) {
    const g = inner ? new THREE.RingGeometry(inner, r, 64) : new THREE.CircleGeometry(r, 64);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    return m;
  }
  // flat flex cable through a list of [x, z] points
  function ribbon(pts, w, y, mat, t = 0.12) {
    const g = new THREE.Group();
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const m = mesh(new THREE.BoxGeometry(len, t, w), mat);
      m.position.set((x1 + x2) / 2, y + t / 2, (z1 + z2) / 2);
      m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      g.add(m);
      if (i > 0) { const c = mesh(new THREE.CylinderGeometry(w / 2, w / 2, t, 20), mat); c.position.set(x1, y + t / 2, z1); g.add(c); }
    }
    return g;
  }
  function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  // instanced SMD passives, skipping rectangles [cx, cz, w, d]
  function scatter(n, x0, x1, z0, z1, avoid, y, seed) {
    const size = [0.62, 0.32, 0.34];
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(...size), std(0xffffff, { roughness: 0.45, metalness: 0.2 }), n);
    const rnd = rng(seed), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const cols = [new THREE.Color('#b8a682'), new THREE.Color('#1c1d20'), new THREE.Color('#8c7a5c'), new THREE.Color('#c9c3b6')];
    let k = 0, guard = 0;
    while (k < n && guard++ < n * 50) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
      if (avoid.some(([ax, az, aw, ad]) => Math.abs(x - ax) < aw / 2 + 0.45 && Math.abs(z - az) < ad / 2 + 0.45)) continue;
      const s = rnd() < 0.2 ? 1.7 : 1;
      q.setFromAxisAngle(up, rnd() < 0.5 ? 0 : Math.PI / 2);
      m4.compose(new THREE.Vector3(x, y + (size[1] * s) / 2, z), q, new THREE.Vector3(s, s, s));
      im.setMatrixAt(k, m4);
      im.setColorAt(k, cols[Math.floor(rnd() * cols.length)]);
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    return im;
  }
  function chipTex(lines, bg = '#1d1f23', ink = 'rgba(205,210,214,0.78)', w = 512, h = 512) {
    return canvasTex(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = ink; g.textAlign = 'center';
      const total = lines.reduce((s, l) => s + l.size * 1.25, 0);
      let y = h / 2 - total / 2;
      for (const l of lines) { y += l.size; g.font = `${l.weight || 600} ${l.size}px ${l.font || FONT_C}`; g.fillText(l.text, w / 2, y); y += l.size * 0.25; }
      // pin-1 dot
      g.beginPath(); g.arc(w * 0.1, h * 0.1, w * 0.025, 0, 7); g.fill();
    });
  }
  function pcbTex(x0, x1, z0, z1, seed, silk) {
    const PW = 2048, PH = Math.round((PW * (z1 - z0)) / (x1 - x0));
    const px = (x) => ((x - x0) / (x1 - x0)) * PW, pz = (z) => ((z - z0) / (z1 - z0)) * PH;
    const tex = canvasTex(PW, PH, (g) => {
      g.fillStyle = '#14201b'; g.fillRect(0, 0, PW, PH);
      const rnd = rng(seed);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < 700; i++) {
        let x = rnd() * PW, y = rnd() * PH;
        g.strokeStyle = rnd() < 0.86 ? 'rgba(80,124,104,0.45)' : 'rgba(178,146,84,0.5)';
        g.lineWidth = rnd() < 0.8 ? 1.4 : 3;
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) { const len = 12 + rnd() * 90, dir = Math.floor(rnd() * 8) * Math.PI / 4; x += Math.cos(dir) * len; y += Math.sin(dir) * len; g.lineTo(x, y); }
        g.stroke();
        g.fillStyle = 'rgba(196,170,112,0.6)'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(230,234,228,0.5)'; g.fillStyle = 'rgba(230,234,228,0.6)'; g.lineWidth = 2;
      silk && silk(g, px, pz);
    });
    return capTex(tex, x0, x1, z0, z1);
  }
  function drawLines(g, w, h, fn) { fn(g, w, h); }

  /* ---------------- per-colourway materials ---------------- */
  const tintFrame = [], tintBack = [], tintAnt = [];
  const steel = (o = {}) => { const m = std(COLORS[colorKey].frame, { metalness: 1, roughness: 0.17, envMapIntensity: 1.7, ...o }); tintFrame.push(m); return m; };
  const shieldSteel = () => std(0xa9aeb3, { metalness: 0.9, roughness: 0.32 });
  const darkMetal = () => std(0x2a2c31, { metalness: 0.6, roughness: 0.38 });
  const black = (r = 0.55) => std(0x151619, { roughness: r, metalness: 0.1 });
  const amberFlex = () => std(0xb8762f, { roughness: 0.42, metalness: 0.25 });
  const blackFlex = () => std(0x1d1e21, { roughness: 0.5, metalness: 0.1 });
  const gold = () => std(0xd1a952, { metalness: 1, roughness: 0.3 });

  /* ---------------- hierarchy ---------------- */
  const root = dev.root;
  const flipG = new THREE.Group();
  flipG.position.y = STAND_TOP;
  root.add(flipG);
  const phone = new THREE.Group();
  phone.scale.setScalar(SCALE);
  flipG.add(phone);
  const internals = new THREE.Group();

  /* ---------------- repair mat / holder (scene units) ---------------- */
  {
    const sh = new THREE.Shape();
    rrShape(46, 25, 2.4, 0, 0, sh);
    sh.holes.push(rrHole(10.6, 10.4, 1.6, -57 * SCALE, -15.4 * SCALE));
    const tex = canvasTex(1472, 800, (g, w, h) => {
      g.fillStyle = '#1f2c34'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(220,235,240,0.06)'; g.lineWidth = 1;
      for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.fillStyle = 'rgba(224,160,58,0.85)';
      g.font = `600 30px ${FONT_C}`;
      g.fillText('2.5 : 1', w - 130, h - 26);
      g.fillStyle = 'rgba(220,235,240,0.35)';
      g.font = `500 22px ${FONT_C}`;
      g.fillText('SILICONE REPAIR PAD', 32, h - 28);
      for (let i = 0; i <= 40; i++) { const x = 32 + i * 34; g.fillRect(x, 18, 2, i % 5 ? 10 : 20); }
    });
    capTex(tex, -23, 23, -12.5, 12.5);
    const pad = slab(sh, STAND_TOP, [std(0xffffff, { map: tex, roughness: 0.92, metalness: 0 }), std(0x1a252c, { roughness: 0.9 })], 0, 0.25);
    root.add(pad);
  }

  /* ================= Back glass (stays on the pad) ================= */
  const backG = new THREE.Group();
  {
    const backMat = new THREE.MeshPhysicalMaterial({ color: COLORS[colorKey].back, roughness: 0.62, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.55 });
    tintBack.push(backMat);
    backG.add(slab(rrShape(L - 1.2, WD - 1.2, R - 0.6), Y_INK, backMat, 0, 0.15, 40));
    // inner face: black ink with print
    const inkTex = canvasTex(2048, Math.round(2048 * WD / L), (g, w, h) => {
      const px = (x) => ((x + HL) / L) * w, pz = (z) => ((z + HW) / WD) * h, s = w / L;
      g.fillStyle = '#18191c'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(210,214,218,0.16)'; g.lineWidth = 2;
      g.beginPath(); g.arc(px(2), pz(0), 28 * s, 0, 7); g.stroke();
      g.beginPath(); g.arc(px(2), pz(0), 22 * s, 0, 7); g.stroke();
      g.fillStyle = '#0d0e10';
      for (const l of LENS) { g.beginPath(); g.arc(px(l.x), pz(l.z), 6.3 * s, 0, 7); g.fill(); }
      // adhesive border
      g.strokeStyle = 'rgba(224,160,58,0.25)'; g.lineWidth = 2.2 * s;
      g.beginPath(); g.roundRect(px(-HL + 2.6), pz(-HW + 2.6), (L - 5.2) * s, (WD - 5.2) * s, 10 * s); g.stroke();
      g.fillStyle = 'rgba(210,214,218,0.32)';
      g.font = `500 ${2.2 * s}px ${FONT_C}`;
      g.fillText('BACK GLASS ASSY  ·  CERAMIC INK  ·  DO NOT PRESS', px(-30), pz(32));
      g.fillText('MAGSAFE ALIGN', px(-6), pz(-30));
    });
    capTex(inkTex, -HL + 0.6, HL - 0.6, -HW + 0.6, HW - 0.6);
    backG.add(slab(rrShape(L - 1.2, WD - 1.2, R - 0.6), Y_MAG - Y_INK, std(0xffffff, { map: inkTex, roughness: 0.7, metalness: 0 }), Y_INK, 0, 40));

    // camera plateau: polished glass, below the back
    const plateau = new THREE.MeshPhysicalMaterial({ color: COLORS[colorKey].back, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
    tintBack.push(plateau);
    const ps = rrShape(37, 36, 7.5, -57, -15.4);
    for (const l of LENS) ps.holes.push(circHole(l.x, l.z, 6.05));
    ps.holes.push(circHole(...FLASH, 2.6), circHole(...LIDAR, 2.9));
    const pl = slab(ps, 1.1, plateau, -1.1, 0.4, 48);
    backG.add(pl);
    // stainless lens rings
    const ringMat = steel({ side: THREE.DoubleSide, roughness: 0.14 });
    const prof = [[6.05, -1.0], [6.05, -2.95], [6.25, -3.28], [6.65, -3.38], [7.3, -3.33], [7.62, -3.02], [7.62, -1.0]].map(([r, y]) => new THREE.Vector2(r, y));
    const ringGeo = new THREE.LatheGeometry(prof, 72);
    for (const l of LENS) { const r = mesh(ringGeo, ringMat); r.position.set(l.x, 0, l.z); backG.add(r); }
    // flash, LiDAR, mic
    const flashTex = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#ece6d2'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(160,150,120,0.45)'; g.lineWidth = 3;
      for (let r = 14; r < 128; r += 14) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
    });
    backG.add(downDisc(2.55, std(0xffffff, { map: flashTex, roughness: 0.55 }), FLASH[0], -1.12, FLASH[1]));
    backG.add(downDisc(2.85, new THREE.MeshPhysicalMaterial({ color: 0x07080a, roughness: 0.08, clearcoat: 1 }), LIDAR[0], -1.12, LIDAR[1]));
    backG.add(downDisc(0.45, black(0.9), -57.5, -1.12, 0.6));
  }
  phone.add(backG);
  addPart('backglass', backG, { step: 5 });

  /* ================= MagSafe (on the back glass) ================= */
  const magG = new THREE.Group();
  {
    const cx = 2, cz = 0, y = Y_MAG;
    const coilTex = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#20150c'; g.fillRect(0, 0, w, h);
      for (let r = 120; r < 500; r += 7) { g.strokeStyle = r % 2 ? '#c4834b' : '#a96a38'; g.lineWidth = 4.2; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
      g.fillStyle = '#20150c'; g.fillRect(w / 2 - 14, h / 2 + 110, 28, 400);
    });
    magG.add(cyl(21.6, 0.22, black(0.7), cx, y, cz, 96));
    const coil = upDisc(21, std(0xffffff, { map: coilTex, metalness: 0.75, roughness: 0.35 }), cx, y + 0.27, cz, 5.4);
    magG.add(coil);
    magG.add(upDisc(27.6, black(0.75), cx, y + 0.02, cz, 23.4));
    // ring of arc magnets
    const n = 18;
    const magM = std(0xb9bdc1, { metalness: 0.9, roughness: 0.3 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.48, 7.6), magM, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      q.setFromAxisAngle(up, -a);
      m4.compose(new THREE.Vector3(cx + Math.cos(a) * 25.5, y + 0.28, cz + Math.sin(a) * 25.5), q, one);
      im.setMatrixAt(i, m4);
    }
    im.castShadow = true;
    magG.add(im);
    magG.add(block(3.4, 0.48, 11, magM, cx + 33.5, y + 0.04, cz, 0.3));       // orientation magnet
    magG.add(ribbon([[cx, -21], [cx + 1, -29], [cx + 9, -33]], 4.6, y, amberFlex()));
  }
  phone.add(magG);
  addPart('magsafe', magG, { step: 5 });

  phone.add(internals);

  /* ================= Frame: stainless band + aluminium mid-plate ================= */
  const frameG = new THREE.Group();
  {
    const band = rrShape(L, WD, R);
    band.holes.push(rrHole(L - 2.4, WD - 2.4, R - 1.2, 0, 0));
    frameG.add(slab(band, T, steel(), 0, 0.55, 56));

    // mid-plate with camera holes
    const mp = rrShape(L - 2.4, WD - 2.4, R - 1.2);
    for (const l of LENS) mp.holes.push(circHole(l.x, l.z, 6.2));
    mp.holes.push(circHole(...FLASH, 2.9), circHole(...LIDAR, 3.2));
    const midTex = canvasTex(2048, Math.round(2048 * WD / L), (g, w, h) => {
      const px = (x) => ((x + HL) / L) * w, pz = (z) => ((z + HW) / WD) * h, s = w / L;
      g.fillStyle = '#9da2a7'; g.fillRect(0, 0, w, h);
      const rnd = rng(11);
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '40,44,48'},${0.03 + rnd() * 0.05})`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 1.5); }
      // battery adhesive bay
      g.fillStyle = 'rgba(30,32,36,0.35)';
      g.beginPath(); g.roundRect(px(-28), pz(-9.6), 84 * s, 45 * s, 3 * s); g.fill();
      g.beginPath(); g.roundRect(px(-65), pz(7), 37 * s, 29 * s, 3 * s); g.fill();
      // black mylar under logic board
      g.fillStyle = '#1b1c1f';
      g.beginPath(); g.roundRect(px(-39), pz(-36), 64 * s, 22.8 * s, 2 * s); g.fill();
      // laser etching
      g.fillStyle = 'rgba(40,44,48,0.55)';
      g.font = `600 ${3 * s}px ${FONT_C}`;
      g.fillText('A2896', px(30), pz(-4));
      g.font = `500 ${1.6 * s}px ${FONT_C}`;
      g.fillText('MID-PLATE  6000-SERIES AL  ·  821-04172', px(30), pz(-1.2));
      for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if (rnd() < 0.5) g.fillRect(px(46) + i * 0.5 * s, pz(-10) + j * 0.5 * s, 0.5 * s, 0.5 * s);
    });
    capTex(midTex, -HL + 1.2, HL - 1.2, -HW + 1.2, HW - 1.2);
    frameG.add(slab(mp, Y_MID1 - Y_MID0, [std(0xffffff, { map: midTex, metalness: 0.75, roughness: 0.42 }), std(0x8f9499, { metalness: 0.8, roughness: 0.4 })], Y_MID0, 0, 40));

    // screw bosses on the mid-plate
    const boss = std(0x7d8288, { metalness: 0.85, roughness: 0.35 });
    for (const [x, z] of [[-40.5, -36.2], [27, -36.2], [27, -12], [-74, -34], [-74, 34], [56, -36], [77, 36], [77, -36], [-37, 36], [10, 37], [57.5, 6]]) {
      frameG.add(cyl(0.75, 0.6, boss, x, Y_MID1, z, 16));
    }

    // antenna lines (plastic)
    const antM = std(COLORS[colorKey].frame, { roughness: 0.65, metalness: 0 });
    tintAnt.push(antM);
    for (const x of [-62, 61]) for (const s of [-1, 1]) frameG.add(block(1.1, T - 1.1, 0.3, antM, x, 0.55, s * (HW - 0.12)));
    frameG.add(block(1.1, T - 1.1, 0.3, antM, 14, 0.55, -(HW - 0.12)));
    for (const z of [-19, 19]) for (const s of [-1, 1]) frameG.add(block(0.3, T - 1.1, 1.1, antM, s * (HL - 0.12), 0.55, z));

    // buttons
    const btn = steel({ roughness: 0.22 });
    const yc = T / 2;
    frameG.add(block(21, 2.5, 1.3, btn, -36, yc - 1.25, -HW - 0.2, 0.5));          // side button
    const recess = black(0.6);
    frameG.add(block(8.2, 3.0, 0.3, recess, -54, yc - 1.5, HW + 0.02, 0.12));      // action switch recess
    frameG.add(block(5.8, 2.0, 1.0, btn, -54.6, yc - 1.0, HW + 0.2, 0.4));         // switch
    frameG.add(block(10.5, 2.5, 1.3, btn, -40.5, yc - 1.25, HW + 0.2, 0.5));       // volume up
    frameG.add(block(10.5, 2.5, 1.3, btn, -27.5, yc - 1.25, HW + 0.2, 0.5));       // volume down
    // dual nano-SIM tray (mainland China)
    frameG.add(block(16.2, 2.9, 0.12, recess, 6, yc - 1.45, HW + 0.02, 0.05));
    frameG.add(block(15.6, 2.4, 0.18, steel({ roughness: 0.28 }), 6, yc - 1.2, HW + 0.03, 0.08));
    const pin = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 14), recess);
    pin.rotation.x = Math.PI / 2; pin.position.set(-0.4, yc, HW + 0.1);
    frameG.add(pin);

    // bottom end: Lightning, speaker / mic holes, pentalobe screws
    const hole = std(0x07080a, { roughness: 0.8 });
    frameG.add(block(0.5, 3.0, 8.6, hole, HL - 0.18, yc - 1.5, 0, 0.24));
    const hg = new THREE.CylinderGeometry(0.55, 0.55, 0.5, 14);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const h = new THREE.Mesh(hg, hole);
      h.rotation.z = Math.PI / 2; h.position.set(HL - 0.18, yc, s * (8.6 + i * 1.6));
      frameG.add(h);
    }
    const screwM = std(0xc9ccd0, { metalness: 1, roughness: 0.25 });
    for (const s of [-1, 1]) {
      const sc = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 5), screwM);
      sc.rotation.z = Math.PI / 2; sc.position.set(HL - 0.14, yc, s * 5.8);
      frameG.add(sc);
    }
  }
  internals.add(frameG);
  addPart('frame', frameG, { step: 5 });

  /* ================= Rear cameras ================= */
  const camG = new THREE.Group();
  {
    const shell = darkMetal(), barrelM = std(0x141518, { roughness: 0.32, metalness: 0.45 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x06070a, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02 });
    const elem = new THREE.MeshPhysicalMaterial({ color: 0x1b2440, roughness: 0.06, metalness: 0.2, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 520], clearcoat: 1 });
    const innerRing = std(0x2a2d33, { roughness: 0.4, metalness: 0.5 });
    const capM = std(0x3a3d43, { metalness: 0.7, roughness: 0.3 });
    for (const l of LENS) {
      const [bw, bd] = l.box;
      camG.add(block(bw, l.h, bd, shell, l.x, Y_MID1, l.z, 0.6));
      camG.add(block(bw - 1.4, 0.25, bd - 1.4, capM, l.x, Y_MID1 + l.h, l.z, 0.3));
      camG.add(cyl(l.r, 5.0, barrelM, l.x, -3.0, l.z, 48));
      for (const y of [-2.5, -0.6, 1.0]) camG.add(cyl(l.r + 0.22, 0.35, barrelM, l.x, y, l.z, 48));
      camG.add(downDisc(l.r - 0.15, glass, l.x, -3.02, l.z, 3.5));
      camG.add(downDisc(3.5, elem, l.x, -2.7, l.z));
      camG.add(downDisc(3.6, innerRing, l.x, -2.95, l.z, 3.45));
      const tex = stickerTex(320, 120, '#2f3237', [{ text: l.tag, size: 52, color: '#c9cfd4' }]);
      camG.add(decal(Math.min(bw - 3, 9), 3.4, tex, l.x, Y_MID1 + l.h + 0.29, l.z + bd / 2 - 3));
    }
    // bracket with module openings
    const br = rrShape(36.4, 35.4, 3.2, -57, -16.6);
    for (const l of LENS) br.holes.push(rrHole(l.box[0] + 0.6, l.box[1] + 0.6, 0.9, l.x, l.z));
    camG.add(slab(br, 0.3, shieldSteel(), 5.3, 0, 16));
    const scr = std(0x6f747a, { metalness: 0.9, roughness: 0.3 });
    for (const [x, z] of [[-74, -33.4], [-40.4, -33.4], [-74, 0.2], [-40.4, 0.2]]) camG.add(cyl(0.6, 0.3, scr, x, 5.6, z, 14));
    // flexes to the logic board
    const flex = amberFlex();
    camG.add(ribbon([[-58.6, -28.5], [-46, -31.5], [-38.2, -31]], 4, 6.22, flex));
    camG.add(ribbon([[-41.7, -22.5], [-38.2, -23]], 3.4, 6.22, flex));
    camG.add(ribbon([[-51.2, -5.5], [-45, -10], [-38.2, -16.2]], 3.4, 6.22, flex));
  }
  internals.add(camG);
  addPart('cameras', camG, { step: 4 });

  /* ================= Logic board (stacked) ================= */
  const BX0 = -40, BX1 = 26, BZ0 = -36.8, BZ1 = -12.5;
  const BCX = (BX0 + BX1) / 2, BCZ = (BZ0 + BZ1) / 2, BW = BX1 - BX0, BD = BZ1 - BZ0;
  const logicG = new THREE.Group();
  const upperG = new THREE.Group();
  const socG = new THREE.Group(), nandG = new THREE.Group(), modemG = new THREE.Group();
  {
    const side = std(0x1a2a22, { roughness: 0.5 });
    const lowerTex = pcbTex(BX0, BX1, BZ0, BZ1, 23, (g, px, pz) => {
      g.font = `600 30px ${FONT_C}`;
      g.fillText('LOWER  820-02862', px(-36), pz(-14.6));
      g.strokeRect(px(-9.4), pz(-29.9), px(1.4) - px(-9.4), pz(-19.3) - pz(-29.9));
      g.fillText('U_BB', px(-9), pz(-31));
    });
    logicG.add(slab(rrShape(BW, BD, 2.5, BCX, BCZ), 0.8, [std(0xffffff, { map: lowerTex, roughness: 0.42, metalness: 0.1 }), side], Y_MID1, 0, 16));
    // interposer walls
    const wall = std(0x2c4237, { roughness: 0.5 });
    const goldEdge = gold();
    const wy = Y_MID1 + 0.8, wh = 1.4;
    for (const [w, d, x, z] of [[BW - 1.2, 1.0, BCX, BZ0 + 1.1], [BW - 1.2, 1.0, BCX, BZ1 - 1.1], [1.0, BD - 3.2, BX0 + 1.1, BCZ], [1.0, BD - 3.2, BX1 - 1.1, BCZ]]) {
      logicG.add(block(w, wh, d, wall, x, wy, z));
      logicG.add(block(w, 0.05, d, goldEdge, x, wy + wh, z));
    }
    // lower-board parts (visible once the sandwich opens)
    modemG.add(block(10, 0.8, 10, black(0.5), -4, wy, -24.6, 0.12));
    modemG.add(decal(9.2, 9.2, chipTex([{ text: 'QUALCOMM', size: 64 }, { text: 'SDX65M', size: 92 }, { text: '002 2230', size: 52, weight: 500 }]), -4, wy + 0.85, -24.6));
    logicG.add(modemG);
    const lowParts = [[10, -21, 6, 6], [18.5, -29, 4.4, 5.4], [-21, -29, 4.4, 5.4], [-28, -19, 5, 4]];
    for (const [x, z, w, d] of lowParts) {
      logicG.add(block(w, 0.6, d, x === 10 ? black(0.5) : std(0x9ea3a8, { metalness: 0.8, roughness: 0.35 }), x, wy, z, 0.1));
    }
    logicG.add(scatter(220, BX0 + 2.4, BX1 - 2.4, BZ0 + 2.4, BZ1 - 2.4, [[-4, -24.6, 10, 10], ...lowParts], wy, 41));

    // upper board
    const upy = wy + wh;           // 4.2
    const upperTex = pcbTex(BX0, BX1, BZ0, BZ1, 57, (g, px, pz) => {
      g.font = `600 30px ${FONT_C}`;
      g.fillText('iPhone 14 Pro Max  AP  820-02861', px(-34), pz(-13.8));
      g.font = `600 24px ${FONT_C}`;
      g.fillText('U_SOC', px(-12.8), pz(-32.6)); g.fillText('U_NAND', px(6), pz(-32.6)); g.fillText('J_DISP', px(18.4), pz(-36));
      g.fillText('J_BATT', px(-23.5), pz(-13.6)); g.fillText('J_CAM', px(-39), pz(-34.4));
    });
    upperG.add(slab(rrShape(BW, BD, 2.5, BCX, BCZ), 0.8, [std(0xffffff, { map: upperTex, roughness: 0.42, metalness: 0.1 }), side], upy, 0, 16));
    const top = upy + 0.8;         // 5.0
    // A16 Bionic (package-on-package with LPDDR5)
    socG.add(block(14.6, 0.35, 14.6, std(0x3a3b2c, { roughness: 0.5 }), -6, top, -24.6, 0.1));
    socG.add(block(13.6, 0.55, 13.6, std(0x2c2e33, { metalness: 0.55, roughness: 0.28 }), -6, top + 0.35, -24.6, 0.2));
    socG.add(decal(12.4, 12.4, chipTex([{ text: 'A16', size: 150 }, { text: 'APL1W10', size: 64 }, { text: '339S01084  2236', size: 46, weight: 500 }], '#2c2e33', 'rgba(198,204,210,0.72)'), -6, top + 0.92, -24.6));
    upperG.add(socG);
    nandG.add(block(11, 0.8, 13, black(0.5), 11, top, -24.6, 0.12));
    nandG.add(decal(10.2, 12, chipTex([{ text: 'NAND', size: 80 }, { text: '256GB', size: 96 }, { text: 'NVMe  2234', size: 50, weight: 500 }], '#1d1f23', 'rgba(205,210,214,0.75)', 448, 528), 11, top + 0.85, -24.6));
    upperG.add(nandG);
    const upParts = [
      [-24.5, -30, 7, 7, 'PMIC', 0.6], [-25, -19.5, 4.6, 4.6, 'AUDIO', 0.5], [22, -19.4, 6, 8, 'WLAN', 0.9], [21, -26.6, 3.2, 3.2, 'U1', 0.45],
    ];
    for (const [x, z, w, d, label, h] of upParts) {
      const isCan = label === 'WLAN';
      upperG.add(block(w, h, d, isCan ? std(0xb8bdc2, { metalness: 0.9, roughness: 0.3 }) : black(0.5), x, top, z, 0.1));
      upperG.add(decal(w * 0.86, d * 0.86, chipTex([{ text: label, size: 110 }], isCan ? '#b8bdc2' : '#1d1f23', isCan ? 'rgba(40,44,48,0.75)' : 'rgba(205,210,214,0.75)', 256, Math.round(256 * d / w)), x, top + h + 0.04, z));
    }
    // board-to-board receptacles
    const recM = std(0x1b1c1f, { roughness: 0.5 }), pinM = gold();
    for (const z of [-31, -23, -16.2]) { upperG.add(block(2.3, 0.55, 5.2, recM, -37.6, top, z, 0.08)); upperG.add(block(0.9, 0.04, 4.4, pinM, -37.6, top + 0.55, z)); }
    upperG.add(block(6.4, 0.55, 2.4, recM, 21.5, top, -33.4, 0.08)); upperG.add(block(5.6, 0.04, 1.0, pinM, 21.5, top + 0.55, -33.4));
    upperG.add(block(4.2, 0.45, 1.9, recM, -20, top, -14.3, 0.08));
    upperG.add(scatter(320, BX0 + 1.2, BX1 - 1.2, BZ0 + 1.2, BZ1 - 1.2,
      [[-6, -24.6, 14.6, 14.6], [11, -24.6, 11, 13], ...upParts.map((p) => p.slice(0, 4)), [-37.6, -23, 2.3, 22], [21.5, -33.4, 6.4, 2.4], [-20, -14.3, 4.2, 1.9]], top, 77));
    logicG.add(upperG);
  }
  internals.add(logicG);
  addPart('logic', logicG, { step: 4 });
  addPart('soc', socG, { step: 4 });
  addPart('nand', nandG, { step: 4 });
  addPart('modem', modemG, { step: 4 });

  /* ================= Lightning port + flex ================= */
  const portG = new THREE.Group();
  {
    portG.add(block(5.4, 2.8, 11, std(0xaeb3b8, { metalness: 0.9, roughness: 0.3 }), 76.3, 2.6, 0, 0.6));
    portG.add(block(0.3, 1.6, 7.0, std(0x050506, { roughness: 0.9 }), 79.05, 3.2, 0, 0.1));
    portG.add(ribbon([[73.6, -3], [62, -6.6], [55, -9.8], [46, -11.6], [27.5, -18]], 4.6, Y_MID1, amberFlex()));
    const mic = std(0x2b2d31, { metalness: 0.6, roughness: 0.4 });
    portG.add(block(3, 1.0, 3, mic, 70, Y_MID1, 6.2, 0.3));
    portG.add(cyl(0.9, 0.3, std(0x0b0c0e), 70, Y_MID1 + 1.0, 6.2, 16));
  }
  internals.add(portG);
  addPart('port', portG, { step: 4 });

  /* ================= Battery ================= */
  const batG = new THREE.Group();
  {
    const pts = [[-29, -10.6], [57, -10.6], [57, 36.4], [-66, 36.4], [-66, 6], [-29, 6]];
    const tex = canvasTex(2048, Math.round(2048 * 47 / 123), (g, w, h) => {
      const px = (x) => ((x + 66) / 123) * w, pz = (z) => ((z + 10.6) / 47) * h, s = w / 123;
      g.fillStyle = '#141518'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e9ebe6';
      g.font = `600 ${3.4 * s}px ${FONT_C}`; g.fillText('Li-ion Battery', px(-22), pz(0));
      g.font = `600 ${2.6 * s}px ${FONT_C}`; g.fillText('3.86V ⎓  16.68Wh  4323mAh', px(-22), pz(4.4));
      g.font = `500 ${2.1 * s}px ${FONT_C}`; g.fillStyle = 'rgba(233,235,230,0.7)';
      g.fillText('Model A2830   Charge Limit 4.45V', px(-22), pz(8));
      g.font = `500 ${1.9 * s}px ${FONT_B}`; g.fillStyle = 'rgba(224,160,58,0.9)';
      g.fillText('警告：请勿拆解、挤压、刺穿或焚烧电池', px(-22), pz(12.2));
      g.fillStyle = 'rgba(233,235,230,0.55)'; g.font = `500 ${1.7 * s}px ${FONT_C}`;
      g.fillText('Battery Cell Manufacturer  ·  Made in China  ·  2235', px(-22), pz(15.6));
      // regulatory marks
      g.strokeStyle = 'rgba(233,235,230,0.55)'; g.lineWidth = 0.18 * s;
      for (let i = 0; i < 4; i++) { g.strokeRect(px(-22 + i * 5), pz(18.6), 3.6 * s, 3.6 * s); }
      g.beginPath(); g.arc(px(1.6), pz(20.4), 1.8 * s, 0, 7); g.stroke();
      // data matrix
      const rnd = rng(5); g.fillStyle = 'rgba(233,235,230,0.8)';
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if (rnd() < 0.5 || i === 0 || j === 15) g.fillRect(px(40) + i * 0.42 * s, pz(1) + j * 0.42 * s, 0.42 * s, 0.42 * s);
    });
    capTex(tex, -66, 57, -10.6, 36.4);
    batG.add(slab(polyShape(pts, 3), 4.0, [std(0xffffff, { map: tex, roughness: 0.6, metalness: 0.05 }), std(0x2b2c30, { roughness: 0.35, metalness: 0.6 })], Y_MID1, 0.5, 12));
    // pull tabs
    const tab = std(0x1f2023, { roughness: 0.75 });
    for (const z of [-7, 2]) { batG.add(block(4.4, 0.08, 5, tab, 59.2, Y_MID1, z)); batG.add(block(1.2, 0.09, 5, std(0xe9ebe6, { roughness: 0.7 }), 61, Y_MID1, z)); }
    // flex + connector onto the logic board
    batG.add(ribbon([[-20, -9.6], [-20, -14.3]], 3.8, 5.45, blackFlex()));
    batG.add(block(4.4, 0.6, 2.2, std(0x1b1c1f, { roughness: 0.5 }), -20, 5.45, -14.3, 0.1));
  }
  internals.add(batG);
  addPart('battery', batG, { step: 3 });

  /* ================= Taptic Engine ================= */
  const tapG = new THREE.Group();
  {
    const shell = std(0x9aa0a6, { metalness: 0.85, roughness: 0.34 });
    tapG.add(block(18, 3.4, 25, shell, 67, Y_MID1, 20.5, 1.6));
    for (const s of [-1, 1]) tapG.add(block(3.2, 0.4, 3.6, shell, 67 + s * 10.2, Y_MID1, 20.5 + s * 9));
    const tex = stickerTex(560, 300, '#e9ebe6', [
      { text: 'Taptic Engine', size: 70, color: '#1f282e' },
      { text: 'LRA  ·  923-07871', size: 46, color: '#5b666c', weight: 500 },
      { text: 'X-axis linear', size: 40, color: '#5b666c', weight: 500 },
    ], '#3a7a5a');
    tapG.add(decal(13, 7, tex, 67, Y_MID1 + 3.45, 20.5));
    tapG.add(ribbon([[58.4, 14], [55, 9]], 3, Y_MID1 + 2.6, amberFlex()));
  }
  internals.add(tapG);
  addPart('taptic', tapG, { step: 3 });

  /* ================= Bottom speaker ================= */
  const spkG = new THREE.Group();
  {
    const body = std(0x1a1b1e, { roughness: 0.6 });
    spkG.add(block(18, 3.6, 26, body, 67, Y_MID1, -21, 1.6));
    spkG.add(block(11, 0.3, 17, std(0x25272b, { roughness: 0.45 }), 66, Y_MID1 + 3.6, -21, 1.2));
    const grill = canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = '#2b2e33'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0d0e10';
      for (let y = 6; y < h; y += 8) for (let x = 6 + ((y / 8) % 2) * 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
    });
    spkG.add(decal(2.6, 20, grill, 74.6, Y_MID1 + 3.65, -21));
    const scr = std(0x6f747a, { metalness: 0.9, roughness: 0.3 });
    for (const z of [-32, -10]) spkG.add(cyl(0.65, 0.35, scr, 59.6, Y_MID1 + 3.6, z, 14));
    spkG.add(ribbon([[58.2, -12], [54, -12.4]], 3, Y_MID1 + 3.2, blackFlex()));
  }
  internals.add(spkG);
  addPart('speaker', spkG, { step: 3 });

  /* ================= Logic-board shield + battery bracket ================= */
  const shieldG = new THREE.Group();
  {
    const tex = canvasTex(1600, Math.round(1600 * 22.6 / 64), (g, w, h) => {
      g.fillStyle = '#b5babe'; g.fillRect(0, 0, w, h);
      const rnd = rng(9);
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '50,54,58'},${0.04 + rnd() * 0.06})`; g.fillRect(0, rnd() * h, w, 1); }
      g.strokeStyle = 'rgba(60,64,68,0.35)'; g.lineWidth = 3;
      for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(80 + i * 180, 90 + j * 150, 16, 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(50,54,58,0.6)'; g.font = `600 34px ${FONT_C}`;
      g.fillText('EMI SHIELD  ·  DO NOT REMOVE', 60, h - 40);
    });
    capTex(tex, -39, 25, -35.9, -13.3);
    const plate = std(0xffffff, { map: tex, metalness: 0.85, roughness: 0.3 });
    shieldG.add(slab(rrShape(64, 22.6, 2.2, -7, -24.6), 0.22, plate, 6.0, 0, 12));
    const br = shieldSteel();
    shieldG.add(block(9, 0.28, 6.4, br, -20, 6.0, -12.6, 0.12));           // battery connector bracket
    shieldG.add(block(9, 0.28, 6.4, br, 21.5, 6.0, -33.0, 0.12));          // display connector bracket
    const scr = std(0x5d6268, { metalness: 0.9, roughness: 0.3 });
    for (const [x, z] of [[-24, -13], [-16, -13], [17.6, -33.6], [25, -33.6], [-38, -35], [-38, -14], [8, -35.4], [24.6, -14]]) {
      shieldG.add(cyl(0.55, 0.3, scr, x, 6.24, z, 12));
      shieldG.add(block(0.7, 0.04, 0.18, std(0x1c1d20), x, 6.54, z));
    }
  }
  internals.add(shieldG);
  addPart('shields', shieldG, { step: 2 });

  /* ================= TrueDepth + earpiece ================= */
  const tdG = new THREE.Group();
  {
    const cx = -71.8;
    tdG.add(block(6.4, 3.2, 23, darkMetal(), cx, Y_MID1, 0, 0.5));
    tdG.add(block(6.8, 0.3, 24, shieldSteel(), cx, 5.2, 0, 0.12));
    const lensGlass = new THREE.MeshPhysicalMaterial({ color: 0x0a0b10, roughness: 0.05, clearcoat: 1 });
    const iri = new THREE.MeshPhysicalMaterial({ color: 0x1e2742, roughness: 0.06, metalness: 0.2, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 1 });
    const body = std(0x1f2125, { roughness: 0.4, metalness: 0.4 });
    // IR camera, flood illuminator, front camera, dot projector (along the island)
    tdG.add(cyl(1.6, 0.8, body, cx, 5.5, -8, 32)); tdG.add(upDisc(1.0, lensGlass, cx, 6.32, -8));
    tdG.add(block(2.4, 0.6, 2.4, body, cx, 5.5, -4.2, 0.2)); tdG.add(block(1.4, 0.04, 1.4, std(0x3b2a3a, { roughness: 0.3 }), cx, 6.1, -4.2));
    tdG.add(cyl(2.3, 0.75, body, cx, 5.5, 3.6, 40)); tdG.add(upDisc(1.45, iri, cx, 6.27, 3.6)); tdG.add(upDisc(2.0, lensGlass, cx, 6.26, 3.6, 1.45));
    tdG.add(cyl(1.9, 0.75, body, cx, 5.5, 8.6, 32)); tdG.add(upDisc(1.1, lensGlass, cx, 6.27, 8.6));
    tdG.add(ribbon([[cx + 2, -10.5], [-66, -12.6], [-42, -12.6], [-38.2, -14.8]], 3.4, 6.22, amberFlex()));
  }
  internals.add(tdG);
  addPart('truedepth', tdG, { step: 2 });

  const earG = new THREE.Group();
  {
    earG.add(block(3.2, 2.6, 15, std(0x1a1b1e, { roughness: 0.55 }), -77.4, 2.4, 0, 0.5));
    const grill = canvasTex(64, 320, (g, w, h) => {
      g.fillStyle = '#2b2e33'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0b0c0e';
      for (let y = 6; y < h; y += 7) for (let x = 6 + ((y / 7) % 2) * 3.5; x < w; x += 7) { g.beginPath(); g.arc(x, y, 1.8, 0, 7); g.fill(); }
    });
    earG.add(decal(2.6, 13, grill, -77.4, 5.04, 0));
  }
  internals.add(earG);
  addPart('earpiece', earG, { step: 2 });

  /* ================= Display assembly ================= */
  const dispG = new THREE.Group();
  const SW = 900, SH = 1950;
  let screenTex, lastMinute = -1;
  function drawScreen(g) {
    const pal = COLORS[colorKey].wall;
    const now = new Date();
    g.fillStyle = '#000'; g.fillRect(0, 0, SW, SH);
    g.save();
    g.beginPath(); g.roundRect(0, 0, SW, SH, 118); g.clip();
    const lg = g.createLinearGradient(0, 0, SW * 0.35, SH);
    lg.addColorStop(0, pal[0]); lg.addColorStop(0.55, pal[1]); lg.addColorStop(1, pal[2]);
    g.fillStyle = lg; g.fillRect(0, 0, SW, SH);
    for (const [x, y, r, c] of [[SW * 0.9, SH * 0.16, 560, 'rgba(255,255,255,0.18)'], [SW * 0.05, SH * 0.66, 700, pal[3]], [SW * 0.7, SH * 0.95, 520, 'rgba(255,255,255,0.12)']]) {
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, SW, SH);
    }
    for (let i = 0; i < 6; i++) {
      const y0 = SH * (0.5 + i * 0.075);
      g.beginPath(); g.moveTo(-60, y0);
      g.bezierCurveTo(SW * 0.28, y0 - 280 + i * 34, SW * 0.68, y0 + 220 - i * 20, SW + 60, y0 - 140 + i * 24);
      g.lineTo(SW + 60, SH + 60); g.lineTo(-60, SH + 60); g.closePath();
      g.fillStyle = `rgba(255,255,255,${0.035 + i * 0.012})`; g.fill();
    }
    const vg = g.createLinearGradient(0, 0, 0, SH * 0.45);
    vg.addColorStop(0, 'rgba(0,0,0,0.28)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = vg; g.fillRect(0, 0, SW, SH * 0.45);

    g.fillStyle = '#fff';
    // status bar
    g.font = `600 34px ${FONT_B}`; g.textAlign = 'left'; g.fillText('中国移动', 64, 78);
    for (let i = 0; i < 4; i++) g.fillRect(SW - 236 + i * 13, 70 - 8 - i * 6, 9, 10 + i * 6);
    g.font = `600 30px ${FONT_C}`; g.fillText('5G', SW - 176, 78);
    g.beginPath(); g.roundRect(SW - 128, 50, 62, 30, 9); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.stroke();
    g.beginPath(); g.roundRect(SW - 124, 54, 54, 22, 6); g.fill();
    g.fillRect(SW - 62, 59, 5, 12);
    // Dynamic Island
    g.fillStyle = '#000'; g.beginPath(); g.roundRect((SW - 264) / 2, 26, 264, 78, 39); g.fill();
    g.fillStyle = '#0d1018'; g.beginPath(); g.arc(SW / 2 + 92, 65, 15, 0, 7); g.fill();
    g.fillStyle = 'rgba(90,110,170,0.45)'; g.beginPath(); g.arc(SW / 2 + 88, 61, 5, 0, 7); g.fill();
    // lock
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 6;
    g.beginPath(); g.arc(SW / 2, 172, 13, Math.PI, 0); g.stroke();
    g.beginPath(); g.roundRect(SW / 2 - 19, 170, 38, 30, 6); g.fill();
    // date + time
    g.textAlign = 'center';
    g.font = `500 52px ${FONT_B}`;
    g.fillText(`${now.getMonth() + 1}月${now.getDate()}日 星期${'日一二三四五六'[now.getDay()]}`, SW / 2, 300);
    g.font = `500 330px "Barlow", sans-serif`;
    g.fillText(`${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, SW / 2, 620);
    // widgets
    const wd = [['100', 1], ['18°', 0.62], ['6.2k', 0.78]];
    wd.forEach(([txt, p], i) => {
      const x = SW / 2 + (i - 1) * 180, y = 770;
      g.lineWidth = 11; g.strokeStyle = 'rgba(255,255,255,0.25)';
      g.beginPath(); g.arc(x, y, 62, 0, 7); g.stroke();
      g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke();
      g.font = `600 40px ${FONT_C}`; g.fillText(txt, x, y + 14);
    });
    // quick buttons + home indicator
    for (const x of [130, SW - 130]) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x, SH - 220, 58, 0, 7); g.fill(); }
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(112, SH - 250); g.lineTo(148, SH - 250); g.lineTo(140, SH - 228); g.lineTo(120, SH - 228); g.fill();
    g.fillRect(121, SH - 228, 18, 36);
    g.beginPath(); g.roundRect(SW - 160, SH - 240, 60, 42, 8); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(SW - 130, SH - 219, 12, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(SW / 2 - 140, SH - 46, 280, 12, 6); g.fill();
    g.restore();
    lastMinute = now.getMinutes();
  }
  {
    dispG.add(slab(rrShape(L - 1.6, WD - 1.6, R - 0.8), 0.7, std(0x0a0b0d, { roughness: 0.5 }), Y_DISP, 0, 40));
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 });
    dispG.add(slab(rrShape(L - 1.0, WD - 1.0, R - 0.5), T - 7.0, glass, 7.0, 0.35, 56));
    screenTex = canvasTex(SW, SH, drawScreen);
    const sg = new THREE.PlaneGeometry(71.2, 154.4);
    sg.rotateX(-Math.PI / 2); sg.rotateY(Math.PI / 2);
    const screen = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0.8, roughness: 0.14, metalness: 0 }));
    screen.material.userData.keepEmissive = true;
    screen.position.y = T + 0.04;
    dispG.add(screen);
    dispG.add(block(0.5, 0.12, 11, std(0x020203, { roughness: 0.9 }), -HL + 0.85, T - 0.1, 0));   // earpiece slit
    // flex folded under the panel
    dispG.add(ribbon([[22.5, -36.5], [22.5, -31]], 6, Y_DISP - 0.14, amberFlex()));
  }
  internals.add(dispG);
  addPart('display', dispG, { step: 1 });

  /* ================= Explode choreography (mm, parent space) ================= */
  addMover(dispG, [0, 92, -14], 1, [0, 1], [0.38, 0, 0]);
  addMover(tdG, [0, 50, 0], 2, [0, 0.7]);
  addMover(earG, [0, 50, 0], 2, [0.15, 0.85]);
  addMover(shieldG, [0, 60, 0], 2, [0.3, 1]);
  addMover(batG, [0, 38, 8], 3, [0, 0.8]);
  addMover(tapG, [0, 38, 0], 3, [0.2, 0.9]);
  addMover(spkG, [0, 38, 0], 3, [0.3, 1]);
  addMover(camG, [0, 44, 0], 4, [0, 0.65]);
  addMover(portG, [0, 24, 0], 4, [0.15, 0.75]);
  addMover(logicG, [0, 24, 0], 4, [0.25, 0.8]);
  addMover(upperG, [0, 12, 0], 4, [0.6, 1]);
  addMover(internals, [0, 40, 0], 5);
  addMover(magG, [0, 12, 0], 5, [0.3, 1]);

  /* ================= Part metadata ================= */
  const meta = {
    display: {
      name: '显示屏总成', short: '6.7″ OLED 120 Hz', anchor: [36, 8, 26],
      sub: '超视网膜 XDR 显示屏，超瓷晶面板',
      rows: [['类型', 'OLED，全天候显示'], ['尺寸', '6.7 英寸（对角线）'], ['分辨率', '2796 × 1290，460 ppi'], ['刷新率', 'ProMotion 自适应，1–120 Hz'],
        ['亮度', '典型 1000 尼特，HDR 1600 尼特，户外峰值 2000 尼特'], ['顶部', '灵动岛（药丸形开孔）']],
      note: '屏幕上的时间和日期是实时的。拆机时屏幕像书本一样翻开，排线在电源键一侧。',
    },
    truedepth: {
      name: '原深感摄像头', short: '12 MP 自动对焦', anchor: [-71.8, 6.6, 9],
      sub: '前置摄像头 + 面容 ID',
      rows: [['前置摄像头', '1200 万像素，ƒ/1.9，自动对焦'], ['面容 ID', '点阵投影器、红外镜头、泛光感应元件'], ['位置', '灵动岛正下方']],
      note: '从左到右依次是：红外镜头、泛光感应元件、前置摄像头、点阵投影器。',
    },
    earpiece: {
      name: '听筒扬声器', short: '立体声上声道', anchor: [-77.4, 5.2, -6],
      sub: '藏在屏幕与中框之间的细缝里',
      rows: [['作用', '通话听筒，兼立体声的上声道'], ['出声口', '屏幕顶边的细长缝']],
    },
    shields: {
      name: '主板屏蔽罩', short: '电池与屏幕接口支架', anchor: [-30, 6.3, -20],
      sub: '不锈钢屏蔽罩和两块接口压板',
      rows: [['作用', '电磁屏蔽，压住电池与屏幕排线接口'], ['螺丝', '三角头 Y000 与十字头 #000']],
      note: '拆机第一件事：卸下压板，断开电池排线，再碰其他部件。',
    },
    battery: {
      name: '电池', short: '4323 mAh', anchor: [10, 6.2, 18],
      sub: 'L 形锂离子电池',
      rows: [['容量', '4323 mAh'], ['能量', '16.68 Wh'], ['标称电压', '3.86 V'], ['型号', 'A2830'],
        ['续航', '视频播放最长 29 小时'], ['快充', '20 W 以上适配器，约 35 分钟充至 50%']],
      note: '底部两条黑色易拉胶条，拉出后电池才能取下。',
    },
    taptic: {
      name: 'Taptic Engine', short: '线性马达', anchor: [67, 5.6, 26],
      sub: '横向线性振动马达',
      rows: [['类型', '横向线性马达 (LRA)'], ['作用', '触感反馈、来电振动']],
      note: '选中或悬停时它会振动。',
    },
    speaker: {
      name: '底部扬声器', short: '立体声下声道', anchor: [67, 5.8, -30],
      sub: '与听筒组成立体声',
      rows: [['作用', '外放主扬声器，立体声下声道'], ['出声口', '底部右侧 6 个孔']],
    },
    cameras: {
      name: '后置摄像头模组', short: '48 + 12 + 12 MP', anchor: [-66.4, 6.6, -32],
      sub: 'Pro 级摄像头系统',
      rows: [['主摄', '4800 万像素，ƒ/1.78，24 mm，第二代传感器位移防抖'], ['超广角', '1200 万像素，ƒ/2.2，13 mm，120° 视角'],
        ['长焦', '1200 万像素，ƒ/2.8，77 mm，3 倍光学变焦'], ['激光雷达', 'LiDAR 扫描仪，位于镜头凸台右下'], ['视频', '最高 4K 60 fps，电影效果模式 4K 30 fps']],
      note: '镜头穿过中板和背板上的孔，伸进背面的镜头凸台。',
    },
    logic: {
      name: '主板', short: '双层堆叠', anchor: [-30, 5.6, -36.5],
      sub: '上下两层 PCB，中间是转接框',
      rows: [['结构', '双层堆叠（三明治）'], ['无线', 'Wi-Fi 6、蓝牙 5.3、U1 超宽带、NFC'], ['网络', '5G（Sub-6 GHz）'], ['SIM', '国行版双 nano-SIM 卡槽'], ['接口', 'Lightning，USB 2.0']],
      note: '第 4 步后半段，上层板会抬起来，露出下层板上的基带。',
    },
    soc: {
      name: 'A16 仿生芯片', short: '4 nm，6 核', anchor: [-6, 6.1, -24.6],
      sub: '与 6 GB 内存叠层封装',
      rows: [['工艺', '台积电 4 nm'], ['CPU', '6 核（2 性能核 + 4 能效核）'], ['GPU', '5 核'], ['神经网络引擎', '16 核，每秒 17 万亿次运算'],
        ['晶体管', '约 160 亿个'], ['运行内存', '6 GB LPDDR5，叠在芯片上方 (PoP)']],
    },
    nand: {
      name: '闪存', short: '128 GB – 1 TB', anchor: [11, 6, -24.6],
      sub: 'NVMe 闪存颗粒',
      rows: [['容量档位', '128 GB / 256 GB / 512 GB / 1 TB'], ['接口', 'NVMe（Apple 自研主控在 A16 内）']],
      note: '模型上画的是 256 GB 版本的颗粒。',
    },
    modem: {
      name: '基带芯片', short: '骁龙 X65', anchor: [-4, 3.8, -24.6],
      sub: '高通 Snapdragon X65 5G 调制解调器',
      rows: [['型号', 'SDX65M'], ['网络', '5G NR（Sub-6 GHz）、LTE'], ['位置', '下层主板']],
      note: '它在下层板上，上层板抬起之后才看得见。',
    },
    port: {
      name: 'Lightning 接口', short: 'USB 2.0', anchor: [76, 5.6, 4],
      sub: '尾插与主板排线，含底部麦克风',
      rows: [['接口', 'Lightning'], ['传输速率', 'USB 2.0，最高 480 Mb/s'], ['有线快充', '最高约 27 W']],
    },
    frame: {
      name: '不锈钢中框', short: '外框 + 中板', anchor: [40, 7.9, 38.8],
      sub: '手术级不锈钢外框，铝合金中板',
      rows: [['外框', '手术级不锈钢，抛光'], ['按键', '侧边按钮、音量键、静音开关'], ['卡托', '国行双卡，位于左侧'],
        ['防水', 'IP68（最深 6 米，最长 30 分钟）'], ['尺寸', '160.7 × 77.6 × 7.85 mm'], ['重量', '240 克']],
      note: '外框上的几条细线是天线断点。',
    },
    magsafe: {
      name: 'MagSafe 线圈', short: '15 W 磁吸充电', anchor: [2, 1.4, 27],
      sub: '充电线圈 + 环形磁铁 + 定位磁铁',
      rows: [['MagSafe', '最高 15 W'], ['Qi 无线充', '最高 7.5 W'], ['结构', '铜线圈、18 块环形磁铁、底部一块定位磁铁']],
    },
    backglass: {
      name: '背板玻璃', short: '亚光玻璃', anchor: [-30, 0.8, 34],
      sub: '磨砂质感玻璃，抛光镜头凸台',
      rows: [['材质', '亚光质感玻璃'], ['镜头凸台', '抛光玻璃，三颗镜头带不锈钢圈'], ['其他', '闪光灯、激光雷达、麦克风孔']],
      note: '点“翻面”可以看手机背面。',
    },
  };
  function colorRow() { return ['当前颜色', COLORS[colorKey].name]; }
  meta.backglass.rows.unshift(colorRow());
  meta.frame.rows.unshift(colorRow());
  for (const [id, m] of Object.entries(meta)) Object.assign(dev.parts.get(id), m);

  /* ================= Flip + live state ================= */
  let flip = 0, flipGoal = 0, time = 0;
  const tapBase = new THREE.Vector3();

  function setColor(key) {
    colorKey = key;
    const c = COLORS[key];
    tintFrame.forEach((m) => m.color.set(c.frame));
    tintBack.forEach((m) => m.color.set(c.back));
    tintAnt.forEach((m) => m.color.set(c.frame).lerp(new THREE.Color('#8a8d90'), 0.35));
    for (const id of ['backglass', 'frame']) dev.parts.get(id).rows[0] = colorRow();
    drawScreen(screenTex.image.getContext('2d'));
    screenTex.needsUpdate = true;
  }
  setColor(colorKey);

  Object.assign(dev, {
    key: 'iphone',
    label: 'iPhone 14 Pro Max',
    aria: '可旋转的 iPhone 14 Pro Max 三维模型',
    steps: ['整机', '屏幕总成', '前置模组与屏蔽罩', '电池、马达与扬声器', '后摄、主板与接口', '中框与背板'],
    order: ['display', 'truedepth', 'earpiece', 'shields', 'battery', 'taptic', 'speaker', 'cameras', 'logic', 'soc', 'nand', 'modem', 'port', 'frame', 'magsafe', 'backglass'],
    need: { truedepth: 1, earpiece: 1, shields: 1, battery: 1, taptic: 1, speaker: 1, cameras: 1, port: 1, logic: 2, soc: 2, nand: 2, modem: 4, magsafe: 5, backglass: 5 },
    plate: {
      maker: 'Apple',
      name: 'iPhone 14 Pro Max',
      code: 'A2896 · 国行',
      rows: [
        ['芯片', 'A16 仿生，6 核 CPU，5 核 GPU'], ['内存', '6 GB LPDDR5'], ['存储', '128 GB – 1 TB'],
        ['屏幕', '6.7″ OLED，2796 × 1290，120 Hz'], ['后摄', '48 MP 主摄，12 MP 超广角，12 MP 3× 长焦'], ['电池', '4323 mAh，16.68 Wh'],
      ],
      foot: '参数来自 Apple 公开规格。模型放大 2.5 倍，是结构示意。',
    },
    bomNote: '手机放大 2.5 倍放在维修垫上，内部布局按真实拆解简化。参数来自公开规格。',
    colors: Object.entries(COLORS).map(([k, c]) => ({ key: k, name: c.name, swatch: c.back })),
    get color() { return colorKey; },
    setColor,
    frameFor(p, fit) { return { target: new THREE.Vector3(0, lerp(2.4, 15, p), 0), dist: lerp(74, 118, p) * fit, polar: lerp(0.8, 1.26, p) }; },
    focus(id, r, fit) { return { dist: clamp(r * 2.4 + 20, 32, 80) * fit, polar: id === 'backglass' || id === 'magsafe' ? 1.1 : id === 'display' ? 1.0 : 0.92 }; },
    flip: {
      get on() { return flipGoal === 1; },
      toggle() { flipGoal = flipGoal ? 0 : 1; },
    },
    holdExplode() { return flip > 0 || flipGoal > 0; },
    beforeExplode() { flipGoal = 0; },
    update(dt, selected, hovered) {
      time += dt;
      if (flip !== flipGoal) {
        const sp = reduceMotion ? 100 : 1.15;
        flip = flipGoal > flip ? Math.min(flipGoal, flip + sp * dt) : Math.max(flipGoal, flip - sp * dt);
      }
      const e = ease(flip);
      // end-over-end, so the camera bump lands at the far right, clear of the side panels
      flipG.rotation.z = Math.PI * e;
      flipG.position.y = STAND_TOP + T * SCALE * e + Math.sin(Math.PI * flip) * 22;
      // the Taptic Engine buzzes while it is in focus
      if ((selected === 'taptic' || hovered === 'taptic') && !reduceMotion) {
        tapG.position.x += Math.sin(time * 90) * 0.18 * (0.6 + 0.4 * Math.sin(time * 7));
      }
      if (new Date().getMinutes() !== lastMinute) { drawScreen(screenTex.image.getContext('2d')); screenTex.needsUpdate = true; }
    },
  });
  return dev;
}
