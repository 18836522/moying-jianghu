import * as THREE from 'three';
import { createEnemyRig, animateRig } from './character.js';

/* =========================================================
   敌人属性
   ========================================================= */

export const ENEMY_SPECS = {
  grunt: {
    name: '山贼',
    hp: 64,
    speed: 3.35,
    damage: 11,
    range: 2.25,
    arc: 1.8,
    windup: 0.64,
    recover: 0.68,
    cd: [1.15, 2.0],
    radius: 0.58,
    scale: 1.0,
    score: 100,
    knockResist: 1.0,
  },
  blade: {
    name: '悍匪',
    hp: 94,
    speed: 3.95,
    damage: 15,
    range: 2.45,
    arc: 1.95,
    windup: 0.52,
    recover: 0.6,
    cd: [0.95, 1.7],
    radius: 0.6,
    scale: 1.05,
    score: 180,
    knockResist: 0.85,
  },
  boss: {
    name: '血衣楼主 · 沈无归',
    hp: 640,
    speed: 3.1,
    damage: 20,
    range: 3.15,
    arc: 2.05,
    windup: 0.72,
    recover: 0.8,
    cd: [0.8, 1.4],
    radius: 0.86,
    scale: 1.36,
    score: 2000,
    knockResist: 0.18,
  },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function turnToward(current, target, maxStep) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

function smooth(q) {
  const t = clamp(q, 0, 1);
  return t * t * (3 - 2 * t);
}

/* =========================================================
   Enemy
   ========================================================= */

export class Enemy {
  constructor(scene, kind, spawnPos, opts = {}) {
    this.scene = scene;
    this.kind = kind;
    this.spec = ENEMY_SPECS[kind] || ENEMY_SPECS.grunt;
    this.isBoss = kind === 'boss';
    this.name = this.spec.name;
    this.maxHp = Math.round(this.spec.hp * (opts.hpMul || 1));
    this.hp = this.maxHp;
    this.radius = this.spec.radius;
    this.scale = this.spec.scale;

    this.rig = createEnemyRig(kind);
    this.root = this.rig.root;
    this.root.position.set(spawnPos.x, 0.02, spawnPos.z);
    this.root.scale.setScalar(0.01);
    this.scene.add(this.root);

    this.yaw = opts.yaw != null ? opts.yaw : Math.PI;
    this.root.rotation.y = this.yaw;

    this.vel = new THREE.Vector3();
    this.state = 'spawn';
    this.stateTime = 0;
    this.spawnDuration = 0.95;
    this.age = 0;
    this.time = Math.random() * 10;
    this.walkPhase = Math.random() * 6.28;
    this._broken = false;
    this._glowing = false;

    this.cooldown = 0.35 + Math.random() * 0.7;
    this.dashCd = this.isBoss ? 1.4 : 0;
    this.shockCd = this.isBoss ? 2.6 : 0;
    this.attackType = null;
    this.attackKind = 'enemySlash';
    this.windupDur = 0.6;
    this.recoverDur = 0.6;
    this.strikePoseStart = 0.58;
    this.strikeDur = 0.18;
    this.heldToken = false;

    this.enraged = false;
    this.hitFlash = 0;
    this.flinch = 0;
    this.hitSide = 0;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 1.2 + Math.random() * 2.2;

    this.dashDir = new THREE.Vector3();
    this.dashDist = 0;
    this.dashMoved = 0;
    this.dashHit = false;
    this.dashTrailTimer = 0;
    this.shockRadius = 5.6;

    this.deadTimer = 0;
    this.removed = false;
    this.lastPos = this.root.position.clone();

    // 预警圈
    this.tg = new THREE.Group();
    this.tg.position.set(spawnPos.x, 0.075, spawnPos.z);
    this.tg.visible = false;
    this.scene.add(this.tg);
    this.tgMats = [];
    this.tgType = '';

    // 血条
    this.healthSprite = null;
    if (!this.isBoss) {
      this._buildHealthBar();
    }

    // 出生光环由 Game 触发 onEvent('enemySpawn')
  }

  /* ---------- 血条 ---------- */

  /** 是否露出破绽、可以被处决 */
  get executable() {
    if (this.removed || this.hp <= 0) return false;
    if (this.state === 'dead' || this.state === 'spawn' || this.state === 'execute') return false;
    return this.hp <= this.maxHp * (this.isBoss ? 0.2 : 0.32);
  }

  _buildHealthBar() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 56;
    this.barCanvas = canvas;
    this.barTex = new THREE.CanvasTexture(canvas);
    this.barTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: this.barTex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    this.healthSprite = new THREE.Sprite(mat);
    this.healthSprite.scale.set(2.05, 0.45, 1);
    this.healthSprite.renderOrder = 30;
    this.healthSprite.visible = false;
    this.scene.add(this.healthSprite);
    this._drawBar();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!this.removed) this._drawBar();
      });
    }
  }

  _drawBar() {
    if (!this.barCanvas) return;
    const c = this.barCanvas;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);

    // 名字
    ctx.font = '600 22px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4, 6, 10, 0.9)';
    ctx.strokeText(this.name, 8, 15);
    ctx.fillStyle = this.kind === 'blade' ? '#f0cfb2' : '#e9dfcc';
    ctx.fillText(this.name, 8, 15);

    // 血条底
    const bx = 8;
    const by = 30;
    const bw = 240;
    const bh = 17;
    ctx.fillStyle = 'rgba(5, 8, 13, 0.86)';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.strokeStyle = 'rgba(214, 180, 118, 0.82)';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 2, by - 2, bw + 4, bh + 4);

    const pct = clamp(this.hp / this.maxHp, 0, 1);
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    if (this.kind === 'blade') {
      g.addColorStop(0, '#8e2b45');
      g.addColorStop(1, '#f07083');
    } else {
      g.addColorStop(0, '#9b2419');
      g.addColorStop(1, '#ff8058');
    }
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw * pct, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx, by, bw * pct, 5);

    // 刻度
    ctx.fillStyle = 'rgba(5, 8, 13, 0.45)';
    for (let i = 1; i < 4; i++) ctx.fillRect(bx + (bw * i) / 4 - 1, by, 2, bh);

    this.barTex.needsUpdate = true;
    if (this.healthSprite) this.healthSprite.visible = this.hp < this.maxHp && this.hp > 0 && this.state !== 'dead';
  }

  /* ---------- 预警图形 ---------- */

  _clearTelegraph() {
    for (let i = this.tg.children.length - 1; i >= 0; i--) {
      const child = this.tg.children[i];
      this.tg.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.tgMats = [];
    this.tgType = '';
    this.tg.visible = false;
  }

  _addTgMesh(geo, opacity, color, flatten = true) {
    if (flatten) geo.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.renderOrder = 5;
    this.tg.add(mesh);
    this.tgMats.push({ mat: material, base: opacity });
  }

  _setupTelegraph(type) {
    this._clearTelegraph();
    this.tgType = type;

    if (type === 'slash') {
      const range = this.spec.range + 0.35;
      const arc = this.spec.arc + 0.3;
      const start = -Math.PI / 2 - arc / 2;
      this._addTgMesh(new THREE.CircleGeometry(range * 0.62, 32, start, arc), 0.065, new THREE.Color(1.25, 0.22, 0.1));
      this._addTgMesh(new THREE.RingGeometry(range * 0.62, range * 0.94, 44, 1, start, arc), 0.3, new THREE.Color(1.8, 0.32, 0.14));
      this._addTgMesh(new THREE.RingGeometry(range * 0.94, range, 44, 1, start, arc), 0.95, new THREE.Color(2.6, 0.62, 0.28));
    } else if (type === 'dash') {
      const len = this.dashDist;
      const w = 2.0;
      const body = new THREE.BoxGeometry(w, 0.02, len);
      body.translate(0, 0, 0.9 + len / 2);
      this._addTgMesh(body, 0.2, new THREE.Color(1.5, 0.25, 0.12), false);
      for (const side of [-1, 1]) {
        const edge = new THREE.BoxGeometry(0.1, 0.035, len);
        edge.translate(side * w * 0.5, 0.01, 0.9 + len / 2);
        this._addTgMesh(edge, 0.95, new THREE.Color(2.6, 0.6, 0.28), false);
      }
      for (let i = 0; i < Math.floor(len / 2.2); i++) {
        const chev = new THREE.BoxGeometry(w * 0.5, 0.035, 0.12);
        chev.translate(0, 0.015, 2.2 + i * 2.2);
        this._addTgMesh(chev, 0.55, new THREE.Color(2.2, 0.5, 0.25), false);
      }
    } else if (type === 'shock') {
      const r = this.shockRadius;
      this._addTgMesh(new THREE.CircleGeometry(r, 64), 0.055, new THREE.Color(1.3, 0.2, 0.1));
      this._addTgMesh(new THREE.RingGeometry(r * 0.6 - 0.07, r * 0.6, 64), 0.34, new THREE.Color(1.8, 0.3, 0.14));
      this._addTgMesh(new THREE.RingGeometry(r * 0.955, r, 72), 0.95, new THREE.Color(2.6, 0.62, 0.3));
    }
    this.tg.visible = true;
  }

  _setTelegraphFactor(f) {
    const factor = clamp(f, 0, 1.2);
    for (const m of this.tgMats) m.mat.opacity = m.base * factor;
  }

  /* ---------- 战斗接口 ---------- */

  /**
   * 被玩家击中。返回是否造成伤害。
   */
  hit(amount, dir, ctx, opts = {}) {
    if (this.state === 'spawn' || this.state === 'dead' || this.removed) return false;

    this.hp -= amount;
    this.hitFlash = 0.16;
    this.flinch = Math.max(this.flinch, opts.interrupt ? 0.55 : 1);
    if (dir) {
      // 受击方向换算到敌人本地，用于受击回弹
      this.hitSide = dir.x * Math.cos(this.yaw) - dir.z * Math.sin(this.yaw);
    }
    this._drawBar();

    if (this.hp <= 0) {
      this.hp = 0;
      this._die(ctx);
      return true;
    }

    if (!this._broken && this.executable) {
      this._broken = true;
      ctx.onEnemyBroken(this);
    }

    const kb = (opts.knock != null ? opts.knock : 3) * this.spec.knockResist;
    if (dir) {
      this.vel.x += dir.x * kb;
      this.vel.z += dir.z * kb;
    }

    if (this.isBoss && !this.enraged && this.hp <= this.maxHp * 0.5) {
      this._enrage(ctx);
    }

    if (opts.interrupt && !this.isBoss) {
      if (this.state === 'windup' || this.state === 'strike' || this.state === 'recover' || this.state === 'dash' || this.state === 'chase') {
        this._releaseToken(ctx);
        this._clearTelegraph();
        this.state = 'stagger';
        this.stateTime = 0;
        this.attackType = null;
        this.cooldown = Math.max(this.cooldown, 0.55);
      }
    }
    return true;
  }

  _enrage(ctx) {
    this.enraged = true;
    this.shockCd = Math.min(this.shockCd, 0.45);
    this.cooldown = Math.min(this.cooldown, 0.25);
    // 赤目与血刃
    this.rig.mats.glow.color.setRGB(2.4, 0.42, 0.2);
    this.rig.mats.blade.emissive.setHex(0xff2a12);
    this.rig.mats.blade.emissiveIntensity = 1.35;
    ctx.onEvent('bossEnrage', { enemy: this });
  }

  _releaseToken(ctx) {
    if (this.heldToken) {
      ctx.releaseToken(this);
      this.heldToken = false;
    }
  }

  _die(ctx) {
    this._releaseToken(ctx);
    this._clearTelegraph();
    this.state = 'dead';
    this.deadTimer = 0;
    this.attackType = null;
    if (this.healthSprite) this.healthSprite.visible = false;
    ctx.onEnemyDeath(this);
  }

  /** 被主角锁定处决：停止行动，等待最后一击 */
  beginExecute(ctx) {
    this._releaseToken(ctx);
    this._clearTelegraph();
    this.state = 'execute';
    this.stateTime = 0;
    this.attackType = null;
    this.vel.set(0, 0, 0);
    if (this.healthSprite) this.healthSprite.visible = false;
  }

  /* ---------- AI 状态切换 ---------- */

  _startWindup(type, dist, ctx) {
    this.attackType = type;
    this.state = 'windup';
    this.stateTime = 0;
    this.heldToken = true;

    const enr = this.enraged ? 0.82 : 1;
    if (type === 'dash') {
      this.attackKind = 'bossDash';
      this.windupDur = 0.86 * (this.enraged ? 0.8 : 1);
      this.strikePoseStart = 0.36;
      this.dashDist = Math.min(dist + 2.1, 10.6);
    } else if (type === 'shock') {
      this.attackKind = 'bossShock';
      this.windupDur = 1.02 * (this.enraged ? 0.82 : 1);
      this.strikePoseStart = 0.62;
      this.shockRadius = this.enraged ? 6.5 : 5.6;
    } else if (this.isBoss) {
      this.attackKind = 'bossSlash';
      this.windupDur = this.spec.windup * enr;
      this.strikePoseStart = 0.6;
    } else {
      this.attackKind = 'enemySlash';
      this.windupDur = this.spec.windup * enr;
      this.strikePoseStart = 0.58;
    }

    this._setupTelegraph(type);
    this.tg.position.set(this.root.position.x, 0.075, this.root.position.z);
    this.tg.rotation.y = this.yaw;
    this._setTelegraphFactor(0.15);
    ctx.onEvent('enemyWindup', { enemy: this, type, big: this.isBoss });
  }

  _startStrike(ctx) {
    this._clearTelegraph();
    this.state = 'strike';
    this.stateTime = 0;
    this.strikeDur = this.isBoss ? 0.24 : 0.18;

    if (this.attackType === 'slash') {
      const range = this.spec.range + 0.42;
      const arc = this.spec.arc + 0.34;
      ctx.effects.addArc({
        position: this.root.position,
        yaw: this.yaw,
        radius: range * 0.98,
        arc,
        inner: 0.5,
        color: this.isBoss ? 0xff5a36 : 0xff7d58,
        y: this.isBoss ? 1.3 : 1.05,
        tilt: 0.08,
        intensity: 1.9,
        life: 0.26,
        from: 0.72,
        to: 1.12,
      });
      ctx.resolveEnemyMelee(this, range, arc, this.spec.damage * (this.enraged ? 1.12 : 1));
      ctx.onEvent('enemySwing', { enemy: this, big: this.isBoss });
      this._releaseToken(ctx);
      this._startRecover(ctx);
      this.state = 'strike';
      this.stateTime = 0;
    } else if (this.attackType === 'shock') {
      const radius = this.shockRadius;
      ctx.effects.addRing({
        position: this.root.position,
        color: this.enraged ? 0xff4428 : 0xff6a3a,
        from: 0.9,
        to: radius,
        life: 0.62,
        thickness: 0.16,
        intensity: 2.2,
      });
      ctx.effects.addRing({
        position: this.root.position,
        color: 0xffb070,
        from: 0.4,
        to: radius * 0.82,
        life: 0.5,
        delay: 0.05,
        intensity: 1.5,
      });
      ctx.effects.spawnSparks({ position: this.root.position, color: 0xff8a4a, count: 26, speed: 10, life: 0.6, gravity: 10, size: 0.16, y: 0.4 });
      ctx.resolveEnemyShock(this, radius, this.enraged ? 26 : 22);
      ctx.onEvent('bossShock', { enemy: this });
      this.shockCd = this.enraged ? 7.2 : 8.5;
      this._releaseToken(ctx);
      this._startRecover(ctx);
      this.state = 'strike';
      this.stateTime = 0;
    }
  }

  _startDash(ctx) {
    this._clearTelegraph();
    this.state = 'dash';
    this.stateTime = 0;
    this.dashMoved = 0;
    this.dashHit = false;
    this.dashTrailTimer = 0;
    this.dashSpeed = 23.5 * (this.enraged ? 1.1 : 1);
    this.dashDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.dashCd = this.enraged ? 4.0 : 5.2;
    ctx.onEvent('bossDash', { enemy: this });
  }

  _endDash(ctx) {
    this._releaseToken(ctx);
    this.state = 'strike';
    this.stateTime = 0;
    this.strikeDur = 0.22;
    this.strikePoseStart = 0.62;
  }

  _startRecover(ctx) {
    this.state = 'recover';
    this.stateTime = 0;
    const enr = this.enraged ? 0.78 : 1;
    this.recoverDur = this.isBoss ? 0.82 * enr : 0.56;
    const [a, b] = this.spec.cd;
    this.cooldown = (a + Math.random() * (b - a)) * (this.enraged ? 0.66 : 1);
  }

  _tryStartAttack(dist, ctx) {
    if (this.cooldown > 0) return false;
    let type = null;
    if (this.isBoss) {
      if (this.enraged && this.shockCd <= 0 && dist < 6.6) type = 'shock';
      else if (this.dashCd <= 0 && dist > 4.0 && dist < 11.6) type = 'dash';
      else if (dist <= this.spec.range + 0.55) type = 'slash';
    } else if (dist <= this.spec.range + 0.5) {
      type = 'slash';
    }
    if (!type) return false;
    if (!ctx.acquireToken(this)) return false;
    this._startWindup(type, dist, ctx);
    return true;
  }

  /* ---------- 每帧更新 ---------- */

  update(dt, ctx) {
    if (this.removed) return;
    const player = ctx.player;
    this.age += dt;
    this.time += dt;
    this.stateTime += dt;
    this.lastPos.copy(this.root.position);

    // 计时器
    if (this.state !== 'dead') {
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.isBoss) {
        this.dashCd = Math.max(0, this.dashCd - dt);
        this.shockCd = Math.max(0, this.shockCd - dt);
      }
    }

    // 受击回弹衰减
    if (this.flinch > 0) this.flinch = Math.max(0, this.flinch - dt * 5.6);

    // 受击闪白
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt);
      const f = this.hitFlash / 0.16;
      for (const m of this.rig.flashMats) {
        m.emissive.setRGB(1, 0.82, 0.66);
        m.emissiveIntensity = f * 1.25;
      }
    }

    // 破绽提示：寻常敌人残血时周身泛起金色微光
    if (this.hitFlash <= 0 && !this.isBoss) {
      if (this.executable) {
        const pulse = 0.42 + 0.26 * Math.sin(this.age * 7.5);
        for (const m of this.rig.flashMats) {
          m.emissive.setRGB(1, 0.74, 0.34);
          m.emissiveIntensity = pulse;
        }
        this._glowing = true;
      } else if (this._glowing) {
        for (const m of this.rig.flashMats) m.emissiveIntensity = 0;
        this._glowing = false;
      }
    }

    let animMode = 'idle';
    let animProgress = 0;
    let animKind = this.attackKind;
    let moveSpeed = 0;

    const dx = player.pos.x - this.root.position.x;
    const dz = player.pos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const targetYaw = Math.atan2(dx, dz);

    switch (this.state) {
      case 'spawn': {
        const t = clamp(this.stateTime / this.spawnDuration, 0, 1);
        const back = 1 + 1.35 * Math.pow(t - 1, 3) + 0.35 * Math.pow(t - 1, 2);
        this.root.scale.setScalar(Math.max(0.01, this.scale * back));
        this.yaw = turnToward(this.yaw, targetYaw, dt * 3.5);
        this.root.rotation.y = this.yaw;
        if (t >= 1) {
          this.state = 'chase';
          this.stateTime = 0;
          this.root.scale.setScalar(this.scale);
        }
        animMode = 'idle';
        break;
      }

      case 'chase': {
        this.yaw = turnToward(this.yaw, targetYaw, dt * (this.isBoss ? 4.8 : 6.4));
        this.root.rotation.y = this.yaw;
        if (this._tryStartAttack(dist, ctx)) {
          animMode = 'attack';
          animProgress = 0;
          animKind = this.attackKind;
          break;
        }
        const desired = this.isBoss ? 2.55 : Math.max(1.35, this.spec.range * 0.7 + 0.25);
        const speed = this.spec.speed * (this.enraged ? 1.16 : 1);
        if (dist > desired + 0.3) {
          const step = speed * dt;
          this.root.position.x += (dx / dist) * step;
          this.root.position.z += (dz / dist) * step;
          moveSpeed = speed;
        } else if (dist < desired - 0.75) {
          const step = speed * 0.55 * dt;
          this.root.position.x -= (dx / dist) * step;
          this.root.position.z -= (dz / dist) * step;
          moveSpeed = speed * 0.55;
        } else {
          this.strafeTimer -= dt;
          if (this.strafeTimer <= 0) {
            this.strafeDir *= -1;
            this.strafeTimer = 1.1 + Math.random() * 2.1;
          }
          const strafeSpeed = speed * 0.42;
          const step = strafeSpeed * dt;
          this.root.position.x += (dz / dist) * this.strafeDir * step;
          this.root.position.z += (-dx / dist) * this.strafeDir * step;
          moveSpeed = strafeSpeed;
        }
        break;
      }

      case 'windup': {
        // 前摇末尾之前持续面向玩家
        const p = clamp(this.stateTime / this.windupDur, 0, 1);
        if (p < 0.86) {
          this.yaw = turnToward(this.yaw, targetYaw, dt * (this.isBoss ? 3.6 : 4.8));
          this.root.rotation.y = this.yaw;
        }
        this.tg.position.set(this.root.position.x, 0.075, this.root.position.z);
        this.tg.rotation.y = this.yaw;
        const pulse = 0.82 + 0.18 * Math.sin(this.age * 22);
        this._setTelegraphFactor((0.12 + 0.88 * Math.pow(p, 1.7)) * pulse);
        animMode = 'attack';
        animProgress = smooth(p) * this.strikePoseStart;
        animKind = this.attackKind;

        if (this.stateTime >= this.windupDur) {
          if (this.attackType === 'dash') {
            this._startDash(ctx);
            animMode = 'attack';
            animProgress = this.strikePoseStart;
          } else {
            this._startStrike(ctx);
            animMode = 'attack';
            animProgress = this.strikePoseStart;
          }
        }
        break;
      }

      case 'dash': {
        const step = this.dashSpeed * dt;
        this.root.position.x += this.dashDir.x * step;
        this.root.position.z += this.dashDir.z * step;
        this.dashMoved += step;

        // 冲刺残影
        this.dashTrailTimer -= dt;
        if (this.dashTrailTimer <= 0) {
          ctx.effects.spawnGhost(this.root, { color: 0xff5432, life: 0.24, opacity: 0.24 });
          this.dashTrailTimer = 0.055;
        }

        // 冲撞判定
        if (!this.dashHit) {
          const ddx = player.pos.x - this.root.position.x;
          const ddz = player.pos.z - this.root.position.z;
          if (Math.hypot(ddx, ddz) < this.radius + 0.78) {
            this.dashHit = true;
            ctx.resolveEnemyDash(this, this.spec.damage * 1.15 * (this.enraged ? 1.1 : 1));
          }
        }

        animMode = 'attack';
        animKind = 'bossDash';
        animProgress = this.strikePoseStart + Math.min(1, this.stateTime / 0.17) * 0.26;

        // 撞出台边或到达距离
        const r = Math.hypot(this.root.position.x, this.root.position.z);
        const atEdge = r > 15.2;
        if (this.dashMoved >= this.dashDist || this.stateTime > 0.6 || atEdge) {
          this._endDash(ctx);
          animMode = 'attack';
          animKind = 'bossDash';
          animProgress = 0.62;
        }
        break;
      }

      case 'strike': {
        animMode = 'attack';
        animKind = this.attackKind;
        animProgress = this.strikePoseStart + (1 - this.strikePoseStart) * smooth(this.stateTime / this.strikeDur);
        if (this.stateTime >= this.strikeDur) {
          this.attackType = null;
          this._startRecover(ctx);
          animMode = 'idle';
        }
        break;
      }

      case 'recover': {
        if (dist < 8) {
          this.yaw = turnToward(this.yaw, targetYaw, dt * 2.2);
          this.root.rotation.y = this.yaw;
        }
        if (this.stateTime >= this.recoverDur) {
          this.state = 'chase';
          this.stateTime = 0;
        }
        animMode = this.cooldown < 0 ? 'idle' : 'idle';
        break;
      }

      case 'stagger': {
        animMode = 'stagger';
        animProgress = clamp(this.stateTime / 0.36, 0, 1);
        if (this.stateTime >= 0.36) {
          this.state = 'chase';
          this.stateTime = 0;
        }
        break;
      }

      case 'execute': {
        // 被处决：僵立待毙
        animMode = 'stagger';
        animProgress = 0.55 + 0.32 * Math.sin(this.age * 4.2);
        this.root.rotation.x = 0;
        this.root.position.y = 0.02;
        this.vel.set(0, 0, 0);
        break;
      }

      case 'dead': {
        this.deadTimer += dt;
        const fallT = clamp(this.deadTimer / 0.55, 0, 1);
        const ease = 1 - Math.pow(1 - fallT, 3);
        this.root.rotation.x = (-Math.PI / 2) * ease;
        this.root.position.y = 0.02 + ease * 0.34;
        if (this.deadTimer > 1.35) {
          const sink = (this.deadTimer - 1.35) / 0.65;
          this.root.position.y = 0.36 - sink * 1.05;
          this.root.scale.setScalar(this.scale * (1 - sink * 0.25));
        }
        if (this.deadTimer > 2.0) {
          this.removed = true;
        }
        break;
      }
    }

    // 击退速度
    if (this.state !== 'dead' && (Math.abs(this.vel.x) > 0.01 || Math.abs(this.vel.z) > 0.01)) {
      this.root.position.x += this.vel.x * dt;
      this.root.position.z += this.vel.z * dt;
      const damp = Math.exp(-7.5 * dt);
      this.vel.x *= damp;
      this.vel.z *= damp;
    } else {
      this.vel.set(0, 0, 0);
    }

    if (this.state !== 'dead') {
      this.root.position.y = 0.02;
      // 限制在演武场内
      const rr = Math.hypot(this.root.position.x, this.root.position.z);
      const maxR = 15.15 - (this.scale - 1) * 0.6;
      if (rr > maxR) {
        this.root.position.x *= maxR / rr;
        this.root.position.z *= maxR / rr;
      }
    }

    // 动画
    const flinch = animMode === 'stagger' ? 0 : this.flinch;
    if (this.state === 'spawn') {
      animateRig(this.rig, { mode: 'idle', time: this.time, phase: this.walkPhase, dt, flinch });
    } else if (this.state === 'dead') {
      // 倒地后不再更改姿态
    } else if (animMode === 'attack') {
      animateRig(this.rig, { mode: 'attack', attackKind: animKind, progress: clamp(animProgress, 0, 1), time: this.time, dt, flinch, flinchSide: this.hitSide });
    } else if (animMode === 'stagger') {
      animateRig(this.rig, { mode: 'stagger', progress: animProgress, dirSide: this.hitSide, time: this.time, dt });
    } else {
      const moved = this.root.position.distanceTo(this.lastPos);
      const speed = dt > 0 ? moved / dt : 0;
      if (this.state === 'chase' && speed > 0.5) {
        this.walkPhase += dt * (5.2 + speed * 1.1) / Math.sqrt(this.scale);
        animateRig(this.rig, { mode: 'run', phase: this.walkPhase, time: this.time, moveSpeed: speed, dt, flinch, flinchSide: this.hitSide });
      } else {
        animateRig(this.rig, { mode: 'idle', time: this.time, phase: this.walkPhase, dt, flinch, flinchSide: this.hitSide });
      }
    }

    // 血条位置
    if (this.healthSprite) {
      this.healthSprite.position.set(this.root.position.x, 2.75 * this.scale + 0.28, this.root.position.z);
    }
  }

  dispose() {
    this.removed = true;
    this.scene.remove(this.root);
    this.scene.remove(this.tg);
    this._clearTelegraph();
    if (this.healthSprite) {
      this.scene.remove(this.healthSprite);
      this.healthSprite.material.dispose();
      if (this.barTex) this.barTex.dispose();
    }
    this.root.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry) obj.geometry.dispose();
      }
    });
  }
}
