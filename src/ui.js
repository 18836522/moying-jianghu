import * as THREE from 'three';

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const waveNames = ['第一重', '第二重', '终重'];

export class UI {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      title: $('title-screen'),
      howto: $('howto-modal'),
      pause: $('pause-screen'),
      end: $('end-screen'),
      touch: $('touch-controls'),
      floatLayer: $('floating-layer'),
      announce: $('announce'),
      announceKicker: $('announce-kicker'),
      announceTitle: $('announce-title'),
      announceSub: $('announce-sub'),
      hpFill: $('hp-fill'),
      hpText: $('hp-text'),
      qiFill: $('qi-fill'),
      qiText: $('qi-text'),
      lowHp: $('low-hp'),
      hurt: $('hurt-vignette'),
      wavePill: document.querySelector('.wave-pill'),
      waveIndex: $('wave-index'),
      waveName: $('wave-name'),
      enemyLeft: $('enemy-left'),
      enemyCount: $('enemy-count'),
      bossBar: $('boss-bar'),
      bossFill: $('boss-fill'),
      bossRage: $('boss-rage'),
      scoreText: $('score-text'),
      timeText: $('time-text'),
      combo: $('combo'),
      comboNum: $('combo-num'),
      comboBonus: $('combo-bonus'),
      skillHeavy: $('skill-heavy'),
      skillDodge: $('skill-dodge'),
      execPrompt: $('exec-prompt'),
      touchExec: document.querySelector('[data-touch="exec"]'),
      touchLock: document.querySelector('[data-touch="lock"]'),
      lockBtn: $('lock-btn'),
      muteBtn: $('mute-btn'),
      fade: $('fade'),
      endPanel: document.querySelector('.end-panel'),
      endEyebrow: $('end-eyebrow'),
      endTitle: $('end-title'),
      endSub: $('end-sub'),
      endStats: {
        time: $('end-time'),
        score: $('end-score'),
        combo: $('end-combo'),
        kills: $('end-kills'),
      },
    };

    this.floats = [];
    this._v = new THREE.Vector3();
    this._cache = {};
    this._announceTimer = 0;
    this._announceHide = 0;
    this._wavePillTimer = 0;
    this._heavyFlashTimer = 0;
    this._titleTimer = 0;
  }

  /* ---------- 屏幕切换 ---------- */

  hideTitle() {
    const el = this.el.title;
    el.classList.add('is-leaving');
    el.setAttribute('aria-hidden', 'true');
    // 保底：即使过渡动画因低帧率未推进完，也要在短时间内彻底隐藏标题
    clearTimeout(this._titleTimer);
    this._titleTimer = setTimeout(() => {
      if (el.classList.contains('is-leaving')) el.style.display = 'none';
    }, 460);
  }

  showTitle() {
    // 返回标题时立即显示，不依赖过渡动画的帧进度
    clearTimeout(this._titleTimer);
    this.el.title.style.transition = 'none';
    this.el.title.style.display = '';
    this.el.title.classList.remove('is-leaving');
    this.el.title.removeAttribute('aria-hidden');
    void this.el.title.offsetWidth;
    this.el.title.style.transition = '';
  }

  setHudVisible(visible) {
    this.el.hud.classList.toggle('is-hidden', !visible);
    if (visible) {
      this.el.hud.style.animation = 'none';
      void this.el.hud.offsetWidth;
      this.el.hud.style.animation = '';
    } else {
      this.el.execPrompt.classList.add('is-hidden');
      if (this.el.touchExec) this.el.touchExec.classList.remove('is-ready');
      this._cache.execReady = undefined;
    }
  }

  showHowto(show) {
    this.el.howto.classList.toggle('is-hidden', !show);
  }

  showPause(show) {
    this.el.pause.classList.toggle('is-hidden', !show);
    this.el.pause.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  showEnd(data, show = true) {
    if (!show) {
      this.el.end.classList.add('is-hidden');
      return;
    }
    const win = data.victory;
    this.clearFloats();
    this.el.announce.classList.remove('show', 'is-fading');
    this.el.endPanel.classList.toggle('is-defeat', !win);
    this.el.endEyebrow.textContent = win ? '终章 · 月落江湖' : '折剑 · 夜雨未歇';
    this.el.endTitle.textContent = win ? '名动江湖' : '胜败兵家常事';
    this.el.endSub.textContent = win ? '血衣楼主已败，月下剑影长留。' : '血衣未冷，再提剑来。';
    this.el.endStats.time.textContent = fmtTime(data.time);
    this.el.endStats.score.textContent = String(data.score);
    this.el.endStats.combo.textContent = `${data.maxCombo} 连`;
    this.el.endStats.kills.textContent = `${data.kills} 人`;
    this.el.end.classList.remove('is-hidden');
    this.el.end.setAttribute('aria-hidden', 'false');
  }

  setTouchVisible(visible) {
    this.el.touch.classList.toggle('is-hidden', !visible);
  }

  fade(on) {
    this.el.fade.classList.toggle('show', !!on);
  }

  /* ---------- 宣告 ---------- */

  announce({ kicker = '', title = '', sub = '', tone = '', duration = 2.6 }) {
    const a = this.el.announce;
    this.el.announceKicker.textContent = kicker;
    this.el.announceTitle.textContent = title;
    this.el.announceSub.textContent = sub;
    a.classList.remove('show', 'is-fading', 'tone-danger', 'tone-jade');
    if (tone) a.classList.add(`tone-${tone}`);
    a.style.setProperty('--announce-dur', `${duration}s`);
    void a.offsetWidth;
    a.classList.add('show');
    clearTimeout(this._announceTimer);
    clearTimeout(this._announceHide);
    this._announceTimer = setTimeout(() => {
      a.classList.add('is-fading');
    }, Math.max(200, duration * 1000 - 330));
    this._announceHide = setTimeout(() => {
      a.classList.remove('show', 'is-fading');
    }, duration * 1000 + 40);
  }

  flashHeavy() {
    const el = this.el.skillHeavy;
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    clearTimeout(this._heavyFlashTimer);
    this._heavyFlashTimer = setTimeout(() => el.classList.remove('is-flash'), 520);
  }

  flashDodge() {
    const el = this.el.skillDodge;
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    setTimeout(() => el.classList.remove('is-flash'), 420);
  }

  setMute(muted) {
    this.el.muteBtn.classList.toggle('muted', muted);
    this.el.muteBtn.textContent = muted ? '静' : '音';
  }

  setLock(on) {
    if (this.el.lockBtn) {
      this.el.lockBtn.classList.toggle('active', !!on);
      this.el.lockBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (this.el.touchLock) {
      this.el.touchLock.classList.toggle('is-active', !!on);
      this.el.touchLock.textContent = on ? '已锁' : '锁定';
    }
  }

  /* ---------- HUD 同步 ---------- */

  renderHud(h) {
    const c = this._cache;

    if (c.hp !== h.hp) {
      c.hp = h.hp;
      const pct = Math.max(0, Math.min(100, (h.hp / h.maxHp) * 100));
      this.el.hpFill.style.width = `${pct}%`;
      this.el.hpText.textContent = `${Math.ceil(Math.max(0, h.hp))} / ${h.maxHp}`;
      this.el.lowHp.classList.toggle('active', h.hp > 0 && h.hp / h.maxHp < 0.32);
    }
    if (c.hurt !== h.hurt) {
      c.hurt = h.hurt;
      this.el.hurt.style.opacity = String(Math.max(0, Math.min(1, h.hurt)));
    }
    if (c.qi !== h.qi) {
      c.qi = h.qi;
      const pct = Math.max(0, Math.min(100, (h.qi / h.maxQi) * 100));
      this.el.qiFill.style.width = `${pct}%`;
      this.el.qiText.textContent = `${Math.floor(h.qi)}`;
    }
    if (c.heavyCool !== h.heavyCool) {
      c.heavyCool = h.heavyCool;
      this.el.skillHeavy.classList.toggle('is-cooling', h.heavyCool);
    }
    if (c.execReady !== h.execReady) {
      c.execReady = h.execReady;
      this.el.execPrompt.classList.toggle('is-hidden', !h.execReady);
      if (this.el.touchExec) this.el.touchExec.classList.toggle('is-ready', h.execReady);
    }
    if (c.score !== h.score) {
      c.score = h.score;
      this.el.scoreText.textContent = String(h.score).padStart(4, '0');
    }
    if (c.time !== h.time) {
      c.time = h.time;
      this.el.timeText.textContent = fmtTime(h.time);
    }
    if (c.wave !== h.waveLabel || c.waveName !== h.waveName) {
      c.wave = h.waveLabel;
      c.waveName = h.waveName;
      this.el.waveIndex.textContent = h.waveLabel;
      this.el.waveName.textContent = h.waveName;
      const pill = this.el.wavePill;
      if (pill) {
        clearTimeout(this._wavePillTimer);
        pill.classList.remove('is-fading');
        pill.style.transition = 'none';
        void pill.offsetWidth;
        pill.style.transition = '';
        this._wavePillTimer = setTimeout(() => pill.classList.add('is-fading'), 500);
      }
    }
    if (c.remaining !== h.remaining) {
      c.remaining = h.remaining;
      this.el.enemyCount.textContent = String(h.remaining);
      this.el.enemyLeft.style.visibility = h.bossActive ? 'hidden' : 'visible';
    }

    // 首领血条
    const boss = h.boss;
    if (boss) {
      if (c.bossShown !== true) {
        c.bossShown = true;
        this.el.bossBar.classList.remove('is-hidden');
      }
      const bp = Math.max(0, (boss.hp / boss.maxHp) * 100);
      if (c.bossHp !== Math.round(bp * 10)) {
        c.bossHp = Math.round(bp * 10);
        this.el.bossFill.style.width = `${bp}%`;
      }
      if (c.bossEnraged !== boss.enraged) {
        c.bossEnraged = boss.enraged;
        this.el.bossBar.classList.toggle('enraged', boss.enraged);
      }
    } else if (c.bossShown !== false) {
      c.bossShown = false;
      this.el.bossBar.classList.add('is-hidden');
    }

    // 连斩
    const combo = h.combo;
    const showCombo = combo >= 2;
    if (c.comboVisible !== showCombo) {
      c.comboVisible = showCombo;
      this.el.combo.classList.toggle('visible', showCombo);
    }
    if (showCombo) {
      if (c.combo !== combo) {
        c.combo = combo;
        this.el.comboNum.textContent = String(combo);
        const tier = combo >= 12 ? 4 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1;
        this.el.combo.dataset.tier = String(tier);
        this.el.comboBonus.textContent = tier === 4 ? '月下无双' : tier === 3 ? '人剑合一' : tier === 2 ? '气贯长虹' : '剑势渐起';
        const el = this.el.combo;
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
      }
    } else if (c.combo !== 0) {
      c.combo = 0;
    }
  }

  /* ---------- 飘字 ---------- */

  spawnFloat(text, worldPos, type = 'light', life = 0.9) {
    if (this.floats.length > 16) {
      const old = this.floats.shift();
      old.el.remove();
    }
    const el = document.createElement('span');
    el.className = `float-text ${type}`;
    el.textContent = text;
    this.el.floatLayer.appendChild(el);
    this.floats.push({
      el,
      pos: worldPos.clone(),
      age: 0,
      life: Math.min(life, 1.3),
      drift: (Math.random() - 0.5) * 40,
      rise: type === 'exec' ? 78 : type === 'heavy' || type === 'gold' ? 66 : type === 'heal' ? 54 : 48,
      pop: type === 'exec' ? 1.36 : type === 'heavy' || type === 'hurt' ? 1.2 : 1.06,
    });
  }

  updateFloats(dt, camera) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        f.el.remove();
        this.floats.splice(i, 1);
        continue;
      }
      this._v.copy(f.pos).project(camera);
      if (this._v.z > 1 || this._v.z < -1) {
        f.el.style.opacity = '0';
        continue;
      }
      const x = (this._v.x * 0.5 + 0.5) * w + f.drift * t;
      const y = (-this._v.y * 0.5 + 0.5) * h - f.rise * (1 - Math.pow(1 - t, 2));
      const opacity = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.45);
      const scale = t < 0.16 ? 1 + (f.pop - 1) * Math.sin((t / 0.16) * Math.PI) : 1;
      f.el.style.opacity = String(opacity);
      f.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    }
  }

  clearFloats() {
    for (const f of this.floats) f.el.remove();
    this.floats.length = 0;
  }
}

export { fmtTime, waveNames };
