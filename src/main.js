import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld } from './world.js';
import { Effects } from './effects.js';
import { AudioEngine } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game.js';

/* =========================================================
   渲染器与后期
   ========================================================= */

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 340);
camera.position.set(-7.4, 2.75, 12.8);

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
composer.setSize(window.innerWidth, window.innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.46, 0.62, 0.86);
composer.addPass(bloomPass);
const outputPass = new OutputPass();
composer.addPass(outputPass);

/* =========================================================
   系统实例
   ========================================================= */

const ui = new UI();
const audio = new AudioEngine();
let world = null;
try {
  world = createWorld(scene, renderer);
} catch (err) {
  console.error('场景构建失败', err);
}
const effects = new Effects(scene);

const isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const isTouch = (isCoarse || (('ontouchstart' in window) && navigator.maxTouchPoints > 0)) && !window.matchMedia('(pointer: fine)').matches;
if (isTouch) {
  document.body.classList.add('is-touch');
  const tip = document.getElementById('title-device-tip');
  if (tip) tip.textContent = '左侧摇杆移动转向 · 滑动画面转镜头 · 锁定键自动索敌';
}

const input = {
  forward: 0,
  right: 0,
  sprint: false,
  attack: false,
  heavy: false,
  dodge: false,
  exec: false,
  camYaw: 0,
  camPitch: 0.36,
  srcF: 0,
  srcR: 0,
};

const keys = new Set();
const touch = {
  joyActive: false,
  joyId: null,
  x: 0,
  y: 0,
  lookId: null,
  lookX: 0,
  lookY: 0,
};

let paused = false;
let endShown = false;
let pointerWasLocked = false;
let lockPausedAt = -9999;
let titleTime = 0;

const game = new Game({
  scene,
  camera,
  effects,
  audio,
  world,
  input,
  hooks: { onEvent: handleEvent },
});

/* =========================================================
   相机
   ========================================================= */

const TITLE_CAM = new THREE.Vector3(-7.4, 2.78, 12.8);
const TITLE_LOOK = new THREE.Vector3(-4.1, 4.1, -11);
const followLook = TITLE_LOOK.clone();
const _target = new THREE.Vector3();
const _desired = new THREE.Vector3();
let currentFov = 52;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function titleCamera(dt) {
  titleTime += dt;
  const t = titleTime;
  camera.position.set(
    TITLE_CAM.x + Math.sin(t * 0.11) * 0.55,
    TITLE_CAM.y + Math.sin(t * 0.17 + 1.2) * 0.12,
    TITLE_CAM.z + Math.cos(t * 0.09) * 0.35
  );
  camera.lookAt(
    TITLE_LOOK.x + Math.sin(t * 0.07) * 0.3,
    TITLE_LOOK.y + Math.sin(t * 0.13) * 0.12,
    TITLE_LOOK.z
  );
  if (Math.abs(currentFov - 50) > 0.01) {
    currentFov = 50;
    camera.fov = 51.5;
    camera.updateProjectionMatrix();
  }
}

function snapFollowCamera() {
  const p = game.player;
  _target.set(p.pos.x, p.pos.y + 1.55, p.pos.z);
  const dist = 8.4;
  const hd = Math.cos(input.camPitch) * dist;
  _desired.set(
    _target.x + Math.sin(input.camYaw) * hd,
    _target.y + Math.sin(input.camPitch) * dist + 0.45,
    _target.z + Math.cos(input.camYaw) * hd
  );
  camera.position.copy(_desired);
  followLook.copy(_target);
  camera.lookAt(followLook);
}

function followCamera(dt, snap = false) {
  const p = game.player;

  // 键盘转动镜头（自由环绕；锁定索敌时镜头自动跟背）
  if (!isTouch && game.state === 'playing' && !paused && !game.lockOn) {
    if (keys.has('KeyQ')) input.camYaw += dt * 2.5;
    if (keys.has('KeyE')) input.camYaw -= dt * 2.5;
  }

  // 自动索敌：镜头转到角色背后，从上往下约 45° 看向前方
  if (game.lockOn && game.state === 'playing' && !paused) {
    const behind = p.yaw + Math.PI;
    input.camYaw += angleDelta(behind, input.camYaw) * (1 - Math.exp(-5.5 * dt));
    input.camPitch += (Math.PI / 4 - input.camPitch) * (1 - Math.exp(-4.2 * dt));
  }

  _target.set(p.pos.x, p.pos.y + 1.55, p.pos.z);
  const dist = game.lockOn ? 8.8 : 8.4;
  const hd = Math.cos(input.camPitch) * dist;
  _desired.set(
    _target.x + Math.sin(input.camYaw) * hd,
    _target.y + Math.sin(input.camPitch) * dist + 0.45,
    _target.z + Math.cos(input.camYaw) * hd
  );

  const kPos = 1 - Math.exp(-14 * dt);
  const kLook = 1 - Math.exp(-20 * dt);
  if (snap) {
    camera.position.copy(_desired);
    followLook.copy(_target);
  } else {
    camera.position.lerp(_desired, kPos);
    followLook.lerp(_target, kLook);
  }

  // 镜头震动
  if (game.shake > 0.003) {
    const s = game.shake;
    camera.position.x += (Math.random() - 0.5) * s * 0.42;
    camera.position.y += (Math.random() - 0.5) * s * 0.3;
    camera.position.z += (Math.random() - 0.5) * s * 0.42;
    followLook.x += (Math.random() - 0.5) * s * 0.16;
    followLook.y += (Math.random() - 0.5) * s * 0.12;
  }

  camera.lookAt(followLook);

  // 视野变化
  const sprinting = game.player.state === 'run' && input.sprint && (input.forward !== 0 || input.right !== 0);
  const targetFov = 52 + (sprinting ? 4 : 0) + (game.player.state === 'dodge' ? 2 : 0) - (game.player.state === 'exec' ? 4 : 0);
  const newFov = currentFov + (targetFov - currentFov) * (1 - Math.exp(-5 * dt));
  if (Math.abs(newFov - currentFov) > 0.01) {
    currentFov = newFov;
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }
}

/* =========================================================
   事件分发
   ========================================================= */

function handleEvent(type, payload) {
  switch (type) {
    case 'runStart': {
      endShown = false;
      paused = false;
      ui.setLock(false);
      break;
    }
    case 'lockChange': {
      ui.setLock(payload.on);
      break;
    }
    case 'waveIntro': {
      ui.announce({
        kicker: payload.kicker,
        title: payload.title,
        sub: payload.sub,
        tone: payload.index === 2 ? 'danger' : '',
        duration: 0.85,
      });
      break;
    }
    case 'waveClear': {
      ui.announce({
        kicker: '此战告捷',
        title: '调息 · 再战',
        sub: '气血与真气已回复',
        tone: 'jade',
        duration: 2.35,
      });
      break;
    }
    case 'bossEnrage': {
      ui.announce({
        kicker: '血衣楼主 · 狂怒',
        title: '血衣狂怒',
        sub: '赤目已睁 · 当心震地气浪',
        tone: 'danger',
        duration: 2.1,
      });
      audio.bossRoar();
      game.shake = Math.max(game.shake, 0.7);
      break;
    }
    case 'bossDefeated': {
      ui.announce({
        kicker: '终章 · 血衣已败',
        title: '月落江湖',
        sub: '一剑霜寒 · 夜雨初歇',
        tone: 'jade',
        duration: 2.0,
      });
      break;
    }
    case 'float': {
      ui.spawnFloat(payload.text, payload.pos, payload.type, payload.life || 0.9);
      break;
    }
    case 'heavyCast': {
      ui.flashHeavy();
      break;
    }
    case 'dodge': {
      ui.flashDodge();
      break;
    }
    case 'noQi': {
      audio.noQi();
      const p = game.player;
      ui.spawnFloat('真气不足', new THREE.Vector3(p.pos.x, p.pos.y + 2.55, p.pos.z), 'whiff', 0.85);
      break;
    }
    case 'perfectDodge': {
      break;
    }
    case 'playerDeath': {
      clearKeys();
      input.attack = false;
      input.heavy = false;
      input.dodge = false;
      input.exec = false;
      break;
    }
    case 'victory':
    case 'defeat': {
      endShown = true;
      clearKeys();
      input.attack = false;
      input.heavy = false;
      input.dodge = false;
      input.exec = false;
      paused = false;
      ui.setTouchVisible(false);
      ui.setHudVisible(false);
      document.body.classList.remove('is-playing');
      ui.showEnd(payload, true);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch (e) {
          /* ignore */
        }
      }
      break;
    }
    default:
      break;
  }
}

/* =========================================================
   指针锁定 / 暂停 / 流程
   ========================================================= */

function clearKeys() {
  keys.clear();
  touch.joyActive = false;
  touch.joyId = null;
  touch.x = 0;
  touch.y = 0;
  const stick = document.getElementById('joystick-stick');
  if (stick) stick.style.transform = '';
}

function requestLock() {
  if (isTouch) return;
  if (document.pointerLockElement === canvas) return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch (e) {
    /* 浏览器不支持或拒绝时，仍可用键盘与点击操作 */
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    pointerWasLocked = true;
  } else {
    if (pointerWasLocked && game.state === 'playing' && !paused && !endShown) {
      lockPausedAt = performance.now();
      pauseGame(true);
    }
    pointerWasLocked = false;
  }
});

document.addEventListener('pointerlockerror', () => {
  pointerWasLocked = false;
});

function pauseGame(fromLock = false) {
  if (game.state !== 'playing' || paused || endShown) return;
  paused = true;
  clearKeys();
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;
  input.forward = 0;
  input.right = 0;
  ui.showPause(true);
  ui.setTouchVisible(false);
  if (!fromLock && document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (e) {
      /* ignore */
    }
  }
}

function resumeGame() {
  if (game.state !== 'playing' || !paused) return;
  paused = false;
  clearKeys();
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;
  ui.showPause(false);
  if (isTouch) ui.setTouchVisible(true);
  else requestLock();
  audio.resume();
}

function startFromTitle() {
  if (game.state === 'playing' && !endShown) return;
  audio.init();
  audio.uiClick();
  audio.resume();
  ui.showHowto(false);
  ui.hideTitle();
  ui.setHudVisible(true);
  ui.clearFloats();
  document.body.classList.add('is-playing');
  input.camYaw = 0;
  input.camPitch = 0.36;
  paused = false;
  endShown = false;
  clearKeys();
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;
  game.startRun();
  if (isTouch) ui.setTouchVisible(true);
  else requestLock();
}

function restartRun(snap = true) {
  audio.init();
  audio.resume();
  ui.showPause(false);
  ui.showEnd(null, false);
  ui.clearFloats();
  paused = false;
  endShown = false;
  ui.setHudVisible(true);
  document.body.classList.add('is-playing');
  clearKeys();
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;
  input.camYaw = 0;
  input.camPitch = 0.36;
  game.startRun();
  if (snap) snapFollowCamera();
  if (isTouch) ui.setTouchVisible(true);
  else requestLock();
}

function goTitle() {
  ui.showPause(false);
  ui.showHowto(false);
  ui.showEnd(null, false);
  ui.clearFloats();
  ui.setHudVisible(false);
  ui.setTouchVisible(false);
  ui.showTitle();
  document.body.classList.remove('is-playing');
  paused = false;
  endShown = false;
  clearKeys();
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;
  input.camYaw = 0;
  input.camPitch = 0.36;
  if (document.pointerLockElement === canvas) {
    try {
      document.exitPointerLock();
    } catch (e) {
      /* ignore */
    }
  }
  game.returnToTitle();
  titleTime = 0;
  followLook.copy(TITLE_LOOK);
  audio.setIntensity(0);
  if (world) world.update(0.016);
}

/* =========================================================
   键鼠输入
   ========================================================= */

const MOVE_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]);

function canControl() {
  return game.state === 'playing' && !paused && !endShown;
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (MOVE_CODES.has(code) || code === 'Space') e.preventDefault();

  if (code === 'Escape') {
    if (!ui.el.howto.classList.contains('is-hidden')) {
      ui.showHowto(false);
      return;
    }
    if (paused && game.state === 'playing') {
      // 某些浏览器在退出指针锁定时也会派发 Esc，短时间内忽略以免刚暂停又恢复
      if (performance.now() - lockPausedAt > 320) resumeGame();
    } else if (canControl()) {
      pauseGame();
    }
    return;
  }

  if (code === 'KeyP') {
    if (e.repeat) return;
    if (paused && game.state === 'playing') resumeGame();
    else if (canControl()) pauseGame();
    return;
  }

  if (MOVE_CODES.has(code)) {
    keys.add(code);
    return;
  }

  if (!canControl() || e.repeat) return;

  if (code === 'KeyJ') {
    input.attack = true;
  } else if (code === 'KeyK') {
    input.heavy = true;
  } else if (code === 'KeyF') {
    input.exec = true;
  } else if (code === 'Space') {
    input.dodge = true;
  } else if (code === 'KeyR') {
    toggleLock();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  clearKeys();
  if (game.state === 'playing' && !paused && !endShown) pauseGame();
});

canvas.addEventListener('mousedown', (e) => {
  if (!canControl()) return;
  e.preventDefault();
  audio.resume();
  if (!isTouch && document.pointerLockElement !== canvas) requestLock();
  if (e.button === 0) input.attack = true;
  else if (e.button === 2) input.heavy = true;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (!canControl()) return;
  // 锁定索敌时镜头自动跟随，不再手动转镜头
  if (game.lockOn) return;
  input.camYaw -= e.movementX * 0.004;
  input.camPitch = clamp(input.camPitch + e.movementY * 0.0032, 0.1, 1.02);
});

/* =========================================================
   触屏控制
   ========================================================= */

const joystick = document.getElementById('joystick');
const joystickStick = document.getElementById('joystick-stick');
const MAX_JOY = 44;

function updateJoystick(e) {
  const rect = joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > MAX_JOY) {
    dx = (dx / len) * MAX_JOY;
    dy = (dy / len) * MAX_JOY;
  }
  touch.x = dx / MAX_JOY;
  touch.y = dy / MAX_JOY;
  joystickStick.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
}

if (joystick) {
  joystick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touch.joyActive = true;
    touch.joyId = e.pointerId;
    try {
      joystick.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    updateJoystick(e);
  });
  joystick.addEventListener('pointermove', (e) => {
    if (!touch.joyActive || e.pointerId !== touch.joyId) return;
    e.preventDefault();
    updateJoystick(e);
  });
  const endJoy = (e) => {
    if (e.pointerId !== touch.joyId) return;
    touch.joyActive = false;
    touch.joyId = null;
    touch.x = 0;
    touch.y = 0;
    joystickStick.style.transform = '';
  };
  joystick.addEventListener('pointerup', endJoy);
  joystick.addEventListener('pointercancel', endJoy);
}

function toggleLock() {
  if (!canControl()) return;
  audio.resume();
  audio.uiClick();
  game.setLockOn(!game.lockOn);
}

document.querySelectorAll('[data-touch]').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!canControl()) return;
    audio.resume();
    const act = btn.dataset.touch;
    if (act === 'attack') input.attack = true;
    else if (act === 'heavy') input.heavy = true;
    else if (act === 'dodge') input.dodge = true;
    else if (act === 'exec') input.exec = true;
    else if (act === 'lock') toggleLock();
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

// 在画面空白处滑动来转动镜头
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch' || !canControl()) return;
  touch.lookId = e.pointerId;
  touch.lookX = e.clientX;
  touch.lookY = e.clientY;
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch' || touch.lookId !== e.pointerId || !canControl()) return;
  const dx = e.clientX - touch.lookX;
  const dy = e.clientY - touch.lookY;
  touch.lookX = e.clientX;
  touch.lookY = e.clientY;
  // 锁定索敌时镜头自动跟随；关闭后滑动屏幕自由环绕角色
  if (game.lockOn) return;
  input.camYaw -= dx * 0.01;
  input.camPitch = clamp(input.camPitch + dy * 0.007, 0.1, 1.02);
});
const endLook = (e) => {
  if (e.pointerId === touch.lookId) touch.lookId = null;
};
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

/* =========================================================
   界面按钮
   ========================================================= */

document.getElementById('start-btn').addEventListener('click', startFromTitle);

document.getElementById('howto-btn').addEventListener('click', () => {
  audio.init();
  audio.uiClick();
  ui.showHowto(true);
});
document.getElementById('howto-close').addEventListener('click', () => {
  audio.uiClick();
  ui.showHowto(false);
});
document.getElementById('howto-ok').addEventListener('click', () => {
  audio.uiClick();
  ui.showHowto(false);
});
document.getElementById('howto-modal').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) ui.showHowto(false);
});

document.getElementById('pause-btn').addEventListener('click', () => {
  audio.uiClick();
  pauseGame();
});
document.getElementById('resume-btn').addEventListener('click', () => {
  audio.uiClick();
  resumeGame();
});
document.getElementById('restart-btn').addEventListener('click', () => {
  audio.uiClick();
  restartRun(true);
});
document.getElementById('quit-btn').addEventListener('click', () => {
  audio.uiClick();
  goTitle();
});
document.getElementById('again-btn').addEventListener('click', () => {
  audio.uiClick();
  restartRun(true);
});
document.getElementById('end-quit-btn').addEventListener('click', () => {
  audio.uiClick();
  goTitle();
});

document.getElementById('lock-btn').addEventListener('click', toggleLock);

document.getElementById('mute-btn').addEventListener('click', () => {
  audio.init();
  const next = !audio.muted;
  audio.setMuted(next);
  ui.setMute(next);
});

window.addEventListener('pointerdown', () => audio.init(), { once: true, capture: true });
window.addEventListener('keydown', () => audio.init(), { once: true, capture: true });

/* =========================================================
   尺寸变化
   ========================================================= */

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

/* =========================================================
   主循环
   ========================================================= */

let lastFrameTime = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const rawDt = Math.max(0, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  const dt = Math.min(rawDt, 0.05);

  // 汇总输入
  let f = 0;
  let r = 0;
  if (!isTouch) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  } else {
    input.sprint = false;
  }
  if (touch.joyActive) {
    f += -touch.y;
    r += touch.x;
  }
  input.forward = f;
  input.right = r;

  const running = game.state === 'playing' || game.state === 'victory' || game.state === 'defeat';
  const active = !paused;

  if (active && world) world.update(dt);
  if (active) {
    game.update(dt);
    effects.update(dt, camera);
  }

  // 边沿输入在每帧末清空，避免暂停时积压
  input.attack = false;
  input.heavy = false;
  input.dodge = false;
  input.exec = false;

  // 相机
  if (game.state === 'title') {
    titleCamera(dt);
  } else {
    followCamera(dt);
  }

  // HUD
  if (running) {
    ui.renderHud(game.getHudState());
  }
  ui.updateFloats(dt, camera);

  composer.render();
}

// 暴露调试句柄
window.__wuxia = {
  game,
  input,
  ui,
  audio,
  camera,
  renderer,
  scene,
  effects,
  world,
  pauseGame,
  resumeGame,
  startFromTitle,
  goTitle,
  restartRun,
  snapFollowCamera,
  followCamera,
  get paused() {
    return paused;
  },
  get endShown() {
    return endShown;
  },
};

// 初始镜头
titleCamera(0.0001);
ui.setMute(audio.muted);
frame();
