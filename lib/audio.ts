/**
 * Eigene, prozedural komponierte Musik + Geräusche mit der Web Audio API.
 * Keine Samples, keine fremden Stücke: alles wird hier aus Oszillatoren und Rauschen erzeugt.
 *
 * Abschnitte: "intro" (Pad + leises Arpeggio), "shaft" (Spannung in der Röhre: Trommeln, Drone, kein Beat),
 * "fall" (Drop im offenen Himmel: Beat, Bass, Lead), "end" (großer Schlussakkord, dann Stille).
 * Zeitlupe: setSlow() zieht einen Tiefpass über die Musik, wie unter Wasser.
 * Tonart a-Moll, 112 BPM. Akkordfolge Am – F – C – G (je ein Takt).
 */

type Section = "off" | "intro" | "shaft" | "fall" | "end";

const BPM = 112;
const BEAT = 60 / BPM;
const STEP = BEAT / 4; // Sechzehntel

// MIDI-Noten der Akkorde (Grundton tief, dann Akkordtöne)
const CHORDS = [
  [45, 57, 60, 64], // Am
  [41, 57, 60, 65], // F
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
];
// Lead-Melodie im Fall, 16 Schritte pro Takt, null = Pause (eigene Komposition)
const LEAD = [
  [76, null, 72, null, 69, null, 72, 74, 76, null, null, 79, 76, null, 74, null],
  [77, null, 72, null, 69, null, 72, null, 77, null, 76, null, 74, null, 72, null],
  [76, null, 72, null, 67, null, 72, 74, 76, null, 79, null, 84, null, 79, null],
  [74, null, 71, null, 67, null, 71, 72, 74, null, null, 76, 74, 72, 71, null],
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  musicFilter: BiquadFilterNode;
  sfx: GainNode;
  reverb: ConvolverNode;
  reverbSend: GainNode;
  noiseBuf: AudioBuffer;
  section: Section = "off";
  private nextStep = 0;
  private stepIndex = 0;
  private timer: number | null = null;
  private wind?: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode };
  private sectionStartStep = 0;

  constructor() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.85;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = 0.55;
    this.sfx = c.createGain();
    this.sfx.gain.value = 0.7;
    this.musicFilter = c.createBiquadFilter();
    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 20000;
    this.musicFilter.Q.value = 0.9;
    this.music.connect(this.musicFilter).connect(this.master);
    this.sfx.connect(this.master);
    // Hall aus selbst erzeugter Impulsantwort
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2, 2.6);
    this.reverbSend = c.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb).connect(this.master);
    this.noiseBuf = this.makeNoise(2);
  }

  private makeNoise(seconds: number) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  private makeImpulse(seconds: number, decay: number) {
    const rate = this.ctx.sampleRate;
    const b = this.ctx.createBuffer(2, rate * seconds, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, decay);
    }
    return b;
  }

  async start() {
    if (this.ctx.state !== "running") await this.ctx.resume();
    if (this.timer === null) {
      this.nextStep = this.ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 25);
    }
  }

  setSection(s: Section) {
    if (s === this.section) return;
    this.section = s;
    this.sectionStartStep = this.stepIndex;
    const t = this.ctx.currentTime;
    if (s === "fall") this.drop();
    if (s === "end") {
      // Loop leise weg, darüber ein langer Schlussakkord in a-Moll (add9), der im Hall verklingt
      this.music.gain.setTargetAtTime(0.0, t + 0.2, 0.6);
      this.finalChord(t + 0.15);
    } else {
      this.music.gain.cancelScheduledValues(t);
      this.music.gain.setTargetAtTime(0.55, t, 0.3);
    }
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.ctx.close();
  }

  // ------------------------------------------------------------ Sequencer
  private schedule() {
    while (this.nextStep < this.ctx.currentTime + 0.15) {
      this.playStep(this.stepIndex, this.nextStep);
      this.nextStep += STEP;
      this.stepIndex++;
    }
  }

  private playStep(i: number, t: number) {
    if (this.section === "off") return;
    const bar = Math.floor(i / 16) % 4;
    const s = i % 16;
    const chord = CHORDS[bar];
    const inFall = this.section === "fall";
    const sinceSection = i - this.sectionStartStep;

    if (this.section === "shaft") {
      // Röhre: dunkler Orgelpunkt auf A, Trommelwirbel, der dichter wird, Arpeggio in Achteln
      if (sinceSection % 32 === 0) this.pad([45, 45, 52, 57], t, BEAT * 8, 0.07);
      const dense = Math.min(3, Math.floor(sinceSection / 16));
      if (s % (8 >> dense) === 0) this.tom(t, 0.35 + dense * 0.12);
      if (s % 2 === 0) this.pluck(mtof([57, 60, 64, 69][(s / 2) % 4 | 0]), t, 0.035 + dense * 0.008);
      return;
    }
    if (s === 0) this.pad(chord, t, BEAT * 4, inFall ? 0.05 : 0.08);
    // Arpeggio: im Intro sanft und selten, im Fall durchgehend
    if (this.section === "intro" ? s % 4 === 2 : s % 2 === 0) {
      const notes = [chord[1], chord[2], chord[3], chord[2] + 12];
      this.pluck(mtof(notes[(s / 2) % 4 | 0]), t, inFall ? 0.07 : 0.05);
    }
    if (inFall) {
      // Aufbau: erster Takt nur Kick, dann alles
      const full = sinceSection >= 16;
      if (s % 4 === 0) this.kick(t);
      if (full && (s === 4 || s === 12)) this.snare(t);
      if (full && s % 2 === 1) this.hat(t, s % 4 === 3 ? 0.06 : 0.035);
      if (s % 4 === 0 || s % 4 === 3) this.bass(mtof(chord[0] - 12), t, STEP * 1.6);
      const n = LEAD[bar][s];
      if (full && n !== null && sinceSection >= 32) this.lead(mtof(n), t, STEP * 1.8);
    }
  }

  // ------------------------------------------------------------ Instrumente
  private env(g: GainNode, t: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private pad(chord: number[], t: number, dur: number, vol: number) {
    const c = this.ctx;
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1400;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.8);
    g.gain.setValueAtTime(vol, t + dur - 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    f.connect(g);
    g.connect(this.music);
    g.connect(this.reverbSend);
    for (const m of chord.slice(1)) {
      for (const det of [-7, 7]) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.5);
      }
    }
  }

  private pluck(freq: number, t: number, vol: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const g = c.createGain();
    this.env(g, t, 0.005, vol, 0.35);
    o.connect(g);
    g.connect(this.music);
    g.connect(this.reverbSend);
    o.start(t);
    o.stop(t + 0.45);
  }

  private lead(freq: number, t: number, dur: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = "square";
    o.frequency.value = freq;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.01, 0.06, dur);
    o.connect(f).connect(g);
    g.connect(this.music);
    g.connect(this.reverbSend);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private bass(freq: number, t: number, dur: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = freq;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(140, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.005, 0.22, dur);
    o.connect(f).connect(g).connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private kick(t: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = c.createGain();
    this.env(g, t, 0.002, 0.9, 0.3);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.35);
  }

  /** Tiefe Trommel für die Röhre */
  private tom(t: number, vol: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    const g = c.createGain();
    this.env(g, t, 0.003, vol, 0.45);
    o.connect(g).connect(this.music);
    g.connect(this.reverbSend);
    o.start(t);
    o.stop(t + 0.5);
    this.noiseHit(t, vol * 0.25, 0.06, "lowpass", 700, this.music);
  }

  /** Drop beim Austritt in den offenen Himmel: Becken plus Sub-Wumms */
  private drop() {
    const c = this.ctx;
    const t = c.currentTime;
    const g = this.noiseHit(t, 0.32, 2.2, "highpass", 3500, this.music);
    g.connect(this.reverbSend);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    const og = c.createGain();
    this.env(og, t, 0.01, 0.8, 1.3);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 1.4);
  }

  /** Großer Schlussakkord: A-Moll mit None, breit verstimmt, langer Hall */
  private finalChord(t: number) {
    const c = this.ctx;
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + 2.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.11, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 9);
    f.connect(g);
    g.connect(this.master);
    g.connect(this.reverbSend);
    for (const m of [33, 45, 52, 57, 60, 64, 71, 76])
      for (const det of [-9, 0, 9]) {
        const o = c.createOscillator();
        o.type = m < 50 ? "triangle" : "sawtooth";
        o.frequency.value = mtof(m);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + 9.2);
      }
    this.drop();
  }

  /** Zeitlupe 0 (aus) .. 1 (voll): Musik dumpf und leiser */
  setSlow(k: number) {
    const t = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(20000 * Math.pow(500 / 20000, k), t, 0.08);
  }

  /** Vorbeirauschen an einem Warnring in der Röhre */
  whoosh() {
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.09);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.3);
    const g = c.createGain();
    this.env(g, t, 0.06, 0.14, 0.24);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + 0.4);
  }

  private noiseHit(t: number, vol: number, dur: number, type: BiquadFilterType, freq: number, out: AudioNode) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    this.env(g, t, 0.002, vol, dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    return g;
  }

  private snare(t: number) {
    const g = this.noiseHit(t, 0.35, 0.18, "bandpass", 1800, this.music);
    g.connect(this.reverbSend);
    const o = this.ctx.createOscillator();
    o.frequency.value = 190;
    const og = this.ctx.createGain();
    this.env(og, t, 0.002, 0.25, 0.1);
    o.connect(og).connect(this.music);
    o.start(t);
    o.stop(t + 0.15);
  }

  private hat(t: number, vol: number) {
    this.noiseHit(t, vol, 0.04, "highpass", 7500, this.music);
  }

  // ------------------------------------------------------------ Geräusche
  /** Plastikfuß auf Noppen */
  step() {
    const t = this.ctx.currentTime;
    this.noiseHit(t, 0.12, 0.03, "bandpass", 3200 + Math.random() * 800, this.sfx);
  }

  /** Steigendes Rauschen vor dem Sprung */
  riser(duration = 1.2) {
    const c = this.ctx;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 4;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(5000, t + duration);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + duration);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.3);
    src.connect(f).connect(g).connect(this.sfx);
    g.connect(this.reverbSend);
    src.start(t);
    src.stop(t + duration + 0.4);
  }

  /** Fahrtwind im Fall, Lautstärke nach Tempo (0..1) */
  setWind(amount: number) {
    const c = this.ctx;
    if (!this.wind) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 400;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfx);
      src.start();
      this.wind = { src, gain, filter };
    }
    const t = c.currentTime;
    this.wind.gain.gain.setTargetAtTime(amount * 0.22, t, 0.2);
    this.wind.filter.frequency.setTargetAtTime(300 + amount * 1500, t, 0.2);
  }

  /** Viele kleine Plastik-Klicks: Projekt zerfällt in Steine */
  shatter() {
    const t = this.ctx.currentTime;
    this.noiseHit(t, 0.5, 0.25, "lowpass", 900, this.sfx);
    for (let i = 0; i < 26; i++) {
      const dt = Math.random() * 0.6 * Math.random();
      const g = this.noiseHit(t + dt, 0.05 + Math.random() * 0.12, 0.025, "bandpass", 2000 + Math.random() * 5000, this.sfx);
      g.connect(this.reverbSend);
    }
  }

  /** Bildschirm wird zu Steinen: Klick-Kaskade von der Mitte nach außen, dazu ein heller Schimmer */
  brickify() {
    const t = this.ctx.currentTime;
    for (let i = 0; i < 48; i++) {
      const dt = 0.05 + (i / 48) * 1.6 + Math.random() * 0.06;
      const g = this.noiseHit(t + dt, 0.03 + Math.random() * 0.05, 0.018, "bandpass", 2500 + Math.random() * 4500, this.sfx);
      if (i % 3 === 0) g.connect(this.reverbSend);
    }
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(660, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 1.6);
    const g = this.ctx.createGain();
    this.env(g, t, 0.4, 0.05, 1.4);
    o.connect(g).connect(this.reverbSend);
    o.start(t);
    o.stop(t + 3.5);
  }

  /** Kleiner Stoß gegen Trümmer */
  bonk() {
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.08);
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, 0.15, 0.1);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.15);
    this.noiseHit(t, 0.1, 0.03, "bandpass", 4000, this.sfx);
  }
}
