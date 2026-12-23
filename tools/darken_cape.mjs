// 第 3 步：压暗披风/围巾的亮蓝色，让它更融入夜景
// 用法：node darken_cape.mjs <输入.glb> <输出.glb>（可同名，原地覆盖）
//
// 只改 baseColor 贴图：识别“蓝色明显高于红、也高于绿”的像素，
// 按软遮罩压暗并稍微偏深蓝；肤色、黑色盔甲、金属高光不动。
// 法线贴图（第二个贴图）不动。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';

const [,, inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: node darken_cape.mjs <in.glb> <out.glb>');
  process.exit(1);
}

// 参数：原图蓝色均值约 (18, 118, 187)，处理后约 (18, 65, 107)
const SCALE = [0.55, 0.50, 0.52];   // 各通道亮度系数
const OFFSET = [8, 6, 10];          // 各通道偏移，避免死黑

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inPath);
const seen = new Set();

for (const mat of doc.getRoot().listMaterials()) {
  const tex = mat.getBaseColorTexture();
  if (!tex || seen.has(tex)) continue;
  seen.add(tex);
  const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let changed = 0;
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const m = smooth(0.25, 0.55, (b - r) / 255) * smooth(0.04, 0.18, (b - g) / 255) * smooth(40, 90, b);
    if (m <= 0) continue;
    data[i] = Math.round(r + (r * SCALE[0] + OFFSET[0] - r) * m);
    data[i + 1] = Math.round(g + (g * SCALE[1] + OFFSET[1] - g) * m);
    data[i + 2] = Math.round(b + (b * SCALE[2] + OFFSET[2] - b) * m);
    if (m > 0.5) changed++;
  }
  const out = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
    .webp({ quality: 80 })
    .toBuffer();
  tex.setImage(new Uint8Array(out)).setMimeType('image/webp');
  console.log('darkened baseColor texture', info.width + 'x' + info.height, 'blue px', changed);
}

await io.write(outPath, doc);
console.log('wrote', outPath);
