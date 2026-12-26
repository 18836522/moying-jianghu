import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =========================================================
   材质、纹理与几何小工具
   ========================================================= */

const TEX = {};

function makeFabricTexture() {
  if (TEX.fabric) return TEX.fabric;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#dedede';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 2) {
    g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.06})`;
    g.fillRect(0, i, 128, 1);
    g.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`;
    g.fillRect(i, 0, 1, 128);
  }
  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + Math.random() * 0.07})`;
    g.fillRect(x, y, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  t.anisotropy = 4;
  TEX.fabric = t;
  return t;
}

function makeStrawTexture() {
  if (TEX.straw) return TEX.straw;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b8945c';
  g.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 8) {
    g.fillStyle = `rgba(70,46,18,${0.22 + Math.random() * 0.2})`;
    g.fillRect(0, y, 256, 2);
    g.fillStyle = 'rgba(255,235,190,0.18)';
    g.fillRect(0, y + 3, 256, 1);
  }
  for (let x = 0; x < 256; x += 6) {
    g.fillStyle = `rgba(60,40,15,${0.10 + Math.random() * 0.12})`;
    g.fillRect(x + Math.random() * 2, 0, 1.4, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  TEX.straw = t;
  return t;
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.8,
    metalness: 0.03,
    ...opts,
  });
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

function xf(geo, t = {}) {
  const p = t.p || [0, 0, 0];
  const r = t.r || [0, 0, 0];
  const s = t.s || [1, 1, 1];
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(p[0], p[1], p[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])),
    new THREE.Vector3(s[0], s[1], s[2]),
  ));
  return geo;
}

function cap(r, len, seg = 14) {
  return new THREE.CapsuleGeometry(r, len, 6, seg);
}

function ball(r, w = 18, h = 12) {
  return new THREE.SphereGeometry(r, w, h);
}

// 把同一材质的多个部件合并成一个网格，减少手机上的绘制开销
function addMerged(parent, geos, material, shadow = true) {
  const list = geos.filter(Boolean);
  if (!list.length) return null;
  let geo = null;
  try {
    geo = mergeGeometries(list, false);
  } catch (err) {
    geo = null;
  }
  if (!geo) {
    let last = null;
    for (const g of list) last = addMesh(parent, g, material, 0, 0, 0, shadow);
    return last;
  }
  const m = new THREE.Mesh(geo, material);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent.add(m);
  return m;
}

// 旋转体：保证法线朝外，可叠加衣褶起伏
function latheGeo(profile, seg = 24, opts = {}) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, seg);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  let d = 0;
  for (let i = 0; i < pos.count; i++) d += pos.getX(i) * nor.getX(i) + pos.getZ(i) * nor.getZ(i);
  if (d < 0) {
    const idx = g.index;
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i + 1);
      const b = idx.getX(i + 2);
      idx.setX(i + 1, b);
      idx.setX(i + 2, a);
    }
    idx.needsUpdate = true;
    g.computeVertexNormals();
  }
  if (opts.pleat) {
    const { amp = 0.04, count = 9, y0 = 0, y1 = -0.7 } = opts.pleat;
    const p2 = g.attributes.position;
    for (let i = 0; i < p2.count; i++) {
      const x = p2.getX(i);
      const z = p2.getZ(i);
      const y = p2.getY(i);
      const rad = Math.hypot(x, z);
      if (rad < 1e-4) continue;
      const a = Math.atan2(z, x);
      const k = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1)));
      const f = 1 + amp * k * Math.cos(a * count);
      p2.setX(i, x * f);
      p2.setZ(i, z * f);
    }
    g.computeVertexNormals();
  }
  return g;
}

// 从挂点垂下的布条（可收窄、可微微弯曲）
function hangingStrip(len, wTop, wBot, sy = 8, curve = 0) {
  const g = new THREE.PlaneGeometry(1, 1, 2, sy);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i);
    const v = 0.5 - pos.getY(i);
    const w = wTop + (wBot - wTop) * v;
    pos.setX(i, u * w);
    pos.setY(i, -v * len);
    pos.setZ(i, Math.sin(v * Math.PI * 1.3) * curve);
  }
  g.computeVertexNormals();
  return g;
}

// 贴合躯干表面的斜向布带（交领、镶边）
function surfaceStrip(points, width, zOff, material, surfZ) {
  const N = points.length;
  const pos = new Float32Array(N * 2 * 3);
  const uv = new Float32Array(N * 2 * 2);
  const idx = [];
  for (let i = 0; i < N; i++) {
    const p = points[i];
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(N - 1, i + 1)];
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const nx = -ty;
    const ny = tx;
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? -0.5 : 0.5;
      const x = p[0] + nx * width * s;
      const y = p[1] + ny * width * s;
      const z = surfZ(x, y) + zOff;
      const o = (i * 2 + k) * 3;
      pos[o] = x;
      pos[o + 1] = y;
      pos[o + 2] = z;
      uv[(i * 2 + k) * 2] = k;
      uv[(i * 2 + k) * 2 + 1] = i / (N - 1);
    }
    if (i < N - 1) {
      idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

function decorateMats(mats) {
  const fab = makeFabricTexture();
  for (const k of ['robe', 'sleeve', 'pants', 'skirt', 'robeCloth', 'sleeveCloth']) {
    const m = mats[k];
    if (!m) continue;
    if (!m.map) m.map = fab;
    if (!m.bumpMap) {
      m.bumpMap = fab;
      m.bumpScale = 0.22;
    }
    m.needsUpdate = true;
  }
  if (!mats.eye) mats.eye = mat(0x1b1410, { roughness: 0.22 });
  if (!mats.sclera) mats.sclera = mat(0xf1ebe0, { roughness: 0.3 });
  if (!mats.pupil) mats.pupil = new THREE.MeshBasicMaterial({ color: 0x050505 });
  if (!mats.lips) {
    const c = new THREE.Color(mats.skin ? mats.skin.color : 0xd7ac86);
    c.lerp(new THREE.Color(0x7a3f34), 0.42);
    mats.lips = mat(c.getHex(), { roughness: 0.5 });
  }
}

/* =========================================================
   兵器
   ========================================================= */

function createSword({ length = 1.62, width = 0.11, bladeMat, guardMat, gripMat, edgeMat }) {
  const g = new THREE.Group();

  const grip = addMesh(g, new THREE.CylinderGeometry(0.034, 0.038, 0.3, 10), gripMat, 0, 0, 0);
  grip.castShadow = true;
  addMesh(g, new THREE.SphereGeometry(0.052, 12, 8), guardMat, 0, 0.18, 0);
  addMesh(g, new THREE.BoxGeometry(width * 2.2, 0.045, 0.075), guardMat, 0, -0.17, 0);

  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.42, 0);
  shape.lineTo(-width * 0.5, -length * 0.8);
  shape.lineTo(0, -length);
  shape.lineTo(width * 0.5, -length * 0.8);
  shape.lineTo(width * 0.42, 0);
  shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 1 });
  bladeGeo.translate(0, -0.19, -0.014);
  addMesh(g, bladeGeo, bladeMat, 0, 0, 0);

  if (edgeMat) {
    const edge = addMesh(g, new THREE.BoxGeometry(0.02, length * 0.68, 0.038), edgeMat, 0, -0.19 - length * 0.42, 0, false);
    edge.castShadow = false;
  }

  g.userData.tipLocal = new THREE.Vector3(0, -0.19 - length, 0);
  return g;
}

function createSaber({ length = 1.35, width = 0.19, bladeMat, guardMat, gripMat, glowMat }) {
  const g = new THREE.Group();

  addMesh(g, new THREE.CylinderGeometry(0.036, 0.04, 0.34, 10), gripMat, 0, 0, 0);
  addMesh(g, new THREE.SphereGeometry(0.055, 10, 8), guardMat, 0, 0.2, 0);
  addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 14), guardMat, 0, -0.19, 0);

  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.quadraticCurveTo(-width * 0.82, -length * 0.52, -width * 0.14, -length);
  shape.lineTo(width * 0.34, -length * 0.9);
  shape.quadraticCurveTo(width * 0.92, -length * 0.44, width * 0.5, 0);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.014, bevelSegments: 1 });
  bladeGeo.translate(0, -0.21, -0.017);
  const blade = addMesh(g, bladeGeo, bladeMat, 0, 0, 0);

  if (glowMat) {
    const glow = addMesh(g, new THREE.BoxGeometry(0.03, length * 0.7, 0.05), glowMat, width * 0.12, -0.21 - length * 0.48, 0, false);
    glow.castShadow = false;
  }

  g.userData.tipLocal = new THREE.Vector3(0, -0.21 - length, 0);
  g.userData.blade = blade;
  return g;
}

/* =========================================================
   手臂
   ========================================================= */

function buildArm(side, mats, opts = {}) {
  const arm = new THREE.Group();
  arm.position.set(side * (opts.shoulderX ?? 0.375), opts.shoulderY ?? 0.64, 0);

  // 肩头 + 上臂
  addMerged(arm, [
    xf(ball(0.112, 20, 14), { p: [side * -0.01, -0.015, 0], s: [1.06, 0.92, 1.0] }),
    xf(cap(0.08, 0.24, 16), { p: [0, -0.21, 0] }),
  ], mats.sleeve);

  if (opts.shoulderTrim) {
    const ring = new THREE.TorusGeometry(0.098, 0.015, 8, 22);
    ring.rotateX(Math.PI / 2);
    addMesh(arm, ring, opts.shoulderTrim, 0, -0.11, 0, false);
  }

  const elbow = new THREE.Group();
  elbow.position.y = -0.4;
  arm.add(elbow);

  // 前臂
  addMerged(elbow, [
    xf(ball(0.08, 18, 12), { p: [0, 0, 0] }),
    xf(cap(0.072, 0.2, 14), { p: [0, -0.16, 0] }),
  ], mats.sleeve);

  // 宽袖口
  const bell = latheGeo([[0.098, 0.03], [0.108, -0.08], [0.126, -0.21], [0.14, -0.32]], 22, {
    pleat: { amp: 0.022, count: 7, y0: 0.03, y1: -0.32 },
  });
  addMesh(elbow, bell, mats.sleeveCloth, 0, 0, 0);

  if (opts.cuffTrim) {
    const trim = new THREE.TorusGeometry(0.14, 0.013, 6, 28);
    trim.rotateX(Math.PI / 2);
    trim.scale(1, 1, 0.98);
    addMesh(elbow, trim, opts.cuffTrim, 0, -0.32, 0, false);
  }

  // 手腕
  addMesh(elbow, cap(0.05, 0.06, 12), mats.skin, 0, -0.365, 0);

  // 手掌与手指
  const hand = new THREE.Group();
  hand.position.set(0, -0.425, 0);
  elbow.add(hand);
  const handParts = [xf(ball(0.07, 14, 10), { p: [0, -0.026, 0.004], s: [0.82, 1.02, 0.55] })];
  for (let k = 0; k < 4; k++) {
    handParts.push(xf(cap(0.0165, 0.052, 8), {
      p: [(k - 1.5) * 0.026, -0.1 - (k === 1 || k === 2 ? 0.008 : 0), 0.008],
      r: [-0.22, 0, (k - 1.5) * -0.05],
    }));
  }
  handParts.push(xf(cap(0.019, 0.042, 8), { p: [side * -0.062, -0.062, 0.02], r: [-0.35, 0, side * 0.55] }));
  addMerged(hand, handParts, mats.skin);

  return { arm, elbow, hand };
}

/* =========================================================
   腿与靴
   ========================================================= */

function buildLeg(leg, side, mats) {
  // 大腿、膝、小腿
  addMerged(leg, [
    xf(cap(0.102, 0.3, 16), { p: [0, -0.22, 0], s: [1, 1, 1.04] }),
    xf(ball(0.097, 16, 12), { p: [0, -0.47, 0.005], s: [1, 0.92, 1.02] }),
    xf(latheGeo([[0.085, -0.47], [0.098, -0.55], [0.092, -0.66], [0.068, -0.78], [0.06, -0.84]], 16), { p: [0, 0, 0] }),
  ], mats.pants);

  // 靴筒、靴面、鞋底
  addMerged(leg, [
    xf(latheGeo([[0.072, -0.74], [0.082, -0.84], [0.078, -0.92]], 16)),
    xf(cap(0.067, 0.12, 14), { p: [0, -0.895, 0.06], r: [Math.PI / 2, 0, 0], s: [1.16, 1, 1] }),
    xf(new THREE.BoxGeometry(0.14, 0.032, 0.3), { p: [0, -0.94, 0.06] }),
    xf(ball(0.06, 12, 10), { p: [0, -0.885, 0.14], s: [1.1, 0.75, 0.85] }),
  ], mats.boots);

  // 靴口与鞋面饰边
  const cuff = new THREE.TorusGeometry(0.082, 0.017, 6, 20);
  cuff.rotateX(Math.PI / 2);
  addMesh(leg, cuff, mats.bootTrim || mats.pants, 0, -0.745, 0, false);
  addMesh(leg, new THREE.BoxGeometry(0.1, 0.018, 0.035), mats.bootTrim || mats.pants, 0, -0.795, 0.135, false);
}

/* =========================================================
   头部（真人化五官）
   ========================================================= */

function makeHeadGeo() {
  const g = new THREE.SphereGeometry(0.2, 48, 36);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // 基础椭球
    x *= 0.93;
    y *= 1.12;
    z *= 0.98;
    // 下颌向内收窄
    if (y < 0.012) {
      const t = Math.min(1, (0.012 - y) / 0.24);
      const k = t * t * (3 - 2 * t);
      x *= 1 - 0.24 * k;
      z *= 1 - 0.09 * k;
      if (z > 0) z += 0.014 * k * (z / 0.2);
    }
    // 脸颊前侧略收，减少球感
    if (z > 0.05) {
      const t = Math.min(1, (z - 0.05) / 0.15);
      x *= 1 - 0.05 * t;
    }
    if (z < -0.05) z *= 0.97;
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function buildHead(mats, o = {}) {
  const head = new THREE.Group();
  const skin = mats.skin;

  // 整块头型（收窄下颌，避免球拼球）
  addMesh(head, makeHeadGeo(), skin, 0, 0.028, 0);

  // 鼻、眉骨、颧部过渡、耳
  const feat = [];
  feat.push(xf(cap(0.012, 0.042, 10), { p: [0, -0.008, 0.178], r: [0.3, 0, 0], s: [1, 1, 0.92] }));
  feat.push(xf(ball(0.027, 14, 12), { p: [0, -0.048, 0.202], s: [1.12, 0.78, 0.98] }));
  for (const s of [-1, 1]) {
    feat.push(xf(ball(0.015, 10, 8), { p: [s * 0.024, -0.058, 0.188], s: [1, 0.85, 0.95] }));
    feat.push(xf(cap(0.019, 0.058, 10), { p: [s * 0.072, 0.086, 0.168], r: [0, 0, Math.PI / 2 + s * 0.1], s: [1, 1, 0.7] }));
    feat.push(xf(ball(0.045, 12, 10), { p: [s * 0.184, 0.006, -0.004], s: [0.36, 0.9, 0.6] }));
  }
  addMerged(head, feat, skin);

  // 眼白
  const sclera = [];
  for (const s of [-1, 1]) sclera.push(xf(ball(0.031, 16, 12), { p: [s * 0.07, 0.048, 0.164], s: [1, 0.68, 0.5] }));
  addMerged(head, sclera, mats.sclera, false);

  // 虹膜
  const irisMat = o.glowEyes ? mats.glow : mats.eye;
  const irises = [];
  for (const s of [-1, 1]) irises.push(xf(ball(0.0155, 14, 10), { p: [s * 0.07, 0.048, 0.176], s: [1, 1, 0.42] }));
  addMerged(head, irises, irisMat, false);

  // 瞳孔
  const pupils = [];
  for (const s of [-1, 1]) pupils.push(xf(ball(0.007, 10, 8), { p: [s * 0.07, 0.048, 0.183], s: [1, 1, 0.45] }));
  addMerged(head, pupils, mats.pupil, false);

  // 上眼睑（压下眼皮，眼神更沉）
  const lids = [];
  for (const s of [-1, 1]) lids.push(xf(ball(0.035, 12, 8), { p: [s * 0.07, 0.067, 0.168], s: [1.03, 0.32, 0.46] }));
  addMerged(head, lids, skin, false);

  // 眉
  const brows = [];
  const browTilt = o.fierce ? 0.3 : 0.1;
  for (const s of [-1, 1]) {
    brows.push(xf(cap(0.011, 0.058, 8), {
      p: [s * 0.073, 0.094, 0.172],
      r: [0, 0, Math.PI / 2 + s * browTilt],
      s: [1, 1, 0.62],
    }));
  }
  addMerged(head, brows, mats.hair, false);

  // 唇（薄而自然）
  const lips = [];
  lips.push(xf(ball(0.017, 12, 8), { p: [0, -0.098, 0.171], s: [2.0, 0.36, 0.66] }));
  lips.push(xf(ball(0.018, 12, 8), { p: [0, -0.11, 0.168], s: [1.75, 0.4, 0.66] }));
  addMerged(head, lips, mats.lips, false);

  // 头发
  const hairGeo = new THREE.SphereGeometry(0.214, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55);
  xf(hairGeo, { p: [0, 0.035, -0.012], r: [-0.6, 0, 0], s: [0.96, 1.08, 1.02] });
  addMesh(head, hairGeo, mats.hair, 0, 0, 0);

  // 鬓角
  const sideLocks = [];
  for (const s of [-1, 1]) {
    sideLocks.push(xf(cap(0.018, 0.085, 8), { p: [s * 0.17, 0.02, 0.068], r: [0.1, 0, s * 0.1], s: [1, 1, 0.68] }));
  }
  addMerged(head, sideLocks, mats.hair, false);

  return head;
}

/* =========================================================
   通用人形骨架
   ========================================================= */

function torsoRx(y) {
  const P = [[-0.12, 0.225], [0.0, 0.248], [0.10, 0.26], [0.26, 0.282], [0.42, 0.3], [0.53, 0.292], [0.62, 0.245], [0.69, 0.15], [0.74, 0.10]];
  for (let i = 0; i < P.length - 1; i++) {
    if (y <= P[i + 1][0]) {
      const t = Math.min(1, Math.max(0, (y - P[i][0]) / (P[i + 1][0] - P[i][0])));
      return P[i][1] + (P[i + 1][1] - P[i][1]) * t;
    }
  }
  return P[P.length - 1][1];
}

const TORSO_Z = 0.72;

function torsoSurfZ(x, y) {
  const rx = torsoRx(y);
  const k = Math.max(0, 1 - (x / rx) * (x / rx));
  return rx * TORSO_Z * Math.sqrt(k);
}

function buildBaseRig(mats, cfg = {}) {
  decorateMats(mats);
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);

  const legL = new THREE.Group();
  legL.position.set(-0.165, 0.96, 0);
  const legR = new THREE.Group();
  legR.position.set(0.165, 0.96, 0);

  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    buildLeg(leg, side, mats);
    model.add(leg);
  }

  const upper = new THREE.Group();
  upper.position.set(0, 1.08, 0);
  upper.rotation.order = 'YXZ';
  model.add(upper);

  // 下摆（带衣褶）
  const skirtGeo = latheGeo([[0.255, 0.13], [0.30, -0.06], [0.352, -0.32], [0.405, -0.56], [0.442, -0.70]], 30, {
    pleat: { amp: 0.05, count: 11, y0: 0.13, y1: -0.70 },
  });
  const skirt = addMesh(upper, xf(skirtGeo, { s: [1, 1, 0.84] }), mats.skirt, 0, 0, 0);
  skirt.receiveShadow = false;

  if (mats.skirtTrim) {
    const hem = new THREE.TorusGeometry(0.443, 0.014, 6, 44);
    hem.rotateX(Math.PI / 2);
    hem.scale(1, 1, 0.84);
    addMesh(upper, hem, mats.skirtTrim, 0, -0.70, 0, false);
  }

  // 躯干与肩
  const torsoGeo = latheGeo([[0.225, -0.12], [0.248, 0.0], [0.26, 0.10], [0.282, 0.26], [0.3, 0.42], [0.292, 0.53], [0.245, 0.62], [0.15, 0.69], [0.10, 0.74]], 28);
  const torsoParts = [xf(torsoGeo, { s: [1, 1, TORSO_Z] })];
  for (const s of [-1, 1]) torsoParts.push(xf(ball(0.115, 20, 14), { p: [s * 0.312, 0.628, 0], s: [1.1, 0.92, 0.96] }));
  addMerged(upper, torsoParts, mats.robe);

  // 颈
  addMesh(upper, cap(0.068, 0.08, 14), mats.skin, 0, 0.79, -0.005);

  // 内领
  const innerCollar = new THREE.TorusGeometry(0.1, 0.024, 8, 26);
  innerCollar.rotateX(Math.PI / 2);
  innerCollar.scale(1.0, 1, 0.95);
  addMesh(upper, innerCollar, mats.lapel, 0, 0.7, 0.0, false);

  // 交领：右衽，左襟压过中线斜到右腰，右襟只露到交叠处
  const lapelL = [];
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    lapelL.push([-0.102 + 0.238 * t, 0.70 - 0.58 * Math.pow(t, 0.9)]);
  }
  upper.add(surfaceStrip(lapelL, 0.06, 0.016, mats.lapel, torsoSurfZ));
  if (mats.skirtTrim) {
    const trimPts = [];
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const x = -0.102 + 0.238 * t - 0.04;
      const y = 0.70 - 0.58 * Math.pow(t, 0.9) - 0.008;
      trimPts.push([x, y]);
    }
    upper.add(surfaceStrip(trimPts, 0.016, 0.02, mats.skirtTrim, torsoSurfZ));
  }
  const lapelR = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    lapelR.push([0.102 - 0.098 * t, 0.70 - 0.3 * Math.pow(t, 0.9)]);
  }
  upper.add(surfaceStrip(lapelR, 0.058, 0.009, mats.lapel, torsoSurfZ));

  // 腰带
  const beltGeo = new THREE.TorusGeometry(0.238, 0.048, 10, 36);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.scale(1.05, 1, 0.78);
  addMesh(upper, beltGeo, mats.belt, 0, 0.075, 0);

  if (mats.skirtTrim) {
    const b2 = new THREE.TorusGeometry(0.243, 0.013, 6, 36);
    b2.rotateX(Math.PI / 2);
    b2.scale(1.05, 1, 0.78);
    addMesh(upper, b2, mats.skirtTrim, 0, 0.155, 0, false);
  }

  // 腰带结与垂带
  addMesh(upper, ball(0.044, 12, 10), mats.belt, 0.155, 0.062, 0.19);
  const frontTail = new THREE.Group();
  frontTail.position.set(0.165, 0.045, 0.208);
  addMesh(frontTail, hangingStrip(0.5, 0.066, 0.048, 8, 0.015), mats.ribbon, 0, 0, 0);
  addMesh(frontTail, hangingStrip(0.4, 0.052, 0.038, 8, 0.01), mats.ribbon, -0.045, -0.005, -0.012);
  upper.add(frontTail);

  // 背后飘带
  const ribbons = [];
  for (const side of [-1, 1]) {
    const rib = new THREE.Group();
    rib.position.set(side * 0.10, 0.13, -0.19);
    addMesh(rib, hangingStrip(0.95, 0.085, 0.045, 10, 0.03), mats.ribbon, 0, 0, 0);
    rib.rotation.z = side * 0.06;
    upper.add(rib);
    ribbons.push(rib);
  }

  const left = buildArm(-1, mats, cfg.armOpts);
  const right = buildArm(1, mats, cfg.armOpts);
  upper.add(left.arm, right.arm);

  // 头
  const head = buildHead(mats, cfg.headOpts);
  head.position.set(0, 0.92, 0);
  upper.add(head);

  const rig = {
    root,
    model,
    upper,
    legL,
    legR,
    armL: left.arm,
    elbowL: left.elbow,
    armR: right.arm,
    elbowR: right.elbow,
    handR: right.hand,
    head,
    ribbons,
    frontTail,
    skirt,
    mats,
    weapon: null,
    flashMats: [mats.robe, mats.sleeve, mats.skin, mats.pants],
    extra: {},
  };

  return rig;
}

/* =========================================================
   主角 · 模型加载（public/models/hero.glb）
   当前是 VRoid 动漫角色（VRM 人形骨架 J_Bip_*，面向 -Z，T-pose）；
   也兼容旧的 9 关节写实剑客模型。骨骼不满足时保留程序化主角。
   ========================================================= */

const HERO_JOINT_NAMES = ['model', 'legL', 'legR', 'upper', 'head', 'armL', 'elbowL', 'armR', 'elbowR'];
let heroModelPromise = null;

function loadHeroModel() {
  if (!heroModelPromise) {
    const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
    heroModelPromise = new Promise((resolve, reject) => {
      new GLTFLoader().load(`${base}models/hero.glb`, resolve, undefined, reject);
    }).catch((err) => {
      console.warn('[hero] 主角模型加载失败，继续使用程序化模型', err);
      return null;
    });
  }
  return heroModelPromise;
}

function applyRealHeroModel(rig, gltf) {
  const scene = gltf.scene;
  const bones = {};
  scene.traverse((o) => {
    if (HERO_JOINT_NAMES.includes(o.name)) bones[o.name] = o;
    if (o.isSkinnedMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.material) o.material.envMapIntensity = 0.9;
    }
  });
  // 骨架不全就不换，保留程序化模型
  if (HERO_JOINT_NAMES.some((n) => !bones[n])) return;

  // 保留发光长剑，挂到写实骨架的右手前臂（握柄在虎口处）
  const sword = rig.weapon;
  rig.root.remove(rig.model);
  rig.root.add(scene);
  rig.model = bones.model;
  rig.upper = bones.upper;
  rig.head = bones.head;
  rig.armL = bones.armL;
  rig.elbowL = bones.elbowL;
  rig.armR = bones.armR;
  rig.elbowR = bones.elbowR;
  rig.legL = bones.legL;
  rig.legR = bones.legR;
  rig.handR = null;
  rig.ribbons = [];
  rig.frontTail = null;
  rig.skirt = null;
  rig.extra = { realModel: true };
  rig.flashMats = [];
  rig._animFrom = null;
  rig._animKey = null;
  rig._prevPose = null;
  rig._cloth = null;
  if (sword) {
    rig.elbowR.add(sword);
    sword.position.set(0, -0.34, 0.03);
    rig.weapon = sword;
    rig.sword = sword;
  }
}

/* =========================================================
   动漫主角（VRM 人形骨架）动作重定向
   模型 T-pose、面向 -Z；游戏动作仍是原 9 个虚拟关节的绝对角度。
   每次动画后把虚拟关节旋转换算成 VRM 骨骼在角色空间的世界旋转，
   再写回骨骼本地四元数，武器改挂在 VRM 手骨上。
   ========================================================= */

const VRM_SCALE = 1.35;
// 游戏 armR/legR 在 +X 侧；模型面向 -Z，翻转后面向 +Z，其左臂/左腿在 +X 侧
const VRM_BONES = {
  hips: 'J_Bip_C_Hips',
  spine: 'J_Bip_C_Spine',
  head: 'J_Bip_C_Head',
  armR: 'J_Bip_L_UpperArm',
  elbowR: 'J_Bip_L_LowerArm',
  handR: 'J_Bip_L_Hand',
  armL: 'J_Bip_R_UpperArm',
  elbowL: 'J_Bip_R_LowerArm',
  legR: 'J_Bip_L_UpperLeg',
  legL: 'J_Bip_R_UpperLeg',
};
const F = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
// 把 T-pose 的 ±X 手臂转到游戏约定的自然下垂 -Y
const ARM_DOWN_R = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
const ARM_DOWN_L = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));

function makeVirtualJoints() {
  const model = new THREE.Object3D();
  model.name = 'heroJointRoot';
  const upper = new THREE.Object3D();
  upper.name = 'heroJointUpper';
  const head = new THREE.Object3D();
  head.name = 'heroJointHead';
  const armL = new THREE.Object3D();
  armL.name = 'heroJointArmL';
  const elbowL = new THREE.Object3D();
  elbowL.name = 'heroJointElbowL';
  const armR = new THREE.Object3D();
  armR.name = 'heroJointArmR';
  const elbowR = new THREE.Object3D();
  elbowR.name = 'heroJointElbowR';
  const legL = new THREE.Object3D();
  legL.name = 'heroJointLegL';
  const legR = new THREE.Object3D();
  legR.name = 'heroJointLegR';
  return { model, upper, head, armL, elbowL, armR, elbowR, legL, legR };
}

function applyAnimeHeroModel(rig, gltf) {
  const scene = gltf.scene;
  const byName = {};
  scene.traverse((o) => {
    if (o.isBone) byName[o.name] = o;
    if (o.isSkinnedMesh || o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.material) {
        o.material.side = THREE.FrontSide;
        o.material.needsUpdate = true;
      }
    }
  });
  const bones = {};
  for (const key of Object.keys(VRM_BONES)) {
    const b = byName[VRM_BONES[key]];
    if (!b) return false;
    bones[key] = b;
  }

  // 记录骨骼的静止姿态（T-pose）
  const restLocal = new Map();
  const restWorld = new Map();
  const restChar = new Map();
  const bonesSet = new Set();
  scene.updateMatrixWorld(true);
  const _w = new THREE.Quaternion();
  const walk = (o, parentWorld) => {
    const local = o.quaternion.clone();
    _w.copy(parentWorld).multiply(local);
    const ws = _w.clone();
    if (o.isBone) {
      restLocal.set(o, local);
      restWorld.set(o, ws);
      restChar.set(o, F.clone().multiply(ws));
      bonesSet.add(o);
    }
    for (const c of o.children) walk(c, ws);
  };
  walk(scene, new THREE.Quaternion());

  const wrapper = new THREE.Group();
  wrapper.name = 'animeHero';
  wrapper.rotation.y = Math.PI;
  wrapper.scale.setScalar(VRM_SCALE);
  wrapper.add(scene);

  rig.root.remove(rig.model);
  rig.root.add(wrapper);

  // 武器挂到 VRM 握剑手（翻转后在 +X 侧）：该侧手骨在模型空间沿 -X 伸出，
  // 握柄贴掌心（-X 偏移），刀身转到手骨 -X 方向，静止时与旧骨架一样朝下
  const sword = rig.weapon;
  if (sword) {
    rig.elbowR.remove(sword);
    bones.handR.add(sword);
    sword.position.set(-0.035, 0, 0.005);
    sword.rotation.set(0, 0, -Math.PI / 2);
    rig.weapon = sword;
    rig.sword = sword;
  }

  Object.assign(rig, makeVirtualJoints());
  rig.handR = null;
  rig.ribbons = [];
  rig.frontTail = null;
  rig.skirt = null;
  rig.extra = {
    realModel: true,
    animeModel: true,
    vrm: {
      wrapper,
      bones,
      restLocal,
      restWorld,
      restChar,
      bonesSet,
      restHipsPos: bones.hips.position.clone(),
      cache: new Map(),
      tmpA: new THREE.Quaternion(),
      tmpB: new THREE.Quaternion(),
    },
  };
  rig.flashMats = [];
  // VRM 材质是 MeshBasicMaterial（只有 color），走“颜色掺白”而不是 emissive
  setupFlashTargets(rig, scene);
  rig._animFrom = null;
  rig._animKey = null;
  rig._prevPose = null;
  rig._cloth = null;
  return true;
}

function vrmWorld(bone, v) {
  const hit = v.cache.get(bone);
  if (hit) return hit;
  const rw = v.restWorld.get(bone);
  const d = v.driven && v.driven.get(bone);
  let w;
  if (d) {
    w = d.clone().multiply(v.restChar.get(bone));
  } else {
    const p = bone.parent;
    if (p && v.bonesSet.has(p)) {
      w = vrmWorld(p, v).clone().multiply(v.restLocal.get(bone) || rw);
    } else {
      w = v.restChar.get(bone).clone();
    }
  }
  v.cache.set(bone, w);
  return w;
}

function syncAnimeHero(rig) {
  const ex = rig.extra;
  if (!ex || !ex.animeModel || !ex.vrm) return;
  const v = ex.vrm;
  const b = v.bones;
  const qm = rig.model.quaternion;
  const qu = rig.upper.quaternion;
  const mU = v.tmpA.copy(qm).multiply(qu);
  const driven = new Map();
  const put = (bone, q) => driven.set(bone, q.clone());

  put(b.hips, qm.clone());
  put(b.spine, mU.clone());
  put(b.head, mU.clone().multiply(rig.head.quaternion));
  put(b.armR, mU.clone().multiply(rig.armR.quaternion).multiply(ARM_DOWN_R));
  put(b.elbowR, mU.clone().multiply(rig.armR.quaternion).multiply(rig.elbowR.quaternion).multiply(ARM_DOWN_R));
  put(b.armL, mU.clone().multiply(rig.armL.quaternion).multiply(ARM_DOWN_L));
  put(b.elbowL, mU.clone().multiply(rig.armL.quaternion).multiply(rig.elbowL.quaternion).multiply(ARM_DOWN_L));
  put(b.legR, qm.clone().multiply(rig.legR.quaternion));
  put(b.legL, qm.clone().multiply(rig.legL.quaternion));

  v.driven = driven;
  v.cache.clear();

  for (const [bone, d] of driven) {
    const target = v.tmpB.copy(d).multiply(v.restChar.get(bone));
    const p = bone.parent;
    let pw;
    if (p && v.bonesSet.has(p)) pw = vrmWorld(p, v);
    else pw = F;
    bone.quaternion.copy(pw).invert().multiply(target);
  }

  // 身体位移（下蹲/闪避/前冲）写到髋骨；模型局部空间相对角色空间绕 Y 翻转
  const mp = rig.model.position;
  b.hips.position.set(
    v.restHipsPos.x - mp.x / VRM_SCALE,
    v.restHipsPos.y + mp.y / VRM_SCALE,
    v.restHipsPos.z - mp.z / VRM_SCALE,
  );
}

export function createHero() {
  const mats = {
    robe: mat(0x1b2c3c, { roughness: 0.85 }),
    robeCloth: mat(0x1b2c3c, { roughness: 0.9, side: THREE.DoubleSide }),
    skirt: mat(0x1a2a39, { roughness: 0.9, side: THREE.DoubleSide }),
    sleeve: mat(0x223848, { roughness: 0.85 }),
    sleeveCloth: mat(0x223848, { roughness: 0.9, side: THREE.DoubleSide }),
    pants: mat(0x141c26, { roughness: 0.9 }),
    boots: mat(0x0c1016, { roughness: 0.7 }),
    bootTrim: mat(0x8f7750, { roughness: 0.6 }),
    lapel: mat(0xe2d8c4, { roughness: 0.9, side: THREE.DoubleSide }),
    belt: mat(0xb1372d, { roughness: 0.72 }),
    ribbon: mat(0xc33c2f, { roughness: 0.7, side: THREE.DoubleSide }),
    skirtTrim: mat(0x77d9cf, { roughness: 0.5, metalness: 0.25, emissive: 0x1d7772, emissiveIntensity: 0.45 }),
    skin: mat(0xd7ac86, { roughness: 0.62 }),
    hair: mat(0x0b0e13, { roughness: 0.72 }),
    straw: mat(0xffffff, { roughness: 0.95, side: THREE.DoubleSide }),
    strawDark: mat(0x7d6340, { roughness: 1, side: THREE.DoubleSide }),
    blade: mat(0xe6f1fb, { roughness: 0.14, metalness: 0.92, emissive: 0x5cc6e6, emissiveIntensity: 0.52 }),
    guard: mat(0xc7a25f, { roughness: 0.35, metalness: 0.72 }),
    grip: mat(0x2a1d1a, { roughness: 0.8 }),
    edge: new THREE.MeshBasicMaterial({ color: 0xb9f5ff, toneMapped: false }),
  };
  mats.straw.map = makeStrawTexture();
  mats.straw.bumpMap = mats.straw.map;
  mats.straw.bumpScale = 0.4;

  const rig = buildBaseRig(mats, {
    armOpts: { cuffTrim: mats.skirtTrim, shoulderTrim: mats.guard },
  });

  // 斗笠
  const hat = new THREE.Group();
  hat.position.set(0, 0.085, 0);
  hat.rotation.x = -0.05;
  const cone = addMesh(hat, new THREE.ConeGeometry(0.62, 0.26, 40, 1, true), mats.straw, 0, 0.13, 0);
  cone.receiveShadow = false;
  const rim = new THREE.TorusGeometry(0.62, 0.022, 8, 44);
  rim.rotateX(Math.PI / 2);
  addMesh(hat, rim, mats.strawDark, 0, 0.0, 0);
  const crownRing = new THREE.TorusGeometry(0.16, 0.02, 6, 24);
  crownRing.rotateX(Math.PI / 2);
  addMesh(hat, crownRing, mats.strawDark, 0, 0.215, 0);
  addMesh(hat, new THREE.ConeGeometry(0.055, 0.09, 10), mats.strawDark, 0, 0.295, 0);
  const under = new THREE.CircleGeometry(0.6, 40);
  under.rotateX(Math.PI / 2);
  addMesh(hat, under, mats.strawDark, 0, 0.012, 0, false);
  rig.head.add(hat);
  rig.extra.hat = hat;

  // 发髻与长马尾
  addMesh(rig.head, ball(0.062, 14, 10), mats.hair, 0, 0.262, -0.06);
  const hairBand = new THREE.TorusGeometry(0.066, 0.014, 6, 20);
  hairBand.rotateX(Math.PI / 2);
  addMesh(rig.head, hairBand, mats.skirtTrim, 0, 0.238, -0.06, false);

  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.14, -0.19);
  addMesh(ponytail, cap(0.045, 0.3, 10), mats.hair, 0, -0.19, -0.03).rotation.x = -0.26;
  addMesh(ponytail, cap(0.032, 0.3, 10), mats.hair, 0, -0.5, -0.11).rotation.x = -0.42;
  addMesh(ponytail, cap(0.018, 0.18, 8), mats.hair, 0, -0.75, -0.21).rotation.x = -0.5;
  rig.head.add(ponytail);
  rig.extra.ponytail = ponytail;

  // 长剑
  const sword = createSword({
    length: 1.74,
    width: 0.128,
    bladeMat: mats.blade,
    guardMat: mats.guard,
    gripMat: mats.grip,
    edgeMat: mats.edge,
  });
  sword.position.set(0, -0.44, 0.02);
  rig.elbowR.add(sword);
  rig.weapon = sword;
  rig.sword = sword;

  // 异步载入主角模型，加载完成后原地替换程序化身体（失败则保留程序化模型）
  loadHeroModel().then((gltf) => {
    if (!gltf) return;
    if (applyAnimeHeroModel(rig, gltf)) return;
    applyRealHeroModel(rig, gltf);
  });

  return rig;
}

/* =========================================================
   敌人 · 山贼 / 悍匪 / 血衣楼主
   ========================================================= */

const ENEMY_PALETTES = {
  grunt: {
    robe: 0x3b3024,
    sleeve: 0x46382a,
    pants: 0x1d1814,
    boots: 0x120f0d,
    belt: 0x9a7a38,
    ribbon: 0xb08d42,
    lapel: 0xa59a84,
    skin: 0xc99b77,
    hair: 0x0e0d0c,
    mask: 0x1a1512,
    band: 0xb24232,
    blade: 0xaab3ba,
    glow: 0x2a2a2a,
    bladeEmissive: 0x000000,
    bladeEmissiveIntensity: 0,
    trim: 0x8a6c38,
  },
  blade: {
    robe: 0x2a2238,
    sleeve: 0x352a47,
    pants: 0x15121d,
    boots: 0x0d0b12,
    belt: 0x9c2f2a,
    ribbon: 0xa4362e,
    lapel: 0xd0c4ae,
    skin: 0xc39a7a,
    hair: 0x0a090b,
    mask: 0x521d22,
    band: 0x8c2420,
    blade: 0xb8c2c9,
    glow: 0x331111,
    bladeEmissive: 0x000000,
    bladeEmissiveIntensity: 0,
    trim: 0x8f2d26,
  },
  boss: {
    robe: 0x3a1215,
    sleeve: 0x4a1719,
    pants: 0x160b0d,
    boots: 0x0d0708,
    belt: 0xb68b4d,
    ribbon: 0x8f1a1c,
    lapel: 0xd8b06e,
    skin: 0xc79a85,
    hair: 0x0b090a,
    mask: 0x8e1f1b,
    band: 0xd4a45c,
    blade: 0x858d95,
    glow: 0xff3b1f,
    bladeEmissive: 0x9a1a0c,
    bladeEmissiveIntensity: 0.75,
    trim: 0xd4a45c,
  },
};

export function createEnemyRig(kind = 'grunt') {
  const p = ENEMY_PALETTES[kind] || ENEMY_PALETTES.grunt;
  const isBoss = kind === 'boss';

  const mats = {
    robe: mat(p.robe, { roughness: 0.88, emissive: isBoss ? 0x2a0809 : 0x000000, emissiveIntensity: isBoss ? 0.4 : 0 }),
    robeCloth: mat(p.robe, { roughness: 0.92, side: THREE.DoubleSide }),
    skirt: mat(p.robe, { roughness: 0.92, side: THREE.DoubleSide }),
    sleeve: mat(p.sleeve, { roughness: 0.86 }),
    sleeveCloth: mat(p.sleeve, { roughness: 0.92, side: THREE.DoubleSide }),
    pants: mat(p.pants, { roughness: 0.9 }),
    boots: mat(p.boots, { roughness: 0.75 }),
    bootTrim: mat(p.trim, { roughness: 0.6, emissive: isBoss ? 0x5a3a12 : 0x000000, emissiveIntensity: isBoss ? 0.3 : 0 }),
    lapel: mat(p.lapel, { roughness: 0.9, side: THREE.DoubleSide, emissive: isBoss ? 0x6a4318 : 0x000000, emissiveIntensity: isBoss ? 0.32 : 0 }),
    belt: mat(p.belt, { roughness: 0.7, emissive: isBoss ? 0x4a3412 : 0x000000, emissiveIntensity: isBoss ? 0.3 : 0 }),
    ribbon: mat(p.ribbon, { roughness: 0.72, side: THREE.DoubleSide }),
    skirtTrim: mat(p.trim, { roughness: 0.55, metalness: 0.3, emissive: isBoss ? 0x5a3a12 : 0x000000, emissiveIntensity: isBoss ? 0.3 : 0 }),
    skin: mat(p.skin, { roughness: 0.62 }),
    hair: mat(p.hair, { roughness: 0.72 }),
    mask: mat(p.mask, { roughness: 0.92 }),
    band: mat(p.band, { roughness: 0.8, side: THREE.DoubleSide }),
    blade: mat(p.blade, {
      roughness: 0.32,
      metalness: 0.82,
      emissive: p.bladeEmissive,
      emissiveIntensity: p.bladeEmissiveIntensity,
    }),
    glow: new THREE.MeshBasicMaterial({ color: p.glow, toneMapped: false }),
    guard: mat(isBoss ? 0xc7a25f : 0x6f6657, { roughness: 0.4, metalness: isBoss ? 0.75 : 0.45, emissive: isBoss ? 0x4a3412 : 0x000000, emissiveIntensity: isBoss ? 0.38 : 0 }),
    grip: mat(0x261a17, { roughness: 0.85 }),
  };

  const rig = buildBaseRig(mats, {
    armOpts: {
      cuffTrim: isBoss ? mats.skirtTrim : null,
      shoulderTrim: isBoss ? mats.guard : null,
      shoulderX: isBoss ? 0.4 : 0.375,
    },
    headOpts: { glowEyes: isBoss, fierce: true },
  });

  const head = rig.head;

  // 头带与后结飘带
  const bandGeo = new THREE.TorusGeometry(0.196, 0.026, 8, 30);
  bandGeo.rotateX(Math.PI / 2);
  bandGeo.scale(0.97, 1, 1.04);
  addMesh(head, bandGeo, mats.band, 0, 0.112, -0.005);
  addMesh(head, ball(0.035, 10, 8), mats.band, 0, 0.112, -0.2);

  const bandTails = [];
  for (const side of [-1, 1]) {
    const t = new THREE.Group();
    t.position.set(side * 0.03, 0.105, -0.21);
    addMesh(t, hangingStrip(0.42, 0.06, 0.035, 8, 0.02), mats.band, 0, 0, 0);
    t.rotation.z = side * 0.22;
    head.add(t);
    bandTails.push(t);
  }
  rig.extra.bandTails = bandTails;

  if (isBoss) {
    // 金冠
    const crownRing = new THREE.TorusGeometry(0.163, 0.022, 8, 30);
    crownRing.rotateX(Math.PI / 2);
    addMesh(head, crownRing, mats.guard, 0, 0.19, 0.005);
    const spikes = [];
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.3;
      spikes.push(xf(new THREE.ConeGeometry(0.03, 0.12 - Math.abs(i) * 0.022, 6), {
        p: [Math.sin(a) * 0.163, 0.265 - Math.abs(i) * 0.012, Math.cos(a) * 0.163 + 0.005],
        r: [0.12 * Math.cos(a), a, 0],
      }));
    }
    addMerged(head, spikes, mats.guard);
    addMesh(head, ball(0.02, 12, 8), mats.glow, 0, 0.198, 0.168, false);

    // 披散长发
    const longHair = new THREE.Group();
    longHair.position.set(0, 0.08, -0.17);
    addMesh(longHair, hangingStrip(0.66, 0.16, 0.11, 10, 0.03), mats.hair, 0, 0, 0);
    addMesh(longHair, hangingStrip(0.58, 0.13, 0.09, 10, 0.025), mats.hair, -0.07, 0.01, 0.02);
    addMesh(longHair, hangingStrip(0.58, 0.13, 0.09, 10, 0.025), mats.hair, 0.07, 0.01, 0.02);
    head.add(longHair);
    rig.extra.longHair = longHair;

    // 肩甲
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Group();
      pauldron.position.set(side * 0.375, 0.685, 0);
      pauldron.rotation.z = side * -0.2;
      addMerged(pauldron, [
        xf(ball(0.15, 18, 12), { p: [0, 0, 0], s: [1.25, 0.55, 1.1] }),
        xf(ball(0.125, 16, 10), { p: [side * 0.07, -0.06, 0], s: [1.15, 0.5, 1.05] }),
      ], mats.guard);
      const spike = addMesh(pauldron, new THREE.ConeGeometry(0.045, 0.17, 8), mats.guard, side * 0.11, 0.09, 0);
      spike.rotation.z = side * -0.45;
      rig.upper.add(pauldron);
    }

    rig.extra.eyeMats = [mats.glow];

    // 血袍大氅
    const capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.68, -0.19);
    const capeGeo = new THREE.PlaneGeometry(1.02, 1.8, 8, 14);
    const cp = capeGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i);
      const y = cp.getY(i);
      cp.setZ(i, -(x * x) * 0.3 + Math.sin(y * 5.5) * 0.018);
      cp.setY(i, y - 0.9);
    }
    capeGeo.computeVertexNormals();
    const cape = addMesh(capeGroup, capeGeo, mats.ribbon, 0, 0, 0);
    cape.castShadow = true;
    rig.upper.add(capeGroup);
    rig.extra.cape = capeGroup;
    rig.extra.capeMesh = cape;
  } else if (kind === 'blade') {
    // 蒙住下半张脸的面巾
    const maskGeo = new THREE.SphereGeometry(0.205, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.45);
    xf(maskGeo, { p: [0, 0.026, 0.046], s: [0.92, 1.02, 1.0] });
    addMesh(head, maskGeo, mats.mask, 0, 0, 0);
  } else {
    // 山贼：下颌短须
    addMerged(head, [
      xf(ball(0.06, 14, 10), { p: [0, -0.162, 0.072], s: [1.25, 0.58, 0.85] }),
    ], mats.hair, false);
  }

  // 兵器
  const saber = createSaber({
    length: isBoss ? 1.82 : kind === 'blade' ? 1.45 : 1.28,
    width: isBoss ? 0.25 : kind === 'blade' ? 0.21 : 0.18,
    bladeMat: mats.blade,
    guardMat: mats.guard,
    gripMat: mats.grip,
    glowMat: isBoss ? mats.glow : null,
  });
  saber.position.set(0, -0.44, 0.02);
  rig.elbowR.add(saber);
  rig.weapon = saber;
  rig.sword = saber;

  rig.flashMats = [mats.robe, mats.sleeve, mats.skin, mats.pants, mats.skirt];

  return rig;
}

/* =========================================================
   姿态与动画
   ========================================================= */


const DEFAULT_POSE = {
  twist: 0,
  lean: 0.02,
  roll: 0,
  spine: 0,
  shoulder: 0,
  x: 0,
  y: 0,
  z: 0,
  aRx: -0.42,
  aRy: 0,
  aRz: 0.24,
  eR: -0.85,
  aLx: 0.06,
  aLy: 0,
  aLz: -0.14,
  eL: -0.34,
  headY: 0,
  headX: 0,
  legL: 0.05,
  legR: -0.05,
  legLz: 0.05,
  legRz: -0.05,
};

/*
  每组关键帧：第一个姿态是起手预备，随后是蓄力顶点（ease: 'in'）、
  命中瞬间（ease: 'out4' 爆发加速）、随势过冲（ease: 'out'）与收势。
  额外的 x/y/z（身体位移）、legLz/legRz（步宽）、headX（低头）用来
  增加重心变化，让每一刀都有“压—弹—收”的节奏。
*/
const ATTACK_POSES = {
  // 轻击一式：右蓄左斩，进步斜劈
  light1: [
    { t: 0 },
    { t: 0.16, ease: 'out', twist: 0.55, lean: 0.03, y: 0.01, aRx: -1.05, aRy: -0.45, aRz: 0.85, eR: -1.05, aLx: -0.35, aLz: -0.5, eL: -0.75, headY: -0.3, legL: -0.05, legR: 0.08, legLz: 0.12, legRz: -0.12 },
    { t: 0.3, ease: 'in', twist: 0.8, lean: -0.02, y: 0.04, roll: 0.05, aRx: -1.38, aRy: -0.58, aRz: 1.06, eR: -1.18, aLx: -0.52, aLz: -0.62, eL: -0.82, headY: -0.42, legL: -0.1, legR: 0.18, legLz: 0.14, legRz: -0.1 },
    { t: 0.42, ease: 'out4', twist: -0.72, lean: 0.22, y: -0.06, z: 0.12, roll: -0.06, aRx: -1.36, aRy: 0.45, aRz: -0.85, eR: -0.08, aLx: 0.42, aLy: 0.1, aLz: 0.3, eL: -0.3, headY: 0.4, headX: 0.05, legL: 0.38, legR: -0.34, legLz: 0.12, legRz: -0.14 },
    { t: 0.58, ease: 'out', twist: -0.96, lean: 0.27, y: -0.085, z: 0.14, roll: -0.08, aRx: -1.1, aRy: 0.64, aRz: -1.14, eR: -0.05, aLx: 0.5, aLy: 0.15, aLz: 0.42, eL: -0.35, headY: 0.5, legL: 0.42, legR: -0.36, legLz: 0.12, legRz: -0.14 },
    { t: 0.8, ease: 'smooth', twist: -0.3, lean: 0.1, y: -0.02, z: 0.04, roll: -0.02, aRx: -0.95, aRy: 0.15, aRz: -0.25, eR: -0.45, aLx: 0.12, aLz: -0.08, eL: -0.38, headY: 0.14, legL: 0.12, legR: -0.1 },
    { t: 1, ease: 'smooth', twist: -0.08, lean: 0.03, aRx: -0.55, aRy: 0.02, aRz: 0.1, eR: -0.78, aLx: 0.07, aLz: -0.14, eL: -0.35, headY: 0.02, legL: 0.06, legR: -0.06 },
  ],
  // 轻击二式：反手回斩，腰胯反向拧转
  light2: [
    { t: 0 },
    { t: 0.16, ease: 'out', twist: -0.5, lean: 0.02, y: 0.01, aRx: -1.0, aRy: 0.5, aRz: -0.8, eR: -1.1, aLx: 0.3, aLz: 0.35, eL: -0.5, headY: 0.32, legL: 0.08, legR: -0.05, legLz: 0.12, legRz: -0.12 },
    { t: 0.29, ease: 'in', twist: -0.82, lean: -0.02, y: 0.04, roll: -0.05, aRx: -1.32, aRy: 0.62, aRz: -1.04, eR: -1.16, aLx: 0.44, aLz: 0.46, eL: -0.55, headY: 0.44, legL: 0.12, legR: -0.08 },
    { t: 0.41, ease: 'out4', twist: 0.74, lean: 0.22, y: -0.06, z: 0.12, roll: 0.06, aRx: -1.38, aRy: -0.48, aRz: 0.98, eR: -0.06, aLx: -0.4, aLy: -0.08, aLz: -0.38, eL: -0.78, headY: -0.42, headX: 0.05, legL: -0.34, legR: 0.38, legLz: 0.12, legRz: -0.12 },
    { t: 0.57, ease: 'out', twist: 0.96, lean: 0.26, y: -0.085, z: 0.14, roll: 0.08, aRx: -1.1, aRy: -0.66, aRz: 1.1, eR: -0.05, aLx: -0.48, aLz: -0.46, eL: -0.85, headY: -0.5, legL: -0.36, legR: 0.42, legLz: 0.12, legRz: -0.12 },
    { t: 0.8, ease: 'smooth', twist: 0.3, lean: 0.1, y: -0.02, z: 0.04, roll: 0.02, aRx: -0.86, aRy: 0.1, aRz: 0.3, eR: -0.5, aLx: 0.05, aLz: -0.12, eL: -0.36, headY: -0.12, legL: -0.08, legR: 0.1 },
    { t: 1, ease: 'smooth', twist: 0.08, lean: 0.03, aRx: -0.5, aRy: 0, aRz: 0.16, eR: -0.8, aLx: 0.07, aLz: -0.14, eL: -0.35, headY: -0.02, legL: 0.05, legR: -0.06 },
  ],
  // 轻击三式：跃身举剑过顶，沉肩重劈，落地深蹲
  light3: [
    { t: 0 },
    { t: 0.2, ease: 'out', twist: 0.2, lean: -0.05, y: 0.03, aRx: -2.0, aRz: 0.55, eR: -1.0, aLx: -1.4, aLz: 0.4, eL: -0.7, legL: -0.06, legR: 0.1 },
    { t: 0.36, ease: 'in', twist: 0.34, lean: -0.18, y: 0.13, z: -0.08, roll: 0.03, aRx: -2.92, aRy: 0.08, aRz: 0.35, eR: -0.35, aLx: -2.55, aLy: 0.2, aLz: 0.48, eL: -0.55, headX: -0.12, legL: -0.12, legR: 0.2, legLz: 0.14, legRz: -0.12 },
    { t: 0.48, ease: 'out4', twist: 0, lean: 0.46, y: -0.17, z: 0.2, aRx: -0.5, aRy: 0.04, aRz: 0.1, eR: -0.04, aLx: -0.5, aLy: 0, aLz: 0.28, eL: -0.14, headX: 0.15, legL: 0.5, legR: -0.52, legLz: 0.16, legRz: -0.1 },
    { t: 0.62, ease: 'out', twist: 0, lean: 0.58, y: -0.21, z: 0.22, aRx: -0.32, aRz: 0.06, eR: -0.02, aLx: -0.32, aLz: 0.24, eL: -0.12, headX: 0.12, legL: 0.54, legR: -0.56, legLz: 0.16, legRz: -0.1 },
    { t: 0.82, ease: 'smooth', twist: 0, lean: 0.24, y: -0.06, z: 0.06, aRx: -0.5, aRz: 0.16, eR: -0.4, aLx: -0.05, aLz: -0.05, eL: -0.36, legL: 0.2, legR: -0.16 },
    { t: 1, ease: 'smooth', twist: 0, lean: 0.04, y: 0, z: 0, aRx: -0.44, aRz: 0.2, eR: -0.8, aLx: 0.06, aLz: -0.14, eL: -0.35, legL: 0.08, legR: -0.08 },
  ],
  // 破空剑气：大幅侧身蓄势，拧腰甩臂放出剑气
  heavy: [
    { t: 0 },
    { t: 0.2, ease: 'out', twist: -0.45, lean: 0.0, y: 0.02, aRx: -1.6, aRy: 0.2, aRz: 0.9, eR: -0.9, aLx: -0.9, aLz: 0.5, eL: -0.7, headY: 0.24, legL: 0.05, legR: -0.12 },
    { t: 0.36, ease: 'in', twist: -0.78, lean: -0.13, y: 0.06, z: -0.08, aRx: -2.5, aRy: 0.35, aRz: 0.95, eR: -0.55, aLx: -1.35, aLz: 0.62, eL: -0.6, headY: 0.34, legL: 0.12, legR: -0.16, legLz: 0.12, legRz: -0.1 },
    { t: 0.5, ease: 'out4', twist: 0.55, lean: 0.32, y: -0.09, z: 0.16, roll: 0.04, aRx: -1.05, aRy: -0.35, aRz: -0.55, eR: -0.05, aLx: 0.3, aLz: -0.45, eL: -0.3, headY: -0.3, legL: 0.42, legR: -0.4, legLz: 0.14, legRz: -0.12 },
    { t: 0.66, ease: 'out', twist: 0.8, lean: 0.36, y: -0.11, z: 0.18, aRx: -0.78, aRy: -0.52, aRz: -0.82, eR: -0.06, aLx: 0.36, aLz: -0.4, eL: -0.36, headY: -0.38, legL: 0.44, legR: -0.42, legLz: 0.14, legRz: -0.12 },
    { t: 0.86, ease: 'smooth', twist: 0.22, lean: 0.1, y: -0.02, z: 0.03, aRx: -0.66, aRy: -0.05, aRz: 0.05, eR: -0.5, aLx: 0.08, aLz: -0.16, eL: -0.36, headY: -0.1, legL: 0.14, legR: -0.12 },
    { t: 1, ease: 'smooth', twist: 0.02, lean: 0.03, aRx: -0.44, aRz: 0.22, eR: -0.82, aLx: 0.06, aLz: -0.14, eL: -0.35, legL: 0.06, legR: -0.06 },
  ],
  // 山贼 / 悍匪横扫：侧身蓄力，命中后身体顺势拧过去
  enemySlash: [
    { t: 0 },
    { t: 0.28, ease: 'out', twist: 0.5, lean: 0.02, aRx: -1.25, aRy: -0.4, aRz: 0.85, eR: -0.95, aLx: -0.35, aLz: -0.5, eL: -0.7, headY: -0.28, legL: -0.06, legR: 0.12 },
    { t: 0.56, ease: 'in', twist: 0.88, lean: -0.1, y: 0.07, roll: 0.04, aRx: -2.05, aRy: -0.35, aRz: 1.05, eR: -0.7, aLx: -0.75, aLz: -0.65, eL: -0.8, headY: -0.42, headX: -0.06, legL: -0.12, legR: 0.22, legLz: 0.14, legRz: -0.12 },
    { t: 0.66, ease: 'out4', twist: -0.62, lean: 0.32, y: -0.12, z: 0.18, roll: -0.06, aRx: -1.08, aRy: 0.4, aRz: -0.62, eR: -0.06, aLx: 0.42, aLz: 0.36, eL: -0.35, headY: 0.34, headX: 0.06, legL: 0.46, legR: -0.42 },
    { t: 0.8, ease: 'out', twist: -0.86, lean: 0.38, y: -0.14, z: 0.2, roll: -0.07, aRx: -0.85, aRy: 0.58, aRz: -0.92, eR: -0.05, aLx: 0.5, aLz: 0.44, eL: -0.4, headY: 0.42, legL: 0.5, legR: -0.44 },
    { t: 0.92, ease: 'smooth', twist: -0.3, lean: 0.14, y: -0.03, z: 0.05, aRx: -0.7, aRy: 0.12, aRz: -0.1, eR: -0.5, aLx: 0.14, aLz: -0.1, eL: -0.36, headY: 0.12, legL: 0.16, legR: -0.12 },
    { t: 1, ease: 'smooth', twist: -0.04, lean: 0.03, aRx: -0.46, aRz: 0.2, eR: -0.82, aLx: 0.06, aLz: -0.14, eL: -0.35, legL: 0.06, legR: -0.06 },
  ],
  // 血衣楼主重斩：举刀过顶，沉腰下压
  bossSlash: [
    { t: 0 },
    { t: 0.3, ease: 'out', twist: 0.25, lean: -0.12, y: 0.05, aRx: -2.1, aRy: 0.1, aRz: 0.5, eR: -1.0, aLx: -1.5, aLy: 0.12, aLz: 0.5, eL: -0.7, legL: -0.08, legR: 0.14 },
    { t: 0.6, ease: 'in', twist: 0.44, lean: -0.22, y: 0.13, z: -0.1, roll: 0.04, aRx: -3.0, aRy: 0.08, aRz: 0.3, eR: -0.3, aLx: -2.4, aLy: 0.2, aLz: 0.58, eL: -0.5, headX: -0.14, legL: -0.14, legR: 0.24, legLz: 0.16, legRz: -0.14 },
    { t: 0.72, ease: 'out4', twist: -0.18, lean: 0.52, y: -0.18, z: 0.24, roll: -0.04, aRx: -0.44, aRy: 0.1, aRz: 0.08, eR: -0.03, aLx: -0.46, aLz: 0.3, eL: -0.16, headX: 0.16, legL: 0.58, legR: -0.6, legLz: 0.18, legRz: -0.1 },
    { t: 0.86, ease: 'out', twist: -0.3, lean: 0.58, y: -0.2, z: 0.26, aRx: -0.3, aRz: 0.04, eR: -0.04, aLx: -0.3, aLz: 0.24, eL: -0.16, legL: 0.6, legR: -0.62, legLz: 0.18, legRz: -0.1 },
    { t: 1, ease: 'smooth', twist: -0.06, lean: 0.14, y: -0.04, z: 0.04, aRx: -0.48, aRz: 0.2, eR: -0.5, aLx: -0.1, aLz: -0.12, eL: -0.36, legL: 0.2, legR: -0.16 },
  ],
  // 血衣楼主突进：先伏身蓄力，再贴地突刺拖斩
  bossDash: [
    { t: 0 },
    { t: 0.2, ease: 'out', twist: 0.45, lean: 0.2, y: -0.08, aRx: -1.1, aRy: -0.3, aRz: 0.85, eR: -0.95, aLx: -0.6, aLz: -0.55, eL: -0.7, headY: -0.25, legL: 0.3, legR: -0.34 },
    { t: 0.36, ease: 'in', twist: 0.74, lean: 0.36, y: -0.2, z: -0.08, roll: 0.05, aRx: -1.25, aRy: -0.45, aRz: 1.05, eR: -0.9, aLx: -0.8, aLz: -0.65, eL: -0.75, headY: -0.36, legL: 0.5, legR: -0.48, legLz: 0.16, legRz: -0.12 },
    { t: 0.56, ease: 'out4', twist: -0.55, lean: 0.62, y: -0.14, z: 0.16, roll: -0.06, aRx: -1.25, aRy: 0.42, aRz: -0.68, eR: -0.04, aLx: 0.55, aLz: 0.36, eL: -0.3, headY: 0.32, headX: 0.1, legL: -0.58, legR: 0.66 },
    { t: 0.68, ease: 'out', twist: -0.8, lean: 0.56, y: -0.1, z: 0.18, roll: -0.07, aRx: -0.95, aRy: 0.6, aRz: -0.95, eR: -0.05, aLx: 0.6, aLz: 0.42, eL: -0.36, headY: 0.4, legL: -0.44, legR: 0.52 },
    { t: 0.84, ease: 'smooth', twist: -0.3, lean: 0.22, y: -0.04, z: 0.06, aRx: -0.7, aRy: 0.14, aRz: -0.1, eR: -0.5, aLx: 0.18, aLz: -0.05, eL: -0.36, legL: 0.2, legR: -0.18 },
    { t: 1, ease: 'smooth', twist: -0.05, lean: 0.05, aRx: -0.46, aRz: 0.2, eR: -0.8, aLx: 0.06, aLz: -0.14, eL: -0.35, legL: 0.08, legR: -0.08 },
  ],
  // 血衣楼主震地：双臂高举，整身砸下
  bossShock: [
    { t: 0 },
    { t: 0.3, ease: 'out', twist: 0, lean: -0.08, y: 0.04, aRx: -2.0, aRz: 0.4, eR: -0.9, aLx: -2.0, aLz: -0.4, eL: -0.9, legL: -0.08, legR: 0.08 },
    { t: 0.6, ease: 'in', twist: 0, lean: -0.26, y: 0.16, z: -0.06, aRx: -3.0, aRy: 0.05, aRz: 0.22, eR: -0.2, aLx: -2.95, aLy: -0.1, aLz: -0.32, eL: -0.22, headX: -0.18, legL: -0.12, legR: 0.12, legLz: 0.2, legRz: -0.2 },
    { t: 0.7, ease: 'out4', twist: 0, lean: 0.58, y: -0.26, z: 0.14, aRx: -0.32, aRz: 0.12, eR: -0.04, aLx: -0.32, aLz: -0.16, eL: -0.08, headX: 0.18, legL: 0.56, legR: -0.58, legLz: 0.24, legRz: -0.2 },
    { t: 0.84, ease: 'out', twist: 0, lean: 0.62, y: -0.3, z: 0.16, aRx: -0.24, aRz: 0.1, eR: -0.04, aLx: -0.24, aLz: -0.14, eL: -0.08, legL: 0.6, legR: -0.62, legLz: 0.24, legRz: -0.2 },
    { t: 1, ease: 'smooth', twist: 0, lean: 0.22, y: -0.08, z: 0.04, aRx: -0.44, aRz: 0.2, eR: -0.46, aLx: -0.02, aLz: -0.16, eL: -0.36, legL: 0.28, legR: -0.26 },
  ],
  // 处决：贴身突进 → 四连快斩 → 蓄势直刺 → 收势
  execFinisher: [
    { t: 0 },
    { t: 0.06, ease: 'out', twist: 0.3, lean: 0.3, y: -0.08, aRx: -0.9, aRy: -0.4, aRz: 0.9, eR: -0.9, aLx: -0.6, aLz: -0.5, eL: -0.7, headY: -0.22, legL: 0.44, legR: -0.4 },
    { t: 0.11, ease: 'out4', twist: -0.62, lean: 0.16, z: 0.1, roll: -0.04, aRx: -1.4, aRy: 0.38, aRz: -0.78, eR: -0.1, aLx: 0.34, aLz: 0.28, eL: -0.3, headY: 0.34, legL: 0.3, legR: -0.28 },
    { t: 0.17, ease: 'smooth', twist: -0.74, lean: 0.14, z: 0.1, roll: -0.05, aRx: -1.12, aRy: 0.56, aRz: -1.02, eR: -0.06, aLx: 0.42, aLz: 0.36, eL: -0.36, headY: 0.42, legL: 0.26, legR: -0.24 },
    { t: 0.21, ease: 'out', twist: 0.5, lean: 0.12, y: 0.02, aRx: -1.25, aRy: -0.36, aRz: 0.86, eR: -0.9, aLx: -0.3, aLz: -0.38, eL: -0.72, headY: -0.3, legL: -0.22, legR: 0.28 },
    { t: 0.25, ease: 'out4', twist: 0.72, lean: 0.15, z: 0.1, roll: 0.04, aRx: -1.35, aRy: -0.42, aRz: 0.92, eR: -0.1, aLx: -0.34, aLz: -0.4, eL: -0.75, headY: -0.34, legL: -0.26, legR: 0.32 },
    { t: 0.31, ease: 'smooth', twist: 0.84, lean: 0.13, roll: 0.05, aRx: -1.06, aRy: -0.6, aRz: 1.12, eR: -0.06, aLx: -0.42, aLz: -0.46, eL: -0.8, headY: -0.42, legL: -0.3, legR: 0.36 },
    { t: 0.35, ease: 'out', twist: -0.45, lean: 0.14, y: 0.01, aRx: -1.22, aRy: 0.32, aRz: -0.72, eR: -0.92, aLx: 0.28, aLz: 0.26, eL: -0.45, headY: 0.3, legL: 0.28, legR: -0.3 },
    { t: 0.385, ease: 'out4', twist: -0.58, lean: 0.2, z: 0.1, roll: -0.03, aRx: -1.5, aRy: 0.3, aRz: -0.6, eR: -0.08, aLx: 0.3, aLz: 0.3, eL: -0.35, headY: 0.28, legL: 0.36, legR: -0.3 },
    { t: 0.44, ease: 'smooth', twist: -0.68, lean: 0.19, z: 0.1, roll: -0.04, aRx: -1.2, aRy: 0.46, aRz: -0.88, eR: -0.06, aLx: 0.4, aLz: 0.36, eL: -0.42, headY: 0.36, legL: 0.32, legR: -0.26 },
    { t: 0.48, ease: 'out', twist: 0.42, lean: 0.16, y: 0.02, aRx: -1.28, aRy: -0.34, aRz: 0.82, eR: -0.9, aLx: -0.3, aLz: -0.34, eL: -0.72, headY: -0.28, legL: -0.26, legR: 0.32 },
    { t: 0.515, ease: 'out4', twist: 0.62, lean: 0.22, z: 0.1, roll: 0.03, aRx: -1.4, aRy: -0.4, aRz: 0.86, eR: -0.08, aLx: -0.36, aLz: -0.36, eL: -0.7, headY: -0.3, legL: -0.3, legR: 0.36 },
    { t: 0.57, ease: 'smooth', twist: 0.72, lean: 0.2, roll: 0.04, aRx: -1.1, aRy: -0.54, aRz: 1.04, eR: -0.06, aLx: -0.42, aLz: -0.42, eL: -0.76, headY: -0.38, legL: -0.26, legR: 0.32 },
    { t: 0.61, ease: 'out', twist: 0.2, lean: -0.16, y: 0.05, z: -0.06, aRx: -0.2, aRy: 0.16, aRz: 0.56, eR: -1.25, aLx: -0.92, aLy: 0.1, aLz: 0.36, eL: -0.9, headY: -0.18, legL: 0.2, legR: -0.2, legLz: 0.14, legRz: -0.1 },
    { t: 0.67, ease: 'out4', twist: 0, lean: 0.54, y: -0.1, z: 0.24, aRx: -0.4, aRy: 0.08, aRz: 0.16, eR: -0.03, aLx: -0.55, aLz: 0.32, eL: -0.14, headX: 0.06, legL: 0.56, legR: -0.56, legLz: 0.16, legRz: -0.1 },
    { t: 0.78, ease: 'out', twist: 0, lean: 0.44, y: -0.07, z: 0.2, aRx: -0.44, aRz: 0.2, eR: -0.12, aLx: -0.42, aLz: 0.22, eL: -0.24, legL: 0.5, legR: -0.48, legLz: 0.16, legRz: -0.1 },
    { t: 0.9, ease: 'smooth', twist: 0, lean: 0.16, y: -0.02, z: 0.06, aRx: -0.44, aRz: 0.22, eR: -0.6, aLx: -0.1, aLz: -0.1, eL: -0.36, legL: 0.2, legR: -0.18 },
    { t: 1, ease: 'smooth', twist: 0, lean: 0.03, y: 0, z: 0, aRx: -0.42, aRz: 0.24, eR: -0.85, aLx: 0.06, aLz: -0.14, eL: -0.34, headY: 0, legL: 0.05, legR: -0.05 },
  ],
};

const POSE_FIELDS = Object.keys(DEFAULT_POSE);

function smooth(q) {
  const t = Math.min(1, Math.max(0, q));
  return t * t * (3 - 2 * t);
}

function easeCurve(q, ease) {
  const t = Math.min(1, Math.max(0, q));
  switch (ease) {
    case 'linear':
      return t;
    case 'in':
      return t * t;
    case 'in3':
      return t * t * t;
    case 'out':
      return 1 - (1 - t) * (1 - t);
    case 'out3':
      return 1 - Math.pow(1 - t, 3);
    case 'out4':
      return 1 - Math.pow(1 - t, 4);
    case 'outBack': {
      const c = 1.55;
      const x = t - 1;
      return 1 + (c + 1) * x * x * x + c * x * x;
    }
    case 'inBack': {
      const c = 1.6;
      return t * t * ((c + 1) * t - c);
    }
    default:
      return t * t * (3 - 2 * t);
  }
}

function applyAttackPose(rig, kind, u, o) {
  const keys = ATTACK_POSES[kind] || ATTACK_POSES.enemySlash;
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1].t) i++;
  const kbRaw = keys[i + 1];
  const ka = { ...DEFAULT_POSE, ...keys[i] };
  const kb = { ...DEFAULT_POSE, ...kbRaw };
  const q = easeCurve((u - keys[i].t) / Math.max(0.0001, kbRaw.t - keys[i].t), kbRaw.ease);
  const p = {};
  for (const f of POSE_FIELDS) p[f] = ka[f] + (kb[f] - ka[f]) * q;

  // 胯肩反向拧转，让上身先蓄、下身再跟，动作更有劲
  const hipTwist = p.twist * 0.3;
  rig.model.position.set(p.x, p.y, p.z);
  rig.model.rotation.set(p.lean, hipTwist, p.roll);
  rig.upper.rotation.set(p.lean * 0.22 + p.spine, p.twist - hipTwist, p.shoulder);
  rig.head.rotation.set(p.headX, p.headY, 0);

  rig.armR.rotation.set(p.aRx, p.aRy, p.aRz);
  rig.elbowR.rotation.set(p.eR, 0, 0);
  rig.armL.rotation.set(p.aLx, p.aLy, p.aLz);
  rig.elbowL.rotation.set(p.eL, 0, 0);
  rig.legL.rotation.set(p.legL, 0, p.legLz);
  rig.legR.rotation.set(p.legR, 0, p.legRz);

  // 衣摆、发带、大氅随身体转速甩动（带阻尼滞后）
  const dt = Math.max(0.008, Math.min(0.05, o.dt || 1 / 60));
  const prev = rig._prevPose || p;
  const tv = Math.max(-9, Math.min(9, ((p.twist - prev.twist) / dt) * 0.22));
  const lv = Math.max(-2.4, Math.min(2.4, ((p.lean - prev.lean) / dt) * 0.2));
  rig._prevPose = p;

  const t = o.time || 0;
  const baseRib = 0.26 + p.lean * 1.05 + lv * 0.34 + Math.abs(tv) * 0.05;
  const cloth = rig._cloth || (rig._cloth = { ribX: [], ribZ: [], tailX: [], ponyX: 0, ponyZ: 0, capeX: 0, capeZ: 0 });
  const k = 1 - Math.exp(-20 * dt);
  for (let r = 0; r < rig.ribbons.length; r++) {
    const side = r === 0 ? -1 : 1;
    const tx = baseRib + Math.sin(t * 9 + r * 1.3) * 0.15;
    const tz = side * (0.08 + Math.abs(tv) * 0.08) + tv * 0.035 + Math.sin(t * 7 + r) * 0.06;
    cloth.ribX[r] = cloth.ribX[r] == null ? tx : cloth.ribX[r] + (tx - cloth.ribX[r]) * k;
    cloth.ribZ[r] = cloth.ribZ[r] == null ? tz : cloth.ribZ[r] + (tz - cloth.ribZ[r]) * k;
    rig.ribbons[r].rotation.x = cloth.ribX[r];
    rig.ribbons[r].rotation.z = cloth.ribZ[r];
  }
  if (rig.frontTail) rig.frontTail.rotation.x = 0.15 + baseRib * 0.35;
  if (rig.extra.ponytail) {
    const tx = 0.08 + p.lean * 0.75 + lv * 0.3 + Math.sin(t * 10) * 0.12;
    const tz = -tv * 0.08 + Math.sin(t * 6) * 0.08;
    cloth.ponyX += (tx - cloth.ponyX) * k;
    cloth.ponyZ += (tz - cloth.ponyZ) * k;
    rig.extra.ponytail.rotation.x = cloth.ponyX;
    rig.extra.ponytail.rotation.z = cloth.ponyZ;
  }
  if (rig.extra.cape) {
    const tx = 0.26 + p.lean * 1.25 + lv * 0.36 + Math.abs(tv) * 0.06 + Math.sin(t * 5.5) * 0.08;
    const tz = -tv * 0.04 + Math.sin(t * 4.2) * 0.04;
    cloth.capeX += (tx - cloth.capeX) * k;
    cloth.capeZ += (tz - cloth.capeZ) * k;
    rig.extra.cape.rotation.x = cloth.capeX;
    rig.extra.cape.rotation.z = cloth.capeZ;
  }
  if (rig.extra.bandTails) {
    for (let b = 0; b < rig.extra.bandTails.length; b++) {
      const tx = 0.22 + p.lean * 0.8 + lv * 0.32 + Math.sin(t * 10 + b) * 0.14;
      cloth.tailX[b] = cloth.tailX[b] == null ? tx : cloth.tailX[b] + (tx - cloth.tailX[b]) * k;
      rig.extra.bandTails[b].rotation.x = cloth.tailX[b];
    }
  }
}

function applyIdle(rig, o) {
  const t = o.time || 0;
  const ph = o.phase || 0;
  const breath = Math.sin(t * 2.1 + ph);
  const sway = Math.sin(t * 1.35 + ph * 0.7);

  rig.model.position.set(0, breath * 0.012, 0);
  rig.model.rotation.set(0.02 + breath * 0.012, 0, sway * 0.008);
  rig.upper.rotation.set(0.02, sway * 0.035, 0);
  rig.legL.rotation.set(0.04, 0, 0.06);
  rig.legR.rotation.set(-0.04, 0, -0.06);
  rig.armL.rotation.set(0.07 + breath * 0.03, 0, -0.15 - breath * 0.015);
  rig.elbowL.rotation.set(-0.36 - breath * 0.03, 0, 0);
  rig.armR.rotation.set(-0.42 - breath * 0.035, 0, 0.24 + breath * 0.015);
  rig.elbowR.rotation.set(-0.86 - breath * 0.02, 0, 0);
  rig.head.rotation.set(breath * 0.014, Math.sin(t * 0.55 + ph) * 0.16, 0);

  for (let r = 0; r < rig.ribbons.length; r++) {
    const side = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.2 + Math.sin(t * 1.8 + r * 1.4 + ph) * 0.13;
    rig.ribbons[r].rotation.z = side * 0.09 + Math.sin(t * 1.3 + r) * 0.07;
  }
  if (rig.frontTail) rig.frontTail.rotation.x = Math.sin(t * 1.6 + ph) * 0.07;
  if (rig.extra.ponytail) {
    rig.extra.ponytail.rotation.x = 0.07 + Math.sin(t * 1.7 + ph) * 0.08;
    rig.extra.ponytail.rotation.z = Math.sin(t * 1.2 + ph) * 0.06;
  }
  if (rig.extra.cape) {
    rig.extra.cape.rotation.x = 0.26 + Math.sin(t * 1.7 + ph) * 0.06;
    rig.extra.cape.rotation.z = Math.sin(t * 1.25) * 0.035;
  }
  if (rig.extra.bandTails) {
    for (let b = 0; b < rig.extra.bandTails.length; b++) {
      rig.extra.bandTails[b].rotation.x = 0.22 + Math.sin(t * 2 + b * 1.2 + ph) * 0.12;
    }
  }
}

function applyRun(rig, o) {
  const t = o.time || 0;
  const ph = o.phase || 0;
  const sp = Math.min(1.25, Math.max(0.5, (o.moveSpeed || 5.5) / 6));
  const s = Math.sin(ph);
  const c = Math.cos(ph);

  rig.model.position.set(0, Math.abs(s) * 0.055 * sp, 0);
  rig.model.rotation.set(0.13 * sp, 0, s * 0.025 * sp);
  rig.upper.rotation.set(0.05 * sp, -s * 0.2 * sp, 0);

  rig.legL.rotation.set(s * 0.98 * sp, 0, 0.03);
  rig.legR.rotation.set(-s * 0.98 * sp, 0, -0.03);

  rig.armL.rotation.set(-s * 0.85 * sp - 0.05, 0, -0.18);
  rig.elbowL.rotation.set(-0.55 - Math.max(0, -s) * 0.4, 0, 0);
  rig.armR.rotation.set(-0.58 + s * 0.34 * sp, 0, 0.27);
  rig.elbowR.rotation.set(-0.98, 0, 0);

  rig.head.rotation.set(-0.05 * sp, s * 0.1, 0);

  for (let r = 0; r < rig.ribbons.length; r++) {
    const side = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.72 * sp + 0.12 + Math.sin(t * 7.5 + r * 1.2 + ph) * 0.13;
    rig.ribbons[r].rotation.z = side * (0.12 + Math.sin(t * 6 + r) * 0.08);
  }
  if (rig.frontTail) rig.frontTail.rotation.x = 0.32 * sp + Math.sin(t * 8 + ph) * 0.1;
  if (rig.extra.ponytail) {
    rig.extra.ponytail.rotation.x = 0.34 + 0.18 * sp + Math.sin(t * 6 + ph) * 0.1;
    rig.extra.ponytail.rotation.z = Math.sin(t * 5 + ph) * 0.07;
  }
  if (rig.extra.cape) {
    rig.extra.cape.rotation.x = 0.45 + 0.32 * sp + Math.sin(t * 6.5 + ph) * 0.09;
    rig.extra.cape.rotation.z = c * 0.04;
  }
  if (rig.extra.bandTails) {
    for (let b = 0; b < rig.extra.bandTails.length; b++) {
      rig.extra.bandTails[b].rotation.x = 0.55 + 0.3 * sp + Math.sin(t * 8 + b + ph) * 0.12;
    }
  }
}

// 踏影闪避：起脚压低 → 贴着地面侧身滑出 → 落地收势
function applyDodge(rig, o) {
  const u = Math.min(1, Math.max(0, o.progress || 0));
  const arc = Math.sin(u * Math.PI);
  const burst = Math.pow(arc, 0.72);
  const side = Math.max(-1, Math.min(1, o.dirSide || 0));
  const fwd = Math.max(-1, Math.min(1, o.dirForward == null ? 1 : o.dirForward));
  const t = o.time || 0;

  rig.model.position.set(0, 0.04 + arc * 0.11 - 0.1 * burst * (1 - Math.abs(fwd) * 0.3), fwd * 0.24 * arc);
  rig.model.rotation.set(0.18 + fwd * 0.46 * burst, side * -0.28 * arc, -side * 0.46 * burst);
  rig.upper.rotation.set(0.12 + fwd * 0.14 * arc, -side * 0.55 * arc + fwd * 0.2 * arc, side * 0.2 * arc);
  rig.head.rotation.set(-0.12 * arc - fwd * 0.1 * arc, side * 0.34 * arc, 0);
  rig.legL.rotation.set((0.6 + fwd * 0.55) * arc - 0.06, 0, 0.12 + side * 0.16 * arc);
  rig.legR.rotation.set((-0.38 - fwd * 0.38) * arc + 0.08, 0, -0.12 + side * 0.12 * arc);
  rig.armL.rotation.set(-0.2 - 0.35 * arc + side * 0.3 * arc, 0, -0.3 - 0.6 * arc);
  rig.elbowL.rotation.set(-0.5 - 0.45 * arc, 0, 0);
  rig.armR.rotation.set(-0.55 - 0.28 * arc, 0.2 * side * arc, 0.36 + 0.5 * arc);
  rig.elbowR.rotation.set(-0.9 + 0.32 * arc, 0, 0);

  for (let r = 0; r < rig.ribbons.length; r++) {
    const sd = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.5 + 0.85 * arc + Math.sin(t * 24 + r) * 0.16;
    rig.ribbons[r].rotation.z = sd * (-0.16 * arc) - side * 0.28 * arc;
  }
  if (rig.frontTail) rig.frontTail.rotation.x = 0.3 + 0.5 * arc;
  if (rig.extra.ponytail) {
    rig.extra.ponytail.rotation.x = 0.4 + 0.6 * arc;
    rig.extra.ponytail.rotation.z = -side * 0.35 * arc;
  }
  if (rig.extra.cape) {
    rig.extra.cape.rotation.x = 0.45 + 1.0 * arc;
    rig.extra.cape.rotation.z = -side * 0.18 * arc;
  }
  if (rig.extra.bandTails) {
    for (const b of rig.extra.bandTails) b.rotation.x = 0.5 + 0.72 * arc + Math.sin(t * 22) * 0.1;
  }
}

// 受击踉跄：先急仰再回弹，配合头部与双臂的滞后
function applyStagger(rig, o) {
  const u = Math.min(1, Math.max(0, o.progress || 0));
  const t = o.time || 0;
  const hit = Math.sin(Math.min(1, u * 1.22) * Math.PI);
  const rec = Math.sin(Math.min(1, Math.max(0, (u - 0.12) / 0.88)) * Math.PI);
  const side = Math.max(-1, Math.min(1, o.dirSide || 0));
  const shake = Math.sin(t * 44) * 0.03 * hit;

  rig.model.position.set(0, 0.03 - 0.08 * hit + 0.015 * rec, -0.12 * hit);
  rig.model.rotation.set(-0.24 * hit + 0.05 * rec, 0, side * 0.16 * hit + shake);
  rig.upper.rotation.set(-0.22 * hit + 0.1 * rec, 0.46 * side * hit + 0.1 * hit, -0.1 * side * hit);
  rig.head.rotation.set(-0.3 * hit + 0.14 * rec, 0.38 * side * hit, 0.12 * side * hit);
  rig.armL.rotation.set(-0.15 - 0.35 * hit, 0, -0.35 - 0.55 * hit);
  rig.elbowL.rotation.set(-0.45 - 0.35 * hit, 0, 0);
  rig.armR.rotation.set(-0.3 - 0.5 * hit, 0, 0.3 + 0.45 * hit);
  rig.elbowR.rotation.set(-0.8 + 0.3 * hit, 0, 0);
  rig.legL.rotation.set(-0.4 * hit + 0.07, 0, 0.12 + 0.1 * hit);
  rig.legR.rotation.set(0.46 * hit - 0.05, 0, -0.12 - 0.1 * hit);

  for (let r = 0; r < rig.ribbons.length; r++) {
    const sd = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.16 + 1.0 * hit + Math.sin(t * 16 + r) * 0.22;
    rig.ribbons[r].rotation.z = sd * (0.14 + 0.14 * hit) - side * 0.22 * hit;
  }
  if (rig.frontTail) rig.frontTail.rotation.x = 0.25 * hit;
  if (rig.extra.ponytail) {
    rig.extra.ponytail.rotation.x = 0.12 + 0.72 * hit;
    rig.extra.ponytail.rotation.z = -side * 0.32 * hit;
  }
  if (rig.extra.cape) {
    rig.extra.cape.rotation.x = 0.2 + Math.sin(t * 15) * 0.12 + 0.55 * hit;
    rig.extra.cape.rotation.z = -side * 0.16 * hit;
  }
  if (rig.extra.bandTails) {
    for (const b of rig.extra.bandTails) b.rotation.x = 0.2 + 0.8 * hit + Math.sin(t * 18) * 0.1;
  }
}

/* ---------- 姿态衔接：换招/换状态时从上一帧姿态快速过渡 ---------- */

const BLEND_JOINTS = ['model', 'upper', 'armL', 'elbowL', 'armR', 'elbowR', 'legL', 'legR', 'head'];

function captureJoints(rig) {
  const snap = {};
  for (const name of BLEND_JOINTS) {
    const obj = rig[name];
    snap[name] = [obj.rotation.x, obj.rotation.y, obj.rotation.z, obj.position.x, obj.position.y, obj.position.z];
  }
  return snap;
}

function blendJoints(rig, from, w) {
  for (const name of BLEND_JOINTS) {
    const obj = rig[name];
    const s = from[name];
    obj.rotation.x = s[0] + (obj.rotation.x - s[0]) * w;
    obj.rotation.y = s[1] + (obj.rotation.y - s[1]) * w;
    obj.rotation.z = s[2] + (obj.rotation.z - s[2]) * w;
    obj.position.x = s[3] + (obj.position.x - s[3]) * w;
    obj.position.y = s[4] + (obj.position.y - s[4]) * w;
    obj.position.z = s[5] + (obj.position.z - s[5]) * w;
  }
}

/**
 * 统一的人形动画入口。
 * mode: idle | run | attack | dodge | stagger
 * attackKind: light1 | light2 | light3 | heavy | execFinisher | enemySlash | bossSlash | bossDash | bossShock
 * 可选：dt（用于过渡与衣料阻尼）、dirSide（受击/闪避侧向）、dirForward（闪避前后）、flinch（受击叠加抖动）
 */
export function animateRig(rig, o = {}) {
  const mode = o.mode || 'idle';
  const key = mode === 'attack' ? `attack:${o.attackKind || 'enemySlash'}` : mode;
  const dt = Math.max(0.001, Math.min(0.05, o.dt || 1 / 60));

  if (rig._animKey !== key) {
    rig._animFrom = captureJoints(rig);
    rig._animBlend = 0;
    rig._animKey = key;
  }

  if (mode === 'run') applyRun(rig, o);
  else if (mode === 'attack') applyAttackPose(rig, o.attackKind, Math.min(1, Math.max(0, o.progress || 0)), o);
  else if (mode === 'dodge') applyDodge(rig, o);
  else if (mode === 'stagger') applyStagger(rig, o);
  else applyIdle(rig, o);

  // 受击抖动（叠加在任意姿态上，让敌人的每一击都有反馈）
  const fl = Math.max(0, Math.min(1, o.flinch || 0));
  if (fl > 0.002) {
    const side = Math.max(-1, Math.min(1, o.flinchSide || 0));
    rig.model.rotation.x -= 0.16 * fl;
    rig.model.position.z -= 0.07 * fl;
    rig.model.position.y -= 0.03 * fl;
    rig.upper.rotation.x -= 0.1 * fl;
    rig.upper.rotation.y += 0.3 * fl * side;
    rig.head.rotation.x -= 0.22 * fl;
    rig.armL.rotation.x += 0.3 * fl;
    rig.armR.rotation.x += 0.22 * fl;
  }

  if (rig._animFrom) {
    rig._animBlend += dt;
    const dur = o.blendDur != null ? o.blendDur : mode === 'attack' ? 0.06 : mode === 'dodge' || mode === 'stagger' ? 0.045 : 0.11;
    if (rig._animBlend >= dur) {
      rig._animFrom = null;
    } else {
      blendJoints(rig, rig._animFrom, smooth(rig._animBlend / dur));
    }
  }

  if (rig.extra && rig.extra.animeModel) syncAnimeHero(rig);
}

export { ENEMY_PALETTES };

/* =========================================================
   主角受击闪白（只作用于主角自己的材质）

   setupFlashTargets：把主角 mesh 上的材质克隆一份换回去，并记录每个克隆材质的原色。
     克隆是“防串色”的关键：原材质可能被多个 mesh、甚至场景里别的物体共享，
     改原材质会一起染色；克隆后只改克隆体，其它物体不受影响。
     同一个原材质只克隆一次，主角内部的共享关系保持。
   applyFlashTint：每帧用“原色 → 白色”的插值重算颜色。
     每次都从 baseColor 重新算，不在上一帧颜色上叠加，
     所以 amount 降到 0 时颜色精确回到原色，不会越淡越黑。
   ========================================================= */
const FLASH_WHITE = new THREE.Color(0xffffff);
const FLASH_MAX_MIX = 0.85;

export function setupFlashTargets(rig, root) {
  const cloneBySource = new Map();
  const targets = [];

  root.traverse((o) => {
    if (!o.isMesh) return; // SkinnedMesh 的 isMesh 也为 true
    if (!o.material) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const swapped = list.map((src) => {
      const cached = cloneBySource.get(src);
      if (cached) return cached;
      const clone = src.clone();
      clone.needsUpdate = true;
      if (src.name) clone.name = src.name;
      cloneBySource.set(src, clone);
      const color = clone.color;
      if (color && color.isColor) {
        targets.push({ mat: clone, baseColor: color.clone() });
      }
      return clone;
    });
    o.material = Array.isArray(o.material) ? swapped : swapped[0];
  });

  rig.flashTargets = targets;
  return targets;
}

export function applyFlashTint(rig, amount) {
  const targets = rig && rig.flashTargets;
  if (!targets || targets.length === 0) return;
  const a = amount > 0 ? (amount > 1 ? 1 : amount) : 0;
  const mix = a * FLASH_MAX_MIX;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    t.mat.color.copy(t.baseColor).lerp(FLASH_WHITE, mix);
  }
}
