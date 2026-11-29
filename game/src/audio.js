// Jembatan Runtuh — sound: every effect is synthesised with the Web Audio
// API at run time. No audio files, no network, no copied sounds. The
// context is created lazily on the first user gesture (autoplay policy).
let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type, gain, slideTo = null) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

function noise(dur, filterFreq, gain, type = 'lowpass') {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

/** A heavy thud when a part slams into the ground. */
export function thud(strength = 1) {
  noise(0.16, 240, 0.25 * Math.min(1, strength));
  tone(70, 0.14, 'sine', 0.3 * Math.min(1, strength), 38);
}

/** A dry crack when a joint snaps. */
export function crack() {
  noise(0.09, 2400, 0.35, 'highpass');
  tone(190, 0.07, 'square', 0.12, 90);
}

/** A soft click for toolbar and placement. */
export function click() {
  tone(660, 0.05, 'triangle', 0.12);
}

/** The boom of a powder keg. */
export function boom() {
  noise(0.7, 160, 0.6);
  tone(55, 0.6, 'sine', 0.5, 28);
}

/** A short rising chime when a challenge is passed. */
export function fanfare() {
  tone(523, 0.16, 'triangle', 0.2);
  setTimeout(() => tone(659, 0.16, 'triangle', 0.2), 130);
  setTimeout(() => tone(784, 0.3, 'triangle', 0.22), 260);
}

/** A low sad buzz when a bridge fails. */
export function failBuzz() {
  tone(220, 0.35, 'sawtooth', 0.14, 110);
}
