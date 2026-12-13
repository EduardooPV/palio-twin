// Trem de força: embreagem, câmbio, diferencial e veículo (camada de cálculo).
// Modelo físico SIMPLIFICADO (1 grau de liberdade longitudinal + inércia do motor).
// Parâmetros sem documentação estão marcados como APROXIMADA em data/spec.ts.
import type { Gear, VehicleState } from '../core/store';

export interface DrivelineParams {
  ratios: Record<Exclude<Gear, 'N'>, number>;
  final: number;
  tireRadius: number;     // m (raio dinâmico aproximado)
  mass: number;           // kg (veículo + ocupante)
  engineJ: number;        // kg·m² (virabrequim + volante + embreagem)
  idleRpm: number;
  maxRpm: number;
  torqueMax: number;      // N·m
  torquePeakRpm: number;
  powerMax: number;       // W
  powerPeakRpm: number;
  clutchMaxTorque: number; // N·m capacidade com pedal solto
  clutchFreePlay: number;  // fração do curso do pedal sem efeito
  clutchBitePoint: number; // fração do curso onde o disco começa a arrastar
  crr: number;            // coef. resistência ao rolamento
  cda: number;            // Cd·A m²
  trackF: number;
  wheelbase: number;
  maxSteerDeg: number;
  efficiency: number;
}

export interface DrivelineState {
  crankDeg: number;        // ângulo acumulado do virabrequim (graus)
  rpm: number;
  inputRpm: number;        // eixo primário
  outputRpm: number;       // eixo secundário
  ringRpm: number;         // coroa / caixa do diferencial
  wheelRpmL: number;
  wheelRpmR: number;
  speed: number;           // m/s
  clutchCapacity: number;  // N·m
  clutchTransmit: number;  // N·m
  clutchCoupling: number;  // 0..1 (1 = acoplado sem deslizar)
  slipping: boolean;
  engineTorque: number;    // N·m líquido do motor
  wheelTorque: number;     // N·m nas rodas (soma)
  starter: boolean;
  combustion: boolean;
  stalled: boolean;
  bearingTravel: number;   // mm (APROXIMADA)
  clampForce: number;      // 0..1 força de aperto relativa
  discGap: number;         // mm separação disco/volante (APROXIMADA)
  diffSpread: number;      // rpm relativa satélites
  stateTime: number;
  wheelAngle: number;      // rad acumulado (para girar rodas)
  inputAngle: number;      // rad acumulado do eixo primário
  outputAngle: number;     // rad acumulado do eixo secundário
  ringAngle: number;       // rad acumulado da coroa/caixa do diferencial
  wheelAngleL: number;     // rad acumulado roda/semieixo esquerdo
  wheelAngleR: number;     // rad acumulado roda/semieixo direito
}

export function initialDriveline(): DrivelineState {
  return {
    crankDeg: 0, rpm: 0, inputRpm: 0, outputRpm: 0, ringRpm: 0, wheelRpmL: 0, wheelRpmR: 0,
    speed: 0, clutchCapacity: 0, clutchTransmit: 0, clutchCoupling: 1, slipping: false,
    engineTorque: 0, wheelTorque: 0, starter: false, combustion: false, stalled: false,
    bearingTravel: 0, clampForce: 1, discGap: 0, diffSpread: 0, stateTime: 0, wheelAngle: 0,
    inputAngle: 0, outputAngle: 0, ringAngle: 0, wheelAngleL: 0, wheelAngleR: 0,
  };
}

const RPM2W = (2 * Math.PI) / 60;

/**
 * Curva de torque a plena carga INFERIDA: parábola que passa pelo torque máximo documentado
 * e pelo ponto de potência máxima documentado (T = P/ω).
 */
export function fullLoadTorque(rpm: number, p: DrivelineParams) {
  const tP = p.powerMax / (p.powerPeakRpm * RPM2W);
  const k = (p.torqueMax - tP) / Math.pow(p.powerPeakRpm - p.torquePeakRpm, 2);
  const t = p.torqueMax - k * Math.pow(rpm - p.torquePeakRpm, 2);
  if (rpm < 700) return Math.max(0, t * (rpm / 700));
  return Math.max(0, t);
}

/** Atrito/bombeamento do motor (APROXIMADA): cresce com a rotação. */
export function frictionTorque(rpm: number) {
  if (rpm <= 1) return 0;
  return 6 + 0.0022 * rpm + 2.2e-7 * rpm * rpm;
}

/**
 * Embreagem: pedal (0..1) → curso do rolamento → força do diafragma → capacidade de torque.
 * Mola diafragma tem curva característica não linear; aqui uma suavização didática (APROXIMADA).
 */
export function clutchFromPedal(pedal: number, p: DrivelineParams) {
  const eff = Math.max(0, (pedal - p.clutchFreePlay) / (1 - p.clutchFreePlay));
  const bearingTravel = eff * 9; // mm (APROXIMADA)
  // fração de aperto: 1 até o ponto de patinação, cai suavemente até 0
  const bite = (p.clutchBitePoint - p.clutchFreePlay) / (1 - p.clutchFreePlay);
  let clamp = 1;
  if (eff > bite * 0.35) {
    const x = Math.min(1, (eff - bite * 0.35) / (bite * 1.05 - bite * 0.35 + 1e-6));
    clamp = 1 - x * x * (3 - 2 * x);
  }
  const discGap = clamp <= 0.001 ? Math.min(1.2, (eff - bite) * 3) : 0; // mm (APROXIMADA)
  return { bearingTravel, clamp, capacity: clamp * p.clutchMaxTorque, discGap: Math.max(0, discGap) };
}

export interface DrivelineInputs {
  state: VehicleState;
  throttle: number;
  targetRpm: number;
  clutchPedal: number;
  brakePedal: number;
  gear: Gear;
  steer: number;
}

/** Passo de integração (dt em s). Retorna novo estado; não toca em renderização. */
export function stepDriveline(s: DrivelineState, inp: DrivelineInputs, p: DrivelineParams, dt: number): DrivelineState {
  const o = { ...s };
  o.stateTime += dt;
  const ratio = inp.gear === 'N' ? 0 : p.ratios[inp.gear];
  const totalRatio = ratio * p.final;
  const cl = clutchFromPedal(inp.clutchPedal, p);
  o.bearingTravel = cl.bearingTravel; o.clampForce = cl.clamp; o.discGap = cl.discGap; o.clutchCapacity = cl.capacity;

  const off = inp.state === 'desligado' || inp.state === 'ignicao';
  o.starter = inp.state === 'partida' && o.stateTime < 1.6;
  o.combustion = !off && !o.stalled && (inp.state !== 'partida' || o.stateTime > 0.7);

  // velocidade angular das rodas vista pelo eixo primário
  const wheelW = o.speed / p.tireRadius;
  const inputFromWheels = totalRatio !== 0 ? (wheelW * totalRatio) / RPM2W : 0;

  // torque do motor
  let engT = 0;
  if (o.combustion) {
    let thr = inp.throttle;
    if (inp.state === 'lenta' || inp.state === 'partida') thr = 0;
    // atuador de marcha lenta: controle proporcional-integral simplificado para manter a lenta
    const idleErr = p.idleRpm - o.rpm;
    const idleCmd = Math.max(0, Math.min(0.22, 0.06 + idleErr * 0.0009));
    // modo acelerando sem pé no acelerador: segue rpm alvo (governador didático)
    if (inp.state === 'acelerando' && inp.throttle <= 0.001) {
      const e = inp.targetRpm - o.rpm;
      thr = Math.max(0, Math.min(1, 0.08 + e * 0.0012));
    }
    const eff = Math.max(thr, idleCmd);
    engT = eff * fullLoadTorque(o.rpm, p);
    if (o.rpm > p.maxRpm) engT = 0; // corte de rotação
  }
  if (o.starter) engT += o.rpm < 300 ? 45 : 5; // motor de partida (APROXIMADA)
  engT -= frictionTorque(o.rpm);
  o.engineTorque = engT;

  const mEq = p.mass; // inércia rotativa das rodas desprezada (simplificação)
  const fRes = (o.speed > 0.01 ? 1 : 0) * (p.crr * p.mass * 9.81 + 0.5 * 1.2 * p.cda * o.speed * o.speed);
  const fBrake = inp.brakePedal * p.mass * 9.81 * 0.8;

  let we = o.rpm * RPM2W;
  let v = o.speed;
  const connected = totalRatio !== 0;
  const slipW = we - inputFromWheels * RPM2W;
  let tc = 0;

  if (connected && cl.capacity > 0.5) {
    // torque necessário para manter acoplado (sistema travado)
    const Jv = (mEq * p.tireRadius * p.tireRadius) / (totalRatio * totalRatio);
    const tLoadIn = ((fRes + (v > 0.01 ? fBrake : 0)) * p.tireRadius) / totalRatio;
    const lockAccel = (engT - tLoadIn) / (p.engineJ + Jv);
    const tNeeded = engT - p.engineJ * lockAccel;
    if (Math.abs(slipW) < 8 && Math.abs(tNeeded) <= cl.capacity) {
      // acoplado
      tc = tNeeded;
      we = Math.max(0, we + lockAccel * dt);
      o.slipping = false;
    } else {
      tc = Math.sign(slipW || 1) * cl.capacity;
      we = Math.max(0, we + ((engT - tc) / p.engineJ) * dt);
      o.slipping = true;
    }
    const fDrive = (tc * totalRatio * p.efficiency) / p.tireRadius;
    let a = (fDrive - fRes) / mEq;
    v += a * dt;
    if (v > 0) v = Math.max(0, v - (fBrake / mEq) * dt);
    if (v < 0 && inp.gear !== 'R') v = Math.max(v, 0);
    if (!o.slipping) v = Math.max(0, (we / totalRatio) * p.tireRadius);
  } else {
    we = Math.max(0, we + (engT / p.engineJ) * dt);
    o.slipping = false;
    const a = -fRes / mEq;
    v = Math.max(0, v + a * dt - (fBrake / mEq) * dt);
  }
  o.clutchTransmit = tc;

  // motor morre se cair abaixo de ~350 rpm com combustão (didático)
  if (o.combustion && s.rpm >= 320 && we / RPM2W < 320 && !o.starter && inp.state !== 'partida') o.stalled = true;
  if (off) { o.stalled = false; }

  o.rpm = Math.max(0, we / RPM2W);
  if (off) o.rpm = Math.max(0, o.rpm - 900 * dt * 3);
  o.speed = v;
  o.crankDeg = (o.crankDeg + o.rpm * 6 * dt) % 1440000;

  // ré: rodas giram no sentido oposto
  const dir = inp.gear === 'R' ? -1 : 1;
  const wheelRpm = (o.speed / p.tireRadius) / RPM2W * dir;
  if (connected) {
    // com marcha engatada o primário fica preso às rodas pela relação
    o.inputRpm = (o.speed / p.tireRadius / RPM2W) * totalRatio;
    o.outputRpm = (o.inputRpm / ratio) * dir;
  } else {
    // ponto morto: primário arrastado pelo disco se acoplado; senão desacelera por atrito
    o.inputRpm = cl.capacity > 0.5 ? o.rpm : Math.max(0, s.inputRpm - 400 * dt);
    o.outputRpm = wheelRpm * p.final;
  }
  o.ringRpm = wheelRpm;

  // diferencial aberto: distribuição de rotação em curva (Ackermann, cinemática)
  const steerRad = inp.steer * p.maxSteerDeg * (Math.PI / 180);
  if (Math.abs(steerRad) > 1e-3) {
    const R = p.wheelbase / Math.tan(Math.abs(steerRad));
    const k = p.trackF / 2 / R;
    const sgn = Math.sign(steerRad);
    o.wheelRpmL = wheelRpm * (1 + sgn * k);
    o.wheelRpmR = wheelRpm * (1 - sgn * k);
  } else { o.wheelRpmL = wheelRpm; o.wheelRpmR = wheelRpm; }
  o.diffSpread = (o.wheelRpmL - o.wheelRpmR) / 2;
  o.wheelTorque = tc * totalRatio * p.efficiency;
  const TAU = Math.PI * 2000;
  o.wheelAngle = (o.wheelAngle + wheelRpm * RPM2W * dt) % TAU;
  o.inputAngle = (o.inputAngle + o.inputRpm * RPM2W * dt) % TAU;
  o.outputAngle = (o.outputAngle + o.outputRpm * RPM2W * dt) % TAU;
  o.ringAngle = (o.ringAngle + o.ringRpm * RPM2W * dt) % TAU;
  o.wheelAngleL = (o.wheelAngleL + o.wheelRpmL * RPM2W * dt) % TAU;
  o.wheelAngleR = (o.wheelAngleR + o.wheelRpmR * RPM2W * dt) % TAU;
  o.clutchCoupling = o.slipping ? Math.min(1, Math.abs(o.inputRpm) / Math.max(1, o.rpm)) : (cl.capacity > 0.5 ? 1 : 0);
  return o;
}

/** Velocidade teórica (km/h) em cada marcha para uma rotação, sem deslizamento. */
export function speedAt(rpm: number, ratio: number, p: DrivelineParams) {
  return ((rpm * RPM2W) / (ratio * p.final)) * p.tireRadius * 3.6;
}
