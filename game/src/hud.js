// The HUD: three hearts, the Bloom score, the six Bloom Index pips, and the seed belt.
// Plain DOM over the canvas so the numbers stay crisp at any window size.
import { LIVES, SEEDS } from './config.js';

const SCREENS = ['title', 'over', 'won', 'pause'];

export function createHud() {
  const hud = document.getElementById('hud');
  const lives = document.getElementById('lives');
  const score = document.getElementById('score');
  const dots = document.getElementById('dots');
  const indexValue = document.getElementById('indexValue');
  const hotbar = document.getElementById('hotbar');
  const toast = document.getElementById('toast');
  const flash = document.getElementById('fallflash');

  const slots = SEEDS.map((seed, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `
      <div class="gem" style="background:${seed.tint}"></div>
      <div class="label">${seed.name}</div>
      <div class="key">${i + 1}</div>
      <div class="count">0</div>`;
    hotbar.appendChild(slot);
    return { root: slot, count: slot.querySelector('.count') };
  });

  const pips = SEEDS.map((seed) => {
    const dot = document.createElement('div');
    dot.className = 'dot';
    dot.title = seed.name;
    dots.appendChild(dot);
    return dot;
  });

  let toastLife = 0;
  let shown = '';

  return {
    build() {
      hud.classList.toggle('on', true);
    },
    update(game, dt) {
      const hearts = [];
      for (let i = 0; i < LIVES; i += 1) {
        hearts.push(i < game.lives ? '♥' : '<span class="lost">♥</span>');
      }
      lives.innerHTML = hearts.join('');
      score.textContent = String(Math.round(game.score));

      // A seed kind is "known" once it has been found; the pip fills with its own colour.
      SEEDS.forEach((seed, i) => {
        const found = game.known.has(i);
        pips[i].classList.toggle('found', found);
        pips[i].style.background = found ? seed.tint : 'transparent';
      });
      indexValue.textContent = `${game.known.size} of ${SEEDS.length} seeds known`;

      const selected = ((game.selected % SEEDS.length) + SEEDS.length) % SEEDS.length;
      slots.forEach((slot, i) => {
        slot.count.textContent = String(game.counts[i]);
        slot.root.classList.toggle('selected', i === selected);
        slot.root.classList.toggle('empty', game.counts[i] <= 0);
      });

      if (game.message) {
        toast.textContent = game.message.text;
        toast.classList.add('on');
        shown = game.message.text;
        toastLife = game.message.life;
      } else if (toastLife > 0) {
        toastLife -= dt;
        if (toastLife <= 0) toast.classList.remove('on');
      } else if (shown) {
        toast.classList.remove('on');
        shown = '';
      }

      flash.classList.toggle('on', game.mode === 'fell' || game.mode === 'over');
    },
    setVisible(on) {
      hud.classList.toggle('on', on);
    },
    showScreen(name) {
      for (const id of SCREENS) document.getElementById(id).classList.toggle('on', id === name);
    },
  };
}
