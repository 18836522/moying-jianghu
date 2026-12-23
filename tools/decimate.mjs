// 第 1 步：减面 + 压缩贴图
// 用法：node decimate.mjs <输入.glb> <输出.glb> [目标三角面数=45000] [误差=0.003]
// 输入是 Meshy 导出的量化静态模型（100 万面、2048 贴图），
// 输出是浮点坐标、约 4.5 万面、1024 WebP 贴图的静态模型。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';

// meshoptimizer 必须锁 0.25.0：1.x 的 simplify 返回 Promise，gltf-transform 会报
// "simplifier.simplify is not a function or its return value is not iterable"
await MeshoptSimplifier.ready;

const [,, inPath, outPath, targetArg, errorArg] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: node decimate.mjs <in.glb> <out.glb> [targetTris=45000] [error=0.003]');
  process.exit(1);
}
const target = +(targetArg || 45000);
const error = +(errorArg || 0.003);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let t0 = Date.now();
const doc = await io.read(inPath);
const root = doc.getRoot();

// 源模型 POSITION 是量化整数，必须先反量化成浮点
await doc.transform(dequantize());
console.log('dequantized', ((Date.now() - t0) / 1000).toFixed(1) + 's');

const mesh = root.listMeshes()[0];
const prim = mesh.listPrimitives()[0];
console.log('verts', prim.getAttribute('POSITION').getCount(), 'tris', prim.getIndices().getCount() / 3);

await doc.transform(weld({ tolerance: 0.0001 }));
console.log('welded verts', prim.getAttribute('POSITION').getCount(), 'tris', prim.getIndices().getCount() / 3, ((Date.now() - t0) / 1000).toFixed(1) + 's');

const cur = prim.getIndices().getCount() / 3;
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / cur, error }));
console.log('simplified tris', prim.getIndices().getCount() / 3, 'verts', prim.getAttribute('POSITION').getCount(), ((Date.now() - t0) / 1000).toFixed(1) + 's');

// 贴图压到 1024 WebP，材质仍走 KHR_texture_transform（采样时生效）
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }));
console.log('textures compressed', ((Date.now() - t0) / 1000).toFixed(1) + 's');

await doc.transform(prune(), dedup());
await io.write(outPath, doc);
console.log('wrote', outPath, ((Date.now() - t0) / 1000).toFixed(1) + 's');
