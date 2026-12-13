// Monta os parâmetros de simulação a partir das specs rastreáveis e avança o estado.
// Nenhuma dependência de Three.js: a camada de render só lê o SimFrame resultante.
import { num } from '../data/spec';
import { GEO } from '../data/layout';
import type { AppState } from '../core/store';
import { engineSnapshot, type EngineGeom } from './engine';
import { initialDriveline, stepDriveline, type DrivelineParams, type DrivelineState } from './driveline';
import type { FluidState, SimFrame } from '../systems/contract';

/** Diagrama de distribuição documentado (MAN PDF 237): AA 9° APMS, FA 29,5° DPMI, AE 38,5° APMI, FE 0° DPMS. */
export const ENGINE: EngineGeom = {
  bore: GEO.bore,
  stroke: GEO.stroke,
  rod: GEO.rod,
  cylinders: 4,
  firingOrder: [1, 3, 4, 2],
  pinAngle: [0, 180, 180, 0],
  timing: {
    ivo: 720 - 9, ivc: 180 + 29.5,
    evo: 540 - 38.5, evc: 720 + 0,
    liftI: num('dist.levante', 8) / 1000, liftE: num('dist.levante', 8) / 1000,
  },
  // avanço inicial 3° (INFERIDA, DIS) crescendo até ~30° (APROXIMADA, curva não documentada)
  sparkAdvance: (rpm: number) => Math.min(30, 3 + Math.max(0, rpm - 850) * 0.0062),
};

export const DRIVE: DrivelineParams = {
  ratios: { '1': num('trans.r1', 4.091), '2': num('trans.r2', 2.238), '3': num('trans.r3', 1.52), '4': num('trans.r4', 1.156), '5': num('trans.r5', 0.971), R: num('trans.rr', 3.909) },
  final: num('trans.final', 4.357),
  tireRadius: GEO.tireR * 0.97, // raio dinâmico ≈ 97% do nominal (APROXIMADA)
  mass: num('peso.ordem_marcha', 925) + 75,
  engineJ: num('sim.inercia', 0.09),
  idleRpm: num('motor.lenta', 850),
  maxRpm: 6500,
  torqueMax: num('motor.torque', 79),
  torquePeakRpm: 3000,
  powerMax: num('motor.potencia', 44900),
  powerPeakRpm: 6000,
  clutchMaxTorque: 135,       // capacidade ≈ 1,7 × torque máximo (APROXIMADA)
  clutchFreePlay: 0.0,        // "pedal sem curso morto" (MAN PDF 241)
  clutchBitePoint: 0.55,
  crr: 0.012,
  cda: 0.62,
  trackF: GEO.trackF,
  wheelbase: GEO.wheelbase,
  maxSteerDeg: num('dir.esterco', 27),
  efficiency: 0.92,
};

export class SimModel {
  drive: DrivelineState = initialDriveline();
  t = 0;
  coolant = 25;
  fanOn = false;
  frame!: SimFrame;
  /** Bancada do modo Motor: o virabrequim gira na rotação escolhida (cinemática pura, sem carga). */
  bench = { crank: 0, rpm: 0 };

  step(st: AppState, realDt: number): SimFrame {
    const sim = st.sim;
    const dt = Math.min(0.05, realDt) * (sim.running ? sim.timeScale : 0);
    this.t += dt;
    // subpassos para estabilidade do acoplamento da embreagem
    const n = Math.max(1, Math.ceil(dt / 0.004));
    const inputs = { state: sim.state, throttle: sim.throttle, targetRpm: sim.targetRpm, clutchPedal: sim.clutchPedal, brakePedal: sim.brakePedal, gear: sim.gear, steer: sim.steer };
    for (let i = 0; i < n; i++) this.drive = stepDriveline(this.drive, inputs, DRIVE, dt / n);
    let d = this.drive;
    let crank = d.crankDeg;
    let rpm = d.rpm;
    let burning = d.combustion;
    if (st.mode === 'motor') {
      // bancada: rotação imposta pelo controle, combustão apenas visual
      this.bench.rpm += (sim.targetRpm - this.bench.rpm) * Math.min(1, dt * 4);
      this.bench.crank = (this.bench.crank + this.bench.rpm * 6 * dt) % 1440000;
      crank = this.bench.crank; rpm = this.bench.rpm; burning = rpm > 30;
      d = { ...d, crankDeg: crank, rpm, combustion: burning };
    } else {
      this.bench.crank = d.crankDeg; this.bench.rpm = d.rpm;
    }
    if (sim.manualCrank !== null) crank = sim.manualCrank;
    const engine = engineSnapshot(crank, ENGINE, rpm, burning);

    // arrefecimento didático: aquece com a rotação, termostato abre perto de 87 °C (não documentado)
    const running = d.combustion;
    const heat = running ? 0.35 + d.rpm / 6000 : 0;
    const topen = Math.min(1, Math.max(0, (this.coolant - 82) / 10));
    const cool = 0.02 * (this.coolant - 25) * (0.25 + topen * (1 + (this.fanOn ? 1.5 : 0) + d.speed / 15));
    this.coolant += (heat - cool) * dt * 1.8;
    if (sim.coolantTemp !== this.coolant && st.mode === 'fluidos' && !running) this.coolant = sim.coolantTemp;
    if (this.coolant > 97) this.fanOn = true;
    if (this.coolant < 92) this.fanOn = false;

    const ignitionOn = sim.state !== 'desligado';
    const fluids: FluidState = {
      coolantTemp: this.coolant,
      thermostatOpen: topen,
      fanOn: this.fanOn && ignitionOn,
      pumpRpm: d.rpm * 1.0,
      oilPressure: Math.min(1, d.rpm / 2500),
      fuelPumpOn: ignitionOn && (d.rpm > 50 || d.stateTime < 2 || sim.state === 'partida'),
      ignitionOn,
      starterOn: d.starter,
      chargeOn: d.rpm > 600,
    };
    this.frame = { t: this.t, dt, engine, drive: d, fluids, inputs: sim, mode: st.mode, timeScale: sim.timeScale };
    return this.frame;
  }
}
