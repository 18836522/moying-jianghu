import * as THREE from 'three';
import { createHero, animateRig, applyFlashTint } from './character.js';
import { Enemy } from './enemies.js';
import { createWaveGeometry } from './effects.js';

/* =========================================================
   招式与战局配置
   ========================================================= */

const HERO_ATTACKS = [
  {
    kind: 'light1',
    dur: 0.46,
    hitStart: 0.11,
    hitEnd: 0.25,
    damage: 16,
    range: 3.05,
    arc: 2.05,
    lunge: 2.6,
    knock: 2.6,
    arcOffset: 0.24,
    arcTilt: -0.2,
    arcRadius: 3.0,
    arcAngle: 2.3,
    color: 0xa9eaff,
    heavy: false,
    interrupt: false,
  },
  {
    kind: 'light2',
    dur: 0.44,
    hitStart: 0.1,
    hitEnd: 0.24,
    damage: 18,
    range: 3.05,
    arc: 2.12,
    lunge: 2.6,
    knock: 2.6,
    arcOffset: -0.24,
    arcTilt: 0.18,
    arcRadius: 3.0,
    arcAngle: 2.34,
    color: 0xa9eaff,
    heavy: false,
    interrupt: false,
  },
  {
    kind: 'light3',
    dur: 0.66,
    hitStart: 0.2,
    hitEnd: 0.38,
    damage: 34,
    range: 3.65,
    arc: 1.78,
    lunge: 3.3,
    knock: 6.8,
    arcOffset: 0,
    arcTilt: 0.03,
    arcRadius: 3.6,
    arcAngle: 1.94,
    color: 0xffe3a8,
    heavy: true,
    interrupt: true,
  },
];

const HEAVY_COST = 25;
const HEAVY_DAMAGE = 38;
const ARENA_LIMIT = 15.05;
const EXEC_RANGE = 5.0;
const EXEC_BOSS_RANGE = 6.4;
const EXEC_DUR = 1.12;
const EXEC_SLASH_TIMES = [0.12, 0.27, 0.42, 0.57];
const EXEC_FINISH_TIME = 0.74;

const WAVES = [
  {
    label: '第一重',
    name: '山贼来袭',
    kicker: '月黑风高',
    title: '山贼来袭',
    sub: '剪径小贼，也敢拦路',
    units: [
      { kind: 'grunt', x: -7, z: -8 },
      { kind: 'grunt', x: 7, z: -8.5 },
      { kind: 'grunt', x: 0.5, z: -11.5 },
    ],
  },
  {
    label: '第二重',
    name: '悍匪拦路',
    kicker: '刀光如林',
    title: '悍匪拦路',
    sub: '刀口舔血，各为其主',
    units: [
      { kind: 'blade', x: -8, z: -6.5 },
      { kind: 'grunt', x: 8, z: -7.5 },
      { kind: 'blade', x: 2.5, z: -11.5 },
      { kind: 'grunt', x: -4.5, z: -11 },
      { kind: 'grunt', x: 11, z: -1.5 },
    ],
  },
  {
    label: '终重',
    name: '血衣楼主',
    kicker: '血衣夜行',
    title: '血衣楼主',
    sub: '沈无归 · 一剑断恩仇',
    boss: true,
    units: [
      { kind: 'grunt', x: -9, z: -6 },
      { kind: 'grunt', x: 9, z: -6 },
      { kind: 'boss', x: 0.5, z: -8.5 },
    ],
  },
];

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function turnToward(current, target, maxStep) {
  const diff = angleDiff(target, current);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/* =========================================================
   Game
   ========================================================= */

export class Game {
  constructor({ scene, camera, effects, audio, world, input, hooks }) {
    this.scene = scene;
    this.camera = camera;
    this.effects = effects;
    this.audio = audio;
    this.world = world;
    this.input = input;
    this.hooks = hooks || {};

    this.state = 'title';
    this.enemies = [];
    this.projectiles = [];
    this.boss = null;
    this.attackTokens = 0;
    this.score = 0;
    this.kills = 0;
    this.time = 0;
    this.maxCombo = 0;
    this.waveIndex = 0;
    this.wavePhase = 'none';
    this.waveTimer = 0;
    this.waveSpawned = false;
    this.freezeTimer = 0;
    this.slowmoTimer = 0;
    this.shake = 0;
    this.pendingDefeat = false;
    this.deathTimer = 0;

    // 主角
    this.heroRig = createHero();
    this.scene.add(this.heroRig.root);
    this.player = {
      rig: this.heroRig,
      pos: new THREE.Vector3(0.85, 0.02, 2.7),
      yaw: Math.PI,
      vel: new THREE.Vector3(),
      knock: new THREE.Vector3(),
      hp: 100,
      maxHp: 100,
      qi: 100,
      maxQi: 100,
      state: 'idle',
      stateTime: 0,
      attackIndex: 0,
      attack: null,
      hitSet: null,
      slashDone: false,
      heavySpawned: false,
      chainTimer: 0,
      nextCombo: 0,
      attackBuffer: 0,
      heavyBuffer: 0,
      dodgeBuffer: 0,
      combo: 0,
      comboTimer: 0,
      dodgeDir: new THREE.Vector3(0, 0, 1),
      dodgeCd: 0,
      dodgeJust: 0,
      dodgeGhost: false,
      heavyCd: 0,
      invuln: 0,
      perfectCd: 0,
      hurtFlash: 0,
      hitTimer: 0,
      runPhase: 0,
      currentSpeed: 0,
      deadT: 0,
      time: 0,
      aimDir: new THREE.Vector3(0, 0, -1),
      execBuffer: 0,
      execTarget: null,
      execFrom: new THREE.Vector3(),
      execTo: new THREE.Vector3(),
      execStep: 0,
      execFinished: false,
    };

    // 供敌人调用的上下文
    this.ctx = {
      effects: this.effects,
      player: this.player,
      acquireToken: (e) => this.acquireToken(e),
      releaseToken: (e) => this.releaseToken(e),
      resolveEnemyMelee: (e, range, arc, dmg) => this.resolveEnemyMelee(e, range, arc, dmg),
      resolveEnemyDash: (e, dmg) => this.resolveEnemyDash(e, dmg),
      resolveEnemyShock: (e, radius, dmg) => this.resolveEnemyShock(e, radius, dmg),
      onEnemyDeath: (e) => this.onEnemyDeath(e),
      onEnemyBroken: (e) => this.onEnemyBroken(e),
      onEvent: (type, payload) => this.emit(type, payload),
    };

    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();

    // 自动索敌
    this.lockOn = false;
    this.lockTarget = null;
    this._buildLockMarker();

    this._resetForTitle();
  }

  emit(type, payload) {
    if (this.hooks.onEvent) this.hooks.onEvent(type, payload);
  }

  /* =========================================================
     初始 / 重置
     ========================================================= */

  _resetPlayer() {
    const p = this.player;
    p.pos.set(0, 0.02, 2.3);
    p.yaw = Math.PI;
    p.hitSide = 0;
    p.vel.set(0, 0, 0);
    p.knock.set(0, 0, 0);
    p.hp = 100;
    p.qi = 100;
    p.state = 'idle';
    p.stateTime = 0;
    p.attackIndex = 0;
    p.attack = null;
    p.hitSet = null;
    p.slashDone = false;
    p.heavySpawned = false;
    p.chainTimer = 0;
    p.nextCombo = 0;
    p.attackBuffer = 0;
    p.heavyBuffer = 0;
    p.dodgeBuffer = 0;
    p.combo = 0;
    p.comboTimer = 0;
    p.dodgeCd = 0;
    p.dodgeJust = 0;
    p.dodgeGhost = false;
    p.heavyCd = 0;
    p.invuln = 0;
    p.perfectCd = 0;
    p.hurtFlash = 0;
    p.hitTimer = 0;
    p.currentSpeed = 0;
    p.deadT = 0;
    p.aimDir.set(0, 0, -1);
    p.execBuffer = 0;
    p.execTarget = null;
    p.execStep = 0;
    p.execFinished = false;

    const root = p.rig.root;
    root.position.set(p.pos.x, 0.02, p.pos.z);
    root.rotation.set(0, p.yaw, 0);
    root.scale.setScalar(1);
    for (const m of p.rig.flashMats) {
      m.emissiveIntensity = 0;
    }
    applyFlashTint(p.rig, 0);
    // 清理残留闪光
  }

  _clearWorldEntities() {
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
    this._clearProjectiles();
    this.effects.clear();
    this.boss = null;
    this.attackTokens = 0;
  }

  _clearProjectiles() {
    for (const pr of this.projectiles) {
      this.scene.remove(pr.mesh);
      pr.mesh.geometry.dispose();
      pr.mesh.material.dispose();
    }
    this.projectiles.length = 0;
  }

  /* =========================================================
     自动索敌（锁定）
     ========================================================= */

  _buildLockMarker() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffc46a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const outer = new THREE.RingGeometry(0.82, 0.96, 44, 1, 0, Math.PI * 1.62);
    outer.rotateX(-Math.PI / 2);
    const inner = new THREE.RingGeometry(0.62, 0.68, 28, 1, 0, Math.PI * 1.2);
    inner.rotateX(-Math.PI / 2);
    const m1 = new THREE.Mesh(outer, mat);
    const m2 = new THREE.Mesh(inner, mat);
    m2.rotation.y = Math.PI;
    m1.renderOrder = 6;
    m2.renderOrder = 6;
    group.add(m1, m2);
    group.visible = false;
    this.scene.add(group);
    this.lockMarker = group;
  }

  _isLockValid(e) {
    return !!e && !e.removed && e.hp > 0 && e.state !== 'dead' && e.state !== 'execute' && e.state !== 'spawn';
  }

  _acquireLockTarget() {
    const p = this.player;
    let best = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (!this._isLockValid(e)) continue;
      const dx = e.root.position.x - p.pos.x;
      const dz = e.root.position.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      let ang = Math.atan2(dx, dz) - p.yaw;
      while (ang > Math.PI) ang -= Math.PI * 2;
      while (ang < -Math.PI) ang += Math.PI * 2;
      const score = d + Math.abs(ang) * 1.4;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  setLockOn(on) {
    this.lockOn = !!on;
    this.lockTarget = this.lockOn ? this._acquireLockTarget() : null;
    if (this.lockMarker && !this.lockOn) this.lockMarker.visible = false;
    this.emit('lockChange', { on: this.lockOn, hasTarget: !!this.lockTarget });
  }

  _updateLock(dt) {
    if (this.lockOn && !this._isLockValid(this.lockTarget)) {
      this.lockTarget = this._acquireLockTarget();
    }
    if (!this.lockOn) this.lockTarget = null;
    const e = this.lockOn ? this.lockTarget : null;
    if (this.lockMarker) {
      if (e && this.state === 'playing') {
        const pos = e.root.position;
        this.lockMarker.visible = true;
        this.lockMarker.position.set(pos.x, 0.09, pos.z);
        const s = e.radius * 1.45 * (1 + Math.sin(this.time * 5.5) * 0.05);
        this.lockMarker.scale.set(s, 1, s);
        this.lockMarker.rotation.y += dt * 1.3;
      } else {
        this.lockMarker.visible = false;
      }
    }
  }

  _resetForTitle() {
    this._clearWorldEntities();
    this.lockOn = false;
    this.lockTarget = null;
    if (this.lockMarker) this.lockMarker.visible = false;
    this.state = 'title';
    this.score = 0;
    this.kills = 0;
    this.time = 0;
    this.maxCombo = 0;
    this.waveIndex = 0;
    this.wavePhase = 'none';
    this.waveTimer = 0;
    this.freezeTimer = 0;
    this.slowmoTimer = 0;
    this.shake = 0;
    this.pendingDefeat = false;
    this.deathTimer = 0;
    this._resetPlayer();
    const p = this.player;
    p.pos.set(-2.4, 0.02, 2.7);
    p.yaw = Math.PI - 0.12;
    p.rig.root.position.set(p.pos.x, 0.02, p.pos.z);
    p.rig.root.rotation.set(0, p.yaw, 0);
    if (this.audio) this.audio.setIntensity(0);
  }

  returnToTitle() {
    this._resetForTitle();
  }

  startRun() {
    this._clearWorldEntities();
    this._resetPlayer();
    this.state = 'playing';
    this.score = 0;
    this.kills = 0;
    this.time = 0;
    this.maxCombo = 0;
    this.freezeTimer = 0;
    this.slowmoTimer = 0;
    this.shake = 0;
    this.pendingDefeat = false;
    this.deathTimer = 0;
    this.boss = null;
    this.lockOn = false;
    this.lockTarget = null;
    if (this.lockMarker) this.lockMarker.visible = false;
    this.emit('runStart');
    this._beginWaveIntro(0);
  }

  getResult() {
    return {
      victory: this.state === 'victory',
      time: this.time,
      score: Math.round(this.score),
      maxCombo: this.maxCombo,
      kills: this.kills,
      hp: Math.max(0, this.player.hp),
    };
  }

  getHudState() {
    const p = this.player;
    const wave = WAVES[this.waveIndex] || WAVES[0];
    const alive = this.enemies.filter((e) => !e.removed && e.state !== 'dead');
    const boss = this.boss && this.boss.hp > 0 && !this.boss.removed ? this.boss : null;
    return {
      hp: Math.max(0, p.hp),
      maxHp: p.maxHp,
      qi: p.qi,
      maxQi: p.maxQi,
      combo: p.combo,
      hurt: p.hurtFlash,
      heavyCool: p.qi < HEAVY_COST,
      score: Math.round(this.score),
      time: this.time,
      waveLabel: wave.label,
      waveName: wave.name,
      remaining: alive.length,
      boss: boss ? { hp: Math.max(0, boss.hp), maxHp: boss.maxHp, enraged: boss.enraged } : null,
      bossActive: !!boss,
      execReady: this.state === 'playing' && p.state !== 'exec' && p.state !== 'dodge' && p.state !== 'dead' && !!this._findExecTarget(),
      lock: this.lockOn,
      lockName: this.lockTarget && !this.lockTarget.removed ? this.lockTarget.name : '',
    };
  }

  /* =========================================================
     波次
     ========================================================= */

  _beginWaveIntro(index) {
    const wave = WAVES[index];
    this.waveIndex = index;
    this.wavePhase = 'intro';
    this.waveTimer = index === 0 ? 1.35 : 1.15;
    this.waveSpawned = false;
    if (this.audio) this.audio.setIntensity(index === 2 ? 2 : 1);
    this.emit('waveIntro', { index, ...wave, duration: 2.6 });
  }

  _spawnWave() {
    const wave = WAVES[this.waveIndex];
    const p = this.player;
    this.wavePhase = 'active';
    this.waveSpawned = true;

    for (const unit of wave.units) {
      const enemy = new Enemy(this.scene, unit.kind, { x: unit.x, z: unit.z }, {});
      enemy.yaw = Math.atan2(p.pos.x - unit.x, p.pos.z - unit.z);
      enemy.root.rotation.y = enemy.yaw;
      this.enemies.push(enemy);
      if (enemy.isBoss) this.boss = enemy;

      this.effects.addRing({
        position: enemy.root.position,
        color: enemy.isBoss ? 0xff4a2e : 0xffb070,
        from: 0.3,
        to: enemy.isBoss ? 4.6 : 2.2,
        life: enemy.isBoss ? 0.75 : 0.5,
        y: 0.06,
        intensity: enemy.isBoss ? 2.2 : 1.2,
      });
      this.effects.spawnSparks({
        position: enemy.root.position,
        color: enemy.isBoss ? 0xff5432 : 0xffb878,
        count: enemy.isBoss ? 24 : 8,
        speed: enemy.isBoss ? 8 : 4,
        life: 0.5,
        gravity: 4,
        size: 0.12,
        y: 0.5,
      });
    }

    if (this.audio) {
      if (wave.boss) this.audio.bossRoar();
      else this.audio.enemyWindup(false);
    }
    this.emit('waveSpawn', { index: this.waveIndex, boss: !!wave.boss });
  }

  _cleanupEnemies() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].removed) {
        this.enemies[i].dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  _waveClear() {
    this.wavePhase = 'cleared';
    this.waveTimer = 2.7;
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + 24);
    p.qi = Math.min(p.maxQi, p.qi + 32);
    this.effects.addRing({ position: p.pos, color: 0x8ff0ff, from: 0.4, to: 3.4, life: 0.7, y: 0.08, intensity: 1.8 });
    this.effects.spawnSparks({ position: p.pos, color: 0xb7fff5, count: 16, speed: 4, life: 0.8, gravity: -1, size: 0.12, y: 1.0 });
    if (p.hp > before) {
      this.emit('float', { text: `+${Math.round(p.hp - before)} 气血`, pos: p.pos.clone().setY(2.5), type: 'heal', life: 1.2 });
    }
    this.emit('waveClear', { index: this.waveIndex, next: this.waveIndex + 1 });
  }

  _updateWave(dt) {
    switch (this.wavePhase) {
      case 'intro': {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) this._spawnWave();
        break;
      }
      case 'active': {
        if (this.waveIndex === 2) break; // 终战由首领死亡触发胜利
        const alive = this.enemies.filter((e) => !e.removed && e.state !== 'dead');
        if (this.waveSpawned && alive.length === 0) this._waveClear();
        break;
      }
      case 'cleared': {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) {
          if (this.waveIndex < WAVES.length - 1) this._beginWaveIntro(this.waveIndex + 1);
          else this._finish(true);
        }
        break;
      }
      case 'victory': {
        this.waveTimer -= dt;
        if (this.waveTimer <= 0) this._finish(true);
        break;
      }
      default:
        break;
    }
  }

  _finish(victory) {
    if (this.state !== 'playing') return;
    this.state = victory ? 'victory' : 'defeat';
    if (this.audio) {
      this.audio.setIntensity(0);
      if (victory) this.audio.victory();
      else this.audio.defeat();
    }
    this.emit(victory ? 'victory' : 'defeat', this.getResult());
  }

  /* =========================================================
     攻击令牌
     ========================================================= */

  acquireToken(enemy) {
    let max = 2;
    if (this.boss && !this.boss.removed && this.boss.state !== 'dead') {
      // 首领在场时，同一时刻只允许一名敌人出手；首领有优先权
      max = 1;
      if (!enemy.isBoss) return false;
    }
    if (this.attackTokens >= max) return false;
    this.attackTokens++;
    return true;
  }

  releaseToken(enemy) {
    if (enemy.heldToken) {
      enemy.heldToken = false;
      this.attackTokens = Math.max(0, this.attackTokens - 1);
    }
  }

  /* =========================================================
     主循环
     ========================================================= */

  update(dt) {
    if (this.state === 'title') {
      this._updateTitleHero(dt);
      return;
    }
    if (this.state !== 'playing') {
      // 胜利/失败后仍让主角待机或保持倒地
      if (this.player.state !== 'dead') {
        this.player.time += dt;
        animateRig(this.player.rig, { mode: 'idle', time: this.player.time, phase: 0, dt });
      }
      if (this.lockMarker) this.lockMarker.visible = false;
      this.shake *= Math.exp(-8 * dt);
      return;
    }

    // 真实时间计时
    this.shake *= Math.exp(-8.5 * dt);
    if (this.freezeTimer > 0) {
      this.freezeTimer -= dt;
      // 命中定格期间仍缓存出招输入
      const fp = this.player;
      if (fp.state !== 'dead') {
        if (this.input.attack) fp.attackBuffer = 0.34;
        if (this.input.heavy) fp.heavyBuffer = 0.3;
        if (this.input.dodge) fp.dodgeBuffer = 0.15;
        if (this.input.exec) fp.execBuffer = 0.3;
      }
      return;
    }
    if (this.slowmoTimer > 0) this.slowmoTimer = Math.max(0, this.slowmoTimer - dt);
    const ts = this.slowmoTimer > 0 ? 0.42 : 1;
    const sdt = dt * ts;

    this.time += sdt;

    this._updateLock(sdt);
    this._updatePlayer(sdt);
    // 动漫主角受击闪白：hurtFlash 1 → 0（约 0.35s），平方映射让亮光在前 0.2s 内淡出
    applyFlashTint(this.player.rig, this.player.hurtFlash * this.player.hurtFlash);
    this._updateProjectiles(sdt);
    this._updateEnemies(sdt);
    this._resolveBodies(sdt);
    this._cleanupEnemies();

    if (this.pendingDefeat) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this.pendingDefeat = false;
        this._finish(false);
      }
    } else {
      this._updateWave(sdt);
    }
  }

  _updateTitleHero(dt) {
    const p = this.player;
    p.time += dt;
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);
    animateRig(p.rig, { mode: 'idle', time: p.time, phase: 0 });
    p.rig.root.position.set(p.pos.x, 0.02, p.pos.z);
    p.rig.root.rotation.set(0, p.yaw, 0);
  }

  /* =========================================================
     主角
     ========================================================= */

  _inputDirection() {
    const inp = this.input;
    const f = inp.forward || 0;
    const r = inp.right || 0;
    const len = Math.hypot(f, r);
    const dir = this._moveDir.set(0, 0, 0);
    if (len < 0.01) return dir;
    const nf = f / len;
    const nr = r / len;
    const cy = inp.camYaw || 0;
    const fx = -Math.sin(cy);
    const fz = -Math.cos(cy);
    const rx = Math.cos(cy);
    const rz = -Math.sin(cy);
    dir.x = fx * nf + rx * nr;
    dir.z = fz * nf + rz * nr;
    return dir.normalize();
  }

  _findAimYaw(baseYaw, preferInput, maxDist = 6.5, angleLimitInput = 0.95, angleLimitIdle = 1.55) {
    const p = this.player;
    let bestYaw = null;
    let bestScore = Infinity;
    const refYaw = preferInput ? baseYaw : p.yaw;
    const limit = preferInput ? angleLimitInput : angleLimitIdle;
    for (const e of this.enemies) {
      if (e.removed || e.state === 'dead' || e.state === 'spawn' || e.state === 'execute') continue;
      const dx = e.root.position.x - p.pos.x;
      const dz = e.root.position.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > maxDist + e.radius) continue;
      const a = Math.atan2(dx, dz);
      const diff = Math.abs(angleDiff(a, refYaw));
      if (diff > limit) continue;
      const score = d * 0.65 + diff * 2.4;
      if (score < bestScore) {
        bestScore = score;
        bestYaw = a;
      }
    }
    return bestYaw != null ? bestYaw : baseYaw;
  }

  _updatePlayer(dt) {
    const p = this.player;
    const inp = this.input;
    const rig = p.rig;

    p.time += dt;

    // ---- 死亡 ----
    if (p.state === 'dead') {
      p.deadT += dt;
      p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.2);
      const t = Math.min(1, p.deadT / 0.65);
      const ease = 1 - Math.pow(1 - t, 3);
      rig.root.position.set(p.pos.x, 0.02 + ease * 0.34, p.pos.z);
      rig.root.rotation.set((-Math.PI / 2) * ease, p.yaw, 0);
      return;
    }

    // ---- 计时器 / 资源 ----
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.8);
    if (p.hurtFlash < 0.02) p.hurtFlash = 0;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    p.heavyCd = Math.max(0, p.heavyCd - dt);
    p.dodgeJust = Math.max(0, p.dodgeJust - dt);
    p.perfectCd = Math.max(0, p.perfectCd - dt);
    p.hitTimer = Math.max(0, p.hitTimer - dt);
    p.attackBuffer = Math.max(0, p.attackBuffer - dt);
    p.heavyBuffer = Math.max(0, p.heavyBuffer - dt);
    p.dodgeBuffer = Math.max(0, p.dodgeBuffer - dt);
    p.execBuffer = Math.max(0, p.execBuffer - dt);
    p.chainTimer = Math.max(0, p.chainTimer - dt);
    if (p.state !== 'attack' && p.chainTimer <= 0) p.nextCombo = 0;

    if (p.combo > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        p.combo = 0;
        p.comboTimer = 0;
      }
    }
    // 真气自然回复
    if (p.qi < p.maxQi) p.qi = Math.min(p.maxQi, p.qi + dt * 6.2);

    // ---- 输入方向 ----
    const moveDir = this._inputDirection();
    const hasInput = moveDir.lengthSq() > 0.01;
    // 自动索敌开启时，角色朝向始终指向被锁定的敌人
    const lock = this.lockOn && this._isLockValid(this.lockTarget) ? this.lockTarget : null;
    const lockYaw = lock ? Math.atan2(lock.root.position.x - p.pos.x, lock.root.position.z - p.pos.z) : 0;
    const baseYaw = lock ? lockYaw : hasInput ? Math.atan2(moveDir.x, moveDir.z) : p.yaw;

    if (inp.attack) {
      p.attackBuffer = 0.34;
    }
    if (inp.heavy) {
      p.heavyBuffer = 0.3;
    }
    if (inp.dodge) {
      p.dodgeBuffer = 0.15;
    }
    if (inp.exec) {
      p.execBuffer = 0.3;
    }

    // ---- 处决：敌人露出破绽时近身发动 ----
    if (p.execBuffer > 0 && p.state !== 'exec' && p.state !== 'dodge') {
      const canExec =
        p.state === 'idle' ||
        p.state === 'run' ||
        (p.state === 'attack' && p.attack && p.stateTime > p.attack.dur * 0.45) ||
        (p.state === 'heavy' && p.stateTime > 0.3);
      if (canExec) {
        const target = this._findExecTarget();
        if (target) {
          p.execBuffer = 0;
          this._startExecute(target);
        }
      }
    }

    // ---- 闪避（可取消攻击与蓄力） ----
    if (p.dodgeBuffer > 0 && p.dodgeCd <= 0 && p.state !== 'dodge' && p.state !== 'exec') {
      p.dodgeBuffer = 0;
      this._startDodge(moveDir, hasInput);
    }

    // ---- 闪避状态 ----
    if (p.state === 'exec') {
      this._updateExecute(dt);
    } else if (p.state === 'dodge') {
      p.stateTime += dt;
      const u = Math.min(1, p.stateTime / 0.34);
      const speed = 15.6 * (1 - 0.62 * u);
      p.pos.x += p.dodgeDir.x * speed * dt;
      p.pos.z += p.dodgeDir.z * speed * dt;
      p.currentSpeed = speed;
      if (!p.dodgeGhost && p.stateTime >= 0.07) {
        p.dodgeGhost = true;
        this.effects.spawnGhost(rig.root, { color: 0x7fe8ff, life: 0.3, opacity: 0.3 });
      }
      p.vel.set(0, 0, 0);
      if (u >= 1) {
        p.state = 'idle';
        p.stateTime = 0;
        p.currentSpeed = 0;
      }
    } else {
      // ---- 剑气 ----
      if (p.heavyBuffer > 0 && p.heavyCd <= 0) {
        const canCast =
          p.state === 'idle' ||
          p.state === 'run' ||
          (p.state === 'attack' && p.attack && p.stateTime > p.attack.dur * 0.52);
        if (canCast) {
          if (p.qi >= HEAVY_COST) {
            this._startHeavy(baseYaw, hasInput);
          } else {
            p.heavyBuffer = 0;
            this.emit('noQi');
          }
        }
      }

      // ---- 轻击连招 ----
      if (p.attackBuffer > 0 && (p.state === 'idle' || p.state === 'run')) {
        this._startAttack(baseYaw, hasInput);
      }

      // ---- 状态处理 ----
      if (p.state === 'attack' && p.attack) {
        const atk = p.attack;
        p.stateTime += dt;
        // 突进
        if (p.stateTime < 0.23) {
          const step = atk.lunge * dt;
          p.pos.x += Math.sin(p.yaw) * step;
          p.pos.z += Math.cos(p.yaw) * step;
        }
        // 剑光与音效
        if (!p.slashDone && p.stateTime >= atk.hitStart) {
          p.slashDone = true;
          this.effects.addArc({
            position: p.pos,
            yaw: p.yaw,
            radius: atk.arcRadius,
            arc: atk.arcAngle,
            inner: 0.46,
            color: atk.color,
            y: atk.heavy ? 1.15 : 1.08,
            tilt: atk.arcTilt,
            offset: atk.arcOffset,
            intensity: atk.heavy ? 2.7 : 2.25,
            life: atk.heavy ? 0.3 : 0.24,
            from: 0.64,
            to: 1.06,
            spin: atk.arcOffset > 0 ? -1.2 : atk.arcOffset < 0 ? 1.2 : 0,
          });
          if (atk.heavy) {
            this.effects.addArc({
              position: p.pos,
              yaw: p.yaw,
              radius: atk.arcRadius * 0.82,
              arc: atk.arcAngle * 0.8,
              inner: 0.35,
              color: 0xfff2cf,
              y: 1.0,
              tilt: atk.arcTilt, 
              offset: atk.arcOffset,
              intensity: 1.5,
              life: 0.22,
              from: 0.6,
              to: 1.0,
            });
          }
          if (this.audio) this.audio.swing(atk.heavy ? 2 : p.attackIndex);
        }
        // 命中判定
        if (p.stateTime >= atk.hitStart && p.stateTime <= atk.hitEnd) {
          this._heroMeleeHits(atk);
        }
        // 后摇与连段
        if (p.stateTime >= atk.dur) {
          p.nextCombo = (p.attackIndex + 1) % HERO_ATTACKS.length;
          p.chainTimer = 0.52;
          p.state = 'idle';
          p.stateTime = 0;
          p.attack = null;
          p.hitSet = null;
        }
        p.vel.set(0, 0, 0);
        p.currentSpeed = 0;
      } else if (p.state === 'heavy') {
        p.stateTime += dt;
        if (!p.heavySpawned && p.stateTime >= 0.22) {
          p.heavySpawned = true;
          this._spawnSwordWave();
        }
        if (p.stateTime >= 0.58) {
          p.state = 'idle';
          p.stateTime = 0;
          p.heavySpawned = false;
        }
        p.vel.set(0, 0, 0);
        p.currentSpeed = 0;
      } else {
        // 移动
        const sprint = !!inp.sprint;
        const maxSpeed = sprint ? 8.2 : 5.65;
        const slow = p.hitTimer > 0 ? 0.55 : 1;
        const targetSpeed = hasInput ? maxSpeed * slow : 0;
        const targetVx = hasInput ? moveDir.x * targetSpeed : 0;
        const targetVz = hasInput ? moveDir.z * targetSpeed : 0;
        const lambda = hasInput ? 12 : 15;
        p.vel.x = damp(p.vel.x, targetVx, lambda, dt);
        p.vel.z = damp(p.vel.z, targetVz, lambda, dt);
        p.pos.x += p.vel.x * dt;
        p.pos.z += p.vel.z * dt;
        p.currentSpeed = Math.hypot(p.vel.x, p.vel.z);

        if (hasInput) {
          p.yaw = turnToward(p.yaw, lock ? lockYaw : Math.atan2(moveDir.x, moveDir.z), dt * (lock ? 18 : 12));
          p.state = 'run';
          p.runPhase += dt * (4.2 + p.currentSpeed * 0.98);
        } else {
          if (lock) p.yaw = turnToward(p.yaw, lockYaw, dt * 10);
          p.state = 'idle';
        }
        p.aimDir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      }
    }

    // 取消攻击后的清理
    if (p.state === 'idle' && p.attack && p.state !== 'attack') {
      p.attack = null;
      p.hitSet = null;
    }

    // ---- 击退位移 ----
    if (p.knock.lengthSq() > 0.01) {
      p.pos.x += p.knock.x * dt;
      p.pos.z += p.knock.z * dt;
      const kd = Math.exp(-7 * dt);
      p.knock.x *= kd;
      p.knock.z *= kd;
    } else {
      p.knock.set(0, 0, 0);
    }

    // ---- 边界 ----
    const rad = Math.hypot(p.pos.x, p.pos.z);
    if (rad > ARENA_LIMIT) {
      p.pos.x *= ARENA_LIMIT / rad;
      p.pos.z *= ARENA_LIMIT / rad;
    }
    p.pos.y = 0.02;

    // ---- 同步模型与动画 ----
    rig.root.position.set(p.pos.x, 0.02, p.pos.z);
    rig.root.rotation.set(0, p.yaw, 0);

    if (p.state === 'exec') {
      animateRig(rig, {
        mode: 'attack',
        attackKind: 'execFinisher',
        progress: Math.min(1, p.stateTime / EXEC_DUR),
        time: p.time,
        dt,
      });
    } else if (p.state === 'dodge') {
      const rightX = Math.cos(p.yaw);
      const rightZ = -Math.sin(p.yaw);
      const side = p.dodgeDir.x * rightX + p.dodgeDir.z * rightZ;
      const forward = p.dodgeDir.x * Math.sin(p.yaw) + p.dodgeDir.z * Math.cos(p.yaw);
      animateRig(rig, {
        mode: 'dodge',
        progress: Math.min(1, p.stateTime / 0.34),
        dirSide: side,
        dirForward: forward,
        time: p.time,
        dt,
      });
    } else if (p.state === 'attack' && p.attack) {
      animateRig(rig, {
        mode: 'attack',
        attackKind: p.attack.kind,
        progress: Math.min(1, p.stateTime / p.attack.dur),
        time: p.time,
        dt,
      });
    } else if (p.state === 'heavy') {
      animateRig(rig, {
        mode: 'attack',
        attackKind: 'heavy',
        progress: Math.min(1, p.stateTime / 0.58),
        time: p.time,
        dt,
      });
    } else if (p.hitTimer > 0) {
      animateRig(rig, { mode: 'stagger', progress: 1 - p.hitTimer / 0.28, dirSide: p.hitSide, time: p.time, dt });
    } else if (p.state === 'run' && p.currentSpeed > 0.6) {
      animateRig(rig, {
        mode: 'run',
        phase: p.runPhase,
        time: p.time,
        moveSpeed: p.currentSpeed,
        dt,
      });
    } else {
      animateRig(rig, { mode: 'idle', time: p.time, phase: 0, dt });
    }
  }

  _startDodge(moveDir, hasInput) {
    const p = this.player;
    p.state = 'dodge';
    p.stateTime = 0;
    p.attack = null;
    p.hitSet = null;
    p.heavySpawned = false;
    p.nextCombo = 0;
    p.chainTimer = 0;
    p.attackBuffer = 0;
    p.heavyBuffer = 0;
    p.dodgeCd = 0.62;
    p.invuln = Math.max(p.invuln, 0.3);
    p.dodgeJust = 0.26;
    p.dodgeGhost = false;
    if (hasInput) {
      p.dodgeDir.copy(moveDir).normalize();
      p.yaw = Math.atan2(p.dodgeDir.x, p.dodgeDir.z);
    } else {
      p.dodgeDir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    }
    this.effects.spawnGhost(p.rig.root, { color: 0x7fe8ff, life: 0.32, opacity: 0.34 });
    this.effects.addRing({ position: p.pos, color: 0x8ff0ff, from: 0.25, to: 1.15, life: 0.3, y: 0.07, intensity: 1.3 });
    this.emit('dodge');
    if (this.audio) this.audio.dodge();
  }

  _startAttack(baseYaw, hasInput) {
    const p = this.player;
    const idx = p.nextCombo % HERO_ATTACKS.length;
    const atk = HERO_ATTACKS[idx];
    // 未锁定：出招方向就是人物（摇杆）朝向；锁定：指向锁定目标
    const lock = this.lockOn && this._isLockValid(this.lockTarget) ? this.lockTarget : null;
    const aimYaw = lock ? Math.atan2(lock.root.position.x - p.pos.x, lock.root.position.z - p.pos.z) : baseYaw;
    p.attackIndex = idx;
    p.attack = atk;
    p.state = 'attack';
    p.stateTime = 0;
    p.hitSet = new Set();
    p.slashDone = false;
    p.attackBuffer = 0;
    p.yaw = aimYaw;
    p.aimDir.set(Math.sin(aimYaw), 0, Math.cos(aimYaw));
    p.rig.root.rotation.y = aimYaw;
  }

  _startHeavy(baseYaw, hasInput) {
    const p = this.player;
    const lock = this.lockOn && this._isLockValid(this.lockTarget) ? this.lockTarget : null;
    const aimYaw = lock ? Math.atan2(lock.root.position.x - p.pos.x, lock.root.position.z - p.pos.z) : baseYaw;
    p.state = 'heavy';
    p.stateTime = 0;
    p.heavySpawned = false;
    p.heavyBuffer = 0;
    p.attackBuffer = 0;
    p.attack = null;
    p.hitSet = null;
    p.nextCombo = 0;
    p.chainTimer = 0;
    p.yaw = aimYaw;
    p.aimDir.set(Math.sin(aimYaw), 0, Math.cos(aimYaw));
    p.rig.root.rotation.y = aimYaw;
  }

  _heroMeleeHits(atk) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.removed || e.state === 'dead' || e.state === 'spawn' || e.state === 'execute') continue;
      if (p.hitSet.has(e)) continue;
      const dx = e.root.position.x - p.pos.x;
      const dz = e.root.position.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > atk.range + e.radius) continue;
      const ang = Math.abs(angleDiff(Math.atan2(dx, dz), p.yaw));
      if (ang > atk.arc / 2 + 0.22) continue;
      p.hitSet.add(e);
      const inv = d > 0.001 ? 1 / d : 0;
      const dir = this._tmpVec.set(dx * inv, 0, dz * inv);
      const ok = e.hit(atk.damage, dir, this.ctx, { knock: atk.knock, interrupt: atk.interrupt, source: 'melee' });
      if (ok) {
        this._registerHeroHit(e, atk.damage, { heavy: atk.heavy, dir });
      }
    }
  }

  _registerHeroHit(enemy, dmg, { heavy = false, dir = null } = {}) {
    const p = this.player;
    p.combo++;
    p.comboTimer = 2.8;
    if (p.combo > this.maxCombo) this.maxCombo = p.combo;
    p.qi = Math.min(p.maxQi, p.qi + (heavy ? 4 : 2.2));
    this.score += Math.round((heavy ? 18 : 10) * (1 + Math.min(p.combo, 20) * 0.05));

    const pos = enemy.root.position;
    const yOff = 1.25 * enemy.scale;
    this.effects.spawnSparks({
      position: pos,
      color: heavy ? 0xffe3a8 : 0xa9eaff,
      count: heavy ? 18 : 9,
      speed: heavy ? 8.5 : 5.8,
      life: heavy ? 0.5 : 0.4,
      gravity: 12,
      size: heavy ? 0.15 : 0.11,
      dir,
      y: yOff,
      spread: 0.7,
    });
    this.effects.addFlash({
      position: pos,
      color: heavy ? 0xffe8b8 : 0xc4f0ff,
      size: heavy ? 1.9 : 1.15,
      life: heavy ? 0.16 : 0.11,
      y: yOff,
    });
    this.freezeTimer = Math.max(this.freezeTimer, heavy ? 0.06 : 0.028);
    this.shake = Math.max(this.shake, heavy ? 0.46 : 0.22);
    if (this.audio) this.audio.hit(heavy);
    this.emit('hit', { heavy, killed: enemy.state === 'dead', boss: enemy.isBoss });

    const floatPos = new THREE.Vector3(pos.x, pos.y + (2.15 + Math.random() * 0.35) * enemy.scale, pos.z);
    this.emit('float', { text: String(Math.round(dmg)), pos: floatPos, type: heavy ? 'heavy' : 'light', life: 0.85 });
  }

  /* =========================================================
     处决
     ========================================================= */

  _findExecTarget() {
    const p = this.player;
    let best = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.removed || !e.executable) continue;
      const dx = e.root.position.x - p.pos.x;
      const dz = e.root.position.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      const maxD = e.isBoss ? EXEC_BOSS_RANGE : EXEC_RANGE;
      if (d > maxD + e.radius * 0.5) continue;
      const score = d - (e.isBoss ? 2.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _startExecute(e) {
    const p = this.player;
    p.state = 'exec';
    p.stateTime = 0;
    p.attack = null;
    p.hitSet = null;
    p.heavySpawned = false;
    p.nextCombo = 0;
    p.chainTimer = 0;
    p.attackBuffer = 0;
    p.heavyBuffer = 0;
    p.dodgeBuffer = 0;
    p.vel.set(0, 0, 0);
    p.knock.set(0, 0, 0);
    p.currentSpeed = 0;
    p.invuln = Math.max(p.invuln, EXEC_DUR + 0.6);
    p.execTarget = e;
    p.execStep = 0;
    p.execFinished = false;

    // 落位：目标身前
    const ex = e.root.position.x;
    const ez = e.root.position.z;
    let dx = p.pos.x - ex;
    let dz = p.pos.z - ez;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      dx = Math.sin(p.yaw);
      dz = Math.cos(p.yaw);
    } else {
      dx /= d;
      dz /= d;
    }
    const standoff = e.radius + 1.3;
    let tx = ex + dx * standoff;
    let tz = ez + dz * standoff;
    const rr = Math.hypot(tx, tz);
    if (rr > ARENA_LIMIT) {
      tx *= ARENA_LIMIT / rr;
      tz *= ARENA_LIMIT / rr;
    }
    p.execFrom.set(p.pos.x, 0.02, p.pos.z);
    p.execTo.set(tx, 0.02, tz);
    p.yaw = Math.atan2(ex - tx, ez - tz);
    p.aimDir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));

    e.beginExecute(this.ctx);

    this.slowmoTimer = Math.max(this.slowmoTimer, 0.5);
    this.effects.spawnGhost(p.rig.root, { color: 0xffe0a8, life: 0.3, opacity: 0.3 });
    this.effects.addRing({ position: p.pos, color: 0xffd28a, from: 0.3, to: 2.0, life: 0.32, y: 0.07, intensity: 1.6 });
    this.effects.spawnSparks({ position: p.pos, color: 0xffe0a8, count: 10, speed: 5, life: 0.35, gravity: 2, size: 0.11, y: 1.1 });
    if (this.audio) this.audio.dodge();
    this.emit('execStart', { boss: e.isBoss });
  }

  _updateExecute(dt) {
    const p = this.player;
    const e = p.execTarget;
    p.stateTime += dt;
    const t = p.stateTime;

    if (!e || e.removed || (t < EXEC_FINISH_TIME && (e.state === 'dead' || this.state !== 'playing'))) {
      this._endExecute();
      return;
    }

    // 突进落位
    const u = Math.min(1, t / 0.2);
    const ease = 1 - Math.pow(1 - u, 2.4);
    p.pos.x = p.execFrom.x + (p.execTo.x - p.execFrom.x) * ease;
    p.pos.z = p.execFrom.z + (p.execTo.z - p.execFrom.z) * ease;
    if (e && !e.removed && e.state !== 'dead') {
      p.yaw = Math.atan2(e.root.position.x - p.pos.x, e.root.position.z - p.pos.z);
      p.aimDir.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    }

    while (p.execStep < EXEC_SLASH_TIMES.length && t >= EXEC_SLASH_TIMES[p.execStep]) {
      this._execSlash(p.execStep, e);
      p.execStep++;
    }
    if (!p.execFinished && t >= EXEC_FINISH_TIME) {
      p.execFinished = true;
      this._execFinish(e);
    }
    if (t >= EXEC_DUR) this._endExecute();
  }

  _endExecute() {
    const p = this.player;
    p.state = 'idle';
    p.stateTime = 0;
    p.attack = null;
    p.hitSet = null;
    p.execTarget = null;
    p.execStep = 0;
    p.execFinished = false;
    p.nextCombo = 0;
    p.chainTimer = 0;
  }

  _execSlash(i, e) {
    const p = this.player;
    if (!e || e.removed) return;
    const pos = e.root.position;
    const sy = 1.12 * e.scale;
    const list = [
      { color: 0xa9eaff, offset: 0.34, tilt: -0.3, radius: 2.95, arc: 2.2, intensity: 2.5 },
      { color: 0xd8f6ff, offset: -0.38, tilt: 0.28, radius: 3.05, arc: 2.25, intensity: 2.4 },
      { color: 0xffe3a8, offset: 0.18, tilt: 0.36, radius: 3.15, arc: 2.4, intensity: 2.7 },
      { color: 0xff8a5c, offset: -0.15, tilt: -0.34, radius: 3.25, arc: 2.45, intensity: 2.9 },
    ];
    const c = list[i % list.length];

    this.effects.addArc({
      position: pos,
      yaw: p.yaw + (Math.random() - 0.5) * 0.2,
      radius: c.radius,
      arc: c.arc,
      inner: 0.42,
      color: c.color,
      y: sy,
      tilt: c.tilt,
      offset: c.offset,
      intensity: c.intensity,
      life: 0.26,
      from: 0.7,
      to: 1.08,
      spin: i % 2 ? -1.6 : 1.6,
    });
    this.effects.addFlash({ position: pos, color: c.color, size: 1.5, life: 0.12, y: sy, intensity: 1.5 });
    this.effects.spawnSparks({
      position: pos,
      color: c.color,
      count: 10,
      speed: 7.5,
      life: 0.4,
      gravity: 9,
      size: 0.12,
      y: sy,
      spread: 0.6,
    });
    this.effects.spawnGhost(p.rig.root, { color: i % 2 ? 0xffe0a8 : 0x9fe8ff, life: 0.24, opacity: 0.22 });
    e.hitFlash = 0.16;
    this.shake = Math.max(this.shake, 0.16 + i * 0.04);
    if (this.audio) this.audio.swing(i);
    this.emit('execSlash', { index: i });
  }

  _execFinish(e) {
    const p = this.player;
    if (!e || e.removed) return;
    const pos = e.root.position;
    const yaw = p.yaw;
    const sy = 1.15 * e.scale;

    // 定格、慢镜与镜头震动
    this.freezeTimer = Math.max(this.freezeTimer, 0.085);
    this.slowmoTimer = Math.max(this.slowmoTimer, 0.55);
    this.shake = Math.max(this.shake, 1.0);

    // 十字剑光
    this.effects.addArc({
      position: pos,
      yaw,
      radius: 3.6 * e.scale,
      arc: 1.7,
      inner: 0.26,
      color: 0xfff1d6,
      y: sy + 0.1,
      tilt: -1.15,
      offset: 0.05,
      intensity: 3.4,
      life: 0.34,
      from: 0.62,
      to: 1.12,
    });
    this.effects.addArc({
      position: pos,
      yaw: yaw + Math.PI * 0.5,
      radius: 3.1 * e.scale,
      arc: 1.9,
      inner: 0.3,
      color: 0xffc98a,
      y: sy,
      tilt: 0.85,
      intensity: 2.8,
      life: 0.32,
      from: 0.6,
      to: 1.1,
    });

    // 冲击光环与闪光
    const ringScale = Math.max(1, e.scale);
    this.effects.addRing({ position: pos, color: 0xffd28a, from: 0.5, to: 4.4 * ringScale, life: 0.6, y: 0.08, intensity: 2.4 });
    this.effects.addRing({ position: pos, color: 0xff5a3a, from: 0.25, to: 2.7 * ringScale, life: 0.42, y: 0.09, intensity: 2.2, delay: 0.03 });
    this.effects.addFlash({ position: pos, color: 0xffe8c8, size: 4.2, life: 0.24, y: sy, intensity: 2.3 });

    // 粒子：血瓣飞散 + 逆旋金火星 + 青色残星
    this.effects.spawnPetals({ position: pos, colors: [0xff6a42, 0xffc27a, 0xffe6c0], count: 34, speed: 7.5, life: 0.95, size: 0.17, y: sy });
    this.effects.spawnPetals({ position: pos, colors: [0xa9eaff, 0xffffff, 0xffe3a8], count: 18, speed: 9.5, life: 0.7, size: 0.12, y: sy + 0.2 });
    this.effects.spawnSparks({ position: pos, color: 0xffb066, count: 30, speed: 11, life: 0.75, gravity: 10, size: 0.15, y: sy, spread: 0.5 });
    this.effects.spawnSparks({ position: pos, color: 0x9fe8ff, count: 16, speed: 8, life: 0.5, gravity: 3, size: 0.12, y: sy });

    // 一击毙命
    e.hp = 0;
    e.hitFlash = 0.16;
    e._die(this.ctx);

    p.combo++;
    p.comboTimer = 2.8;
    if (p.combo > this.maxCombo) this.maxCombo = p.combo;
    p.qi = Math.min(p.maxQi, p.qi + 16);
    this.score += Math.round((e.isBoss ? 500 : 140) * (1 + Math.min(p.combo, 20) * 0.05));

    const floatY = e.isBoss ? 4.2 : 2.55 * e.scale;
    this.emit('float', { text: '处决', pos: new THREE.Vector3(pos.x, pos.y + floatY, pos.z), type: 'exec', life: 1.2 });
    if (this.audio) this.audio.execute();
    this.emit('execution', { boss: e.isBoss, enemy: e });
  }

  onEnemyBroken(enemy) {
    const yOff = 1.3 * enemy.scale;
    this.effects.addRing({ position: enemy.root.position, color: 0xffd28a, from: 0.3, to: 2.1 * enemy.scale, life: 0.42, y: 0.08, intensity: 1.8 });
    this.effects.spawnSparks({ position: enemy.root.position, color: 0xffd28a, count: 10, speed: 5, life: 0.45, gravity: 6, size: 0.12, y: yOff });
    this.emit('float', {
      text: '破绽',
      pos: new THREE.Vector3(enemy.root.position.x, enemy.root.position.y + 2.35 * enemy.scale, enemy.root.position.z),
      type: 'gold',
      life: 0.95,
    });
    this.emit('enemyBroken', { enemy, boss: enemy.isBoss });
  }

  /* =========================================================
     破空剑气
     ========================================================= */

  _spawnSwordWave() {
    const p = this.player;
    p.qi = Math.max(0, p.qi - HEAVY_COST);
    p.heavyCd = 0.75;

    const dirX = Math.sin(p.yaw);
    const dirZ = Math.cos(p.yaw);
    const geo = createWaveGeometry(1.45, 2.15, 34);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    mat.color.setRGB(1.35, 2.05, 2.25);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.y = p.yaw;
    mesh.position.set(p.pos.x + dirX * 1.25, 1.02, p.pos.z + dirZ * 1.25);
    mesh.scale.setScalar(1.05);
    mesh.renderOrder = 8;
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      dirX,
      dirZ,
      speed: 26.5,
      life: 1.3,
      age: 0,
      damage: HEAVY_DAMAGE,
      knock: 5.6,
      hitSet: new Set(),
      trailTimer: 0,
      radius: 1.3,
    });

    // 起手气浪
    this.effects.addRing({ position: p.pos, color: 0x8ff0ff, from: 0.4, to: 2.5, life: 0.35, y: 0.08, intensity: 1.9 });
    this.effects.spawnSparks({
      position: p.pos,
      color: 0xb7fff5,
      count: 12,
      speed: 7,
      life: 0.45,
      gravity: 2,
      size: 0.12,
      dir: this._tmpVec.set(dirX, 0, dirZ),
      y: 1.2,
    });
    this.shake = Math.max(this.shake, 0.24);
    if (this.audio) this.audio.heavyCast();
    this.emit('heavyCast');
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      pr.life -= dt;
      pr.mesh.position.x += pr.dirX * pr.speed * dt;
      pr.mesh.position.z += pr.dirZ * pr.speed * dt;
      const s = 1.05 + Math.sin(pr.age * 24) * 0.055;
      pr.mesh.scale.set(s, s, s);
      pr.mesh.rotation.z = Math.sin(pr.age * 18) * 0.05;
      pr.mesh.material.opacity = Math.min(1, pr.life * 2.5);

      pr.trailTimer -= dt;
      if (pr.trailTimer <= 0) {
        pr.trailTimer = 0.032;
        this.effects.spawnSparks({
          position: pr.mesh.position,
          color: 0x8ff0ff,
          count: 2,
          speed: 2.2,
          life: 0.4,
          gravity: 0,
          size: 0.11,
          y: 0.15,
        });
      }

      // 命中（可穿透）
      for (const e of this.enemies) {
        if (e.removed || e.state === 'dead' || e.state === 'spawn' || e.state === 'execute') continue;
        if (pr.hitSet.has(e)) continue;
        const dx = e.root.position.x - pr.mesh.position.x;
        const dz = e.root.position.z - pr.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > pr.radius + e.radius) continue;
        pr.hitSet.add(e);
        const dir = this._tmpVec.set(pr.dirX, 0, pr.dirZ);
        const ok = e.hit(pr.damage, dir, this.ctx, { knock: pr.knock, interrupt: true, source: 'wave' });
        if (ok) {
          this._registerHeroHit(e, pr.damage, { heavy: true, dir });
          this.effects.addRing({
            position: e.root.position,
            color: 0x8ff0ff,
            from: 0.35,
            to: 2.3,
            life: 0.38,
            y: 0.08,
            intensity: 1.8,
          });
          this.shake = Math.max(this.shake, 0.36);
          if (this.audio) this.audio.heavyImpact();
        }
      }

      const out = Math.hypot(pr.mesh.position.x, pr.mesh.position.z) > 18.5;
      if (pr.life <= 0 || out) {
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        pr.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  /* =========================================================
     敌人与受击
     ========================================================= */

  _updateEnemies(dt) {
    for (const e of this.enemies) {
      if (!e.removed) e.update(dt, this.ctx);
    }
  }

  _resolveBodies(dt) {
    const p = this.player;
    const list = this.enemies;
    // 敌人之间相互推开
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.removed || a.state === 'dead' || a.state === 'spawn' || a.state === 'execute') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.removed || b.state === 'dead' || b.state === 'spawn' || b.state === 'execute') continue;
        const dx = b.root.position.x - a.root.position.x;
        const dz = b.root.position.z - a.root.position.z;
        const minD = a.radius + b.radius + 0.18;
        const d = Math.hypot(dx, dz);
        if (d < minD && d > 0.0001) {
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          const wa = a.isBoss ? 0.85 : b.isBoss ? 0.15 : 0.5;
          a.root.position.x -= nx * push * 2 * (1 - wa);
          a.root.position.z -= nz * push * 2 * (1 - wa);
          b.root.position.x += nx * push * 2 * wa;
          b.root.position.z += nz * push * 2 * wa;
        }
      }
    }
    // 主角与敌人相互推开
    if (p.state !== 'dead') {
      const canPushPlayer = p.state !== 'exec';
      for (const e of list) {
        if (e.removed || e.state === 'dead' || e.state === 'spawn' || e.state === 'execute') continue;
        const dx = p.pos.x - e.root.position.x;
        const dz = p.pos.z - e.root.position.z;
        const minD = e.radius + 0.52;
        const d = Math.hypot(dx, dz);
        if (d < minD) {
          const nx = d > 0.0001 ? dx / d : 1;
          const nz = d > 0.0001 ? dz / d : 0;
          const push = minD - d;
          const enemyShare = e.isBoss ? 0.25 : 0.45;
          if (canPushPlayer) {
            p.pos.x += nx * push * (1 - enemyShare);
            p.pos.z += nz * push * (1 - enemyShare);
          }
          e.root.position.x -= nx * push * enemyShare;
          e.root.position.z -= nz * push * enemyShare;
        }
      }
      if (canPushPlayer) {
        // 玩家最终边界
        const rad = Math.hypot(p.pos.x, p.pos.z);
        if (rad > ARENA_LIMIT) {
          p.pos.x *= ARENA_LIMIT / rad;
          p.pos.z *= ARENA_LIMIT / rad;
        }
        p.rig.root.position.x = p.pos.x;
        p.rig.root.position.z = p.pos.z;
      }
    }
  }

  resolveEnemyMelee(enemy, range, arc, damage) {
    const p = this.player;
    if (p.state === 'dead' || this.state !== 'playing') return false;
    const dx = p.pos.x - enemy.root.position.x;
    const dz = p.pos.z - enemy.root.position.z;
    const d = Math.hypot(dx, dz);
    if (d > range + 0.32) return false;
    const ang = Math.abs(angleDiff(Math.atan2(dx, dz), enemy.yaw));
    if (ang > arc / 2 + 0.26) return false;
    return this._receiveEnemyHit(damage, enemy.root.position, { knock: 5.0, id: 'melee' });
  }

  resolveEnemyDash(enemy, damage) {
    if (this.player.state === 'dead' || this.state !== 'playing') return false;
    return this._receiveEnemyHit(damage, enemy.root.position, { knock: 8.5, id: 'dash' });
  }

  resolveEnemyShock(enemy, radius, damage) {
    const p = this.player;
    if (p.state === 'dead' || this.state !== 'playing') return false;
    const d = Math.hypot(p.pos.x - enemy.root.position.x, p.pos.z - enemy.root.position.z);
    if (d > radius + 0.2) return false;
    return this._receiveEnemyHit(damage, enemy.root.position, { knock: 9.5, id: 'shock' });
  }

  _receiveEnemyHit(damage, sourcePos, opts = {}) {
    const p = this.player;
    if (p.state === 'dead' || this.state !== 'playing') return false;

    if (p.invuln > 0) {
      // 在无敌帧内贴近攻击 = 完美闪避
      if (p.state === 'dodge' && p.dodgeJust > 0.015 && p.perfectCd <= 0) {
        this._perfectDodge();
      }
      return false;
    }

    p.hp -= damage;
    p.hurtFlash = 1;
    p.invuln = 0.55;
    p.hitTimer = 0.28;
    p.combo = 0;
    p.comboTimer = 0;
    p.attack = null;
    p.hitSet = null;
    p.nextCombo = 0;
    p.chainTimer = 0;
    p.heavySpawned = false;
    if (p.state === 'attack' || p.state === 'heavy') {
      p.state = 'idle';
      p.stateTime = 0;
    }

    let dx = p.pos.x - sourcePos.x;
    let dz = p.pos.z - sourcePos.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    // 受击方向换算到角色本地，用于侧身踉跄动画
    p.hitSide = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
    p.knock.x += dx * (opts.knock || 5.5);
    p.knock.z += dz * (opts.knock || 5.5);

    this.shake = Math.max(this.shake, 0.72);
    this.freezeTimer = Math.max(this.freezeTimer, 0.045);

    this.effects.spawnSparks({
      position: p.pos,
      color: 0xff7658,
      count: 10,
      speed: 5.5,
      life: 0.4,
      gravity: 10,
      size: 0.12,
      y: 1.25,
    });
    this.effects.addArc({
      position: p.pos,
      yaw: Math.atan2(-dx, -dz),
      radius: 2.2,
      arc: 1.4,
      inner: 0.45,
      color: 0xff4a32,
      y: 1.05,
      intensity: 1.6,
      life: 0.22,
      offset: 0,
    });

    if (this.audio) this.audio.hurt();
    this.emit('playerHit', { damage: Math.round(damage) });
    this.emit('float', {
      text: `-${Math.round(damage)}`,
      pos: new THREE.Vector3(p.pos.x, p.pos.y + 2.35, p.pos.z),
      type: 'hurt',
      life: 0.9,
    });

    if (p.hp <= 0) {
      p.hp = 0;
      this._playerDie();
    }
    return true;
  }

  _perfectDodge() {
    const p = this.player;
    p.qi = Math.min(p.maxQi, p.qi + 18);
    p.perfectCd = 0.85;
    p.dodgeJust = 0;
    this.slowmoTimer = 0.62;
    this.score += 50;
    this.shake = Math.max(this.shake, 0.18);

    this.effects.addRing({ position: p.pos, color: 0x8ff0ff, from: 0.5, to: 3.6, life: 0.5, y: 0.08, intensity: 2.4 });
    this.effects.addRing({ position: p.pos, color: 0xffffff, from: 0.3, to: 2.2, life: 0.36, y: 0.09, intensity: 1.4, delay: 0.05 });
    this.effects.spawnSparks({
      position: p.pos,
      color: 0xb7fff5,
      count: 18,
      speed: 7.5,
      life: 0.6,
      gravity: 1.5,
      size: 0.13,
      y: 1.25,
    });
    if (this.audio) this.audio.perfect();
    this.emit('perfectDodge');
    this.emit('float', {
      text: '完美闪避',
      pos: new THREE.Vector3(p.pos.x, p.pos.y + 2.55, p.pos.z),
      type: 'heal',
      life: 1.15,
    });
  }

  _playerDie() {
    const p = this.player;
    p.state = 'dead';
    p.deadT = 0;
    p.invuln = 99;
    p.combo = 0;
    this.pendingDefeat = true;
    this.deathTimer = 1.75;
    this.slowmoTimer = 0.9;
    this.shake = Math.max(this.shake, 0.9);
    this.emit('playerDeath');
  }

  onEnemyDeath(enemy) {
    const p = this.player;
    this.kills++;

    if (enemy.isBoss) {
      this.score += enemy.spec.score;
      this.slowmoTimer = Math.max(this.slowmoTimer, 1.0);
      this.freezeTimer = Math.max(this.freezeTimer, 0.08);
      this.shake = Math.max(this.shake, 1.0);
      this.effects.addRing({ position: enemy.root.position, color: 0xff4a2e, from: 0.6, to: 8.0, life: 1.0, y: 0.08, intensity: 2.4 });
      this.effects.addRing({ position: enemy.root.position, color: 0xffc080, from: 0.3, to: 5.2, life: 0.8, y: 0.09, intensity: 1.6, delay: 0.12 });
      this.effects.spawnSparks({
        position: enemy.root.position,
        color: 0xffa05a,
        count: 44,
        speed: 10,
        life: 0.95,
        gravity: 8,
        size: 0.17,
        y: 1.6,
      });
      this.effects.addFlash({ position: enemy.root.position, color: 0xffd9a0, size: 5.0, life: 0.3, y: 2.0, intensity: 2.0 });
      if (this.audio) this.audio.enemyDie();
      this.emit('enemyDeath', { enemy, boss: true });
      this.emit('float', {
        text: '破',
        pos: new THREE.Vector3(enemy.root.position.x, enemy.root.position.y + 3.6, enemy.root.position.z),
        type: 'gold',
        life: 1.4,
      });

      // 树倒猢狲散
      for (const other of this.enemies) {
        if (other === enemy || other.removed || other.state === 'dead') continue;
        other._releaseToken(this.ctx);
        other._clearTelegraph();
        other.hp = 0;
        other._die(this.ctx);
      }
      this.wavePhase = 'victory';
      this.waveTimer = 2.0;
      this.emit('bossDefeated');
    } else {
      const bonus = Math.round(enemy.spec.score * (1 + Math.min(p.combo, 20) * 0.05));
      this.score += bonus;
      p.qi = Math.min(p.maxQi, p.qi + 7);
      this.shake = Math.max(this.shake, 0.2);
      this.effects.addRing({
        position: enemy.root.position,
        color: 0xa9eaff,
        from: 0.3,
        to: enemy.kind === 'blade' ? 2.4 : 1.9,
        life: 0.45,
        y: 0.08,
        intensity: 1.4,
      });
      this.effects.spawnSparks({
        position: enemy.root.position,
        color: 0xffc58a,
        count: 12,
        speed: 5,
        life: 0.55,
        gravity: 8,
        size: 0.12,
        y: 1.0,
      });
      if (this.audio) this.audio.enemyDie();
      this.emit('enemyDeath', { enemy, boss: false });
    }
  }
}
