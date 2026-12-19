// Som sintetizado no navegador (Web Audio): motor de 4 cilindros a partir da rotação e da carga,
// motor de partida, bomba de combustível, batida de válvulas, freios, rodagem, suspensão e engates.
// Nada é gravado: tudo é gerado por código e reage ao estado da simulação (SimFrame).
import type { SimFrame } from '../systems/contract';

export type Layer = 'motor' | 'partida' | 'valvulas' | 'freio' | 'suspensao' | 'cambio';
export const LAYERS: { id: Layer; label: string }[] = [
  { id: 'motor', label: 'Motor (explosões e escape)' },
  { id: 'valvulas', label: 'Batida de válvulas e tuchos' },
  { id: 'partida', label: 'Ignição, bomba e partida' },
  { id: 'freio', label: 'Freios e discos' },
  { id: 'suspensao', label: 'Suspensão e amortecedor' },
  { id: 'cambio', label: 'Câmbio, embreagem e peças' },
];

// Processador do motor: trem de pulsos de combustão excitando ressonadores (bloco, escapamento, admissão),
// mais o "tic-tic" das 8 válvulas (4 aberturas por volta do virabrequim).
const WORKLET = `
class EngineProc extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 9000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'burn', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'tick', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.ph = 0; this.cyl = 0; this.seed = 12345; this.env = 0; this.tickEnv = 0; this.lp = 0; this.lp2 = 0; this.prevN = 0; this.g = 0;
    this.f = [90, 175, 330, 640, 1250, 2300];
    this.z = [0.14, 0.12, 0.10, 0.12, 0.16, 0.2];
    this.x = new Float32Array(6); this.v = new Float32Array(6);
    this.cg = [1.0, 0.86, 1.07, 0.93];
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 2147483648 - 1; }
  process(inputs, outputs, p) {
    const out = outputs[0][0];
    const sr = sampleRate, dt = 1 / sr;
    const rpm = p.rpm[0], load = p.load[0], burn = p.burn[0], tick = p.tick[0], gainT = p.gain[0];
    const rev = rpm / 60;
    const shift = 1 + rpm / 14000;
    const w = this.f.map(f => 6.2831853 * f * shift);
    const kin = [1.0, 0.9, 0.7 + 0.5 * load, 0.35 + 0.9 * load * load, 0.15 + 1.1 * load * (rpm / 5000), 0.06 + 0.9 * load * (rpm / 6000)];
    const str = burn > 0.5 ? (0.5 + 0.5 * load) : 0.16;
    for (let i = 0; i < out.length; i++) {
      this.g += (gainT - this.g) * 0.0015;
      const ph0 = this.ph; this.ph += rev * dt;
      if (Math.floor(this.ph * 2) !== Math.floor(ph0 * 2)) {
        const c = this.cyl = (this.cyl + 1) & 3;
        const s = str * this.cg[c] * (1 + 0.14 * this.rnd());
        if (burn > 0.5 || rpm > 40) for (let k = 0; k < 6; k++) this.v[k] += s * kin[k] * w[k] * 0.22;
        this.env = s;
      }
      if (Math.floor(this.ph * 4) !== Math.floor(ph0 * 4)) this.tickEnv = 1;
      let y = 0;
      for (let k = 0; k < 6; k++) {
        this.v[k] += (-w[k] * w[k] * this.x[k] - 2 * this.z[k] * w[k] * this.v[k]) * dt;
        this.x[k] += this.v[k] * dt;
        y += this.x[k] * (k < 2 ? 1.0 : 0.8);
      }
      this.env *= 0.9987;
      const n = this.rnd();
      this.lp += (n - this.lp) * (0.05 + 0.25 * load);
      y += this.lp * this.env * (0.25 + 0.5 * load) * burn;
      // tic das válvulas: derivada do ruído (passa-altas) com envelope curto
      const hp = n - this.prevN; this.prevN = n;
      this.tickEnv *= 0.992;
      y += hp * this.tickEnv * tick * (0.035 + 0.05 * Math.min(1, rpm / 3000));
      y = Math.tanh(y * 1.6);
      out[i] = y * this.g;
    }
    return true;
  }
}
registerProcessor('palio-engine', EngineProc);
`;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class AudioEngine {
  enabled = false;
  volume = 0.6;
  layers: Record<Layer, boolean> = { motor: true, valvulas: true, partida: true, freio: true, suspensao: true, cambio: true };
  supported = typeof window !== 'undefined' && !!(window.AudioContext || (window as any).webkitAudioContext);

  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engine: AudioWorkletNode | null = null;
  private noiseBuf!: AudioBuffer;
  private rollGain!: GainNode;
  private windGain!: GainNode;
  private brakeGain!: GainNode;
  private squealGain!: GainNode;
  private starterGain!: GainNode;
  private starterOsc!: OscillatorNode;
  private pumpGain!: GainNode;
  private susGain!: GainNode;
  private rollFilter!: BiquadFilterNode;
  private prev = { gear: 'N', state: 'desligado', bump: 0, brake: 0, stalled: false, clutch: 0, pump: false, starter: false, combustion: false };
  private lastClunk = 0;

  async enable() {
    if (!this.supported) return false;
    if (!this.ctx) await this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.enabled = true;
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    this.click(1);
    return true;
  }

  disable() {
    this.enabled = false;
    if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && this.enabled) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  private async init() {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(ctx.destination);

    // ruído branco reutilizável (2 s)
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // motor
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.engine = new AudioWorkletNode(ctx, 'palio-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;
      this.engine.connect(lp); lp.connect(this.master);
    } catch (e) { console.warn('AudioWorklet indisponível; sem som de motor', e); }

    const loopNoise = () => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(); return s; };
    const chain = (src: AudioNode, nodes: AudioNode[]) => { let n = src; for (const x of nodes) { n.connect(x); n = x; } n.connect(this.master); return n; };
    const bq = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const g0 = () => { const g = ctx.createGain(); g.gain.value = 0; return g; };

    // rodagem (pneu) e vento
    this.rollFilter = bq('lowpass', 500, 0.6);
    this.rollGain = g0();
    chain(loopNoise(), [this.rollFilter, this.rollGain]);
    this.windGain = g0();
    chain(loopNoise(), [bq('highpass', 900, 0.5), bq('lowpass', 4200, 0.5), this.windGain]);

    // freio: arrasto do disco + guincho em baixa velocidade
    this.brakeGain = g0();
    chain(loopNoise(), [bq('bandpass', 1900, 1.2), this.brakeGain]);
    this.squealGain = g0();
    const sq = ctx.createOscillator(); sq.type = 'sawtooth'; sq.frequency.value = 3350; sq.start();
    const sqf = bq('bandpass', 3350, 18);
    chain(sq, [sqf, this.squealGain]);

    // motor de partida: zumbido elétrico com pulsos de compressão
    this.starterGain = g0();
    this.starterOsc = ctx.createOscillator(); this.starterOsc.type = 'sawtooth'; this.starterOsc.frequency.value = 190; this.starterOsc.start();
    const am = ctx.createGain(); am.gain.value = 0.7;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 7; lfo.start();
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.3; lfo.connect(lfoG); lfoG.connect(am.gain);
    chain(this.starterOsc, [bq('bandpass', 700, 1.4), am, this.starterGain]);

    // bomba de combustível (zumbido de 130 Hz)
    this.pumpGain = g0();
    const po = ctx.createOscillator(); po.type = 'square'; po.frequency.value = 128; po.start();
    chain(po, [bq('lowpass', 420, 0.8), this.pumpGain]);

    // chiado hidráulico do amortecedor
    this.susGain = g0();
    chain(loopNoise(), [bq('bandpass', 650, 2.2), this.susGain]);
  }

  /** Atualiza o som a cada quadro. `bench` = rotação imposta na bancada (modo Motor). */
  update(f: SimFrame) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime, k = 0.05;
    const d = f.drive, inp = f.inputs;
    const run = inp.state !== 'desligado' || d.rpm > 30;
    const ts = f.timeScale > 0 ? Math.min(1, f.timeScale) : 0;
    const load = clamp01(Math.max(inp.throttle, d.engineTorque / 90));
    const rpm = d.rpm * (ts > 0 ? 1 : 0);
    const lay = this.layers;

    if (this.engine) {
      const P = this.engine.parameters;
      // câmera lenta: o som acompanha a velocidade do tempo
      P.get('rpm')!.setTargetAtTime(rpm * Math.max(0.15, ts), t, 0.03);
      P.get('load')!.setTargetAtTime(load, t, 0.05);
      P.get('burn')!.setValueAtTime(d.combustion ? 1 : 0, t);
      P.get('tick')!.setTargetAtTime(lay.valvulas && d.combustion ? 1 : 0, t, 0.05);
      P.get('gain')!.setTargetAtTime((lay.motor || lay.valvulas) && run && ts > 0 && (rpm > 25) ? (lay.motor ? 0.5 : 0.0001) : 0, t, 0.05);
    }

    // rodagem e vento
    const sp = Math.abs(d.speed);
    this.rollFilter.frequency.setTargetAtTime(380 + sp * 26, t, k);
    this.rollGain.gain.setTargetAtTime(lay.suspensao ? 0.045 * clamp01(sp / 10) : 0, t, k);
    this.windGain.gain.setTargetAtTime(lay.suspensao ? 0.12 * clamp01((sp / 38) ** 2) : 0, t, k);

    // freio
    const br = inp.brakePedal;
    const moving = clamp01(sp / 3);
    this.brakeGain.gain.setTargetAtTime(lay.freio ? 0.05 * br * moving * (0.4 + 0.6 * clamp01(sp / 14)) : 0, t, k);
    this.squealGain.gain.setTargetAtTime(lay.freio && br > 0.25 && sp > 0.25 && sp < 4.5 ? 0.012 * br : 0, t, 0.03);

    // partida, bomba de combustível
    const starter = d.starter;
    this.starterOsc.frequency.setTargetAtTime(150 + d.rpm * 0.55, t, 0.05);
    this.starterGain.gain.setTargetAtTime(lay.partida && starter ? 0.11 : 0, t, 0.04);
    const pump = f.fluids.fuelPumpOn && (!d.combustion || d.rpm < 1200);
    this.pumpGain.gain.setTargetAtTime(lay.partida && pump && f.fluids.ignitionOn ? (d.combustion ? 0.012 : 0.03) : 0, t, 0.08);

    // chiado do amortecedor
    const dBump = Math.abs(inp.bump - this.prev.bump) / Math.max(f.dt, 1e-3);
    this.susGain.gain.setTargetAtTime(lay.suspensao ? Math.min(0.08, dBump * 0.02) : 0, t, 0.03);

    // eventos
    const pv = this.prev;
    if (lay.cambio && inp.gear !== pv.gear) this.gearClunk(inp.gear === 'R');
    if (lay.partida && inp.state !== pv.state) {
      if (pv.state === 'desligado' && inp.state !== 'desligado') this.relay();
      if (inp.state === 'desligado' && pv.state !== 'desligado') this.relay(0.6);
    }
    if (lay.partida && d.combustion && !pv.combustion && pv.starter) this.thud(110, 0.1, 0.07);
    if (lay.freio && br > 0.12 && pv.brake <= 0.12) this.thud(170, 0.05, 0.05);
    if (lay.suspensao && Math.abs(inp.bump - pv.bump) > 0.12 && t - this.lastClunk > 0.18) { this.lastClunk = t; this.thud(70, 0.16, Math.min(0.28, 0.08 + dBump * 0.04)); this.creak(); }
    if (lay.cambio && d.stalled && !pv.stalled) { this.thud(85, 0.2, 0.2); }
    if (lay.cambio && Math.abs(inp.clutchPedal - pv.clutch) > 0.45) this.click(0.5);
    pv.gear = inp.gear; pv.state = inp.state; pv.bump = inp.bump; pv.brake = br; pv.stalled = d.stalled; pv.clutch = inp.clutchPedal; pv.starter = starter; pv.combustion = d.combustion;
  }

  /** Efeitos avulsos acionados pela interface. */
  event(name: 'peca' | 'capo' | 'roda') {
    if (!this.enabled || !this.ctx) return;
    if (name === 'capo') { this.thud(60, 0.28, 0.35); this.noiseBurst(500, 0.18, 0.12); }
    else if (name === 'roda') { this.noiseBurst(2400, 0.08, 0.1); this.thud(140, 0.1, 0.1); }
    else { this.thud(120, 0.1, 0.12); this.noiseBurst(1800, 0.05, 0.06); }
  }

  // ---------------------------------------------------------------- sons curtos
  private env(g: number, attack: number, decay: number, node: AudioNode) {
    const ctx = this.ctx!; const gn = ctx.createGain(); const t = ctx.currentTime;
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + attack); gn.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(gn); gn.connect(this.master);
    return gn;
  }
  private thud(freq: number, dur: number, vol: number) {
    const ctx = this.ctx!; const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.8, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(freq, ctx.currentTime + dur * 0.5);
    this.env(vol, 0.004, dur, o); o.start(); o.stop(ctx.currentTime + dur + 0.05);
  }
  private noiseBurst(freq: number, dur: number, vol: number, q = 0.9) {
    const ctx = this.ctx!; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); this.env(vol, 0.002, dur, f); s.start(0, Math.random()); s.stop(ctx.currentTime + dur + 0.05);
  }
  private click(vol: number) { this.noiseBurst(3000, 0.025, 0.05 * vol, 2.2); }
  private relay(v = 1) { this.click(v); this.thud(240, 0.06, 0.06 * v); }
  private creak() {
    const ctx = this.ctx!; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 9;
    f.frequency.setValueAtTime(900, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(380, ctx.currentTime + 0.25);
    s.connect(f); this.env(0.05, 0.02, 0.25, f); s.start(0, Math.random()); s.stop(ctx.currentTime + 0.35);
  }
  private gearClunk(rev: boolean) {
    this.thud(rev ? 70 : 95, 0.14, 0.2);
    this.noiseBurst(rev ? 1100 : 2600, 0.06, 0.09, 1.4);
    setTimeout(() => this.noiseBurst(3400, 0.03, 0.05, 3), 45);
  }
}
