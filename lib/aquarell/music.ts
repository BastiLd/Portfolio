/**
 * Musik für Akt 2, eigene Komposition, komplett aus Oszillatoren und Rauschen erzeugt.
 * Vier Stimmungen mit eigenen Akkorden, gleiche kleine Melodie-Idee in anderer Farbe:
 * 0 neugierig (F-Dur, gezupft), 1 nachdenklich (d-Moll, tief, Regen), 2 Energie (A-Dur, Trommeln), 3 ruhig (D-Dur, fast nur Glocken).
 */
const BPM = [84, 66, 116, 60];
const CHORDS = [
  [[53, 57, 60, 67], [48, 55, 64, 67], [50, 57, 62, 65], [46, 58, 62, 65]],
  [[38, 53, 57, 64], [46, 53, 58, 62], [43, 55, 58, 65], [45, 52, 57, 61]],
  [[45, 57, 61, 64], [40, 56, 59, 64], [42, 57, 61, 66], [38, 57, 62, 66]],
  [[38, 57, 62, 66], [43, 55, 62, 69], [38, 57, 64, 66], [45, 57, 61, 64]],
];
const TUNE = [
  [72, -1, 74, 77, -1, 76, 72, -1, 69, -1, 72, 74, -1, -1, 67, -1],
  [69, -1, -1, -1, 65, -1, -1, 64, -1, -1, 62, -1, -1, -1, -1, -1],
  [76, 73, 76, 81, -1, 78, 76, -1, 73, 76, 78, 81, 85, -1, 83, 81],
  [78, -1, -1, -1, -1, -1, 74, -1, -1, -1, -1, 81, -1, -1, -1, -1],
];
const SCALE = [65, 67, 69, 72, 74, 77, 79, 81, 84];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class AquarellMusic {
  private out: GainNode;
  private wet: ConvolverNode;
  private noise: AudioBuffer;
  private rainGain: GainNode;
  private rainSrc: AudioBufferSourceNode;
  private timer = 0;
  private next = 0;
  private i = 0;
  private mood = 0;
  private note = 0;

  constructor(private c: AudioContext, dest: AudioNode) {
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.wet = c.createConvolver();
    const ir = c.createBuffer(2, c.sampleRate * 4, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length) ** 3;
    }
    this.wet.buffer = ir;
    const send = c.createGain();
    send.gain.value = 0.4;
    this.wet.connect(send).connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let k = 0; k < n.length; k++) n[k] = Math.random() * 2 - 1;
    // Regen: gefiltertes Dauerrauschen, nur in der nachdenklichen Stimmung hörbar
    this.rainSrc = c.createBufferSource();
    this.rainSrc.buffer = this.noise;
    this.rainSrc.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2600;
    f.Q.value = 0.4;
    this.rainGain = c.createGain();
    this.rainGain.gain.value = 0;
    this.rainSrc.connect(f).connect(this.rainGain).connect(this.out);
    this.rainSrc.start();
  }

  start() {
    const t = this.c.currentTime;
    this.next = t + 0.9;
    this.out.gain.setTargetAtTime(0.75, t, 1.2);
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  stop() {
    window.clearInterval(this.timer);
    const t = this.c.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.25);
    window.setTimeout(() => {
      this.rainSrc.stop();
      this.out.disconnect();
    }, 1500);
  }

  setMood(m: number) {
    this.mood = m;
    this.i = 0;
    const t = this.c.currentTime;
    this.next = Math.max(this.next, t + 0.12);
    this.rainGain.gain.setTargetAtTime(m === 1 ? 0.05 : 0, t, 1.2);
    this.wash(m === 2 ? 0.3 : 0.14, m === 2 ? 2.4 : 1.6);
    if (m === 2) this.boom(t);
  }

  private schedule() {
    // Nach einer Pause im Hintergrund nicht alles nachholen
    if (this.next < this.c.currentTime - 0.5) this.next = this.c.currentTime + 0.05;
    while (this.next < this.c.currentTime + 0.2) {
      const m = this.mood;
      const s = this.i % 16;
      const bar = Math.floor(this.i / 16) % 4;
      const ch = CHORDS[m][bar];
      const t = this.next;
      const step = 60 / BPM[m] / 4;
      if (s === 0) this.pad(ch, t, step * 16, [0.035, 0.05, 0.04, 0.035][m]);
      const n = TUNE[m][s];
      if (n > 0 && (m !== 0 || bar % 2 === 0 || s < 8)) this.bell(hz(n), t, [0.07, 0.06, 0.075, 0.07][m], [1.1, 2.4, 0.8, 3][m]);
      if (m === 0 && s % 4 === 2) this.bell(hz(ch[1 + (s >> 2) % 3]), t, 0.035, 0.5);
      if (m === 2) {
        if (s % 2 === 0) this.bell(hz(ch[1 + (s / 2) % 3] + 12), t, 0.03, 0.25);
        if (s === 0 || s === 6 || s === 10) this.drum(t, 0.5);
        if (s === 4 || s === 12) this.tick(t, 0.16, 1700);
        if (s % 2 === 1) this.tick(t, 0.035, 7000);
      }
      if (m === 1 && s === 0) this.drum(t, 0.22);
      this.next += step;
      this.i++;
    }
  }

  private env(t: number, vol: number, dur: number, a = 0.006) {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    g.connect(this.out);
    g.connect(this.wet);
    return g;
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, to: AudioNode, det = 0) {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = det;
    o.connect(to);
    o.start(t);
    o.stop(t + dur + 0.1);
    return o;
  }

  private bell(f: number, t: number, vol: number, dur: number) {
    this.osc("sine", f, t, dur, this.env(t, vol, dur));
    this.osc("sine", f * 2.76, t, dur * 0.4, this.env(t, vol * 0.22, dur * 0.4));
  }

  private pad(ch: number[], t: number, dur: number, vol: number) {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = this.mood === 1 ? 700 : 1500;
    f.connect(this.env(t, vol, dur * 0.95, dur * 0.35));
    for (const m of ch) for (const d of [-6, 6]) this.osc(m < 50 ? "triangle" : "sawtooth", hz(m), t, dur * 1.35, f, d);
  }

  private drum(t: number, vol: number) {
    const o = this.osc("sine", 120, t, 0.45, this.env(t, vol, 0.4, 0.003));
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.16);
  }

  private tick(t: number, vol: number, f: number, dur = 0.09, type: BiquadFilterType = "bandpass") {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    const b = this.c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    s.connect(b).connect(this.env(t, vol, dur, 0.003));
    s.start(t, Math.random());
    s.stop(t + dur + 0.1);
  }

  /** Nasser Pinselstrich quer über das Blatt */
  private wash(vol: number, dur: number) {
    const t = this.c.currentTime;
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + dur * 0.4);
    f.frequency.exponentialRampToValueAtTime(400, t + dur);
    s.connect(f).connect(this.env(t, vol, dur * 0.7, dur * 0.3));
    s.start(t);
    s.stop(t + dur + 0.2);
  }

  private boom(t: number) {
    const o = this.osc("sine", 80, t, 1.6, this.env(t, 0.7, 1.5, 0.01));
    o.frequency.exponentialRampToValueAtTime(30, t + 1.3);
  }

  /** Farbtropfen platzt: nächster Ton der Tonleiter und ein kleines Platsch */
  splash() {
    const t = this.c.currentTime;
    this.bell(hz(SCALE[this.note++ % SCALE.length]), t, 0.16, 1.4);
    this.tick(t, 0.3, 900, 0.2, "lowpass");
  }

  land() {
    const t = this.c.currentTime;
    this.tick(t, 0.4, 300, 0.25, "lowpass");
    [62, 69, 74, 78].forEach((n, k) => this.bell(hz(n), t + 0.3 + k * 0.14, 0.09, 3));
  }
}
