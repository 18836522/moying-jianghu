// 把 VRM 动漫主角模型处理成游戏用 public/models/hero.glb
// 用法：node tools/prep_anime_hero.mjs <输入.glb> <输出.glb>
// 处理：去掉未使用的动画轨道与 56 个表情形态键、贴图转 1024 WebP、清理孤立资源。
// 保留完整 VRM 人形骨架（J_Bip_*）与蒙皮，游戏用代码把原 9 关节动作重定向到这套骨架。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: node prep_anime_hero.mjs <in.glb> <out.glb>');
  process.exit(1);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inPath);
const root = doc.getRoot();

for (const anim of root.listAnimations()) anim.dispose();
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    for (const target of prim.listTargets()) prim.removeTarget(target);
  }
}

await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }));
await doc.transform(prune(), dedup());
await io.write(outPath, doc);
console.log('wrote', outPath);
