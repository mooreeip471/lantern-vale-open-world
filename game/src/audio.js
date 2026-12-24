// Every sound in Lantern Vale is synthesised with WebAudio: lantern chimes,
// shard sparkles, splashes, a horse's whinny and the beacon fanfare. The
// context only starts after the player's first key press or click.

export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startAmbience();
  }

  function startAmbience() {
    // A soft vale pad: two slow-breathing tones under everything.
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(master);
    for (const freq of [196, 294]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    lfo.start();
  }

  function tone(freq, seconds, { type = 'sine', volume = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + seconds + 0.05);
  }

  function noise(seconds, { volume = 0.16, filterFreq = 900, delay = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(t0);
  }

  function play(name) {
    if (!ctx) return;
    switch (name) {
      case 'blip': tone(660, 0.09, { type: 'triangle', volume: 0.12 }); break;
      case 'quest': [523, 659, 784].forEach((f, i) => tone(f, 0.34, { type: 'triangle', volume: 0.16, delay: i * 0.11 })); break;
      case 'shard': [880, 1175, 1568].forEach((f, i) => tone(f, 0.5, { volume: 0.15, delay: i * 0.08 })); break;
      case 'coin': tone(1320, 0.14, { type: 'square', volume: 0.05 }); tone(1760, 0.22, { type: 'square', volume: 0.04, delay: 0.06 }); break;
      case 'berry': tone(520, 0.18, { type: 'triangle', volume: 0.14, slideTo: 780 }); break;
      case 'swing': noise(0.16, { volume: 0.1, filterFreq: 1600 }); break;
      case 'hit': noise(0.12, { volume: 0.18, filterFreq: 500 }); tone(220, 0.16, { type: 'sawtooth', volume: 0.08, slideTo: 110 }); break;
      case 'wispDown': tone(980, 0.55, { volume: 0.16, slideTo: 240 }); noise(0.4, { volume: 0.08, filterFreq: 2400 }); break;
      case 'hurt': tone(180, 0.24, { type: 'sawtooth', volume: 0.13, slideTo: 120 }); break;
      case 'splash': noise(0.42, { volume: 0.15, filterFreq: 650 }); break;
      case 'neigh': tone(720, 0.34, { type: 'sawtooth', volume: 0.06, slideTo: 980 });
        tone(980, 0.3, { type: 'sawtooth', volume: 0.05, slideTo: 640, delay: 0.3 }); break;
      case 'respawn': [392, 523, 659].forEach((f, i) => tone(f, 0.4, { type: 'triangle', volume: 0.13, delay: i * 0.13 })); break;
      case 'fanfare':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.62, { type: 'triangle', volume: 0.19, delay: i * 0.16 }));
        noise(1.4, { volume: 0.05, filterFreq: 3200, delay: 0.2 });
        break;
      default: break;
    }
  }

  return { ensure, play };
}
