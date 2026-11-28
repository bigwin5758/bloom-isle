// All of Bloom Isle's sound is synthesised in the browser with WebAudio: no audio files, no
// network. Soft plucks for planting, a rising chime for growth, an airy thud for broken blocks and
// a four-note bloom chord for a new species.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, duration, { type = 'sine', gain = 0.35, slide = 0, delay = 0, attack = 0.01 } = {}) {
    if (!ensure()) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp).connect(master);
    // One-shots disconnect themselves when they end: a long session plays hundreds of them, and
    // finished nodes held by the graph are a leak, not decoration.
    osc.onended = () => {
      osc.disconnect();
      amp.disconnect();
    };
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise(duration, { gain = 0.3, cut = 1400, delay = 0, q = 0.8 } = {}) {
    if (!ensure()) return;
    const start = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.4);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cut;
    filter.Q.value = q;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter).connect(amp).connect(master);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      amp.disconnect();
    };
    source.start(start);
  }

  return {
    start() {
      ensure();
    },
    plant() {
      tone(300, 0.12, { type: 'sine', gain: 0.32, slide: 470 });
      noise(0.08, { gain: 0.12, cut: 900 });
    },
    grow() {
      tone(392, 0.24, { type: 'triangle', gain: 0.3, slide: 784 });
      tone(587, 0.3, { type: 'sine', gain: 0.16, delay: 0.05, slide: 880 });
    },
    breakBlock() {
      noise(0.16, { gain: 0.4, cut: 700 });
      tone(140, 0.1, { type: 'square', gain: 0.08, slide: 90 });
    },
    discover() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => tone(freq, 0.4, { type: 'sine', gain: 0.26, delay: index * 0.07 }));
    },
    pod() {
      noise(0.34, { gain: 0.34, cut: 2200 });
      tone(330, 0.5, { type: 'triangle', gain: 0.2, slide: 660, delay: 0.05 });
    },
    fall() {
      tone(320, 0.6, { type: 'sawtooth', gain: 0.22, slide: 70 });
      noise(0.5, { gain: 0.2, cut: 500 });
    },
    select() {
      tone(880, 0.045, { type: 'sine', gain: 0.14, slide: 1040 });
    },
    win() {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, index) => tone(freq, 1.6, { type: 'sine', gain: 0.2, delay: index * 0.12 }));
      tone(261.6, 2.0, { type: 'triangle', gain: 0.12 });
    },
  };
}
