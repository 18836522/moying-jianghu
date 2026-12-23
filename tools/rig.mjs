// 第 2 步：自动绑骨 + 分段平滑蒙皮
// 用法：node rig.mjs <输入_已减面.glb> <输出_带骨骼.glb>
//
// 做的事：
// 1. 建 9 根与 src/character.js 中 rig 同名同层级的骨骼：
//    model → legL / legR / upper → head / armL → elbowL / armR → elbowR
// 2. 按顶点位置分区计算平滑权重（肩、肘、腰、髋、颈用 smoothstep 过渡）。
//    手臂在 T-pose 下按权重绕肩旋转约 83° 到自然下垂，
//    这样骨骼 rest 旋转为 0，与 animateRig 的绝对角度赋值兼容。
// 3. 写入 JOINTS_0 / WEIGHTS_0，每顶点最多 4 个骨骼影响并归一化。
// 4. 建 Skin 和逆绑定矩阵，原网格节点改为挂 Skin 的 heroMesh。
// 输出的模型没有动画（动画由 src/character.js 用代码驱动）。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [,, inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: node rig.mjs <in.glb> <out.glb>');
  process.exit(1);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inPath);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];

const S = 1.14;                 // 模型 1.899m → 2.165m，接近程序化角色身高
const Y0 = 0.9507;              // 脚底 = 0
const DZ = -0.09;               // 身体中轴对齐 z=0

// ---- 关节（未缩放坐标：X, Y(脚底=0), Z(已对齐)）----
const SH = { x: 0.26, y: 1.33, z: 0.05 };
const L1 = 0.24, L2 = 0.30;     // 上臂、前臂长度（未缩放）
const HIP = { x: 0.105, y: 0.93, z: 0.01 };
const UP = { y: 1.07, z: 0.01 };
const NECK = { y: 1.56, z: 0.01 };
const ARM_ANGLE = 1.452;        // T-pose → 双臂自然下垂（约 83°）

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const oldNode = root.listNodes()[0];
const mesh = oldNode.getMesh();
const prim = mesh.listPrimitives()[0];
const posA = prim.getAttribute('POSITION').getArray();
const norA = prim.getAttribute('NORMAL').getArray();
const uvA = prim.getAttribute('TEXCOORD_0').getArray();
const idxA = prim.getIndices().getArray();
const NODE_SC = oldNode.getScale()[0], NODE_T = oldNode.getTranslation();
const V = posA.length / 3;
console.log('input verts', V, 'tris', idxA.length / 3);

const outPos = new Float32Array(V * 3), outNor = new Float32Array(V * 3);
const joints = new Uint16Array(V * 4), weights = new Float32Array(V * 4);
const J = { model: 0, legL: 1, legR: 2, upper: 3, head: 4, armL: 5, elbowL: 6, armR: 7, elbowR: 8 };
const names = ['model', 'legL', 'legR', 'upper', 'head', 'armL', 'elbowL', 'armR', 'elbowR'];
const world = {
  model: [0, 0, 0],
  legL: [-HIP.x * S, HIP.y * S, HIP.z * S],
  legR: [HIP.x * S, HIP.y * S, HIP.z * S],
  upper: [0, UP.y * S, UP.z * S],
  head: [0, NECK.y * S, NECK.z * S],
  armL: [-SH.x * S, SH.y * S, SH.z * S],
  armR: [SH.x * S, SH.y * S, SH.z * S],
  elbowL: [-SH.x * S, (SH.y - L1) * S, SH.z * S],
  elbowR: [SH.x * S, (SH.y - L1) * S, SH.z * S],
};
const parent = { model: null, legL: 'model', legR: 'model', upper: 'model', head: 'upper', armL: 'upper', armR: 'upper', elbowL: 'armL', elbowR: 'armR' };

let armCount = 0, legCount = 0, acc = 0;
for (let i = 0; i < V; i++) {
  let X = posA[i * 3] * NODE_SC + NODE_T[0], Y = posA[i * 3 + 1] * NODE_SC + NODE_T[1] + Y0, Z = posA[i * 3 + 2] * NODE_SC + NODE_T[2] + DZ;
  const ax = Math.abs(X), side = X >= 0 ? 1 : -1;
  // ---------- 权重（基于 T-pose 原始位置） ----------
  const armGate = ss(0.97, 1.10, Y);
  const wArm = armGate * ss(0.235, 0.33, ax);
  const tFore = ss(0.445, 0.545, ax);
  const wElbow = wArm * tFore, wUpperArm = wArm * (1 - tFore);

  // 腿：膝盖以下全跟腿骨，长袍下摆按高度逐渐交回 model
  let fLeg;
  if (Y <= 0.30) fLeg = 1;
  else if (Y <= 0.46) fLeg = 1 - 0.45 * ss(0.30, 0.46, Y);
  else if (Y <= 1.00) fLeg = 0.55 * (1 - ss(0.46, 1.00, Y));
  else fLeg = 0;
  const rem = (1 - wArm) * fLeg;
  const tR = ss(-0.075, 0.075, X);
  const wLegR = rem * tR, wLegL = rem * (1 - tR);

  let rest = (1 - wArm) * (1 - fLeg);
  const gUp = ss(0.97, 1.16, Y);
  const hHead = ss(1.56, 1.67, Y) * gUp;
  const wModel = rest * (1 - gUp);
  const wUpper = rest * gUp * (1 - hHead);
  const wHead = rest * gUp * hHead;

  // ---------- T-pose 手臂下垂（按权重过渡） ----------
  if (wArm > 0) {
    const th = -side * ARM_ANGLE * wArm;
    const c = Math.cos(th), s = Math.sin(th);
    const ox = side * SH.x, oy = SH.y;
    const rx = X - ox, ry = Y - oy;
    X = ox + rx * c - ry * s;
    Y = oy + rx * s + ry * c;
    const nx = norA[i * 3], ny = norA[i * 3 + 1];
    outNor[i * 3] = nx * c - ny * s;
    outNor[i * 3 + 1] = nx * s + ny * c;
    outNor[i * 3 + 2] = norA[i * 3 + 2];
    armCount++;
  } else {
    outNor[i * 3] = norA[i * 3]; outNor[i * 3 + 1] = norA[i * 3 + 1]; outNor[i * 3 + 2] = norA[i * 3 + 2];
  }
  outPos[i * 3] = X * S; outPos[i * 3 + 1] = Y * S; outPos[i * 3 + 2] = Z * S;

  // ---------- 汇总（最多 4 个影响） ----------
  const list = [
    ['armR', wUpperArm * (side > 0 ? 1 : 0)], ['elbowR', wElbow * (side > 0 ? 1 : 0)],
    ['armL', wUpperArm * (side < 0 ? 1 : 0)], ['elbowL', wElbow * (side < 0 ? 1 : 0)],
    ['legR', wLegR], ['legL', wLegL], ['model', wModel], ['upper', wUpper], ['head', wHead],
  ].filter(e => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = list.reduce((a, e) => a + e[1], 0) || 1;
  for (let k = 0; k < 4; k++) {
    if (k < list.length) { joints[i * 4 + k] = J[list[k][0]]; weights[i * 4 + k] = list[k][1] / sum; }
    else { joints[i * 4 + k] = 0; weights[i * 4 + k] = 0; }
  }
  if (fLeg > 0.5) legCount++;
  acc += sum;
}
console.log('arm verts', armCount, 'leg verts', legCount, 'avg raw sum', (acc / V).toFixed(4));

// ---- 写入新属性 ----
const posAcc = doc.createAccessor('POSITION').setType('VEC3').setArray(outPos).setBuffer(buffer);
const norAcc = doc.createAccessor('NORMAL').setType('VEC3').setArray(outNor).setBuffer(buffer);
const uvAcc = doc.createAccessor('TEXCOORD_0').setType('VEC2').setArray(uvA).setBuffer(buffer);
const jAcc = doc.createAccessor('JOINTS_0').setType('VEC4').setArray(joints).setBuffer(buffer);
const wAcc = doc.createAccessor('WEIGHTS_0').setType('VEC4').setArray(weights).setBuffer(buffer);
for (const s of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']) {
  prim.setAttribute(s, { POSITION: posAcc, NORMAL: norAcc, TEXCOORD_0: uvAcc, JOINTS_0: jAcc, WEIGHTS_0: wAcc }[s]);
}

// ---- 骨骼节点 ----
const bone = {};
for (const n of names) {
  const m = world[n], p = parent[n];
  const local = p ? [m[0] - world[p][0], m[1] - world[p][1], m[2] - world[p][2]] : m;
  bone[n] = doc.createNode(n).setTranslation(local);
}
for (const n of names) if (parent[n]) bone[parent[n]].addChild(bone[n]);

// ---- 逆绑定矩阵（骨骼 rest 旋转为 0，只有平移）----
const ibm = new Float32Array(names.length * 16);
names.forEach((n, k) => {
  const m = world[n]; const o = k * 16;
  ibm[o] = 1; ibm[o + 5] = 1; ibm[o + 10] = 1; ibm[o + 15] = 1;
  ibm[o + 12] = -m[0]; ibm[o + 13] = -m[1]; ibm[o + 14] = -m[2];
});
const ibmAcc = doc.createAccessor('IBM').setType('MAT4').setArray(ibm).setBuffer(buffer);
const skin = doc.createSkin('heroSkin').setSkeleton(bone.model).setInverseBindMatrices(ibmAcc);
for (const n of names) skin.addJoint(bone[n]);

// ---- 网格节点 ----
oldNode.setName('heroMesh').setTranslation([0, 0, 0]).setScale([1, 1, 1]).setRotation([0, 0, 0, 1]).setSkin(skin);
const scene = root.listScenes()[0];
scene.addChild(bone.model);
mesh.setName('hero');
root.listMaterials()[0].setName('heroMat');

await io.write(outPath, doc);
console.log('wrote', outPath, 'joints', names.length, 'bones height', (NECK.y * S).toFixed(3), 'top', (1.899 * S).toFixed(3));
