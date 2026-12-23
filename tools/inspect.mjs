// 检查 GLB：节点、骨骼、面数、顶点数、包围盒、贴图、动画
// 用法：node inspect.mjs <模型.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { statSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('usage: node inspect.mjs <model.glb>');
  process.exit(1);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(path);
const root = doc.getRoot();

console.log('file', path, (statSync(path).size / 1024 / 1024).toFixed(2) + 'MB');
console.log('extensionsUsed', root.listExtensionsUsed().map((e) => e.extensionName));
for (const n of root.listNodes()) {
  console.log('node', n.getName(), 'mesh', n.getMesh()?.getName(), 'skin', n.getSkin()?.getName(),
    'children', n.listChildren().map((c) => c.getName()));
}
for (const m of root.listMeshes()) {
  for (const p of m.listPrimitives()) {
    const pos = p.getAttribute('POSITION');
    console.log('prim', m.getName(), 'attrs', p.listSemantics(), 'verts', pos.getCount(),
      'tris', p.getIndices().getCount() / 3, 'mat', p.getMaterial()?.getName());
    console.log('  min', pos.getMin([]).map((v) => +v.toFixed(3)), 'max', pos.getMax([]).map((v) => +v.toFixed(3)));
  }
}
for (const mat of root.listMaterials()) {
  const ti = mat.getBaseColorTextureInfo();
  const ext = ti?.getExtension('KHR_texture_transform');
  console.log('material', mat.getName(), 'baseColor', !!mat.getBaseColorTexture(), 'transform', ext ? {
    offset: ext.getOffset().map((v) => +v.toFixed(4)),
    scale: ext.getScale().map((v) => +v.toFixed(4)),
  } : null);
}
for (const t of root.listTextures()) {
  console.log('tex', t.getName(), t.getMimeType(), 'size', t.getSize(), 'bytes', t.getImage()?.byteLength);
}
for (const s of root.listSkins()) {
  console.log('skin', s.getName(), 'joints', s.listJoints().length, s.listJoints().map((j) => j.getName()).join(','));
}
console.log('animations', root.listAnimations().length);
