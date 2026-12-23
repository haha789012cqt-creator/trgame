import { readPref, writePref } from './prefs';

/* 音效全部实时合成，沿用原型。首次点按后才会启用。 */
interface Noise { f?: number; q?: number; g?: number; d?: number; a?: number; w?: number }
interface Tone { f?: number; f2?: number; d?: number; g?: number; ty?: OscillatorType; w?: number; a?: number }

class Sound {
  on = readPref('sound') !== 'off';
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private buf: AudioBuffer | null = null;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined); return; }
    if (typeof AudioContext === 'undefined') return;
    const c = new AudioContext();
    const out = c.createGain();
    out.gain.value = this.on ? 0.8 : 0;
    out.connect(c.destination);
    const n = c.sampleRate * 3;
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    let l = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = w * 0.35 + l * 2.2; }
    this.ctx = c; this.out = out; this.buf = buf;
  }

  set(on: boolean) {
    this.on = on;
    writePref('sound', on ? 'on' : 'off');
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  private noise({ f = 1000, q = 1, g = 0.2, d = 0.3, a = 0.005, w = 0 }: Noise) {
    const c = this.ctx;
    if (!c || !this.out) return;
    const t = c.currentTime + w, s = c.createBufferSource(), fl = c.createBiquadFilter(), v = c.createGain();
    s.buffer = this.buf; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q;
    s.connect(fl).connect(v).connect(this.out);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.start(t, Math.random() * 2); s.stop(t + d + 0.05);
  }

  private tone({ f = 440, f2, d = 0.3, g = 0.15, ty = 'sine', w = 0, a = 0.005 }: Tone) {
    const c = this.ctx;
    if (!c || !this.out) return;
    const t = c.currentTime + w, o = c.createOscillator(), v = c.createGain();
    o.type = ty; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(v).connect(this.out); o.start(t); o.stop(t + d + 0.05);
  }

  tap() { this.noise({ f: 2600, q: 2, g: 0.1, d: 0.04 }); }
  stamp() { this.tone({ f: 120, f2: 48, d: 0.2, g: 0.5 }); this.noise({ f: 500, g: 0.35, d: 0.1 }); }
  dice(n = 6) {
    for (let i = 0; i < n; i++) {
      const w = i * 0.11 + Math.random() * 0.05;
      this.noise({ f: 2300 + Math.random() * 1400, q: 5, g: 0.5 * (1 - (i / n) * 0.7), d: 0.045, w });
      this.tone({ f: 900 + Math.random() * 500, d: 0.04, g: 0.09, w, ty: 'triangle' });
    }
  }
  win() { [392, 523, 659].forEach((f, i) => this.tone({ f, d: 0.8, g: 0.1, w: i * 0.09 })); }
  lose() { [330, 262].forEach((f, i) => this.tone({ f, d: 0.7, g: 0.1, w: i * 0.16, ty: 'triangle' })); }
}

export const Snd = new Sound();
