import * as THREE from 'three';

/* =========================================================
   工具函数
   ========================================================= */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261222);
const rand = (min, max) => min + rng() * (max - min);

function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 8;
  return tex;
}

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...opts });
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

/* =========================================================
   贴图
   ========================================================= */

function makePavingTexture() {
  return canvasTex(1024, 1024, (ctx, w, h) => {
    const r = mulberry32(77);
    const cx = w / 2;
    const cy = h / 2;

    ctx.fillStyle = '#222c35';
    ctx.fillRect(0, 0, w, h);

    // 石板年轮：一圈圈放射状石砖
    const rings = [
      [0, 64, 1],
      [64, 132, 8],
      [132, 200, 12],
      [200, 268, 16],
      [268, 336, 20],
      [336, 404, 24],
      [404, 470, 28],
      [470, 520, 32],
    ];
    for (let ri = 0; ri < rings.length; ri++) {
      const [r1, r2, count] = rings[ri];
      const offset = r() * Math.PI * 2;
      for (let s = 0; s < count; s++) {
        const a0 = offset + (s / count) * Math.PI * 2;
        const a1 = offset + ((s + 1) / count) * Math.PI * 2;
        const base = 48 + Math.floor(r() * 16);
        const tint = r() < 0.16 ? [base - 10, base - 2, base + 6] : [base, base + 11, base + 21];
        ctx.beginPath();
        ctx.arc(cx, cy, r2, a0, a1);
        ctx.arc(cx, cy, r1, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(9, 14, 20, 0.85)';
        ctx.lineWidth = ri === 0 ? 3 : 4.5;
        ctx.stroke();
      }
      // 环缝
      ctx.beginPath();
      ctx.arc(cx, cy, r2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(7, 11, 16, 0.75)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r2 - 3.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(190, 206, 220, 0.06)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 中央太极图（低对比，与石砖融为一体）
    const R = 336;
    ctx.save();
    // 外环
    ctx.beginPath();
    ctx.arc(cx, cy, R + 16, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(208, 178, 120, 0.26)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(8, 12, 17, 0.75)';
    ctx.lineWidth = 6;
    ctx.stroke();

    // 阳面
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(178, 196, 205, 0.10)';
    ctx.fill();

    // 阴面
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI / 2, Math.PI * 1.5, false);
    ctx.arc(cx, cy - R / 2, R / 2, Math.PI * 1.5, Math.PI / 2, false);
    ctx.arc(cx, cy + R / 2, R / 2, -Math.PI / 2, Math.PI / 2, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(5, 9, 14, 0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 12, 17, 0.55)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 鱼眼
    ctx.beginPath();
    ctx.arc(cx, cy + R / 2, R / 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5, 9, 14, 0.42)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy - R / 2, R / 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(198, 212, 218, 0.18)';
    ctx.fill();
    ctx.restore();

    // 八卦纹
    const trigrams = [
      [1, 1, 1],
      [0, 1, 1],
      [1, 0, 1],
      [0, 0, 1],
      [1, 1, 0],
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ];
    ctx.save();
    ctx.translate(cx, cy);
    for (let t = 0; t < 8; t++) {
      const ang = (t / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.save();
      ctx.rotate(ang);
      for (let line = 0; line < 3; line++) {
        const rr = R + 42 + line * 25;
        const len = 72;
        ctx.strokeStyle = 'rgba(208, 178, 120, 0.34)';
        ctx.lineWidth = 9;
        ctx.lineCap = 'butt';
        if (trigrams[t][line]) {
          ctx.beginPath();
          ctx.moveTo(-len / 2, -rr);
          ctx.lineTo(len / 2, -rr);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-len / 2, -rr);
          ctx.lineTo(-10, -rr);
          ctx.moveTo(10, -rr);
          ctx.lineTo(len / 2, -rr);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();

    // 细碎噪点、水渍与青苔
    for (let i = 0; i < 5200; i++) {
      const x = r() * w;
      const y = r() * h;
      const a = r() * 0.055;
      ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.6})`;
      ctx.fillRect(x, y, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 30 + r() * 80;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(40, 82, 66, ${0.05 + r() * 0.07})`);
      g.addColorStop(1, 'rgba(40, 82, 66, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // 裂纹
    ctx.strokeStyle = 'rgba(7, 10, 14, 0.5)';
    for (let c = 0; c < 10; c++) {
      let x = r() * w;
      let y = r() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineWidth = 1 + r() * 1.4;
      for (let k = 0; k < 5; k++) {
        x += (r() - 0.5) * 90;
        y += (r() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 最外圈
    ctx.beginPath();
    ctx.arc(cx, cy, 510, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(6, 9, 13, 0.9)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 496, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(208, 178, 120, 0.22)';
    ctx.lineWidth = 3;
    ctx.stroke();
  });
}

function makeGroundTexture() {
  return canvasTex(
    512,
    512,
    (ctx, w, h) => {
      const r = mulberry32(121);
      ctx.fillStyle = '#0c1a1c';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 180; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 18 + r() * 70;
        const col = r() < 0.5 ? '32, 70, 62' : r() < 0.7 ? '16, 38, 48' : '44, 48, 50';
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(${col}, ${0.16 + r() * 0.16})`);
        g.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 6000; i++) {
        const a = r() * 0.07;
        ctx.fillStyle = r() < 0.5 ? `rgba(130, 170, 150, ${a})` : `rgba(0, 0, 0, ${a * 1.8})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
    },
    { repeat: [20, 20] }
  );
}

function makeRoofTexture() {
  return canvasTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#182b34';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, 'rgba(4, 9, 13, 0.72)');
        g.addColorStop(0.32, 'rgba(84, 120, 132, 0.42)');
        g.addColorStop(0.6, 'rgba(24, 46, 56, 0.2)');
        g.addColorStop(1, 'rgba(4, 9, 13, 0.72)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, h);
      }
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = 'rgba(3, 8, 11, 0.55)';
        ctx.fillRect(0, y, w, 3);
        ctx.fillStyle = 'rgba(120, 156, 166, 0.16)';
        ctx.fillRect(0, y + 3, w, 2);
      }
    },
    { repeat: [1, 1] }
  );
}

function makeWindowTexture() {
  return canvasTex(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffd58a');
    g.addColorStop(0.55, '#ffb45c');
    g.addColorStop(1, '#f18a3f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 暖光晕
    const rg = ctx.createRadialGradient(w / 2, h * 0.46, 10, w / 2, h * 0.46, w * 0.65);
    rg.addColorStop(0, 'rgba(255, 248, 220, 0.75)');
    rg.addColorStop(1, 'rgba(255, 200, 120, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    // 木格窗棂
    ctx.strokeStyle = 'rgba(48, 22, 13, 0.92)';
    ctx.lineWidth = 10;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 5;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // 中间菱形花格
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.3);
    ctx.lineTo(w * 0.72, h * 0.5);
    ctx.lineTo(w / 2, h * 0.7);
    ctx.lineTo(w * 0.28, h * 0.5);
    ctx.closePath();
    ctx.stroke();
  });
}

function makeGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.36)') {
  return canvasTex(size, size, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.28, mid);
    g.addColorStop(0.62, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeMistTexture() {
  return canvasTex(512, 192, (ctx, w, h) => {
    const r = mulberry32(333);
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.15 + r() * 0.7);
      const y = h * (0.35 + r() * 0.3);
      const rad = h * (0.22 + r() * 0.32);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.20)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.08)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  });
}

function makeMoonTexture() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const r = mulberry32(9);
    const g = ctx.createRadialGradient(w * 0.42, h * 0.38, 6, w * 0.5, h * 0.5, w * 0.55);
    g.addColorStop(0, '#fff9e8');
    g.addColorStop(0.6, '#f4e2ba');
    g.addColorStop(1, '#d8bf92');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    // 月海
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2;
      const rr = r() * w * 0.34;
      const x = w / 2 + Math.cos(a) * rr;
      const y = h / 2 + Math.sin(a) * rr;
      const rad = 12 + r() * 34;
      const mg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      mg.addColorStop(0, 'rgba(150, 128, 96, 0.26)');
      mg.addColorStop(1, 'rgba(150, 128, 96, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

function makeBambooLeafTexture() {
  return canvasTex(128, 96, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const drawLeaf = (x0, y0, angle, len, wid, color) => {
      ctx.save();
      ctx.translate(x0, y0);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.42, -wid, len, 0);
      ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    };
    const colors = ['#2f6c4c', '#3d825c', '#4b9468', '#295f44', '#58a073'];
    for (let i = 0; i < 9; i++) {
      const ang = -1.35 + i * 0.34 + (i % 2 ? 0.1 : -0.08);
      drawLeaf(64, 90, ang, 38 + (i % 3) * 11, 5.5 + (i % 2) * 2, colors[i % colors.length]);
    }
    drawLeaf(64, 90, -1.57, 46, 7, '#3a7d58');
  });
}

function makeFallingLeafTexture() {
  return canvasTex(64, 64, (ctx, w, h) => {
    const g = ctx.createLinearGradient(8, 10, 56, 54);
    g.addColorStop(0, '#f0a04e');
    g.addColorStop(0.55, '#d65330');
    g.addColorStop(1, '#9e2620');
    ctx.fillStyle = g;
    ctx.translate(32, 32);
    ctx.rotate(-0.65);
    // 细长的秋叶轮廓，避免在远处看起来像星星
    ctx.beginPath();
    ctx.moveTo(-23, 0);
    ctx.bezierCurveTo(-10, -15, 10, -14, 24, 0);
    ctx.bezierCurveTo(10, 14, -10, 15, -23, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 24, 14, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();
    ctx.lineWidth = 1.1;
    for (const xx of [-8, 2, 11]) {
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx + 6, -6);
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx + 6, 6);
      ctx.stroke();
    }
  });
}

function makeBannerTexture(char) {
  return canvasTex(384, 896, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8e1c1c');
    g.addColorStop(0.55, '#751518');
    g.addColorStop(1, '#571016');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 布纹与褪色
    const r = mulberry32(51);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.08})` : `rgba(255,190,120,${r() * 0.045})`;
      ctx.fillRect(0, r() * h, w, 1 + r() * 2);
    }
    for (let i = 0; i < 12; i++) {
      const x = r() * w;
      const bg = ctx.createLinearGradient(x, 0, x + 30, 0);
      bg.addColorStop(0, 'rgba(0,0,0,0)');
      bg.addColorStop(0.5, 'rgba(0,0,0,0.12)');
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(x, 0, 30, h);
    }

    // 金边
    const frame = (inset, lw) => {
      ctx.strokeStyle = 'rgba(232, 196, 124, 0.85)';
      ctx.lineWidth = lw;
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    };
    frame(18, 5);
    frame(32, 1.6);

    // 上下回纹装饰
    ctx.fillStyle = 'rgba(232, 196, 124, 0.85)';
    for (const yy of [64, h - 64]) {
      ctx.beginPath();
      ctx.moveTo(w / 2, yy - 13);
      ctx.lineTo(w / 2 + 22, yy);
      ctx.lineTo(w / 2, yy + 13);
      ctx.lineTo(w / 2 - 22, yy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(w / 2 - 1.5, 82, 3, 74);
    ctx.fillRect(w / 2 - 1.5, h - 156, 3, 72);

    // 主字
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '330px "Ma Shan Zheng", "STKaiti", "KaiTi", serif';
    const tg = ctx.createLinearGradient(0, 250, 0, 640);
    tg.addColorStop(0, '#ffe8b4');
    tg.addColorStop(0.5, '#eac27c');
    tg.addColorStop(1, '#c4944f');
    ctx.shadowColor = 'rgba(30, 4, 2, 0.6)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = tg;
    ctx.fillText(char, w / 2, h * 0.485);
    ctx.restore();

    // 小印
    ctx.fillStyle = 'rgba(30, 10, 8, 0.55)';
    ctx.fillRect(w - 92, h - 122, 44, 44);
    ctx.strokeStyle = 'rgba(238, 206, 144, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(w - 92, h - 122, 44, 44);
    ctx.fillStyle = 'rgba(238, 206, 144, 0.85)';
    ctx.font = '600 24px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('武', w - 70, h - 99);

    // 底部流苏暗纹
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 3;
    for (let x = 46; x < w - 30; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, h - 26);
      ctx.lineTo(x, h - 8);
      ctx.stroke();
    }
  });
}

/* =========================================================
   中式屋顶（飞檐翘角）
   ========================================================= */

function createChineseRoof({ width, depth, height, ridgeRatio = 0.32, upturn = 0.6, material, trimMaterial }) {
  const group = new THREE.Group();
  const eavesHalfW = width / 2;
  const ridgeHalfW = width * ridgeRatio;
  const halfD = depth / 2;
  const uSeg = 22;
  const vSeg = 12;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= vSeg; j++) {
    const v = (j / vSeg) * 2 - 1;
    const av = Math.abs(v);
    for (let i = 0; i <= uSeg; i++) {
      const u = (i / uSeg) * 2 - 1;
      const au = Math.abs(u);
      const halfW = ridgeHalfW + (eavesHalfW - ridgeHalfW) * Math.pow(av, 0.86);
      let y = height * Math.pow(1 - av, 1.22);
      // 檐角上翘
      y += upturn * Math.pow(au * av, 3.0) + upturn * 0.32 * Math.pow(au, 3.5) * Math.pow(av, 1.3);
      // 檐口微微下垂后再起翘
      y -= 0.08 * Math.sin(au * Math.PI) * av;
      positions.push(u * halfW, y, v * halfD);
      uvs.push(i / uSeg * width * 0.34, (1 - av) * depth * 0.34);
    }
  }
  for (let j = 0; j < vSeg; j++) {
    for (let i = 0; i < uSeg; i++) {
      const a = j * (uSeg + 1) + i;
      const b = a + 1;
      const c = a + (uSeg + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const roof = addMesh(group, geo, material, 0, 0, 0);
  roof.receiveShadow = true;

  // 正脊
  const ridgeLen = ridgeHalfW * 2 + 0.5;
  addMesh(group, new THREE.BoxGeometry(ridgeLen, 0.26, 0.34), trimMaterial, 0, height + 0.1, 0);
  addMesh(group, new THREE.BoxGeometry(ridgeLen * 0.92, 0.09, 0.42), trimMaterial, 0, height + 0.25, 0);
  // 脊端鸱吻
  for (const side of [-1, 1]) {
    const horn = addMesh(group, new THREE.ConeGeometry(0.13, 0.62, 6), trimMaterial, side * (ridgeHalfW + 0.27), height + 0.38, 0);
    horn.rotation.z = -side * 0.72;
    addMesh(group, new THREE.SphereGeometry(0.09, 8, 6), trimMaterial, side * (ridgeHalfW + 0.42), height + 0.62, 0);
    // 翼角小兽
    for (const zSide of [-1, 1]) {
      addMesh(group, new THREE.SphereGeometry(0.085, 6, 5), trimMaterial, side * (eavesHalfW - 0.12), upturn + height * 0.02 + 0.14, zSide * halfD * 0.95);
    }
  }

  return group;
}

/* =========================================================
   楼阁
   ========================================================= */

function createPagoda({ roofMat, trimMat, lanterns, lights, glowTex }) {
  const group = new THREE.Group();
  const cx = 1.0;
  const cz = -27.0;
  group.position.set(cx, 0, cz);

  const stoneMat = std(0x35414c, { roughness: 0.9, metalness: 0.08 });
  const stoneDark = std(0x222b34, { roughness: 0.9 });
  const redWood = std(0x7e2a21, { roughness: 0.6, metalness: 0.1, emissive: 0x2a0905, emissiveIntensity: 0.35 });
  const darkWood = std(0x2a1815, { roughness: 0.7 });
  const wallMat = std(0x2d1c1a, { roughness: 0.86, emissive: 0x2a0f08, emissiveIntensity: 0.22 });
  const goldMat = std(0xc09a58, { roughness: 0.34, metalness: 0.78, emissive: 0x4a3211, emissiveIntensity: 0.25 });

  const winTex = makeWindowTexture();
  const windowMat = new THREE.MeshStandardMaterial({
    map: winTex,
    color: 0x2a170a,
    emissive: 0xffffff,
    emissiveMap: winTex,
    emissiveIntensity: 1.32,
    roughness: 0.7,
  });
  const warmStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.26), toneMapped: false });

  // 台基
  addMesh(group, new THREE.BoxGeometry(17.2, 1.12, 15.0), stoneMat, 0, 0.56, 0);
  addMesh(group, new THREE.BoxGeometry(17.8, 0.2, 15.6), stoneDark, 0, 1.06, 0);
  addMesh(group, new THREE.BoxGeometry(18.0, 0.14, 15.8), stoneMat, 0, 0.08, 0);

  // 台阶
  const stepCount = 6;
  for (let i = 0; i < stepCount; i++) {
    const top = 1.12 - (i + 1) * 0.17;
    const step = addMesh(group, new THREE.BoxGeometry(5.8, 0.17, 0.4), stoneMat, 0, top - 0.085, 7.5 + 0.2 + i * 0.36);
    step.receiveShadow = true;
  }
  // 台阶两侧栏柱
  for (const side of [-1, 1]) {
    for (const zz of [7.55, 8.35, 9.0]) {
      const baseY = 1.12 - Math.max(0, (zz - 7.5) / 0.36) * 0.17;
      addMesh(group, new THREE.BoxGeometry(0.34, 1.15, 0.34), stoneMat, side * 3.12, baseY + 0.45, zz);
      addMesh(group, new THREE.SphereGeometry(0.22, 8, 6), stoneDark, side * 3.12, baseY + 1.14, zz);
    }
  }

  const tiers = [
    { baseY: 1.12, w: 9.6, d: 6.4, h: 4.25, roofW: 13.8, roofD: 10.4, roofH: 2.35, ridgeRatio: 0.3, upturn: 0.72, windows: true },
    { baseY: 7.25, w: 6.2, d: 4.0, h: 2.55, roofW: 9.5, roofD: 6.9, roofH: 1.95, ridgeRatio: 0.28, upturn: 0.6, windows: true },
    { baseY: 11.2, w: 3.6, d: 2.4, h: 1.7, roofW: 6.1, roofD: 4.5, roofH: 1.8, ridgeRatio: 0.24, upturn: 0.52, windows: true },
  ];

  tiers.forEach((tier, ti) => {
    const { baseY: y0, w, d, h } = tier;

    // 墙身
    addMesh(group, new THREE.BoxGeometry(w * 0.86, h, d * 0.84), wallMat, 0, y0 + h / 2, 0);

    // 屋檐下的斗拱带
    addMesh(group, new THREE.BoxGeometry(w + 0.34, 0.26, d + 0.34), darkWood, 0, y0 + h - 0.02, 0);
    addMesh(group, new THREE.BoxGeometry(w + 0.46, 0.07, d + 0.46), goldMat, 0, y0 + h + 0.13, 0).visible = false;
    // 额枋
    addMesh(group, new THREE.BoxGeometry(w + 0.14, 0.22, 0.24), redWood, 0, y0 + h - 0.36, d / 2 + 0.02);
    addMesh(group, new THREE.BoxGeometry(w + 0.14, 0.22, 0.24), redWood, 0, y0 + h - 0.36, -d / 2 - 0.02);
    addMesh(group, new THREE.BoxGeometry(0.24, 0.22, d + 0.1), redWood, -w / 2 - 0.02, y0 + h - 0.36, 0);
    addMesh(group, new THREE.BoxGeometry(0.24, 0.22, d + 0.1), redWood, w / 2 + 0.02, y0 + h - 0.36, 0);

    // 立柱
    const colR = ti === 0 ? 0.23 : ti === 1 ? 0.17 : 0.12;
    const colXs = ti === 0 ? [-w / 2, -w / 4, w / 4, w / 2] : [-w / 2, w / 2];
    for (const x of colXs) {
      for (const z of [-d / 2, d / 2]) {
        addMesh(group, new THREE.CylinderGeometry(colR, colR * 1.08, h, 8), redWood, x, y0 + h / 2, z);
      }
    }
    // 侧面立柱
    if (ti === 0) {
      for (const x of [-w / 2, w / 2]) {
        addMesh(group, new THREE.CylinderGeometry(colR, colR * 1.08, h, 8), redWood, x, y0 + h / 2, 0);
      }
    }

    // 柱础
    for (const x of colXs) {
      for (const z of [-d / 2, d / 2]) {
        addMesh(group, new THREE.CylinderGeometry(colR * 1.55, colR * 1.7, 0.18, 8), stoneDark, x, y0 + 0.09, z);
      }
    }

    // 正面窗与门
    if (tier.windows) {
      const zFront = d / 2 + 0.002;
      const addPanel = (px, py, pw, ph, inset = 0) => {
        const frameT = ti === 0 ? 0.09 : 0.06;
        addMesh(group, new THREE.PlaneGeometry(pw, ph), windowMat, px, py, zFront + 0.04 + inset, false, false);
        addMesh(group, new THREE.BoxGeometry(pw + frameT * 2, frameT, 0.1), darkWood, px, py + ph / 2 + frameT / 2, zFront + 0.06);
        addMesh(group, new THREE.BoxGeometry(pw + frameT * 2, frameT, 0.1), darkWood, px, py - ph / 2 - frameT / 2, zFront + 0.06);
        addMesh(group, new THREE.BoxGeometry(frameT, ph, 0.1), darkWood, px - pw / 2 - frameT / 2, py, zFront + 0.06);
        addMesh(group, new THREE.BoxGeometry(frameT, ph, 0.1), darkWood, px + pw / 2 + frameT / 2, py, zFront + 0.06);
      };
      if (ti === 0) {
        addPanel(0, y0 + h * 0.46, 1.9, 2.55);
        addPanel(-3.1, y0 + h * 0.55, 1.55, 1.85);
        addPanel(3.1, y0 + h * 0.55, 1.55, 1.85);
        // 门内暖光
        addMesh(group, new THREE.PlaneGeometry(w * 0.78, 0.06), warmStripMat, 0, y0 + 0.42, zFront + 0.12, false, false);
      } else if (ti === 1) {
        addPanel(0, y0 + h * 0.5, 1.25, 1.35);
        addPanel(-1.85, y0 + h * 0.5, 0.78, 1.0);
        addPanel(1.85, y0 + h * 0.5, 0.78, 1.0);
      } else {
        addPanel(0, y0 + h * 0.5, 0.86, 0.92);
      }
    }

    // 侧墙暖窗
    if (ti === 0) {
      for (const side of [-1, 1]) {
        const win = addMesh(group, new THREE.PlaneGeometry(1.4, 1.5), windowMat, side * (w / 2 + 0.03), y0 + h * 0.54, 0, false, false);
        win.rotation.y = side * Math.PI * 0.5;
        addMesh(group, new THREE.BoxGeometry(0.08, 0.1, 1.6), darkWood, side * (w / 2 + 0.06), y0 + h * 0.54 + 0.8, 0);
        addMesh(group, new THREE.BoxGeometry(0.08, 0.1, 1.6), darkWood, side * (w / 2 + 0.06), y0 + h * 0.54 - 0.8, 0);
      }
    }

    // 屋顶
    const roof = createChineseRoof({
      width: tier.roofW,
      depth: tier.roofD,
      height: tier.roofH,
      ridgeRatio: tier.ridgeRatio,
      upturn: tier.upturn,
      material: roofMat,
      trimMaterial: trimMat,
    });
    roof.position.set(0, y0 + h + 0.02, 0);
    group.add(roof);
  });

  // 宝顶
  const spireBase = 14.74;
  addMesh(group, new THREE.CylinderGeometry(0.07, 0.12, 3.3, 8), goldMat, 0, spireBase + 1.55, 0);
  const ringData = [
    [0.46, spireBase + 0.32],
    [0.38, spireBase + 0.72],
    [0.3, spireBase + 1.1],
    [0.22, spireBase + 1.46],
    [0.14, spireBase + 1.8],
  ];
  for (const [rad, yy] of ringData) {
    addMesh(group, new THREE.TorusGeometry(rad, 0.055, 6, 18), goldMat, 0, yy, 0).rotation.x = Math.PI / 2;
  }
  addMesh(group, new THREE.SphereGeometry(0.19, 10, 8), goldMat, 0, spireBase + 2.15, 0);
  const gemMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.85, 0.38), toneMapped: false });
  addMesh(group, new THREE.SphereGeometry(0.12, 8, 6), gemMat, 0, spireBase + 2.5, 0, false, false);

  // 飞檐下挂灯
  const lanternGeo = new THREE.SphereGeometry(0.3, 12, 10);
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffa451,
    emissive: 0xff7a2a,
    emissiveIntensity: 1.9,
    roughness: 0.55,
  });
  const capMat = std(0x2a1a12, { roughness: 0.5, metalness: 0.4 });
  const positions = [
    [-5.9, 4.95, 4.75],
    [5.9, 4.95, 4.75],
    [-6.3, 5.05, -4.4],
    [6.3, 5.05, -4.4],
    [-4.2, 9.1, 3.15],
    [4.2, 9.1, 3.15],
  ];
  for (const [lx, ly, lz] of positions) {
    const lg = new THREE.Group();
    lg.position.set(lx, ly, lz);
    const body = addMesh(lg, lanternGeo, lanternMat, 0, 0, 0, false, false);
    body.scale.set(0.92, 1.16, 0.92);
    addMesh(lg, new THREE.CylinderGeometry(0.13, 0.18, 0.08, 8), capMat, 0, 0.36, 0);
    addMesh(lg, new THREE.CylinderGeometry(0.16, 0.12, 0.08, 8), capMat, 0, -0.36, 0);
    addMesh(lg, new THREE.CylinderGeometry(0.012, 0.012, 0.28, 4), capMat, 0, 0.54, 0);
    addMesh(lg, new THREE.CylinderGeometry(0.03, 0.015, 0.38, 5), std(0xc23a2a, { roughness: 0.8 }), 0, -0.58, 0, false, false);
    group.add(lg);
    lanterns.push({ obj: lg, baseY: ly, phase: rng() * 6 });

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff9b4a,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    glow.position.set(lx, ly, lz);
    glow.scale.set(3.2, 3.2, 1);
    group.add(glow);
  }

  // 照亮台基与前方的暖光
  const pagodaLight = new THREE.PointLight(0xffab60, 135, 34, 2);
  pagodaLight.position.set(0, 4.0, 6.2);
  group.add(pagodaLight);
  const frontGlow = new THREE.PointLight(0xff9a52, 38, 18, 2);
  frontGlow.position.set(0, 2.6, 10.2);
  group.add(frontGlow);
  lights.push({ light: pagodaLight, base: 135, phase: 0.3, flicker: 0.08 });
  lights.push({ light: frontGlow, base: 38, phase: 2.1, flicker: 0.12 });

  return group;
}

/* =========================================================
   石灯笼
   ========================================================= */

function createStoneLantern({ glowTex, lit = true }) {
  const g = new THREE.Group();
  const stone = std(0x3a444f, { roughness: 0.92, metalness: 0.06 });
  const stoneDark = std(0x232b33, { roughness: 0.94 });
  const warmMat = new THREE.MeshStandardMaterial({
    color: 0xffc47a,
    emissive: 0xff9a45,
    emissiveIntensity: 2.6,
    roughness: 0.6,
  });

  addMesh(g, new THREE.BoxGeometry(1.0, 0.2, 1.0), stoneDark, 0, 0.1, 0);
  addMesh(g, new THREE.BoxGeometry(0.72, 0.16, 0.72), stone, 0, 0.28, 0);
  addMesh(g, new THREE.CylinderGeometry(0.17, 0.22, 0.85, 6), stone, 0, 0.78, 0);
  addMesh(g, new THREE.BoxGeometry(0.74, 0.12, 0.74), stoneDark, 0, 1.25, 0);
  addMesh(g, new THREE.BoxGeometry(0.56, 0.46, 0.56), stone, 0, 1.53, 0);

  const winGeo = new THREE.PlaneGeometry(0.36, 0.32);
  for (let i = 0; i < 4; i++) {
    const win = addMesh(g, winGeo, warmMat, 0, 1.53, 0, false, false);
    const ang = (i * Math.PI) / 2;
    win.position.set(Math.sin(ang) * 0.285, 1.53, Math.cos(ang) * 0.285);
    win.rotation.y = ang;
  }

  const roof = addMesh(g, new THREE.ConeGeometry(0.68, 0.36, 4), stoneDark, 0, 1.95, 0);
  roof.rotation.y = Math.PI / 4;
  addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), stone, 0, 2.2, 0);
  addMesh(g, new THREE.ConeGeometry(0.055, 0.18, 6), stone, 0, 2.34, 0);

  if (lit) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa558,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    glow.position.set(0, 1.55, 0);
    glow.scale.set(2.9, 2.9, 1);
    g.add(glow);
    g.userData.glow = glow;
  }
  return g;
}

/* =========================================================
   竹丛
   ========================================================= */

function createBamboo(scene) {
  const clusters = [
    [-25, -10],
    [-27, -3],
    [-25, 3],
    [-28, 9],
    [25, -10],
    [27, -3],
    [25, 3],
    [28, 9],
    [-15, -21],
    [16, -21],
    [-31, -17],
    [31, -17],
  ];

  const stalkGeo = new THREE.CylinderGeometry(0.065, 0.1, 1, 5);
  stalkGeo.translate(0, 0.5, 0);
  const stalkMat = std(0xffffff, { roughness: 0.72 });
  const leafTex = makeBambooLeafTexture();
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.9,
    color: 0xb7d2b0,
  });

  const stalks = [];
  const leaves = [];
  const r = mulberry32(4242);

  for (const [cx, cz] of clusters) {
    const count = 13 + Math.floor(r() * 7);
    for (let i = 0; i < count; i++) {
      const px = cx + (r() - 0.5) * 5.6;
      const pz = cz + (r() - 0.5) * 5.6;
      const hgt = 7.5 + r() * 5.0;
      const leanX = (r() - 0.5) * 0.11;
      const leanZ = (r() - 0.5) * 0.11;
      stalks.push({ px, pz, hgt, leanX, leanZ, shade: 0.7 + r() * 0.5, phase: r() * 6.28 });

      const leafCount = 4 + Math.floor(r() * 3);
      for (let l = 0; l < leafCount; l++) {
        const t = 0.42 + r() * 0.58;
        leaves.push({
          px: px + leanZ * hgt * t + (r() - 0.5) * 1.3,
          py: hgt * t - 0.25,
          pz: pz + leanX * hgt * t + (r() - 0.5) * 1.3,
          ry: r() * Math.PI * 2,
          rx: -0.55 + (r() - 0.5) * 0.7,
          rz: (r() - 0.5) * 0.7,
          sc: 0.75 + r() * 0.75,
          shade: 0.65 + r() * 0.55,
        });
      }
    }
  }

  const stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, stalks.length);
  stalkMesh.castShadow = true;
  stalkMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  stalks.forEach((s, i) => {
    dummy.position.set(s.px, -0.25, s.pz);
    dummy.rotation.set(s.leanX, 0, s.leanZ);
    dummy.scale.set(0.85 + s.shade * 0.25, s.hgt, 0.85 + s.shade * 0.25);
    dummy.updateMatrix();
    stalkMesh.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.36 + (s.shade - 0.7) * 0.06, 0.28, 0.22 + s.shade * 0.1);
    stalkMesh.setColorAt(i, color);
  });
  stalkMesh.instanceMatrix.needsUpdate = true;
  if (stalkMesh.instanceColor) stalkMesh.instanceColor.needsUpdate = true;
  scene.add(stalkMesh);

  const leafGeo = new THREE.PlaneGeometry(1.65, 0.72);
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length);
  leaves.forEach((l, i) => {
    dummy.position.set(l.px, l.py, l.pz);
    dummy.rotation.set(l.rx, l.ry, l.rz);
    dummy.scale.setScalar(l.sc);
    dummy.updateMatrix();
    leafMesh.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.34, 0.34, 0.32 + l.shade * 0.1);
    leafMesh.setColorAt(i, color);
  });
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  scene.add(leafMesh);

  return { stalkMesh, leafMesh, leaves, leafMat };
}

/* =========================================================
   红枫
   ========================================================= */

function createMapleTree(x, z, scale = 1, seed = 1) {
  const r = mulberry32(seed);
  const g = new THREE.Group();
  g.position.set(x, -0.25, z);
  g.scale.setScalar(scale);

  const bark = std(0x2c1d19, { roughness: 0.95 });
  const trunk = addMesh(g, new THREE.CylinderGeometry(0.22, 0.42, 2.6, 7), bark, 0, 1.3, 0);
  trunk.rotation.z = (r() - 0.5) * 0.12;
  trunk.rotation.x = (r() - 0.5) * 0.1;

  const branchEnds = [];
  const branchCount = 5;
  for (let i = 0; i < branchCount; i++) {
    const ang = (i / branchCount) * Math.PI * 2 + r() * 0.6;
    const len = 2.0 + r() * 1.2;
    const startY = 2.2 + r() * 0.6;
    const tilt = 0.55 + r() * 0.4;
    const branch = new THREE.Group();
    branch.position.set(0, startY, 0);
    branch.rotation.y = ang;
    const cyl = addMesh(branch, new THREE.CylinderGeometry(0.07, 0.15, len, 6), bark, 0, len / 2, 0);
    cyl.rotation.z = tilt;
    g.add(branch);
    branchEnds.push({
      x: Math.cos(ang) * Math.sin(tilt) * len * 0.72,
      y: startY + Math.cos(tilt) * len * 0.82,
      z: -Math.sin(ang) * Math.sin(tilt) * len * 0.72,
    });
  }

  const leafMats = [0x9d282b, 0xb8442d, 0x7a1e28, 0xc45a2f].map((c) =>
    std(c, { roughness: 0.9, flatShading: true, emissive: 0x260705, emissiveIntensity: 0.16 })
  );
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  branchEnds.forEach((end, i) => {
    const clusters = 3;
    for (let c = 0; c < clusters; c++) {
      const m = addMesh(
        g,
        blobGeo,
        leafMats[(i + c) % leafMats.length],
        end.x + (r() - 0.5) * 1.55,
        end.y + (r() - 0.25) * 1.0,
        end.z + (r() - 0.5) * 1.55
      );
      const s = 0.8 + r() * 0.55;
      m.scale.set(s * (0.95 + r() * 0.35), s * (0.7 + r() * 0.25), s * (0.95 + r() * 0.35));
      m.rotation.set(r() * 3, r() * 3, r() * 3);
    }
  });
  // 树冠中心
  const top = addMesh(g, blobGeo, leafMats[1], 0.1, 4.85, 0);
  top.scale.set(1.55, 1.0, 1.55);
  top.rotation.set(0.4, 0.8, 0.2);

  return g;
}

/* =========================================================
   旌旗（布料顶点波动）
   ========================================================= */

function createBanner(char, x, z, faceYaw) {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.rotation.y = faceYaw;

  const wood = std(0x2c211c, { roughness: 0.8 });
  const gold = std(0xb89157, { roughness: 0.45, metalness: 0.55 });
  addMesh(g, new THREE.CylinderGeometry(0.065, 0.085, 5.7, 7), wood, -0.9, 2.85, 0);
  addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 1.95, 6), wood, -0.02, 5.02, 0).rotation.z = Math.PI / 2;
  addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), gold, -0.9, 5.74, 0);
  for (const side of [-1, 1]) {
    addMesh(g, new THREE.ConeGeometry(0.075, 0.3, 6), gold, -0.9 + side * 0.96, 5.08, 0).rotation.z = side * 0.5;
  }
  addMesh(g, new THREE.BoxGeometry(0.7, 0.22, 0.7), std(0x2a333c, { roughness: 0.9 }), -0.9, 0.11, 0);

  const tex = makeBannerTexture(char);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: 0x2a0908,
    emissiveIntensity: 0.3,
  });
  const geo = new THREE.PlaneGeometry(1.34, 3.05, 8, 16);
  geo.translate(0, -1.525, 0);
  const cloth = addMesh(g, geo, mat, -0.06, 4.94, 0.03);
  cloth.castShadow = true;

  const base = geo.attributes.position.array.slice();
  return { group: g, cloth, geo, base, tex, char, phase: rng() * 6.28 };
}

function updateBanner(banner, time) {
  const attr = banner.geo.attributes.position;
  const arr = attr.array;
  const base = banner.base;
  const H = 3.05;
  for (let i = 0; i < attr.count; i++) {
    const x = base[i * 3];
    const y = base[i * 3 + 1];
    const f = Math.pow(Math.min(1, -y / H), 1.45);
    arr[i * 3] = x + Math.sin(time * 1.7 + y * 1.3 + banner.phase) * 0.055 * f;
    arr[i * 3 + 1] = y + Math.sin(time * 1.9 + x * 2.2 + banner.phase) * 0.025 * f;
    arr[i * 3 + 2] = base[i * 3 + 2] + Math.sin(time * 2.25 + y * 1.9 + x * 1.2 + banner.phase) * 0.17 * f + Math.sin(time * 4.1 + y * 4.5 + banner.phase) * 0.035 * f;
  }
  attr.needsUpdate = true;
  banner.geo.computeVertexNormals();
}

/* =========================================================
   香炉
   ========================================================= */

function createIncenseBurner(scene, glowTex) {
  const g = new THREE.Group();
  g.position.set(1.0, 0.02, -17.05);

  const bronze = std(0x4c3a28, { roughness: 0.5, metalness: 0.68, emissive: 0x1c0d05, emissiveIntensity: 0.3 });
  const bronzeDark = std(0x2b2119, { roughness: 0.55, metalness: 0.6 });
  const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.65, 0.24), toneMapped: false });

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const leg = addMesh(g, new THREE.CylinderGeometry(0.09, 0.13, 0.55, 7), bronzeDark, Math.sin(a) * 0.55, 0.42, Math.cos(a) * 0.55);
    leg.rotation.z = Math.sin(a) * 0.18;
    leg.rotation.x = -Math.cos(a) * 0.18;
  }
  addMesh(g, new THREE.CylinderGeometry(0.88, 0.7, 0.95, 14), bronze, 0, 1.12, 0);
  addMesh(g, new THREE.TorusGeometry(0.86, 0.075, 7, 24), bronze, 0, 1.57, 0).rotation.x = Math.PI / 2;
  addMesh(g, new THREE.TorusGeometry(0.72, 0.055, 6, 20), bronzeDark, 0, 0.76, 0).rotation.x = Math.PI / 2;

  for (const side of [-1, 1]) {
    const handle = addMesh(g, new THREE.TorusGeometry(0.24, 0.06, 6, 12, Math.PI), bronze, side * 0.92, 1.42, 0);
    handle.rotation.z = side * -Math.PI / 2;
  }

  // 香灰与香
  addMesh(g, new THREE.CircleGeometry(0.8, 20), std(0x5b5956, { roughness: 1 }), 0, 1.585, 0, false, false).rotation.x = -Math.PI / 2;
  const stickMat = std(0x6d2d22, { roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.22;
    const stick = addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.56, 4), stickMat, x, 1.86, 0);
    stick.rotation.z = (i - 1) * 0.1;
    addMesh(g, new THREE.SphereGeometry(0.03, 6, 5), ember, x - (i - 1) * 0.03, 2.14, 0, false, false);
  }

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xff8c42, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  glow.position.set(0, 1.9, 0);
  glow.scale.set(3.0, 3.0, 1);
  g.add(glow);
  scene.add(g);

  // 香烟
  const count = 26;
  const pos = new Float32Array(count * 3);
  const data = [];
  for (let i = 0; i < count; i++) {
    data.push({ phase: i / count, sway: 0.8 + rng() * 1.4 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const smokeMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xb9c8d8,
    size: 0.62,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const smoke = new THREE.Points(geo, smokeMat);
  smoke.frustumCulled = false;
  scene.add(smoke);

  return { group: g, smoke, smokeGeo: geo, smokeData: data };
}

/* =========================================================
   主场景构建
   ========================================================= */

export function createWorld(scene, renderer) {
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;

  // 雾与天空
  scene.fog = new THREE.FogExp2(0x0a1423, 0.0122);
  scene.background = new THREE.Color(0x04070e);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x01030a) },
      midColor: { value: new THREE.Color(0x061124) },
      horizonColor: { value: new THREE.Color(0x14233c) },
      glowColor: { value: new THREE.Color(0x5b6f9f) },
      moonDir: { value: new THREE.Vector3(0.23, 0.36, -0.9).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      uniform vec3 moonDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.26, h));
        col = mix(col, topColor, smoothstep(0.18, 0.78, h));
        float g = pow(max(0.0, dot(d, moonDir)), 7.0);
        col += glowColor * g * 0.3;
        float band = smoothstep(0.02, 0.1, h) * (1.0 - smoothstep(0.1, 0.28, h));
        col += vec3(0.06, 0.08, 0.14) * band;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), skyMat);
  sky.renderOrder = -20;
  sky.frustumCulled = false;
  scene.add(sky);

  // 星空
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  const sr = mulberry32(1999);
  for (let i = 0; i < starCount; i++) {
    const theta = sr() * Math.PI * 2;
    const phi = Math.acos(0.12 + sr() * 0.86);
    const rad = 155 + sr() * 12;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
    starPos[i * 3 + 1] = Math.cos(phi) * rad;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xc6d6ff,
    size: 0.72,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  const glowTex = makeGlowTexture();

  // 月亮
  const moonGroup = new THREE.Group();
  moonGroup.position.set(21, 33, -86);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(5.8, 40, 28),
    new THREE.MeshBasicMaterial({ map: makeMoonTexture(), fog: false, toneMapped: false })
  );
  moon.material.color.setRGB(1.15, 1.08, 0.95);
  moonGroup.add(moon);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xe8d2a8,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      fog: false,
    })
  );
  moonHalo.scale.set(31, 31, 1);
  moonGroup.add(moonHalo);
  scene.add(moonGroup);

  // 远山剪影
  const mountains = new THREE.Group();
  const mountainLayer = [
    { z: -82, color: 0x354c70, count: 8, spread: 118, hMin: 17, hMax: 27, radMin: 11, radMax: 18 },
    { z: -63, color: 0x263b5a, count: 9, spread: 96, hMin: 12, hMax: 21, radMin: 8, radMax: 14 },
    { z: -47, color: 0x192c45, count: 9, spread: 76, hMin: 7, hMax: 13, radMin: 6, radMax: 10 },
  ];
  const mr = mulberry32(306);
  for (let li = 0; li < mountainLayer.length; li++) {
    const layer = mountainLayer[li];
    for (let i = 0; i < layer.count; i++) {
      const x = -layer.spread / 2 + (i + 0.5) * (layer.spread / layer.count) + (mr() - 0.5) * 7;
      const z = layer.z + (mr() - 0.5) * 10;
      const height = layer.hMin + mr() * (layer.hMax - layer.hMin);
      const radius = layer.radMin + mr() * (layer.radMax - layer.radMin);
      const geo = new THREE.ConeGeometry(radius, height, 7, 4, false);
      const pos = geo.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        const yy = pos.getY(v);
        const k = (yy + height / 2) / height;
        const jitter = 1 + (mr() - 0.5) * 0.42 * (1 - k * 0.6);
        pos.setX(v, pos.getX(v) * jitter + (mr() - 0.5) * 1.2 * (1 - k));
        pos.setZ(v, pos.getZ(v) * jitter + (mr() - 0.5) * 1.2 * (1 - k));
        pos.setY(v, yy + (mr() - 0.5) * height * 0.06);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ color: layer.color, fog: true });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, height / 2 - 3.2, z);
      m.rotation.y = mr() * Math.PI;
      mountains.add(m);
    }
  }
  // 左右两侧的远山，可随镜头转动看到
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const height = 13 + mr() * 12;
      const radius = 10 + mr() * 8;
      const geo = new THREE.ConeGeometry(radius, height, 7, 3, false);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x15283f, fog: true }));
      const ang = side * (0.75 + i * 0.38);
      const dist = 58 + i * 7;
      m.position.set(Math.sin(ang) * dist, height / 2 - 3, -Math.cos(ang) * dist);
      m.rotation.y = mr() * 3;
      mountains.add(m);
    }
  }
  scene.add(mountains);

  // 灯光
  const hemi = new THREE.HemisphereLight(0x9db8ea, 0x18131a, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xbfd4ff, 2.05);
  keyLight.position.set(-10, 24, 15);
  keyLight.target.position.set(0, 0, -3);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 70;
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 22;
  keyLight.shadow.camera.bottom = -22;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.035;
  scene.add(keyLight, keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xff9a62, 0.95);
  rimLight.position.set(8, 12, -24);
  rimLight.target.position.set(0, 1, 0);
  scene.add(rimLight, rimLight.target);

  // 地面
  const groundMat = new THREE.MeshStandardMaterial({
    map: makeGroundTexture(),
    roughness: 1,
    metalness: 0,
    color: 0x99b0aa,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.26;
  ground.receiveShadow = true;
  scene.add(ground);

  // 演武场
  const pavingTex = makePavingTexture();
  pavingTex.anisotropy = maxAniso;
  const pavingMat = new THREE.MeshStandardMaterial({
    map: pavingTex,
    roughness: 0.8,
    metalness: 0.14,
    color: 0xd8e2eb,
  });
  const arena = new THREE.Mesh(new THREE.CircleGeometry(16.5, 96), pavingMat);
  arena.rotation.x = -Math.PI / 2;
  arena.position.y = 0.02;
  arena.receiveShadow = true;
  scene.add(arena);

  const rimMat = std(0x1b232c, { roughness: 0.82, metalness: 0.18 });
  const rim = addMesh(scene, new THREE.TorusGeometry(16.5, 0.24, 8, 120), rimMat, 0, 0.0, 0, false, true);
  rim.rotation.x = Math.PI / 2;
  const rimGold = addMesh(scene, new THREE.TorusGeometry(16.08, 0.045, 5, 120), std(0x8f7748, { roughness: 0.5, metalness: 0.55 }), 0, 0.035, 0, false, false);
  rimGold.rotation.x = Math.PI / 2;

  // 通往楼阁的石板路
  const pathMat = std(0x2f3a45, { roughness: 0.88, metalness: 0.08 });
  for (let i = 0; i < 4; i++) {
    addMesh(scene, new THREE.BoxGeometry(5.2, 0.12, 0.62), pathMat, 1.0, -0.14, -16.15 - i * 0.72, false, true);
  }

  // 楼阁
  const lanterns = [];
  const lights = [];
  const roofTex = makeRoofTexture();
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.52,
    metalness: 0.3,
    side: THREE.DoubleSide,
    color: 0xffffff,
  });
  const roofTrim = std(0x15252c, { roughness: 0.45, metalness: 0.4, emissive: 0x0b1c22, emissiveIntensity: 0.3 });
  const pagoda = createPagoda({ roofMat, trimMat: roofTrim, lanterns, lights, glowTex });
  scene.add(pagoda);

  // 石灯笼（四角）
  const stoneLanternPositions = [
    [42, 18.1],
    [138, 18.1],
    [222, 18.1],
    [318, 18.1],
  ];
  stoneLanternPositions.forEach(([deg, radius], i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.sin(a) * radius;
    const z = -Math.cos(a) * radius;
    const lantern = createStoneLantern({ glowTex, lit: true });
    lantern.position.set(x, -0.22, z);
    lantern.rotation.y = a + Math.PI;
    lantern.scale.setScalar(1.18);
    scene.add(lantern);
    const light = new THREE.PointLight(0xffa258, 48, 16, 2);
    light.position.set(x, 1.62, z);
    scene.add(light);
    lights.push({ light, base: 48, phase: i * 1.9 + 0.7, flicker: 0.14 });
  });

  // 台阶前的小石灯
  for (const side of [-1, 1]) {
    const small = createStoneLantern({ glowTex, lit: true });
    small.position.set(1.0 + side * 3.65, -0.12, -18.65);
    small.scale.setScalar(0.72);
    scene.add(small);
  }

  // 香炉
  const incense = createIncenseBurner(scene, glowTex);

  // 竹林
  const bamboo = createBamboo(scene);

  // 红枫
  scene.add(createMapleTree(-11.9, -18.6, 0.96, 11));
  scene.add(createMapleTree(14.4, -19.0, 1.06, 23));
  scene.add(createMapleTree(-21.4, -7.8, 0.86, 37));
  scene.add(createMapleTree(21.8, -8.0, 0.9, 41));

  // 岩石
  const rockMat = std(0x2a333d, { roughness: 0.96, flatShading: true });
  const rockMat2 = std(0x1e2830, { roughness: 0.96, flatShading: true });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockPositions = [
    [-19.2, -14.0, 1.9],
    [19.8, -13.2, 2.2],
    [-24.5, -14.2, 2.8],
    [25.0, -14.5, 3.0],
    [-22.0, 5.0, 1.6],
    [22.6, 6.2, 1.8],
    [-18.5, 13.5, 1.4],
    [19.0, 14.2, 1.6],
    [-12.5, 18.0, 1.2],
    [11.0, 18.6, 1.3],
  ];
  rockPositions.forEach(([x, z, s], i) => {
    const rock = addMesh(scene, rockGeo, i % 2 ? rockMat : rockMat2, x, 0.3 + s * 0.1, z);
    rock.scale.set(s, s * (0.65 + rng() * 0.3), s * (0.8 + rng() * 0.3));
    rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
  });

  // 旌旗
  const banners = [
    createBanner('剑', -15.9, -10.4, Math.atan2(0 + 15.9, 0 + 10.4)),
    createBanner('侠', 15.9, -10.4, Math.atan2(0 - 15.9, 0 + 10.4)),
    createBanner('墨', -16.8, 8.8, Math.atan2(0 + 16.8, 0 - 8.8)),
    createBanner('月', 16.8, 8.8, Math.atan2(0 - 16.8, 0 - 8.8)),
  ];
  banners.forEach((b) => scene.add(b.group));
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      for (const b of banners) {
        const fresh = makeBannerTexture(b.char);
        b.cloth.material.map.dispose();
        b.cloth.material.map = fresh;
        b.cloth.material.needsUpdate = true;
      }
    });
  }

  // 雾霭
  const mistTex = makeMistTexture();
  const mists = [];
  const mistDefs = [
    [-3, 1.8, -22, 30, 8, 0.13],
    [18, 2.4, -16, 22, 6, 0.1],
    [-20, 2.0, -13, 22, 6, 0.1],
    [9, 0.9, -13, 17, 4, 0.08],
    [-6, 0.7, -10, 18, 3.6, 0.055],
    [-12, 0.8, 5, 16, 3.6, 0.045],
    [13, 0.9, 6, 16, 3.4, 0.04],
  ];
  mistDefs.forEach(([x, y, z, sx, sy, opa], i) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mistTex,
        color: 0xa9c2e0,
        transparent: true,
        opacity: opa,
        depthWrite: false,
        fog: false,
      })
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(sx, sy, 1);
    scene.add(sprite);
    mists.push({ sprite, baseX: x, phase: i * 1.7, amp: 1.8 + i * 0.35, baseOpa: opa, speed: 0.13 + i * 0.02 });
  });

  // 飘落的枫叶
  const leafCount = 46;
  const leafPos = new Float32Array(leafCount * 3);
  const leafData = [];
  for (let i = 0; i < leafCount; i++) {
    const x = (rng() - 0.5) * 42;
    const y = 0.4 + rng() * 9;
    const z = -16 + rng() * 28;
    leafPos[i * 3] = x;
    leafPos[i * 3 + 1] = y;
    leafPos[i * 3 + 2] = z;
    leafData.push({ x, y, z, vy: 0.35 + rng() * 0.5, phase: rng() * 6.28, drift: 0.4 + rng() * 0.7, sway: 0.5 + rng() * 0.9 });
  }
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPos, 3));
  const leafMat = new THREE.PointsMaterial({
    map: makeFallingLeafTexture(),
    size: 0.25,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    alphaTest: 0.08,
    sizeAttenuation: true,
    color: 0xffffff,
  });
  const fallingLeaves = new THREE.Points(leafGeo, leafMat);
  fallingLeaves.frustumCulled = false;
  scene.add(fallingLeaves);

  // 流萤
  const flyCount = 54;
  const flyGeo = new THREE.BufferGeometry();
  const flyPos = new Float32Array(flyCount * 3);
  const flyData = [];
  for (let i = 0; i < flyCount; i++) {
    const ang = rng() * Math.PI * 2;
    const radius = 10 + rng() * 13;
    const x = Math.sin(ang) * radius;
    const z = -Math.cos(ang) * radius * 0.9 - 2;
    const y = 0.5 + rng() * 3.4;
    flyData.push({ x, y, z, phase: rng() * 6.28, speed: 0.4 + rng() * 0.7, radius: 0.5 + rng() * 1.3 });
    flyPos[i * 3] = x;
    flyPos[i * 3 + 1] = y;
    flyPos[i * 3 + 2] = z;
  }
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({
    map: glowTex,
    color: new THREE.Color(1.45, 1.18, 0.5),
    size: 0.3,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  const fireflies = new THREE.Points(flyGeo, flyMat);
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  let time = 0;

  function update(dt) {
    time += dt;

    // 旌旗波动
    for (const b of banners) updateBanner(b, time);

    // 灯笼轻晃
    for (const l of lanterns) {
      l.obj.rotation.z = Math.sin(time * 0.9 + l.phase) * 0.045;
      l.obj.rotation.x = Math.cos(time * 0.7 + l.phase) * 0.03;
    }

    // 灯火明灭
    for (const l of lights) {
      const n = Math.sin(time * 3.1 + l.phase) * 0.5 + Math.sin(time * 7.3 + l.phase * 2.2) * 0.3 + Math.sin(time * 13.1 + l.phase) * 0.2;
      l.light.intensity = l.base * (1 + n * l.flicker);
    }

    // 雾霭缓移
    for (const m of mists) {
      m.sprite.position.x = m.baseX + Math.sin(time * m.speed + m.phase) * m.amp;
      m.sprite.material.opacity = m.baseOpa * (0.86 + Math.sin(time * 0.25 + m.phase) * 0.14);
    }

    // 香烟袅袅
    {
      const attr = incense.smokeGeo.attributes.position;
      for (let i = 0; i < incense.smokeData.length; i++) {
        const d = incense.smokeData[i];
        const life = (time * 0.11 + d.phase) % 1;
        attr.array[i * 3] = 1.0 + Math.sin(time * 0.8 + d.phase * 12 + life * 4) * 0.45 * life * d.sway;
        attr.array[i * 3 + 1] = 1.95 + life * 4.4;
        attr.array[i * 3 + 2] = -17.05 + Math.cos(time * 0.6 + d.phase * 9) * 0.35 * life * d.sway;
      }
      attr.needsUpdate = true;
    }

    // 枫叶飘落
    {
      const attr = fallingLeaves.geometry.attributes.position;
      for (let i = 0; i < leafData.length; i++) {
        const d = leafData[i];
        d.y -= d.vy * dt;
        d.x += (d.drift * 0.55 + Math.sin(time * 0.9 + d.phase) * d.sway * 0.5) * dt;
        d.z += Math.cos(time * 0.62 + d.phase * 1.3) * 0.32 * dt;
        if (d.y < 0.05) {
          d.y = 6.5 + rng() * 2.2;
          d.x = -20 + rng() * 40;
          d.z = -15 + rng() * 27;
        }
        if (d.x > 24) d.x = -24;
        attr.array[i * 3] = d.x;
        attr.array[i * 3 + 1] = d.y;
        attr.array[i * 3 + 2] = d.z;
      }
      attr.needsUpdate = true;
    }

    // 流萤
    {
      const attr = fireflies.geometry.attributes.position;
      for (let i = 0; i < flyData.length; i++) {
        const d = flyData[i];
        const ph = time * d.speed + d.phase;
        attr.array[i * 3] = d.x + Math.sin(ph) * d.radius;
        attr.array[i * 3 + 1] = d.y + Math.sin(ph * 1.7 + 1.2) * 0.55;
        attr.array[i * 3 + 2] = d.z + Math.cos(ph * 0.8) * d.radius;
      }
      attr.needsUpdate = true;
      flyMat.opacity = 0.72 + Math.sin(time * 1.8) * 0.18;
    }

    // 月亮光晕呼吸
    moonHalo.material.opacity = 0.58 + Math.sin(time * 0.45) * 0.05;
  }

  return { update, pagoda, lanterns, lights, banners, moon, moonGroup, bamboo, incense, sky, stars };
}
