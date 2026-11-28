// The DOM side of the game: the HUD (bloom score, Bloom Index, lives, clock, seed hotbar), the
// toast line, the break bar, and the title, pause, game-over and full-bloom screens.
import { LIVES, MODE_OVER, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, SPECIES_COUNT } from './config.js';

const $ = (id) => document.getElementById(id);

export function createUI(game, handlers) {
  const hud = $('hud');
  const scoreEl = $('score');
  const bestEl = $('scoreBest');
  const livesEl = $('lives');
  const clockEl = $('clock');
  const indexText = $('indexText');
  const pipsEl = $('pips');
  const hotbarEl = $('hotbar');
  const messageEl = $('message');
  const breakbarEl = $('breakbar');
  const breakfillEl = $('breakfill');
  const comboEl = $('combo');
  const screens = {
    [MODE_TITLE]: $('title'),
    [MODE_PAUSED]: $('pause'),
    [MODE_OVER]: $('over'),
    [MODE_WON]: $('won'),
  };

  const slots = [];
  const pips = [];
  const hearts = [];
  const species = game.hud().species;

  for (let i = 0; i < species.length; i += 1) {
    const slot = document.createElement('button');
    slot.className = 'slot';
    slot.type = 'button';
    slot.innerHTML = `<span class="key">${i + 1}</span><span class="pip" style="--seed:${species[i].color}"></span><span class="count">0</span><span class="slotname">${species[i].name}</span>`;
    slot.addEventListener('click', () => {
      game.selectSeed(i);
      handlers.onSlot?.(i);
    });
    hotbarEl.appendChild(slot);
    slots.push({ el: slot, count: slot.querySelector('.count'), tint: slot.querySelector('.pip') });
  }

  for (let i = 0; i < species.length; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'indexpip';
    pip.style.setProperty('--seed', species[i].color);
    pip.title = species[i].name;
    pipsEl.appendChild(pip);
    pips.push(pip);
  }
  for (let i = 0; i < LIVES; i += 1) {
    const heart = document.createElement('span');
    heart.className = 'heart';
    heart.textContent = '♥';
    livesEl.appendChild(heart);
    hearts.push(heart);
  }

  $('playBtn').addEventListener('click', () => handlers.onPlay());
  $('resumeBtn').addEventListener('click', () => handlers.onResume());
  $('overRestart').addEventListener('click', () => handlers.onRestart());
  $('wonRestart').addEventListener('click', () => handlers.onRestart());
  $('wonContinue').addEventListener('click', () => handlers.onResume());

  let shownMode = null;
  let lastMessage = '';

  function showMode(mode) {
    if (shownMode === mode) return;
    shownMode = mode;
    for (const [name, el] of Object.entries(screens)) {
      if (el) el.classList.toggle('on', name === mode);
    }
    hud.classList.toggle('hidden', mode === MODE_TITLE);
    document.body.classList.toggle('playing', mode === MODE_PLAY);
    if (mode === MODE_OVER) {
      const state = game.hud();
      $('overScore').textContent = state.score.toLocaleString();
      $('overTime').textContent = clock(state.seconds);
      $('overIndex').textContent = `${state.discovered} / ${SPECIES_COUNT}`;
    }
    if (mode === MODE_WON) {
      const state = game.hud();
      $('wonScore').textContent = state.score.toLocaleString();
      $('wonTime').textContent = clock(state.seconds);
      $('wonIndex').textContent = `${state.discovered} / ${SPECIES_COUNT} species`;
      $('wonGrown').textContent = String(game.run.grown);
    }
  }

  function clock(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  let lastScore = null;
  let lastLives = null;
  let lastIndex = null;

  function update() {
    const state = game.hud();
    showMode(game.mode);
    if (state.score !== lastScore) {
      scoreEl.textContent = state.score.toLocaleString();
      if (lastScore !== null && state.score > lastScore) {
        scoreEl.classList.remove('bump');
        void scoreEl.offsetWidth;
        scoreEl.classList.add('bump');
      }
      lastScore = state.score;
    }
    bestEl.textContent = `best ${state.best.toLocaleString()}`;
    clockEl.textContent = clock(state.seconds);
    if (state.discovered !== lastIndex) {
      indexText.textContent = `${state.discovered} / ${SPECIES_COUNT}`;
      lastIndex = state.discovered;
    }
    if (state.lives !== lastLives) {
      hearts.forEach((heart, index) => heart.classList.toggle('lost', index >= state.lives));
      lastLives = state.lives;
    }
    state.species.forEach((seed, index) => {
      const slot = slots[index];
      slot.count.textContent = seed.found ? String(seed.count) : '—';
      slot.el.classList.toggle('active', seed.active);
      slot.el.classList.toggle('empty', seed.count === 0);
      slot.el.classList.toggle('unknown', !seed.found);
      slot.el.classList.toggle('bloomed', seed.bloomed);
    });
    state.species.forEach((seed, index) => {
      pips[index].classList.toggle('lit', seed.found);
      pips[index].classList.toggle('bloomed', seed.bloomed);
    });
    if (state.combo > 1.01) {
      comboEl.textContent = `×${state.combo.toFixed(2).replace(/0$/, '')} chain`;
      comboEl.classList.add('on');
    } else {
      comboEl.classList.remove('on');
    }
    if (state.message !== lastMessage) {
      lastMessage = state.message;
      messageEl.textContent = state.message;
      messageEl.className = `message ${state.tone}${state.message ? ' on' : ''}`;
    } else if (!state.message) {
      messageEl.className = 'message';
    }
    breakbarEl.classList.toggle('on', state.progress > 0);
    breakfillEl.style.width = `${Math.min(100, state.progress * 100)}%`;
    document.body.classList.toggle('flash', game.flash > 0.55);
  }

  return { update, showMode };
}
