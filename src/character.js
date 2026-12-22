import * as THREE from 'three';

/* =========================================================
   材质与基础部件
   ========================================================= */

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.04,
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

function boxGeo(w, h, d, yOff = 0, zOff = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (yOff !== 0 || zOff !== 0) g.translate(0, yOff, zOff);
  return g;
}

function createSword({ length = 1.62, width = 0.11, bladeMat, guardMat, gripMat, edgeMat }) {
  const g = new THREE.Group();

  const grip = addMesh(g, new THREE.CylinderGeometry(0.034, 0.038, 0.3, 6), gripMat, 0, 0, 0);
  grip.castShadow = true;
  addMesh(g, new THREE.SphereGeometry(0.052, 8, 6), guardMat, 0, 0.18, 0);
  addMesh(g, new THREE.BoxGeometry(width * 2.2, 0.045, 0.075), guardMat, 0, -0.17, 0);

  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.42, 0);
  shape.lineTo(-width * 0.5, -length * 0.8);
  shape.lineTo(0, -length);
  shape.lineTo(width * 0.5, -length * 0.8);
  shape.lineTo(width * 0.42, 0);
  shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: false });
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

  addMesh(g, new THREE.CylinderGeometry(0.036, 0.04, 0.34, 6), gripMat, 0, 0, 0);
  addMesh(g, new THREE.SphereGeometry(0.055, 7, 5), guardMat, 0, 0.2, 0);
  addMesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 10), guardMat, 0, -0.19, 0);

  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.quadraticCurveTo(-width * 0.82, -length * 0.52, -width * 0.14, -length);
  shape.lineTo(width * 0.34, -length * 0.9);
  shape.quadraticCurveTo(width * 0.92, -length * 0.44, width * 0.5, 0);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.034, bevelEnabled: false });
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

function buildArm(side, mats, opts = {}) {
  const arm = new THREE.Group();
  arm.position.set(side * (opts.shoulderX ?? 0.38), opts.shoulderY ?? 0.65, 0);

  const upperArm = addMesh(arm, boxGeo(0.17, 0.4, 0.18, -0.2), mats.sleeve);
  addMesh(arm, new THREE.SphereGeometry(0.13, 10, 8), mats.sleeve, 0, -0.02, 0);
  if (opts.shoulderTrim) {
    addMesh(arm, new THREE.TorusGeometry(0.115, 0.016, 5, 12), opts.shoulderTrim, 0, -0.06, 0).rotation.x = Math.PI / 2;
  }

  const elbow = new THREE.Group();
  elbow.position.y = -0.4;
  arm.add(elbow);

  addMesh(elbow, boxGeo(0.15, 0.34, 0.16, -0.17), mats.sleeve);

  const cuff = addMesh(elbow, new THREE.CylinderGeometry(0.105, 0.165, 0.21, 8, 1, true), mats.sleeveCloth, 0, -0.32, 0);
  cuff.castShadow = true;

  if (opts.cuffTrim) {
    const trim = addMesh(elbow, new THREE.TorusGeometry(0.158, 0.014, 5, 12), opts.cuffTrim, 0, -0.42, 0);
    trim.rotation.x = Math.PI / 2;
  }

  const hand = addMesh(elbow, new THREE.SphereGeometry(0.075, 8, 6), mats.skin, 0, -0.43, 0);

  return { arm, elbow, hand, upperArm };
}

/* =========================================================
   通用人形骨架
   ========================================================= */

function buildBaseRig(mats, cfg = {}) {
  const root = new THREE.Group();
  const model = new THREE.Group();
  root.add(model);

  const legL = new THREE.Group();
  legL.position.set(-0.17, 0.93, 0);
  const legR = new THREE.Group();
  legR.position.set(0.17, 0.93, 0);

  for (const [leg, side] of [
    [legL, -1],
    [legR, 1],
  ]) {
    addMesh(leg, boxGeo(0.205, 0.86, 0.23, -0.43), mats.pants);
    addMesh(leg, boxGeo(0.23, 0.17, 0.37, -0.865, 0.055), mats.boots);
    addMesh(leg, new THREE.BoxGeometry(0.235, 0.045, 0.12), mats.bootTrim || mats.pants, 0, -0.76, 0.075);
    model.add(leg);
  }

  const upper = new THREE.Group();
  upper.position.set(0, 1.08, 0);
  upper.rotation.order = 'YXZ';
  model.add(upper);

  // 下摆
  const skirt = addMesh(upper, new THREE.CylinderGeometry(0.315, 0.56, 0.74, 10, 1, true), mats.skirt, 0, -0.31, 0);
  skirt.receiveShadow = false;
  addMesh(upper, new THREE.TorusGeometry(0.545, 0.016, 5, 18), mats.skirtTrim || mats.skirt, 0, -0.675, 0).rotation.x = Math.PI / 2;

  // 躯干
  addMesh(upper, boxGeo(0.56, 0.6, 0.34, 0.38), mats.robe);
  addMesh(upper, boxGeo(0.67, 0.15, 0.365, 0.655), mats.robe);

  // 交领
  const lapelL = addMesh(upper, new THREE.BoxGeometry(0.075, 0.62, 0.03), mats.lapel, -0.105, 0.43, 0.176);
  lapelL.rotation.z = 0.3;
  const lapelR = addMesh(upper, new THREE.BoxGeometry(0.075, 0.62, 0.03), mats.lapel, 0.105, 0.43, 0.176);
  lapelR.rotation.z = -0.3;
  if (mats.collarTrim) {
    addMesh(upper, new THREE.BoxGeometry(0.06, 0.035, 0.36), mats.collarTrim, 0, 0.715, 0.012, false).visible = false;
  }

  // 腰带
  const belt = addMesh(upper, new THREE.TorusGeometry(0.305, 0.05, 6, 18), mats.belt, 0, 0.06, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.04, 0.94, 1);

  // 腰带结与垂带
  addMesh(upper, new THREE.SphereGeometry(0.085, 8, 6), mats.belt, 0.2, 0.03, 0.3);
  const frontTail = addMesh(upper, boxGeo(0.085, 0.52, 0.025, -0.26), mats.belt, 0.23, -0.02, 0.325);
  frontTail.rotation.z = -0.08;

  // 背后飘带
  const ribbons = [];
  for (const side of [-1, 1]) {
    const rib = new THREE.Group();
    rib.position.set(side * 0.11, 0.05, -0.28);
    addMesh(rib, boxGeo(0.085, 0.96, 0.022, -0.48), mats.ribbon || mats.belt);
    addMesh(rib, boxGeo(0.06, 0.2, 0.024, -1.02), mats.ribbon || mats.belt).position.z = 0.01;
    upper.add(rib);
    ribbons.push(rib);
  }

  const left = buildArm(-1, mats, cfg.armOpts);
  const right = buildArm(1, mats, cfg.armOpts);
  upper.add(left.arm, right.arm);

  // 头
  const head = new THREE.Group();
  head.position.set(0, 0.945, 0);
  upper.add(head);
  addMesh(head, new THREE.CylinderGeometry(0.085, 0.1, 0.17, 8), mats.skin, 0, -0.15, 0);
  const skull = addMesh(head, new THREE.SphereGeometry(0.235, 16, 12), mats.skin, 0, 0, 0);
  skull.scale.set(0.93, 1.06, 0.95);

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
   主角 · 墨衣斗笠剑客
   ========================================================= */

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
    lapel: mat(0xe2d8c4, { roughness: 0.9 }),
    belt: mat(0xb1372d, { roughness: 0.72 }),
    ribbon: mat(0xc33c2f, { roughness: 0.7, side: THREE.DoubleSide }),
    skirtTrim: mat(0x77d9cf, { roughness: 0.5, metalness: 0.25, emissive: 0x1d7772, emissiveIntensity: 0.45 }),
    skin: mat(0xd7ac86, { roughness: 0.75 }),
    hair: mat(0x0b0e13, { roughness: 0.55 }),
    straw: mat(0xb8955f, { roughness: 0.96, side: THREE.DoubleSide }),
    strawDark: mat(0x7d6340, { roughness: 1 }),
    blade: mat(0xe6f1fb, { roughness: 0.14, metalness: 0.92, emissive: 0x5cc6e6, emissiveIntensity: 0.52 }),
    guard: mat(0xc7a25f, { roughness: 0.35, metalness: 0.72 }),
    grip: mat(0x2a1d1a, { roughness: 0.8 }),
    edge: new THREE.MeshBasicMaterial({ color: 0xb9f5ff, toneMapped: false }),
  };

  const rig = buildBaseRig(mats, {
    armOpts: { cuffTrim: mats.skirtTrim, shoulderTrim: mats.guard },
  });

  // 斗笠
  const hat = new THREE.Group();
  hat.position.set(0, 0.15, 0);
  const cone = addMesh(hat, new THREE.ConeGeometry(0.64, 0.25, 28, 1, true), mats.straw, 0, 0.125, 0);
  cone.receiveShadow = false;
  addMesh(hat, new THREE.TorusGeometry(0.635, 0.022, 6, 32), mats.strawDark, 0, 0.005, 0).rotation.x = Math.PI / 2;
  addMesh(hat, new THREE.TorusGeometry(0.2, 0.025, 6, 18), mats.strawDark, 0, 0.19, 0).rotation.x = Math.PI / 2;
  addMesh(hat, new THREE.ConeGeometry(0.075, 0.1, 10), mats.strawDark, 0, 0.28, 0);
  rig.head.add(hat);
  rig.extra.hat = hat;

  // 发髻与长马尾
  addMesh(rig.head, new THREE.SphereGeometry(0.075, 8, 6), mats.hair, 0, 0.22, -0.12);
  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.1, -0.21);
  const tail1 = addMesh(ponytail, new THREE.CylinderGeometry(0.06, 0.04, 0.45, 6), mats.hair, 0, -0.2, -0.02);
  tail1.rotation.x = -0.28;
  const tail2 = addMesh(ponytail, new THREE.CylinderGeometry(0.04, 0.012, 0.42, 6), mats.hair, 0, -0.58, -0.13);
  tail2.rotation.x = -0.42;
  rig.head.add(ponytail);
  rig.extra.ponytail = ponytail;

  // 眼部的暗影（斗笠下的冷峻轮廓）
  const brow = addMesh(rig.head, new THREE.BoxGeometry(0.33, 0.075, 0.08), mats.hair, 0, 0.04, 0.185, false);
  brow.rotation.x = 0.0;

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
    skin: 0xbf8f77,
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
    lapel: mat(p.lapel, { roughness: 0.9, emissive: isBoss ? 0x6a4318 : 0x000000, emissiveIntensity: isBoss ? 0.32 : 0 }),
    belt: mat(p.belt, { roughness: 0.7, emissive: isBoss ? 0x4a3412 : 0x000000, emissiveIntensity: isBoss ? 0.3 : 0 }),
    ribbon: mat(p.ribbon, { roughness: 0.72, side: THREE.DoubleSide }),
    skirtTrim: mat(p.trim, { roughness: 0.55, metalness: 0.3, emissive: isBoss ? 0x5a3a12 : 0x000000, emissiveIntensity: isBoss ? 0.3 : 0 }),
    skin: mat(p.skin, { roughness: 0.78 }),
    hair: mat(p.hair, { roughness: 0.6 }),
    mask: mat(p.mask, { roughness: 0.92 }),
    band: mat(p.band, { roughness: 0.8 }),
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
      cuffTrim: isBoss ? mats.guard : null,
      shoulderTrim: isBoss ? mats.guard : null,
      shoulderX: isBoss ? 0.42 : 0.38,
    },
  });

  // 头巾 / 面罩
  const head = rig.head;
  addMesh(head, new THREE.SphereGeometry(0.248, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mats.hair, 0, 0.015, -0.005);
  addMesh(head, new THREE.BoxGeometry(0.43, 0.085, 0.12), mats.mask, 0, -0.085, 0.17);
  addMesh(head, new THREE.BoxGeometry(0.45, 0.055, 0.3), mats.band, 0, 0.11, 0.055);

  // 头巾飘带
  const bandTails = [];
  for (const side of [-1, 1]) {
    const t = new THREE.Group();
    t.position.set(side * 0.08, 0.1, -0.22);
    addMesh(t, boxGeo(0.07, 0.46, 0.02, -0.23), mats.band);
    t.rotation.z = side * 0.16;
    head.add(t);
    bandTails.push(t);
  }
  rig.extra.bandTails = bandTails;

  if (isBoss) {
    // 鬼面与赤目
    const mask = addMesh(head, new THREE.CylinderGeometry(0.205, 0.185, 0.28, 8, 1, false, Math.PI * 0.15, Math.PI * 0.7), mats.mask, 0, -0.015, 0.155);
    mask.rotation.x = 0.05;
    const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
    for (const side of [-1, 1]) {
      addMesh(head, eyeGeo, mats.glow, side * 0.085, 0.055, 0.228, false);
    }
    // 金冠
    const crown = addMesh(head, new THREE.CylinderGeometry(0.1, 0.15, 0.24, 6, 1, true), mats.guard, 0, 0.3, 0);
    crown.rotation.y = 0.3;
    addMesh(head, new THREE.SphereGeometry(0.055, 8, 6), mats.glow, 0, 0.43, 0, false);
    rig.extra.eyeMats = [mats.glow];

    // 血袍大氅
    const capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.67, -0.2);
    const capeGeo = new THREE.PlaneGeometry(0.98, 1.78, 1, 5);
    capeGeo.translate(0, -0.89, 0);
    const cape = addMesh(capeGroup, capeGeo, mats.ribbon);
    cape.castShadow = true;
    rig.upper.add(capeGroup);
    rig.extra.cape = capeGroup;
    rig.extra.capeMesh = cape;

    // 肩甲
    for (const side of [-1, 1]) {
      const pad = addMesh(rig.upper, new THREE.SphereGeometry(0.18, 8, 6), mats.guard, side * 0.42, 0.67, 0);
      pad.scale.set(1.25, 0.55, 1.05);
      rig.upper.add(pad);
    }
  } else {
    // 普通敌人的蒙面眼神
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x17110d, toneMapped: false });
    for (const side of [-1, 1]) {
      addMesh(head, new THREE.SphereGeometry(0.022, 6, 5), eyeMat, side * 0.075, 0.075, 0.218, false);
    }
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
  y: 0,
  aRx: -0.42,
  aRy: 0,
  aRz: 0.24,
  eR: -0.85,
  aLx: 0.06,
  aLy: 0,
  aLz: -0.14,
  eL: -0.34,
  headY: 0,
  legL: 0.05,
  legR: -0.05,
};

const ATTACK_POSES = {
  light1: [
    { t: 0 },
    { t: 0.28, twist: 0.68, lean: 0.05, y: 0.02, aRx: -1.22, aRy: -0.5, aRz: 1.0, eR: -0.45, aLx: -0.55, aLz: -0.55, eL: -0.7, headY: -0.36 },
    { t: 0.56, twist: -0.7, lean: 0.18, roll: -0.04, aRx: -1.42, aRy: 0.35, aRz: -0.75, eR: -0.12, aLx: 0.35, aLz: 0.25, eL: -0.25, headY: 0.36, legL: 0.34, legR: -0.26 },
    { t: 1, twist: -0.25, lean: 0.08, aRx: -0.9, aRy: 0.1, aRz: -0.2, eR: -0.5, aLx: 0.1, aLz: -0.1, eL: -0.35, headY: 0.1, legL: 0.1, legR: -0.08 },
  ],
  light2: [
    { t: 0 },
    { t: 0.26, twist: -0.66, lean: 0.05, y: 0.02, aRx: -1.15, aRy: 0.55, aRz: -0.9, eR: -0.3, aLx: 0.25, aLz: 0.3, eL: -0.4, headY: 0.36 },
    { t: 0.53, twist: 0.72, lean: 0.16, roll: 0.04, aRx: -1.36, aRy: -0.45, aRz: 0.95, eR: -0.1, aLx: -0.35, aLz: -0.4, eL: -0.8, headY: -0.36, legL: -0.28, legR: 0.34 },
    { t: 1, twist: 0.25, lean: 0.07, aRx: -0.85, aRy: 0, aRz: 0.3, eR: -0.5, aLx: 0.05, aLz: -0.12, eL: -0.35, headY: -0.1, legL: -0.08, legR: 0.1 },
  ],
  light3: [
    { t: 0 },
    { t: 0.34, twist: 0.14, lean: -0.12, y: 0.06, aRx: -2.75, aRy: 0.05, aRz: 0.28, eR: -0.24, aLx: -2.3, aLy: 0.25, aLz: 0.42, eL: -0.5, legL: 0.16, legR: -0.16 },
    { t: 0.58, twist: 0, lean: 0.38, y: -0.05, aRx: -0.55, aRy: 0.05, aRz: 0.12, eR: -0.05, aLx: -0.55, aLy: 0, aLz: 0.25, eL: -0.16, legL: 0.46, legR: -0.46 },
    { t: 1, twist: 0, lean: 0.14, y: 0, aRx: -0.55, aRz: 0.2, eR: -0.55, aLx: 0.0, aLy: 0, aLz: -0.15, eL: -0.4, legL: 0.16, legR: -0.12 },
  ],
  heavy: [
    { t: 0 },
    { t: 0.34, twist: -0.46, lean: -0.06, y: 0.03, aRx: -2.35, aRy: 0.25, aRz: 0.75, eR: -0.35, aLx: -1.2, aLy: 0, aLz: 0.55, eL: -0.55, headY: 0.24 },
    { t: 0.58, twist: 0.46, lean: 0.22, roll: 0.03, y: -0.02, aRx: -0.85, aRy: -0.25, aRz: -0.5, eR: -0.08, aLx: 0.25, aLz: -0.55, eL: -0.3, headY: -0.2, legL: 0.36, legR: -0.3 },
    { t: 1, twist: 0.18, lean: 0.08, aRx: -0.7, aRz: 0.1, eR: -0.5, aLx: 0.05, aLz: -0.16, eL: -0.36, legL: 0.1, legR: -0.08 },
  ],
  enemySlash: [
    { t: 0 },
    { t: 0.3, twist: 0.72, lean: -0.04, y: 0.03, aRx: -1.7, aRy: -0.35, aRz: 0.95, eR: -0.5, aLx: -0.35, aLz: -0.55, eL: -0.6, headY: -0.3 },
    { t: 0.58, twist: -0.62, lean: 0.24, roll: -0.04, y: -0.03, aRx: -1.22, aRy: 0.3, aRz: -0.55, eR: -0.1, aLx: 0.35, aLz: 0.35, eL: -0.4, headY: 0.3, legL: 0.4, legR: -0.34 },
    { t: 1, twist: -0.2, lean: 0.1, aRx: -0.8, aRy: 0, aRz: 0.0, eR: -0.55, aLx: 0.08, aLz: -0.12, eL: -0.36, legL: 0.12, legR: -0.1 },
  ],
  bossSlash: [
    { t: 0 },
    { t: 0.34, twist: 0.22, lean: -0.14, y: 0.07, aRx: -2.85, aRy: 0.05, aRz: 0.3, eR: -0.2, aLx: -1.9, aLy: 0.15, aLz: 0.55, eL: -0.55, legL: 0.18, legR: -0.18 },
    { t: 0.6, twist: -0.12, lean: 0.46, y: -0.07, aRx: -0.5, aRy: 0.08, aRz: 0.1, eR: -0.04, aLx: -0.45, aLz: 0.3, eL: -0.2, legL: 0.5, legR: -0.5 },
    { t: 1, twist: 0, lean: 0.16, y: 0, aRx: -0.52, aRz: 0.2, eR: -0.55, aLx: 0.0, aLz: -0.14, eL: -0.4, legL: 0.18, legR: -0.14 },
  ],
  bossDash: [
    { t: 0 },
    { t: 0.36, twist: 0.5, lean: 0.3, y: -0.14, aRx: -1.0, aRy: -0.35, aRz: 0.95, eR: -0.75, aLx: -0.55, aLz: -0.5, eL: -0.7, headY: -0.25, legL: 0.32, legR: -0.3 },
    { t: 0.62, twist: -0.38, lean: 0.6, y: -0.09, aRx: -1.38, aRy: 0.25, aRz: -0.38, eR: -0.04, aLx: 0.5, aLz: 0.3, eL: -0.35, headY: 0.25, legL: -0.55, legR: 0.62 },
    { t: 1, twist: -0.1, lean: 0.2, y: 0, aRx: -0.7, aRz: 0.05, eR: -0.5, aLx: 0.1, aLz: -0.14, eL: -0.38, legL: 0.2, legR: -0.18 },
  ],
  bossShock: [
    { t: 0 },
    { t: 0.4, twist: 0, lean: -0.16, y: 0.1, aRx: -2.85, aRy: 0.05, aRz: 0.32, eR: -0.3, aLx: -2.7, aLy: -0.1, aLz: -0.42, eL: -0.42, legL: 0.15, legR: -0.15 },
    { t: 0.62, twist: 0, lean: 0.5, y: -0.2, aRx: -0.42, aRy: 0.1, aRz: 0.18, eR: -0.08, aLx: -0.42, aLz: -0.3, eL: -0.25, legL: 0.55, legR: -0.62 },
    { t: 1, twist: 0, lean: 0.22, y: -0.06, aRx: -0.45, aRz: 0.22, eR: -0.45, aLx: 0.0, aLz: -0.16, eL: -0.36, legL: 0.26, legR: -0.24 },
  ],
  // 处决：贴身突进 → 四连快斩 → 蓄势直刺 → 收势
  execFinisher: [
    { t: 0 },
    { t: 0.1, twist: 0.42, lean: 0.26, y: -0.08, aRx: -0.95, aRy: -0.4, aRz: 0.95, eR: -0.85, aLx: -0.65, aLz: -0.5, eL: -0.7, headY: -0.22, legL: 0.44, legR: -0.4 },
    { t: 0.2, twist: -0.66, lean: 0.16, roll: -0.04, y: -0.02, aRx: -1.42, aRy: 0.35, aRz: -0.72, eR: -0.12, aLx: 0.32, aLz: 0.26, eL: -0.3, headY: 0.34, legL: 0.32, legR: -0.28 },
    { t: 0.33, twist: 0.7, lean: 0.14, roll: 0.04, aRx: -1.36, aRy: -0.42, aRz: 0.92, eR: -0.1, aLx: -0.34, aLz: -0.4, eL: -0.75, headY: -0.34, legL: -0.26, legR: 0.32 },
    { t: 0.46, twist: -0.56, lean: 0.2, roll: -0.03, y: -0.03, aRx: -1.5, aRy: 0.3, aRz: -0.6, eR: -0.08, aLx: 0.3, aLz: 0.3, eL: -0.35, headY: 0.28, legL: 0.36, legR: -0.3 },
    { t: 0.56, twist: 0.58, lean: 0.22, roll: 0.03, y: -0.04, aRx: -1.4, aRy: -0.4, aRz: 0.86, eR: -0.08, aLx: -0.36, aLz: -0.36, eL: -0.7, headY: -0.3, legL: -0.3, legR: 0.36 },
    { t: 0.68, twist: 0.26, lean: -0.16, y: 0.05, aRx: -0.16, aRy: 0.16, aRz: 0.56, eR: -1.25, aLx: -0.92, aLy: 0.1, aLz: 0.36, eL: -0.9, headY: -0.18, legL: 0.2, legR: -0.2 },
    { t: 0.76, twist: 0, lean: 0.52, y: -0.08, aRx: -0.42, aRy: 0.08, aRz: 0.16, eR: -0.04, aLx: -0.55, aLz: 0.32, eL: -0.16, headY: 0, legL: 0.54, legR: -0.54 },
    { t: 0.9, twist: 0, lean: 0.36, y: -0.04, aRx: -0.46, aRy: 0.05, aRz: 0.2, eR: -0.2, aLx: -0.3, aLz: 0.1, eL: -0.3, headY: 0, legL: 0.44, legR: -0.42 },
    { t: 1, twist: 0, lean: 0.04, y: 0, aRx: -0.42, aRz: 0.24, eR: -0.85, aLx: 0.06, aLz: -0.14, eL: -0.34, headY: 0, legL: 0.05, legR: -0.05 },
  ],
};

const POSE_FIELDS = Object.keys(DEFAULT_POSE);

function smooth(q) {
  const t = Math.min(1, Math.max(0, q));
  return t * t * (3 - 2 * t);
}

function applyAttackPose(rig, kind, u, o) {
  const keys = ATTACK_POSES[kind] || ATTACK_POSES.enemySlash;
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1].t) i++;
  const ka = { ...DEFAULT_POSE, ...keys[i] };
  const kb = { ...DEFAULT_POSE, ...keys[i + 1] };
  const q = smooth((u - keys[i].t) / Math.max(0.0001, keys[i + 1].t - keys[i].t));
  const p = {};
  for (const f of POSE_FIELDS) p[f] = ka[f] + (kb[f] - ka[f]) * q;

  rig.model.rotation.set(p.lean, 0, p.roll);
  rig.model.position.y = p.y;
  rig.upper.rotation.set(p.lean * 0.25, p.twist, 0);
  rig.armR.rotation.set(p.aRx, p.aRy, p.aRz);
  rig.elbowR.rotation.set(p.eR, 0, 0);
  rig.armL.rotation.set(p.aLx, p.aLy, p.aLz);
  rig.elbowL.rotation.set(p.eL, 0, 0);
  rig.head.rotation.set(0, p.headY, 0);
  rig.legL.rotation.set(p.legL, 0, 0.03);
  rig.legR.rotation.set(p.legR, 0, -0.03);

  const t = o.time || 0;
  const flow = 1 + Math.sin(t * 14) * 0.12;
  for (let r = 0; r < rig.ribbons.length; r++) {
    const side = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.3 + p.lean * 0.9 + Math.sin(t * 9 + r * 1.3) * 0.16;
    rig.ribbons[r].rotation.z = side * (0.1 + Math.sin(t * 7 + r) * 0.08);
  }
  if (rig.extra.ponytail) {
    rig.extra.ponytail.rotation.x = 0.1 + p.lean * 0.6 + Math.sin(t * 10) * 0.12 * flow;
    rig.extra.ponytail.rotation.z = Math.sin(t * 6) * 0.1;
  }
  if (rig.extra.cape) {
    rig.extra.cape.rotation.x = 0.28 + p.lean * 1.2 + Math.sin(t * 5.5) * 0.08;
    rig.extra.cape.rotation.z = Math.sin(t * 4.2) * 0.04;
  }
  if (rig.extra.bandTails) {
    for (let b = 0; b < rig.extra.bandTails.length; b++) {
      rig.extra.bandTails[b].rotation.x = 0.25 + p.lean * 0.8 + Math.sin(t * 10 + b) * 0.14;
    }
  }
}

function applyIdle(rig, o) {
  const t = o.time || 0;
  const ph = o.phase || 0;
  const breath = Math.sin(t * 2.1 + ph);
  const sway = Math.sin(t * 1.35 + ph * 0.7);

  rig.model.rotation.set(0.02 + breath * 0.012, 0, sway * 0.008);
  rig.model.position.y = breath * 0.012;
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

  rig.model.position.y = Math.abs(s) * 0.055 * sp;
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

function applyDodge(rig, o) {
  const u = Math.min(1, Math.max(0, o.progress || 0));
  const arc = Math.sin(u * Math.PI);
  rig.model.rotation.set(0.5 + arc * 0.28, 0, o.dirSide ? -o.dirSide * 0.2 * arc : 0);
  rig.model.position.y = 0.1 + arc * 0.12;
  rig.upper.rotation.set(0.12, -0.3 * (o.dirSide || 1), 0);
  rig.legL.rotation.set(0.85 * arc - 0.2, 0, 0.16);
  rig.legR.rotation.set(-0.7 * arc + 0.25, 0, -0.12);
  rig.armL.rotation.set(0.75 * arc, 0, -0.5);
  rig.elbowL.rotation.set(-0.6, 0, 0);
  rig.armR.rotation.set(0.55 * arc - 0.35, 0, 0.55);
  rig.elbowR.rotation.set(-0.7, 0, 0);
  rig.head.rotation.set(-0.25, 0.15 * (o.dirSide || 1), 0);
  const t = o.time || 0;
  for (let r = 0; r < rig.ribbons.length; r++) {
    const side = r === 0 ? -1 : 1;
    rig.ribbons[r].rotation.x = 0.85 + Math.sin(t * 22 + r) * 0.16;
    rig.ribbons[r].rotation.z = side * -0.12;
  }
  if (rig.extra.ponytail) rig.extra.ponytail.rotation.x = 0.65;
  if (rig.extra.cape) rig.extra.cape.rotation.x = 0.95;
  if (rig.extra.bandTails) for (const b of rig.extra.bandTails) b.rotation.x = 0.9;
}

function applyStagger(rig, o) {
  const t = o.time || 0;
  const p = Math.sin((o.progress || 0) * Math.PI);
  rig.model.rotation.set(-0.26 * p + 0.04, 0, Math.sin(t * 36) * 0.05 * p);
  rig.model.position.y = 0.02;
  rig.upper.rotation.set(-0.16, 0.32 * p, 0);
  rig.armL.rotation.set(-0.65 * p, 0, -0.65 * p - 0.15);
  rig.elbowL.rotation.set(-0.6, 0, 0);
  rig.armR.rotation.set(-0.25 - 0.4 * p, 0, 0.55);
  rig.elbowR.rotation.set(-0.6, 0, 0);
  rig.legL.rotation.set(-0.25 * p, 0, 0.1);
  rig.legR.rotation.set(0.3 * p, 0, -0.1);
  rig.head.rotation.set(0, -0.28 * p, 0);
  for (let r = 0; r < rig.ribbons.length; r++) {
    rig.ribbons[r].rotation.x = 0.15 + Math.sin(t * 16 + r) * 0.25;
    rig.ribbons[r].rotation.z = (r === 0 ? -1 : 1) * 0.2;
  }
  if (rig.extra.cape) rig.extra.cape.rotation.x = 0.2 + Math.sin(t * 15) * 0.12;
}

/**
 * 统一的人形动画入口。
 * mode: idle | run | attack | dodge | stagger
 * attackKind: light1 | light2 | light3 | heavy | execFinisher | enemySlash | bossSlash | bossDash | bossShock
 */
export function animateRig(rig, o = {}) {
  const mode = o.mode || 'idle';
  if (mode === 'run') return applyRun(rig, o);
  if (mode === 'attack') return applyAttackPose(rig, o.attackKind, Math.min(1, Math.max(0, o.progress || 0)), o);
  if (mode === 'dodge') return applyDodge(rig, o);
  if (mode === 'stagger') return applyStagger(rig, o);
  return applyIdle(rig, o);
}

export { ENEMY_PALETTES };
