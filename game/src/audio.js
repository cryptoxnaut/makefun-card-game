// audio.js — every sound is synthesized with WebAudio; no audio files.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.16, slideTo = null) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(start, dur, gain = 0.12, cutoff = 1400) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(ac.currentTime + start);
}

export const sfx = {
  select() { tone(660, 0, 0.08, 'triangle', 0.08); },
  draw() { noiseBurst(0, 0.14, 0.07, 2400); tone(520, 0.02, 0.1, 'triangle', 0.05, 760); },
  play() { noiseBurst(0, 0.18, 0.14, 1800); tone(220, 0, 0.16, 'triangle', 0.12, 330); },
  flip() { noiseBurst(0, 0.12, 0.1, 3000); tone(880, 0.05, 0.12, 'sine', 0.08); },
  clashWin() { tone(523, 0, 0.16, 'triangle', 0.16); tone(659, 0.09, 0.16, 'triangle', 0.16); tone(784, 0.18, 0.3, 'triangle', 0.18); noiseBurst(0, 0.2, 0.08, 900); },
  clashLose() { tone(392, 0, 0.2, 'sawtooth', 0.07, 262); tone(196, 0.12, 0.34, 'triangle', 0.14, 147); noiseBurst(0, 0.25, 0.1, 600); },
  tie() { tone(440, 0, 0.18, 'sine', 0.12); tone(440, 0.16, 0.22, 'sine', 0.1); },
  shield() { tone(1046, 0, 0.25, 'sine', 0.12, 1568); },
  discard() { noiseBurst(0, 0.16, 0.08, 1200); tone(740, 0.04, 0.1, 'triangle', 0.07, 980); },
  denied() { tone(185, 0, 0.14, 'square', 0.05); tone(185, 0.16, 0.14, 'square', 0.05); },
  victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.34, 'triangle', 0.16)); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, i * 0.2, 0.4, 'triangle', 0.14)); },
  start() { tone(392, 0, 0.18, 'triangle', 0.12); tone(587, 0.1, 0.24, 'triangle', 0.12); },
};
