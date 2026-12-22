import * as THREE from 'three';

/* =========================================================
   程序化建模：武侠人物（无外部模型）
   ========================================================= */

const HERO_SCALE = 1.0;
const ENEMY_SCALE_GRUNT = 1.0;
const ENEMY_SCALE_BLADE = 1.05;
const BOSS_SCALE = 1.36;

// 颜色
const MAT = {
  skin: 0xd8b38a,
  skinDark: 0xb8906a,
  clothMain: 0x1a2332,
  clothInner: 0x2a3a52,
  clothAccent: 0x8b2a22,
  clothGold: 0xc9a35a,
  hair: 0x1a1a22,
  hairShine: 0x3a3a4a,
  blade: 0xcfd8e6,
  bladeEdge: 0xffffff,
  leather: 0x3a2a1e,
  glow: 0xff7a3a,
};

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness != null ? opts.roughness : 0.78,
    metalness: opts.metalness != null ? opts.metalness : 0.05,
    ...opts,
  });
}

function limbGeo(r, h, segs = 8) {
  return new THREE.CylinderGeometry(r, r * 0.92, h, segs);
}

function sphere(r, segs = 12) {
  return new THREE.SphereGeometry(r, segs, segs);
}

function box(w, h, d) {
  return new THREE.BoxGeometry(w, h, d);
}

/* ---------- 骨架节点 ---------- */

class Rig {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'rig-root';
    this.joints = {};
    this.meshes = {};
    this.mats = {};
    this.flashMats = [];
  }
  addJoint(name, parent, pos) {
    const g = new THREE.Group();
    g.name = name;
    g.position.copy(pos);
    (parent || this.root).add(g);
    this.joints[name] = g;
    return g;
  }
  addMesh(name, parent, geometry, material, pos, rot) {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    if (pos) m.position.copy(pos);
    if (rot) m.rotation.set(rot.x, rot.y, rot.z);
    m.castShadow = true;
    m.receiveShadow = true;
    (parent || this.root).add(m);
    this.meshes[name] = m;
    return m;
  }
}

/* =========================================================
   英雄建模
   ========================================================= */

export function createHero() {
  const rig = new Rig();
  const s = HERO_SCALE;
  rig.root.scale.setScalar(s);

  // 材质
  const mSkin = mat(MAT.skin, { roughness: 0.6 });
  const mSkinDark = mat(MAT.skinDark, { roughness: 0.7 });
  const mCloth = mat(MAT.clothMain, { roughness: 0.85 });
  const mClothInner = mat(MAT.clothInner, { roughness: 0.8 });
  const mAccent = mat(MAT.clothAccent, { roughness: 0.7 });
  const mGold = mat(MAT.clothGold, { roughness: 0.4, metalness: 0.35 });
  const mHair = mat(MAT.hair, { roughness: 0.9 });
  const mHairShine = mat(MAT.hairShine, { roughness: 0.6 });
  const mLeather = mat(MAT.leather, { roughness: 0.75 });
  const mBlade = mat(MAT.blade, { roughness: 0.25, metalness: 0.85, color: 0xcfd8e6 });
  const mBladeEdge = mat(MAT.bladeEdge, { roughness: 0.15, metalness: 0.95, emissive: 0x9fe8ff, emissiveIntensity: 0.18 });
  const mGlow = mat(MAT.glow, { roughness: 0.4, emissive: MAT.glow, emissiveIntensity: 0.6, transparent: true, opacity: 0.0 });

  rig.mats = { skin: mSkin, cloth: mCloth, accent: mAccent, gold: mGold, hair: mHair, blade: mBlade, glow: mGlow };

  // 脚底
  const ground = new THREE.Group();
  ground.position.set(0, 0, 0);
  rig.root.add(ground);

  // ---- 躯干 ----
  // 胯
  const pelvis = rig.addJoint('pelvis', null, new THREE.Vector3(0, 0.92, 0));
  const pelvisMesh = rig.addMesh('pelvis', pelvis, new THREE.SphereGeometry(0.16, 12, 10), mCloth, new THREE.Vector3(0, 0, 0));
  pelvisMesh.scale.set(1.15, 0.7, 0.95);

  // 脊柱
  const spine = rig.addJoint('spine', pelvis, new THREE.Vector3(0, 0.18, 0));
  const spineMesh = rig.addMesh('spine', spine, new THREE.CylinderGeometry(0.13, 0.15, 0.34, 10), mCloth, new THREE.Vector3(0, 0.17, 0));
  const chest = rig.addJoint('chest', spine, new THREE.Vector3(0, 0.34, 0));
  const chestMesh = rig.addMesh('chest', chest, new THREE.SphereGeometry(0.19, 14, 12), mCloth, new THREE.Vector3(0, 0.05, 0));
  chestMesh.scale.set(1.1, 1.05, 0.9);

  // 肩膀
  const shoulderL = rig.addJoint('shoulderL', chest, new THREE.Vector3(-0.2, 0.22, 0));
  const shoulderR = rig.addJoint('shoulderR', chest, new THREE.Vector3(0.2, 0.22, 0));

  // 脖子与头
  const neck = rig.addJoint('neck', chest, new THREE.Vector3(0, 0.26, 0));
  const neckMesh = rig.addMesh('neck', neck, new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), mSkin, new THREE.Vector3(0, 0.08, 0));
  const head = rig.addJoint('head', neck, new THREE.Vector3(0, 0.18, 0));
  const headMesh = rig.addMesh('head', head, new THREE.SphereGeometry(0.15, 16, 14), mSkin, new THREE.Vector3(0, 0.02, 0));
  headMesh.scale.set(1.0, 1.05, 1.0);
  // 发髻
  const hairTop = rig.addMesh('hairTop', head, new THREE.SphereGeometry(0.155, 14, 12), mHair, new THREE.Vector3(0, 0.05, -0.02));
  hairTop.scale.set(1.02, 0.7, 1.05);
  const hairBack = rig.addMesh('hairBack', head, new THREE.ConeGeometry(0.11, 0.34, 10), mHair, new THREE.Vector3(0, -0.05, -0.12));
  hairBack.rotation.x = 0.25;
  // 发带
  const hairBand = rig.addMesh('hairBand', head, new THREE.TorusGeometry(0.145, 0.018, 8, 24), mAccent, new THREE.Vector3(0, 0.08, 0));
  hairBand.rotation.x = Math.PI / 2;
  // 前额发丝
  const bang = rig.addMesh('bang', head, new THREE.BoxGeometry(0.22, 0.06, 0.04), mHair, new THREE.Vector3(0, 0.1, 0.12));
  bang.rotation.x = -0.3;

  // ---- 手臂 ----
  // 左臂
  const armL = rig.addJoint('armL', shoulderL, new THREE.Vector3(0, 0, 0));
  const upperArmL = rig.addMesh('upperArmL', armL, limbGeo(0.055, 0.26), mCloth, new THREE.Vector3(0, -0.13, 0));
  const elbowL = rig.addJoint('elbowL', armL, new THREE.Vector3(0, -0.26, 0));
  const lowerArmL = rig.addMesh('lowerArmL', elbowL, limbGeo(0.045, 0.24), mSkin, new THREE.Vector3(0, -0.12, 0));
  const handL = rig.addJoint('handL', elbowL, new THREE.Vector3(0, -0.24, 0));
  const handMeshL = rig.addMesh('handL', handL, sphere(0.05, 10), mSkin, new THREE.Vector3(0, 0, 0));

  // 右臂（持剑）
  const armR = rig.addJoint('armR', shoulderR, new THREE.Vector3(0, 0, 0));
  const upperArmR = rig.addMesh('upperArmR', armR, limbGeo(0.055, 0.26), mCloth, new THREE.Vector3(0, -0.13, 0));
  const elbowR = rig.addJoint('elbowR', armR, new THREE.Vector3(0, -0.26, 0));
  const lowerArmR = rig.addMesh('lowerArmR', elbowR, limbGeo(0.045, 0.24), mSkin, new THREE.Vector3(0, -0.12, 0));
  const handR = rig.addJoint('handR', elbowR, new THREE.Vector3(0, -0.24, 0));
  const handMeshR = rig.addMesh('handR', handR, sphere(0.05, 10), mSkin, new THREE.Vector3(0, 0, 0));

  // ---- 腿 ----
  const legL = rig.addJoint('legL', pelvis, new THREE.Vector3(-0.1, -0.05, 0));
  const upperLegL = rig.addMesh('upperLegL', legL, limbGeo(0.075, 0.34), mCloth, new THREE.Vector3(0, -0.17, 0));
  const kneeL = rig.addJoint('kneeL', legL, new THREE.Vector3(0, -0.34, 0));
  const lowerLegL = rig.addMesh('lowerLegL', kneeL, limbGeo(0.06, 0.3), mLeather, new THREE.Vector3(0, -0.15, 0));
  const footL = rig.addJoint('footL', kneeL, new THREE.Vector3(0, -0.3, 0));
  const footMeshL = rig.addMesh('footL', footL, box(0.09, 0.05, 0.16), mLeather, new THREE.Vector3(0, -0.02, 0.03));

  const legR = rig.addJoint('legR', pelvis, new THREE.Vector3(0.1, -0.05, 0));
  const upperLegR = rig.addMesh('upperLegR', legR, limbGeo(0.075, 0.34), mCloth, new THREE.Vector3(0, -0.17, 0));
  const kneeR = rig.addJoint('kneeR', legR, new THREE.Vector3(0, -0.34, 0));
  const lowerLegR = rig.addMesh('lowerLegR', kneeR, limbGeo(0.06, 0.3), mLeather, new THREE.Vector3(0, -0.15, 0));
  const footR = rig.addJoint('footR', kneeR, new THREE.Vector3(0, -0.3, 0));
  const footMeshR = rig.addMesh('footR', footR, box(0.09, 0.05, 0.16), mLeather, new THREE.Vector3(0, -0.02, 0.03));

  // ---- 大氅 (披风) ----
  const cloak = rig.addMesh('cloak', spine, new THREE.ConeGeometry(0.26, 0.7, 12, 1, true), mAccent, new THREE.Vector3(0, -0.05, -0.18));
  cloak.rotation.x = 0.35;
  cloak.scale.set(1.0, 1.0, 0.55);

  // ---- 剑 ----
  const sword = rig.addMesh('sword', handR, new THREE.Group(), null, new THREE.Vector3(0, 0, 0));
  // 用 group 替代，实际几何挂到 swordGroup
  const swordGroup = new THREE.Group();
  swordGroup.name = 'swordGroup';
  handR.add(swordGroup);
  // 刀身
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.95), mBlade);
  blade.position.set(0, 0, 0.48);
  blade.castShadow = true;
  swordGroup.add(blade);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, 0.95), mBladeEdge);
  edge.position.set(0.022, 0, 0.48);
  swordGroup.add(edge);
  // 护手
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.05), mGold);
  guard.position.set(0, 0, 0.05);
  swordGroup.add(guard);
  // 柄
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.16, 8), mLeather);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.06);
  swordGroup.add(handle);
  // 柄尾
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mGold);
  pommel.position.set(0, 0, -0.15);
  swordGroup.add(pommel);
  rig.meshes.sword = swordGroup;
  rig.swordGroup = swordGroup;

  // ---- 拳套/配饰 ----
  const shoulderGuardL = rig.addMesh('shoulderGuardL', shoulderL, new THREE.SphereGeometry(0.075, 10, 8), mGold, new THREE.Vector3(0, 0.02, 0));
  shoulderGuardL.scale.set(1.1, 0.6, 1.0);
  const shoulderGuardR = rig.addMesh('shoulderGuardR', shoulderR, new THREE.SphereGeometry(0.075, 10, 8), mGold, new THREE.Vector3(0, 0.02, 0));
  shoulderGuardR.scale.set(1.1, 0.6, 1.0);

  // ---- 光晕 (受击/处决) ----
  const glow = rig.addMesh('glow', chest, sphere(0.55, 16), mGlow, new THREE.Vector3(0, 0.05, 0));
  glow.renderOrder = 2;

  // flashMats
  rig.flashMats = [mSkin, mCloth, mAccent, mGold, mHair, mLeather, mBlade];

  // 初始姿态
  rig.root.position.y = 0;
  // 默认站姿
  rig.joints.armL.rotation.set(0.15, 0, -0.18);
  rig.joints.armR.rotation.set(0.15, 0, 0.18);
  rig.joints.elbowL.rotation.set(0.35, 0, 0);
  rig.joints.elbowR.rotation.set(0.35, 0, 0);
  rig.joints.legL.rotation.set(0, 0, 0.05);
  rig.joints.legR.rotation.set(0, 0, -0.05);

  return rig;
}

/* =========================================================
   敌人建模
   ========================================================= */

export function createEnemyRig(kind) {
  const rig = new Rig();
  const isBoss = kind === 'boss';
  const isBlade = kind === 'blade';
  const s = isBoss ? BOSS_SCALE : isBlade ? ENEMY_SCALE_BLADE : ENEMY_SCALE_GRUNT;
  rig.root.scale.setScalar(s);
  rig.isBoss = isBoss;
  rig.kind = kind;

  const mSkin = mat(isBoss ? 0xc9a07a : 0xc8a07a, { roughness: 0.62 });
  const mCloth = mat(isBoss ? 0x3a1a1a : isBlade ? 0x2a2a30 : 0x3a2e24, { roughness: 0.82 });
  const mClothInner = mat(isBoss ? 0x5a2222 : 0x3a3a42, { roughness: 0.8 });
  const mAccent = mat(isBoss ? 0x8b1a1a : isBlade ? 0x6a4a3a : 0x5a4a3a, { roughness: 0.7 });
  const mGold = mat(isBoss ? 0xd4a35a : 0xa89060, { roughness: 0.4, metalness: 0.3 });
  const mHair = mat(isBoss ? 0x2a1a1a : 0x1a1a22, { roughness: 0.9 });
  const mLeather = mat(0x2a1e14, { roughness: 0.75 });
  const mBlade = mat(isBoss ? 0xe0c090 : 0xb8c0cc, { roughness: 0.25, metalness: 0.85 });
  const mBladeEdge = mat(0xffffff, { roughness: 0.15, metalness: 0.95, emissive: 0xffaa66, emissiveIntensity: isBoss ? 0.35 : 0.12 });
  const mGlow = mat(isBoss ? 0xff3a1a : 0xff7a3a, { roughness: 0.4, emissive: isBoss ? 0xff3a1a : 0xff7a3a, emissiveIntensity: 0.0, transparent: true, opacity: 0.0 });

  rig.mats = { skin: mSkin, cloth: mCloth, accent: mAccent, gold: mGold, hair: mHair, blade: mBlade, glow: mGlow };

  const s2 = s;
  // 胯
  const pelvis = rig.addJoint('pelvis', null, new THREE.Vector3(0, 0.9, 0));
  rig.addMesh('pelvis', pelvis, new THREE.SphereGeometry(0.16, 12, 10), mCloth, new THREE.Vector3(0, 0, 0)).scale.set(1.15, 0.7, 0.95);
  // 脊柱
  const spine = rig.addJoint('spine', pelvis, new THREE.Vector3(0, 0.18, 0));
  rig.addMesh('spine', spine, new THREE.CylinderGeometry(0.13, 0.15, 0.34, 10), mCloth, new THREE.Vector3(0, 0.17, 0));
  const chest = rig.addJoint('chest', spine, new THREE.Vector3(0, 0.34, 0));
  rig.addMesh('chest', chest, new THREE.SphereGeometry(0.19, 14, 12), mCloth, new THREE.Vector3(0, 0.05, 0)).scale.set(1.1, 1.05, 0.9);
  // 肩膀
  const shoulderL = rig.addJoint('shoulderL', chest, new THREE.Vector3(-0.2, 0.22, 0));
  const shoulderR = rig.addJoint('shoulderR', chest, new THREE.Vector3(0.2, 0.22, 0));
  // 脖子头
  const neck = rig.addJoint('neck', chest, new THREE.Vector3(0, 0.26, 0));
  rig.addMesh('neck', neck, new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), mSkin, new THREE.Vector3(0, 0.08, 0));
  const head = rig.addJoint('head', neck, new THREE.Vector3(0, 0.18, 0));
  rig.addMesh('head', head, new THREE.SphereGeometry(0.15, 16, 14), mSkin, new THREE.Vector3(0, 0.02, 0)).scale.set(1.0, 1.05, 1.0);
  rig.addMesh('hairTop', head, new THREE.SphereGeometry(0.155, 14, 12), mHair, new THREE.Vector3(0, 0.05, -0.02)).scale.set(1.02, 0.7, 1.05);
  rig.addMesh('hairBack', head, new THREE.ConeGeometry(0.11, 0.34, 10), mHair, new THREE.Vector3(0, -0.05, -0.12)).rotation.x = 0.25;
  if (isBoss) {
    // Boss 头冠
    const crown = rig.addMesh('crown', head, new THREE.ConeGeometry(0.12, 0.22, 6), mGold, new THREE.Vector3(0, 0.18, 0));
    crown.rotation.x = Math.PI;
  }

  // 手臂
  const armL = rig.addJoint('armL', shoulderL, new THREE.Vector3(0, 0, 0));
  rig.addMesh('upperArmL', armL, limbGeo(0.055, 0.26), mCloth, new THREE.Vector3(0, -0.13, 0));
  const elbowL = rig.addJoint('elbowL', armL, new THREE.Vector3(0, -0.26, 0));
  rig.addMesh('lowerArmL', elbowL, limbGeo(0.045, 0.24), mSkin, new THREE.Vector3(0, -0.12, 0));
  const handL = rig.addJoint('handL', elbowL, new THREE.Vector3(0, -0.24, 0));
  rig.addMesh('handL', handL, sphere(0.05, 10), mSkin, new THREE.Vector3(0, 0, 0));

  const armR = rig.addJoint('armR', shoulderR, new THREE.Vector3(0, 0, 0));
  rig.addMesh('upperArmR', armR, limbGeo(0.055, 0.26), mCloth, new THREE.Vector3(0, -0.13, 0));
  const elbowR = rig.addJoint('elbowR', armR, new THREE.Vector3(0, -0.26, 0));
  rig.addMesh('lowerArmR', elbowR, limbGeo(0.045, 0.24), mSkin, new THREE.Vector3(0, -0.12, 0));
  const handR = rig.addJoint('handR', elbowR, new THREE.Vector3(0, -0.24, 0));
  rig.addMesh('handR', handR, sphere(0.05, 10), mSkin, new THREE.Vector3(0, 0, 0));

  // 腿
  const legL = rig.addJoint('legL', pelvis, new THREE.Vector3(-0.1, -0.05, 0));
  rig.addMesh('upperLegL', legL, limbGeo(0.075, 0.34), mCloth, new THREE.Vector3(0, -0.17, 0));
  const kneeL = rig.addJoint('kneeL', legL, new THREE.Vector3(0, -0.34, 0));
  rig.addMesh('lowerLegL', kneeL, limbGeo(0.06, 0.3), mLeather, new THREE.Vector3(0, -0.15, 0));
  const footL = rig.addJoint('footL', kneeL, new THREE.Vector3(0, -0.3, 0));
  rig.addMesh('footL', footL, box(0.09, 0.05, 0.16), mLeather, new THREE.Vector3(0, -0.02, 0.03));

  const legR = rig.addJoint('legR', pelvis, new THREE.Vector3(0.1, -0.05, 0));
  rig.addMesh('upperLegR', legR, limbGeo(0.075, 0.34), mCloth, new THREE.Vector3(0, -0.17, 0));
  const kneeR = rig.addJoint('kneeR', legR, new THREE.Vector3(0, -0.34, 0));
  rig.addMesh('lowerLegR', kneeR, limbGeo(0.06, 0.3), mLeather, new THREE.Vector3(0, -0.15, 0));
  const footR = rig.addJoint('footR', kneeR, new THREE.Vector3(0, -0.3, 0));
  rig.addMesh('footR', footR, box(0.09, 0.05, 0.16), mLeather, new THREE.Vector3(0, -0.02, 0.03));

  // 大氅 (敌人也有)
  rig.addMesh('cloak', spine, new THREE.ConeGeometry(0.26, 0.7, 12, 1, true), mAccent, new THREE.Vector3(0, -0.05, -0.18)).rotation.x = 0.35;
  // 缩放 handled by scale

  // 剑 (敌人也持剑)
  const swordGroup = new THREE.Group();
  swordGroup.name = 'swordGroup';
  rig.joints.handR.add(swordGroup);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, isBoss ? 1.25 : 0.9), mBlade);
  blade.position.set(0, 0, (isBoss ? 1.25 : 0.9) / 2);
  blade.castShadow = true;
  swordGroup.add(blade);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.026, isBoss ? 1.25 : 0.9), mBladeEdge);
  edge.position.set(0.022, 0, (isBoss ? 1.25 : 0.9) / 2);
  swordGroup.add(edge);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.05), mGold);
  guard.position.set(0, 0, 0.05);
  swordGroup.add(guard);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.16, 8), mLeather);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.06);
  swordGroup.add(handle);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mGold);
  pommel.position.set(0, 0, -0.15);
  swordGroup.add(pommel);
  rig.meshes.sword = swordGroup;
  rig.swordGroup = swordGroup;

  rig.flashMats = [mSkin, mCloth, mAccent, mGold, mHair, mLeather, mBlade];

  // 默认站姿
  rig.joints.armL.rotation.set(0.15, 0, -0.18);
  rig.joints.armR.rotation.set(0.15, 0, 0.18);
  rig.joints.elbowL.rotation.set(0.35, 0, 0);
  rig.joints.elbowR.rotation.set(0.35, 0, 0);
  rig.joints.legL.rotation.set(0, 0, 0.05);
  rig.joints.legR.rotation.set(0, 0, -0.05);

  return rig;
}

/* =========================================================
   动作系统（关键帧 + 缓动 + 过渡 + 衣料跟随）
   ========================================================= */

// 默认姿态（所有关节的 Euler 角），作为所有招式的基准与过渡起点
const DEFAULT_POSE = {
  pelvis: { x: 0, y: 0, z: 0 },
  spine: { x: 0, y: 0, z: 0 },
  chest: { x: 0, y: 0, z: 0 },
  neck: { x: 0, y: 0, z: 0 },
  head: { x: 0, y: 0, z: 0 },
  armL: { x: 0.15, y: 0, z: -0.18 },
  elbowL: { x: 0.35, y: 0, z: 0 },
  handL: { x: 0, y: 0, z: 0 },
  armR: { x: 0.15, y: 0, z: 0.18 },
  elbowR: { x: 0.35, y: 0, z: 0 },
  handR: { x: 0, y: 0, z: 0 },
  legL: { x: 0, y: 0, z: 0.05 },
  kneeL: { x: 0, y: 0, z: 0 },
  footL: { x: 0, y: 0, z: 0 },
  legR: { x: 0, y: 0, z: -0.05 },
  kneeR: { x: 0, y: 0, z: 0 },
  footR: { x: 0, y: 0, z: 0 },
  // 额外：躯干整体倾斜/压低/扭转
  spineX: 0, spineY: 0, spineZ: 0,
  pelvisX: 0, pelvisY: 0, pelvisZ: 0,
  chestX: 0, chestY: 0, chestZ: 0,
  // 模型整体位移（用于下蹲/跃起）
  modelY: 0,
  modelZ: 0,
  modelX: 0,
  // 肩膀反向扭转（与胯对立）
  shoulderTwist: 0,
  // 头部微调
  headX: 0, headY: 0, headZ: 0,
  // 衣料/大氅/马尾/发带的阻尼跟随相位
  cloakLag: 0,
  hairLag: 0,
  // 左右手额外偏移
  handLX: 0, handLY: 0, handLZ: 0,
  handRX: 0, handRY: 0, handRZ: 0,
  // 脚尖朝向
  footLX: 0, footLY: 0, footLZ: 0,
  footRX: 0, footRY: 0, footRZ: 0,
  // 膝盖弯曲
  kneeLX: 0, kneeRX: 0,
  // 剑尖朝向微调
  swordPitch: 0,
  swordYaw: 0,
};

// 缓动函数
function easeLinear(t) { return t; }
function easeIn(t) { return t * t; }
function easeOut(t) { return 1 - (1 - t) * (1 - t); }
function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOut4(t) { return 1 - Math.pow(1 - t, 4); }
function easeIn4(t) { return t * t * t * t; }
function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInOutBack(t) {
  const c1 = 1.70158;
  const c2 = c1 * 1.525;
  if (t < 0.5) return (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2;
  return (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
}
function easeOutElastic(t) {
  const c4 = (2 * Math.PI) / 3;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
}

const EASES = {
  linear: easeLinear,
  in: easeIn,
  out: easeOut,
  inOut: easeInOut,
  out4: easeOut4,
  in4: easeIn4,
  outBack: easeOutBack,
  inOutBack: easeInOutBack,
  elastic: easeOutElastic,
};

function pickEase(name) { return EASES[name] || easeInOut; }

// 关键帧插值：给定关键帧数组 [{t, pose, ease}], 返回在 progress 处的混合姿态
function sampleKeyframes(kfs, progress) {
  // progress 0..1
  const p = Math.max(0, Math.min(1, progress));
  // 找到区间
  let i = 0;
  while (i < kfs.length - 2 && p > kfs[i + 1].t) i++;
  const a = kfs[i];
  const b = kfs[Math.min(i + 1, kfs.length - 1)];
  if (a === b) return a.pose;
  const span = b.t - a.t;
  const local = span > 0 ? (p - a.t) / span : 0;
  const e = pickEase(b.ease || 'inOut')(Math.max(0, Math.min(1, local)));
  return blendPose(a.pose, b.pose, e);
}

function blendPose(a, b, t) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k], vb = b[k];
    if (typeof va === 'number' && typeof vb === 'number') {
      out[k] = va + (vb - va) * t;
    } else if (va && vb && typeof va === 'object') {
      out[k] = { x: va.x + (vb.x - va.x) * t, y: va.y + (vb.y - va.y) * t, z: va.z + (vb.z - va.z) * t };
    } else {
      out[k] = vb != null ? vb : va;
    }
  }
  return out;
}

// 深拷贝姿态
function clonePose(p) { return JSON.parse(JSON.stringify(p)); }

// 把姿态应用到 rig
function applyPose(rig, pose, opts = {}) {
  const P = pose || {};
  const get = (k, d = 0) => (P[k] != null ? P[k] : d);
  const getV = (k, d = { x: 0, y: 0, z: 0 }) => (P[k] ? P[k] : d);

  // 关节旋转
  const setRot = (name, v) => {
    const j = rig.joints[name];
    if (!j) return;
    const r = v || { x: 0, y: 0, z: 0 };
    j.rotation.set(r.x || 0, r.y || 0, r.z || 0);
  };

  setRot('pelvis', getV('pelvis'));
  setRot('spine', getV('spine'));
  setRot('chest', getV('chest'));
  setRot('neck', getV('neck'));
  setRot('head', getV('head'));
  setRot('armL', getV('armL'));
  setRot('elbowL', getV('elbowL'));
  setRot('handL', getV('handL'));
  setRot('armR', getV('armR'));
  setRot('elbowR', getV('elbowR'));
  setRot('handR', getV('handR'));
  setRot('legL', getV('legL'));
  setRot('kneeL', getV('kneeL'));
  setRot('footL', getV('footL'));
  setRot('legR', getV('legR'));
  setRot('kneeR', getV('kneeR'));
  setRot('footR', getV('footR'));

  // 躯干整体偏移（叠加到关节旋转）
  rig.joints.spine.rotation.x += get('spineX', 0);
  rig.joints.spine.rotation.y += get('spineY', 0);
  rig.joints.spine.rotation.z += get('spineZ', 0);
  rig.joints.pelvis.rotation.x += get('pelvisX', 0);
  rig.joints.pelvis.rotation.y += get('pelvisY', 0);
  rig.joints.pelvis.rotation.z += get('pelvisZ', 0);
  rig.joints.chest.rotation.x += get('chestX', 0);
  rig.joints.chest.rotation.y += get('chestY', 0);
  rig.joints.chest.rotation.z += get('chestZ', 0);

  // 肩膀反向扭转
  const twist = get('shoulderTwist', 0);
  rig.joints.shoulderL.rotation.y += twist;
  rig.joints.shoulderR.rotation.y -= twist;

  // 头部微调
  rig.joints.head.rotation.x += get('headX', 0);
  rig.joints.head.rotation.y += get('headY', 0);
  rig.joints.head.rotation.z += get('headZ', 0);

  // 膝盖弯曲叠加
  rig.joints.kneeL.rotation.x += get('kneeLX', 0);
  rig.joints.kneeR.rotation.x += get('kneeRX', 0);

  // 脚尖朝向叠加
  rig.joints.footL.rotation.x += get('footLX', 0);
  rig.joints.footL.rotation.y += get('footLY', 0);
  rig.joints.footL.rotation.z += get('footLZ', 0);
  rig.joints.footR.rotation.x += get('footRX', 0);
  rig.joints.footR.rotation.y += get('footRY', 0);
  rig.joints.footR.rotation.z += get('footRZ', 0);

  // 手部额外偏移（位置）
  if (rig.meshes.handL) {
    rig.meshes.handL.position.x = get('handLX', 0);
    rig.meshes.handL.position.y = get('handLY', 0);
    rig.meshes.handL.position.z = get('handLZ', 0);
  }
  if (rig.meshes.handR) {
    rig.meshes.handR.position.x = get('handRX', 0);
    rig.meshes.handR.position.y = get('handRY', 0);
    rig.meshes.handR.position.z = get('handRZ', 0);
  }

  // 模型整体位移
  rig.root.position.x = get('modelX', 0);
  rig.root.position.y = 0.02 + get('modelY', 0);
  rig.root.position.z = get('modelZ', 0);

  // 剑尖微调
  if (rig.swordGroup) {
    rig.swordGroup.rotation.x = get('swordPitch', 0);
    rig.swordGroup.rotation.y = get('swordYaw', 0);
  }

  // 大氅/马尾/发带阻尼跟随：用 cloakLag/hairLag 旋转 cloak 与 hairBack
  if (rig.meshes.cloak) {
    rig.meshes.cloak.rotation.x = 0.35 + get('cloakLag', 0) * 0.6;
    rig.meshes.cloak.rotation.z = get('cloakLag', 0) * 0.25;
  }
  if (rig.meshes.hairBack) {
    rig.meshes.hairBack.rotation.x = 0.25 + get('hairLag', 0) * 0.5;
    rig.meshes.hairBack.rotation.z = get('hairLag', 0) * 0.2;
  }
  if (rig.meshes.hairBand) {
    rig.meshes.hairBand.rotation.z = get('hairLag', 0) * 0.35;
  }
}

/* ---------- 招式关键帧 ---------- */

// 轻击第一式：横斩
const KF_LIGHT1 = [
  { t: 0.0, pose: { ...DEFAULT_POSE, armR: { x: 0.15, y: 0, z: 0.18 }, elbowR: { x: 0.35, y: 0, z: 0 }, spineX: 0, chestX: 0, pelvisX: 0, modelY: 0, cloakLag: 0, hairLag: 0, shoulderTwist: 0, headX: 0 }, ease: 'out' },
  { t: 0.18, pose: { ...DEFAULT_POSE, armR: { x: -1.0, y: 0.4, z: 0.6 }, elbowR: { x: 0.55, y: 0, z: 0 }, spineX: -0.18, spineY: -0.25, spineZ: 0.12, chestX: -0.12, pelvisX: 0.08, pelvisY: -0.18, modelY: 0.02, cloakLag: -0.35, hairLag: -0.25, shoulderTwist: -0.4, headX: -0.1, headY: -0.15, swordPitch: -0.2 }, ease: 'out4' },
  { t: 0.42, pose: { ...DEFAULT_POSE, armR: { x: 0.35, y: -0.6, z: -0.9 }, elbowR: { x: 0.15, y: 0, z: 0 }, spineX: 0.22, spineY: 0.55, spineZ: -0.15, chestX: 0.18, pelvisX: -0.06, pelvisY: 0.35, modelY: -0.01, cloakLag: 0.55, hairLag: 0.4, shoulderTwist: 0.5, headX: 0.08, headY: 0.2, swordPitch: 0.3 }, ease: 'out' },
  { t: 0.7, pose: { ...DEFAULT_POSE, armR: { x: 0.25, y: -0.2, z: -0.3 }, elbowR: { x: 0.3, y: 0, z: 0 }, spineX: 0.05, spineY: 0.12, chestX: 0.04, pelvisY: 0.06, cloakLag: 0.18, hairLag: 0.12, shoulderTwist: 0.12, headX: 0.02 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.04, hairLag: 0.02, shoulderTwist: 0.02 }, ease: 'out' },
];

// 轻击第二式：逆撩
const KF_LIGHT2 = [
  { t: 0.0, pose: { ...DEFAULT_POSE, armR: { x: 0.25, y: -0.2, z: -0.3 }, elbowR: { x: 0.3, y: 0, z: 0 }, spineY: 0.12, cloakLag: 0.18, hairLag: 0.12, shoulderTwist: 0.12 }, ease: 'out' },
  { t: 0.16, pose: { ...DEFAULT_POSE, armR: { x: 0.45, y: 0.6, z: -0.5 }, elbowR: { x: 0.85, y: 0, z: 0 }, spineX: 0.12, spineY: 0.35, chestX: 0.1, pelvisY: 0.2, modelY: 0.03, cloakLag: 0.3, hairLag: 0.22, shoulderTwist: 0.35, headX: 0.06, headY: 0.15, swordPitch: 0.5 }, ease: 'out4' },
  { t: 0.4, pose: { ...DEFAULT_POSE, armR: { x: -1.1, y: -0.5, z: 0.85 }, elbowR: { x: 0.2, y: 0, z: 0 }, spineX: -0.25, spineY: -0.45, chestX: -0.18, pelvisY: -0.25, modelY: -0.02, cloakLag: -0.6, hairLag: -0.45, shoulderTwist: -0.55, headX: -0.1, headY: -0.2, swordPitch: -0.4 }, ease: 'out' },
  { t: 0.68, pose: { ...DEFAULT_POSE, armR: { x: 0.1, y: -0.1, z: 0.1 }, elbowR: { x: 0.3, y: 0, z: 0 }, spineX: 0.04, spineY: 0.06, cloakLag: 0.12, hairLag: 0.08, shoulderTwist: 0.08 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.03, hairLag: 0.02 }, ease: 'out' },
];

// 轻击第三式：重斩
const KF_LIGHT3 = [
  { t: 0.0, pose: { ...DEFAULT_POSE, armR: { x: 0.1, y: -0.1, z: 0.1 }, elbowR: { x: 0.3, y: 0, z: 0 }, cloakLag: 0.03 }, ease: 'out' },
  { t: 0.22, pose: { ...DEFAULT_POSE, armR: { x: -1.35, y: 0.15, z: 0.1 }, elbowR: { x: 0.6, y: 0, z: 0 }, spineX: -0.42, spineY: -0.1, chestX: -0.28, pelvisX: 0.18, pelvisY: -0.08, modelY: 0.06, cloakLag: -0.45, hairLag: -0.3, shoulderTwist: -0.5, headX: -0.15, headY: -0.08, swordPitch: -0.7 }, ease: 'outBack' },
  { t: 0.55, pose: { ...DEFAULT_POSE, armR: { x: 1.25, y: -0.3, z: -0.2 }, elbowR: { x: 0.12, y: 0, z: 0 }, spineX: 0.55, spineY: 0.18, chestX: 0.38, pelvisX: -0.22, pelvisY: 0.12, modelY: -0.06, cloakLag: 0.75, hairLag: 0.55, shoulderTwist: 0.6, headX: 0.18, headY: 0.1, swordPitch: 0.6 }, ease: 'out4' },
  { t: 0.78, pose: { ...DEFAULT_POSE, armR: { x: 0.4, y: -0.15, z: -0.1 }, elbowR: { x: 0.28, y: 0, z: 0 }, spineX: 0.12, spineY: 0.06, chestX: 0.08, cloakLag: 0.22, hairLag: 0.15, shoulderTwist: 0.15 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.05, hairLag: 0.03 }, ease: 'out' },
];

// 重击（破空剑气）起手
const KF_HEAVY = [
  { t: 0.0, pose: { ...DEFAULT_POSE, armR: { x: 0.15, y: 0, z: 0.18 }, elbowR: { x: 0.35, y: 0, z: 0 } }, ease: 'out' },
  { t: 0.18, pose: { ...DEFAULT_POSE, armR: { x: -1.5, y: 0.25, z: 0.15 }, elbowR: { x: 0.7, y: 0, z: 0 }, spineX: -0.5, spineY: -0.15, chestX: -0.32, pelvisX: 0.22, pelvisY: -0.1, modelY: 0.08, cloakLag: -0.5, hairLag: -0.35, shoulderTwist: -0.6, headX: -0.18, headY: -0.1, swordPitch: -0.8 }, ease: 'outBack' },
  { t: 0.45, pose: { ...DEFAULT_POSE, armR: { x: 1.35, y: -0.4, z: -0.25 }, elbowR: { x: 0.15, y: 0, z: 0 }, spineX: 0.6, spineY: 0.2, chestX: 0.4, pelvisX: -0.25, pelvisY: 0.15, modelY: -0.08, cloakLag: 0.85, hairLag: 0.6, shoulderTwist: 0.7, headX: 0.2, headY: 0.12, swordPitch: 0.7 }, ease: 'out4' },
  { t: 0.72, pose: { ...DEFAULT_POSE, armR: { x: 0.35, y: -0.15, z: -0.1 }, elbowR: { x: 0.3, y: 0, z: 0 }, spineX: 0.1, spineY: 0.05, chestX: 0.06, cloakLag: 0.2, hairLag: 0.12, shoulderTwist: 0.12 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.04, hairLag: 0.02 }, ease: 'out' },
];

// 处决终结
const KF_EXEC = [
  { t: 0.0, pose: { ...DEFAULT_POSE }, ease: 'out' },
  { t: 0.15, pose: { ...DEFAULT_POSE, armR: { x: -1.6, y: 0.3, z: 0.2 }, elbowR: { x: 0.65, y: 0, z: 0 }, spineX: -0.55, spineY: -0.2, chestX: -0.35, pelvisX: 0.25, modelY: 0.1, cloakLag: -0.6, hairLag: -0.4, shoulderTwist: -0.7, headX: -0.2, swordPitch: -0.9 }, ease: 'outBack' },
  { t: 0.5, pose: { ...DEFAULT_POSE, armR: { x: 0.2, y: -0.8, z: -1.2 }, elbowR: { x: 0.1, y: 0, z: 0 }, spineX: 0.6, spineY: 0.35, chestX: 0.45, pelvisX: -0.3, pelvisY: 0.25, modelY: -0.12, cloakLag: 0.9, hairLag: 0.7, shoulderTwist: 0.8, headX: 0.25, swordPitch: 0.8 }, ease: 'out4' },
  { t: 0.74, pose: { ...DEFAULT_POSE, armR: { x: -0.6, y: 0.4, z: 0.5 }, elbowR: { x: 0.5, y: 0, z: 0 }, spineX: -0.2, spineY: -0.1, chestX: -0.12, cloakLag: -0.25, hairLag: -0.18, shoulderTwist: -0.25 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.03, hairLag: 0.02 }, ease: 'out' },
];

// 闪避
function makeDodgePose(side, forward, progress) {
  // side: -1..1 (左/右), forward: -1..1 (前/后)
  const s = side;
  const f = forward;
  const t = progress;
  // 压低→滑出→收势
  const crouch = 1 - Math.abs(t - 0.35) * 2.2;
  const cc = Math.max(0, Math.min(1, crouch));
  const slide = Math.sin(t * Math.PI);
  return {
    ...DEFAULT_POSE,
    pelvis: { x: 0.35 * cc, y: s * 0.15, z: 0 },
    spine: { x: 0.25 * cc, y: s * 0.1, z: 0 },
    chest: { x: 0.15 * cc, y: 0, z: 0 },
    armL: { x: 0.6, y: 0, z: -0.6 * s },
    elbowL: { x: 0.9, y: 0, z: 0 },
    armR: { x: 0.6, y: 0, z: 0.6 * s },
    elbowR: { x: 0.9, y: 0, z: 0 },
    legL: { x: 0, y: 0, z: 0.05 + s * 0.15 },
    legR: { x: 0, y: 0, z: -0.05 - s * 0.15 },
    kneeL: { x: 0.6 * cc, y: 0, z: 0 },
    kneeR: { x: 0.6 * cc, y: 0, z: 0 },
    spineX: 0.3 * cc,
    pelvisX: 0.2 * cc,
    modelY: -0.18 * cc,
    modelX: s * 0.05 * slide,
    modelZ: f * 0.04 * slide,
    cloakLag: -f * 0.6 * slide,
    hairLag: -f * 0.4 * slide,
    shoulderTwist: s * 0.3 * slide,
    headX: -0.1 * cc,
  };
}

// 受击/硬直
function makeStaggerPose(dirSide, progress) {
  const p = progress;
  // 急仰回弹
  const snap = Math.sin(p * Math.PI) * (1 - p * 0.4);
  const settle = p * p;
  return {
    ...DEFAULT_POSE,
    pelvis: { x: -0.25 * snap, y: dirSide * 0.12 * snap, z: 0 },
    spine: { x: -0.35 * snap, y: dirSide * 0.18 * snap, z: 0 },
    chest: { x: -0.2 * snap, y: dirSide * 0.1 * snap, z: 0 },
    neck: { x: -0.1 * snap, y: 0, z: 0 },
    head: { x: -0.15 * snap, y: dirSide * 0.12 * snap, z: 0 },
    armL: { x: 0.35, y: 0, z: -0.4 + dirSide * 0.2 * snap },
    elbowL: { x: 0.5, y: 0, z: 0 },
    armR: { x: 0.35, y: 0, z: 0.4 - dirSide * 0.2 * snap },
    elbowR: { x: 0.5, y: 0, z: 0 },
    spineX: -0.35 * snap,
    spineY: dirSide * 0.2 * snap,
    chestX: -0.2 * snap,
    chestY: dirSide * 0.12 * snap,
    modelY: -0.06 * snap,
    modelZ: -0.05 * snap,
    cloakLag: 0.5 * snap,
    hairLag: 0.4 * snap,
    shoulderTwist: -dirSide * 0.25 * snap,
    legL: { x: 0, y: 0, z: 0.05 + 0.08 * snap },
    legR: { x: 0, y: 0, z: -0.05 - 0.08 * snap },
  };
}

// 敌人攻击姿态
const KF_ENEMY_SLASH = [
  { t: 0.0, pose: { ...DEFAULT_POSE }, ease: 'out' },
  { t: 0.3, pose: { ...DEFAULT_POSE, armR: { x: -1.0, y: 0.3, z: 0.4 }, elbowR: { x: 0.5, y: 0, z: 0 }, spineX: -0.25, spineY: -0.3, chestX: -0.15, pelvisY: -0.15, modelY: 0.04, cloakLag: -0.35, hairLag: -0.25, shoulderTwist: -0.4, headX: -0.1, swordPitch: -0.3 }, ease: 'out4' },
  { t: 0.62, pose: { ...DEFAULT_POSE, armR: { x: 0.5, y: -0.5, z: -0.8 }, elbowR: { x: 0.2, y: 0, z: 0 }, spineX: 0.35, spineY: 0.45, chestX: 0.25, pelvisY: 0.25, modelY: -0.03, cloakLag: 0.6, hairLag: 0.45, shoulderTwist: 0.5, headX: 0.1, swordPitch: 0.4 }, ease: 'out' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.05, hairLag: 0.03 }, ease: 'out' },
];

const KF_BOSS_SLASH = [
  { t: 0.0, pose: { ...DEFAULT_POSE }, ease: 'out' },
  { t: 0.28, pose: { ...DEFAULT_POSE, armR: { x: -1.2, y: 0.2, z: 0.5 }, elbowR: { x: 0.6, y: 0, z: 0 }, spineX: -0.3, spineY: -0.25, chestX: -0.2, pelvisY: -0.18, modelY: 0.05, cloakLag: -0.4, hairLag: -0.3, shoulderTwist: -0.45, headX: -0.12, swordPitch: -0.4 }, ease: 'outBack' },
  { t: 0.6, pose: { ...DEFAULT_POSE, armR: { x: 0.6, y: -0.6, z: -1.0 }, elbowR: { x: 0.15, y: 0, z: 0 }, spineX: 0.4, spineY: 0.5, chestX: 0.3, pelvisY: 0.3, modelY: -0.04, cloakLag: 0.7, hairLag: 0.5, shoulderTwist: 0.6, headX: 0.12, swordPitch: 0.5 }, ease: 'out4' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.06, hairLag: 0.04 }, ease: 'out' },
];

const KF_BOSS_DASH = [
  { t: 0.0, pose: { ...DEFAULT_POSE, armR: { x: 0.4, y: 0.5, z: -0.3 }, elbowR: { x: 0.4, y: 0, z: 0 }, spineX: -0.2, spineY: 0, chestX: -0.12, modelY: 0.02, cloakLag: -0.3, hairLag: -0.2, shoulderTwist: -0.3 }, ease: 'out' },
  { t: 0.36, pose: { ...DEFAULT_POSE, armR: { x: 0.1, y: -0.3, z: -1.3 }, elbowR: { x: 0.1, y: 0, z: 0 }, spineX: 0.45, spineY: 0.1, chestX: 0.3, pelvisX: -0.15, modelY: -0.05, cloakLag: 0.8, hairLag: 0.6, shoulderTwist: 0.5, headX: 0.15, swordPitch: 0.6 }, ease: 'out4' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.08, hairLag: 0.05 }, ease: 'out' },
];

const KF_BOSS_SHOCK = [
  { t: 0.0, pose: { ...DEFAULT_POSE }, ease: 'out' },
  { t: 0.3, pose: { ...DEFAULT_POSE, armR: { x: -1.4, y: 0.4, z: 0.3 }, elbowR: { x: 0.6, y: 0, z: 0 }, armL: { x: -1.4, y: -0.4, z: -0.3 }, elbowL: { x: 0.6, y: 0, z: 0 }, spineX: -0.5, spineY: 0, chestX: -0.32, pelvisX: 0.25, modelY: 0.1, cloakLag: -0.5, hairLag: -0.35, shoulderTwist: 0, headX: -0.15, swordPitch: -0.7 }, ease: 'outBack' },
  { t: 0.62, pose: { ...DEFAULT_POSE, armR: { x: 0.8, y: -0.8, z: -0.6 }, elbowR: { x: 0.25, y: 0, z: 0 }, armL: { x: 0.8, y: 0.8, z: 0.6 }, elbowL: { x: 0.25, y: 0, z: 0 }, spineX: 0.5, spineY: 0, chestX: 0.35, pelvisX: -0.28, modelY: -0.08, cloakLag: 0.85, hairLag: 0.65, shoulderTwist: 0, headX: 0.18, swordPitch: 0.6 }, ease: 'out4' },
  { t: 1.0, pose: { ...DEFAULT_POSE, cloakLag: 0.06, hairLag: 0.04 }, ease: 'out' },
];

const ATTACK_POSES = {
  light1: KF_LIGHT1,
  light2: KF_LIGHT2,
  light3: KF_LIGHT3,
  heavy: KF_HEAVY,
  execFinisher: KF_EXEC,
  enemySlash: KF_ENEMY_SLASH,
  bossSlash: KF_BOSS_SLASH,
  bossDash: KF_BOSS_DASH,
  bossShock: KF_BOSS_SHOCK,
};

// 跨状态过渡：捕获当前关节旋转作为起始姿态
function captureJoints(rig) {
  const snap = {};
  for (const name in rig.joints) {
    const j = rig.joints[name];
    snap[name] = { x: j.rotation.x, y: j.rotation.y, z: j.rotation.z };
  }
  // 额外字段从 root/model 读回
  snap.modelX = rig.root.position.x;
  snap.modelY = rig.root.position.y - 0.02;
  snap.modelZ = rig.root.position.z;
  // 衣料/头发相位
  if (rig.meshes.cloak) {
    snap.cloakLag = (rig.meshes.cloak.rotation.x - 0.35) / 0.6;
  }
  if (rig.meshes.hairBack) {
    snap.hairLag = (rig.meshes.hairBack.rotation.x - 0.25) / 0.5;
  }
  return snap;
}

// 应用姿态（带过渡）
let _lastPose = null;
let _lastMode = null;
let _transitionT = 0;
let _transitionFrom = null;

function animateRig(rig, params) {
  const {
    mode = 'idle',
    time = 0,
    phase = 0,
    moveSpeed = 0,
    progress = 0,
    attackKind = null,
    dirSide = 0,
    dirForward = 0,
    dt = 0.016,
    flinch = 0,
    flinchSide = 0,
  } = params;

  // 模式切换检测：捕获上一帧姿态用于过渡
  if (_lastMode !== null && _lastMode !== mode) {
    _transitionFrom = _lastPose ? clonePose(_lastPose) : null;
    _transitionT = 0;
  }
  // 攻击招式切换
  if (mode === 'attack' && _lastAttackKind !== null && _lastAttackKind !== attackKind) {
    _transitionFrom = _lastPose ? clonePose(_lastPose) : null;
    _transitionT = 0;
  }
  _lastMode = mode;
  _lastAttackKind = mode === 'attack' ? attackKind : null;

  // 计算目标姿态
  let targetPose;
  if (mode === 'idle') {
    targetPose = makeIdlePose(time, phase);
  } else if (mode === 'run') {
    targetPose = makeRunPose(phase, moveSpeed, time);
  } else if (mode === 'attack') {
    const kfs = ATTACK_POSES[attackKind];
    if (kfs) targetPose = sampleKeyframes(kfs, progress);
    else targetPose = { ...DEFAULT_POSE };
  } else if (mode === 'dodge') {
    targetPose = makeDodgePose(dirSide, dirForward, progress);
  } else if (mode === 'stagger') {
    targetPose = makeStaggerPose(dirSide, progress);
  } else {
    targetPose = { ...DEFAULT_POSE };
  }

  // flinch 抖动叠加（受击）
  if (flinch > 0.01 && mode !== 'stagger') {
    const f = flinch;
    const shakeX = Math.sin(time * 38) * 0.06 * f;
    const shakeZ = Math.cos(time * 41) * 0.05 * f;
    targetPose = clonePose(targetPose);
    targetPose.spineX = (targetPose.spineX || 0) + shakeX;
    targetPose.chestX = (targetPose.chestX || 0) + shakeX * 0.7;
    targetPose.spineY = (targetPose.spineY || 0) + flinchSide * 0.12 * f;
    targetPose.chestY = (targetPose.chestY || 0) + flinchSide * 0.08 * f;
    targetPose.headX = (targetPose.headX || 0) - shakeX * 0.5;
  }

  // 过渡混合
  if (_transitionFrom && _transitionT < 1) {
    const dur = mode === 'attack' ? 0.06 : 0.045;
    _transitionT = Math.min(1, _transitionT + dt / dur);
    const e = easeOut4(_transitionT);
    targetPose = blendPose(_transitionFrom, targetPose, e);
    if (_transitionT >= 1) _transitionFrom = null;
  }

  // 阻尼跟随：衣料/头发相位用 dt 平滑
  // (已在姿态字段中，这里不做额外)

  applyPose(rig, targetPose);
  _lastPose = clonePose(targetPose);
}

function makeIdlePose(time, phase) {
  const breathe = Math.sin(time * 1.6) * 0.025;
  const sway = Math.sin(time * 0.7) * 0.012;
  return {
    ...DEFAULT_POSE,
    spineX: breathe,
    chestX: breathe * 0.7,
    pelvisX: -breathe * 0.3,
    headX: -breathe * 0.4,
    headY: sway,
    armL: { x: 0.15 + breathe * 0.4, y: 0, z: -0.18 + sway * 0.5 },
    armR: { x: 0.15 + breathe * 0.4, y: 0, z: 0.18 - sway * 0.5 },
    cloakLag: Math.sin(time * 1.6) * 0.04,
    hairLag: Math.sin(time * 1.3) * 0.03,
  };
}

function makeRunPose(phase, moveSpeed, time) {
  const p = phase;
  const amp = Math.min(1, moveSpeed / 5.6);
  const bob = Math.abs(Math.sin(p)) * 0.06 * amp;
  const legSwing = Math.sin(p) * 0.55 * amp;
  const armSwing = Math.sin(p) * 0.45 * amp;
  const roll = Math.sin(p * 0.5) * 0.04 * amp;
  return {
    ...DEFAULT_POSE,
    pelvis: { x: 0.05 * amp, y: 0, z: roll },
    spine: { x: 0.1 * amp, y: 0, z: -roll * 0.6 },
    chest: { x: 0.05 * amp, y: 0, z: -roll * 0.3 },
    head: { x: -0.05 * amp, y: 0, z: 0 },
    armL: { x: 0.3 + armSwing * 0.6, y: 0, z: -0.18 + armSwing * 0.4 },
    elbowL: { x: 0.55 - Math.abs(armSwing) * 0.2, y: 0, z: 0 },
    armR: { x: 0.3 - armSwing * 0.6, y: 0, z: 0.18 - armSwing * 0.4 },
    elbowR: { x: 0.55 - Math.abs(armSwing) * 0.2, y: 0, z: 0 },
    legL: { x: -legSwing * 0.4, y: 0, z: 0.05 + legSwing * 0.6 },
    kneeL: { x: Math.max(0, legSwing) * 0.9, y: 0, z: 0 },
    footL: { x: -legSwing * 0.2, y: 0, z: 0 },
    legR: { x: legSwing * 0.4, y: 0, z: -0.05 - legSwing * 0.6 },
    kneeR: { x: Math.max(0, -legSwing) * 0.9, y: 0, z: 0 },
    footR: { x: legSwing * 0.2, y: 0, z: 0 },
    spineX: 0.1 * amp,
    pelvisX: 0.05 * amp,
    modelY: bob,
    cloakLag: -armSwing * 0.35,
    hairLag: -armSwing * 0.2,
    shoulderTwist: roll * 0.6,
    headX: -0.05 * amp,
  };
}

// 全局变量用于招式切换检测
let _lastAttackKind = null;

export { animateRig, captureJoints, blendPose, clonePose, DEFAULT_POSE };
