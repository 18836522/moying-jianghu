import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/* =========================================================
   剑气弧光 / 冲击环 / 火花 / 残影
   ========================================================= */

const _tmpColor = new THREE.Color();

/**
 * 在地面（XZ 平面）生成朝 +Z 展开的月牙形光弧。
 * 使用顶点颜色 + Additive 混合，外缘最亮，内缘自然淡出。
 */
export function createArcGeometry(innerR, outerR, arc, segments = 36) {
  const fractions = [innerR, innerR + (outerR - innerR) * 0.45, innerR + (outerR - innerR) * 0.78, outerR, outerR * 1.045];
  const brightness = [0.0, 0.28, 0.92, 1.75, 0.0];

  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const theta = -arc / 2 + (arc * i) / segments;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    for (let j = 0; j < fractions.length; j++) {
      const r = fractions[j] * outerR;
      positions.push(sx * r, 0, cz * r);
      colors.push(brightness[j], brightness[j], brightness[j]);
    }
  }
  const ringCount = fractions.length;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < ringCount - 1; j++) {
      const a = i * ringCount + j;
      const b = a + ringCount;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 竖立的月牙剑气（XY 平面，朝 +Z 飞行）。
 */
export function createWaveGeometry(radius = 1.2, arc = 2.2, segments = 30) {
  const fractions = [0.55, 0.74, 0.9, 1.0, 1.06];
  const brightness = [0.0, 0.3, 1.0, 1.9, 0.0];
  const positions = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const theta = -arc / 2 + (arc * i) / segments;
    for (let j = 0; j < fractions.length; j++) {
      const r = fractions[j] * radius;
      positions.push(Math.sin(theta) * r, Math.cos(theta) * r - Math.cos(arc / 2) * radius, (1 - fractions[j]) * 0.35);
      colors.push(brightness[j] * 0.82, brightness[j], brightness[j]);
    }
  }
  const ringCount = fractions.length;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < ringCount - 1; j++) {
      const a = i * ringCount + j;
      const b = a + ringCount;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeArcMaterial() {
  return new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.arcs = [];
    this.rings = [];
    this.bursts = [];
    this.ghosts = [];
    this.flashes = [];
    this._arcGeoCache = new Map();
    this._ringGeo = new THREE.RingGeometry(0.88, 1, 72);
    this._ringGeo.rotateX(-Math.PI / 2);
  }

  _getArcGeo(inner, outer, arc) {
    const key = `${inner.toFixed(2)}_${outer.toFixed(2)}_${arc.toFixed(2)}`;
    if (!this._arcGeoCache.has(key)) {
      this._arcGeoCache.set(key, createArcGeometry(inner, outer, arc, 36));
    }
    return this._arcGeoCache.get(key);
  }

  /**
   * 月牙剑光
   */
  addArc({
    position,
    yaw = 0,
    radius = 2.8,
    arc = 2.1,
    inner = 0.46,
    color = 0x9fe8ff,
    y = 1.05,
    tilt = 0,
    offset = 0,
    life = 0.24,
    from = 0.72,
    to = 1.14,
    intensity = 2.2,
    spin = 0,
    flip = false,
  }) {
    _tmpColor.set(color).multiplyScalar(intensity);
    const geo = this._getArcGeo(inner, arc, flip ? -arc : arc);
    // 用材质颜色乘顶点颜色（顶点颜色为亮度灰阶）
    const material = makeArcMaterial();
    material.color.copy(_tmpColor);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(position.x, position.y + y, position.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw + offset;
    mesh.rotation.x = tilt;
    mesh.renderOrder = 8;
    mesh.frustumCulled = false;
    mesh.scale.setScalar(from);
    this.scene.add(mesh);
    this.arcs.push({ mesh, age: 0, life, from, to, spin, material, tilt });
    return mesh;
  }

  /**
   * 地面扩散光环
   */
  addRing({
    position,
    color = 0x9fe8ff,
    from = 0.5,
    to = 6,
    life = 0.6,
    thickness = 0.1,
    y = 0.07,
    delay = 0,
    intensity = 1.8,
    opacity = 1,
  }) {
    const material = new THREE.MeshBasicMaterial({
      color: _tmpColor.set(color).multiplyScalar(intensity).clone(),
      map: null,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this._ringGeo, material);
    mesh.position.set(position.x, position.y + y, position.z);
    mesh.scale.setScalar(from);
    mesh.renderOrder = 6;
    this.scene.add(mesh);
    this.rings.push({ mesh, material, age: -delay, life, from, to, thickness, opacity });
  }

  /**
   * 火花 / 碎屑粒子
   */
  spawnSparks({ position, color = 0xbfefff, count = 12, speed = 6, life = 0.42, gravity = 13, size = 0.12, dir = null, spread = 1, y = 1.15 }) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    const pos = position.clone();
    pos.y += y;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.15, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.35, 1));
      if (dir) v.addScaledVector(dir, speed * 0.65 * spread);
      velocities.push(v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: _tmpColor.set(color).multiplyScalar(1.7).clone(),
      size,
      map: null,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    points.renderOrder = 7;
    this.scene.add(points);
    this.bursts.push({ points, geo, material, velocities, age: 0, life, gravity });
  }

  /**
   * 处决花瓣：带旋流的彩色粒子（血瓣、金火星、青色残星）
   */
  spawnPetals({ position, colors = [0xff6a42, 0xffc27a, 0xa9eaff], count = 30, speed = 8, life = 0.9, size = 0.16, y = 1.2 }) {
    const positions = new Float32Array(count * 3);
    const colorArr = new Float32Array(count * 3);
    const velocities = [];
    const swirls = [];
    const pos = position.clone();
    pos.y += y;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.32;
      positions[i * 3] = pos.x + Math.cos(a) * r;
      positions[i * 3 + 1] = pos.y + rand(-0.35, 0.55);
      positions[i * 3 + 2] = pos.z + Math.sin(a) * r;
      _tmpColor.set(colors[i % colors.length]).multiplyScalar(rand(1.15, 2.1));
      colorArr[i * 3] = _tmpColor.r;
      colorArr[i * 3 + 1] = _tmpColor.g;
      colorArr[i * 3 + 2] = _tmpColor.b;
      const sp = speed * rand(0.3, 1);
      velocities.push(new THREE.Vector3(Math.cos(a) * sp, rand(0.5, 4.4), Math.sin(a) * sp));
      swirls.push(rand(0.55, 1.15) * (Math.random() < 0.5 ? -1 : 1));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
    const material = new THREE.PointsMaterial({
      size,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    points.renderOrder = 8;
    this.scene.add(points);
    this.bursts.push({ points, geo, material, velocities, age: 0, life, gravity: 5.2, drag: 1.25, swirls });
  }

  /**
   * 瞬步 / 冲刺残影
   */
  spawnGhost(root, { color = 0x7fe8ff, life = 0.28, opacity = 0.3, delay = 0 } = {}) {
    // 蒙皮模型需要克隆骨架才能真正定格当前姿态
    const clone = cloneSkinned(root);
    const material = new THREE.MeshBasicMaterial({
      color: _tmpColor.set(color).multiplyScalar(1.15).clone(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    clone.traverse((child) => {
      if (child.isMesh) {
        child.material = material;
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    this.scene.add(clone);
    this.ghosts.push({ clone, material, age: -delay, life, opacity });
  }

  /**
   * 短促的受击闪光
   */
  addFlash({ position, color = 0xffe0b0, size = 1.5, life = 0.14, y = 1.2, intensity = 1.6 }) {
    const material = new THREE.MeshBasicMaterial({
      color: _tmpColor.set(color).multiplyScalar(intensity).clone(),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(position.x, position.y + y, position.z);
    mesh.scale.setScalar(size * 0.45);
    mesh.renderOrder = 9;
    this.scene.add(mesh);
    this.flashes.push({ mesh, material, geo, age: 0, life, size });
  }

  update(dt, camera) {
    // 弧光
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.life);
      a.mesh.scale.setScalar(a.from + (a.to - a.from) * (1 - Math.pow(1 - t, 2)));
      a.mesh.rotation.z += a.spin * dt;
      a.material.opacity = Math.min(1, t * 7) * Math.pow(1 - t, 1.35);
      if (t >= 1) {
        this.scene.remove(a.mesh);
        a.material.dispose();
        this.arcs.splice(i, 1);
      }
    }

    // 光环
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age < 0) continue;
      const t = Math.min(1, r.age / r.life);
      const s = r.from + (r.to - r.from) * (1 - Math.pow(1 - t, 2.4));
      r.mesh.scale.set(s, 1, s);
      r.material.opacity = r.opacity * Math.min(1, t * 10) * Math.pow(1 - t, 1.2);
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.material.dispose();
        this.rings.splice(i, 1);
      }
    }

    // 粒子
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const t = Math.min(1, b.age / b.life);
      const attr = b.geo.attributes.position;
      const dragK = Math.exp(-(b.drag != null ? b.drag : 2.2) * dt);
      for (let p = 0; p < b.velocities.length; p++) {
        const v = b.velocities[p];
        if (b.swirls) {
          // 绕竖轴旋转，形成飞花回旋的轨迹
          const sw = b.swirls[p] * 1.9 * dt;
          const vx = v.x;
          const vz = v.z;
          v.x += -vz * sw;
          v.z += vx * sw;
        }
        v.y -= b.gravity * dt;
        v.multiplyScalar(dragK);
        attr.array[p * 3] += v.x * dt;
        attr.array[p * 3 + 1] += v.y * dt;
        attr.array[p * 3 + 2] += v.z * dt;
      }
      attr.needsUpdate = true;
      b.material.opacity = Math.pow(1 - t, 1.3);
      if (t >= 1) {
        this.scene.remove(b.points);
        b.geo.dispose();
        b.material.dispose();
        this.bursts.splice(i, 1);
      }
    }

    // 残影
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.age += dt;
      if (g.age < 0) continue;
      const t = Math.min(1, g.age / g.life);
      g.material.opacity = g.opacity * (1 - t) * (1 - t);
      if (t >= 1) {
        this.scene.remove(g.clone);
        g.material.dispose();
        this.ghosts.splice(i, 1);
      }
    }

    // 闪光
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.age += dt;
      const t = Math.min(1, f.age / f.life);
      f.mesh.scale.setScalar(f.size * (0.45 + 0.85 * (1 - Math.pow(1 - t, 2))));
      if (camera) f.mesh.quaternion.copy(camera.quaternion);
      f.material.opacity = 0.9 * (1 - t) * (1 - t);
      if (t >= 1) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.material.dispose();
        this.flashes.splice(i, 1);
      }
    }
  }

  clear() {
    for (const a of this.arcs) {
      this.scene.remove(a.mesh);
      a.material.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.material.dispose();
    }
    for (const b of this.bursts) {
      this.scene.remove(b.points);
      b.geo.dispose();
      b.material.dispose();
    }
    for (const g of this.ghosts) {
      this.scene.remove(g.clone);
      g.material.dispose();
    }
    for (const f of this.flashes) {
      this.scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      f.material.dispose();
    }
    this.arcs.length = 0;
    this.rings.length = 0;
    this.bursts.length = 0;
    this.ghosts.length = 0;
    this.flashes.length = 0;
  }
}
