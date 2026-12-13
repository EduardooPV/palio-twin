// Cinemática do motor de 4 tempos (camada de cálculo, sem renderização).
// Biela-manivela exata: x(θ) = r·cosθ + √(l² − r²·sin²θ), medido do eixo do virabrequim ao pino do pistão.

export type Phase = 'admissao' | 'compressao' | 'expansao' | 'escape';

export interface ValveTiming {
  /** ângulos em graus do ciclo (0 = PMS de admissão, 360 = PMS de combustão) */
  ivo: number; ivc: number; evo: number; evc: number;
  liftI: number; liftE: number; // m
}

export interface EngineGeom {
  bore: number;      // m
  stroke: number;    // m
  rod: number;       // m (entre centros)
  cylinders: number;
  firingOrder: number[];
  /** ângulo do moente (graus) de cada cilindro 1..4 */
  pinAngle: number[];
  timing: ValveTiming;
  sparkAdvance: (rpm: number) => number; // graus antes do PMS
}

export interface CylSnapshot {
  n: number;
  cycleDeg: number;     // 0..720
  phase: Phase;
  phaseT: number;       // 0..1 dentro da fase
  pinY: number;         // distância eixo→pino do pistão (m)
  travel: number;       // deslocamento a partir do PMS (m)
  rodAngle: number;     // rad, inclinação da biela
  pinX: number; pinYc: number; // posição do moente no plano (m) relativo ao eixo
  intakeLift: number;   // m
  exhaustLift: number;  // m
  spark: boolean;
  burning: number;      // 0..1 intensidade de combustão
  velocity: number;     // m/s do pistão (aprox. diferenças finitas por rpm)
}

export interface EngineSnapshot {
  crankDeg: number;     // 0..720
  camDeg: number;       // 0..360 (metade)
  cyl: CylSnapshot[];
  firingCyl: number | null;
}

const D2R = Math.PI / 180;
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function pinDistance(thetaRad: number, r: number, l: number) {
  const s = Math.sin(thetaRad);
  return r * Math.cos(thetaRad) + Math.sqrt(l * l - r * r * s * s);
}

/** Perfil de levantamento suave (came) entre abertura e fechamento, em graus do ciclo. */
export function valveLift(cycle: number, open: number, close: number, max: number) {
  let dur = mod(close - open, 720);
  let t = mod(cycle - open, 720);
  if (t > dur) return 0;
  const x = t / dur;
  // seno ao quadrado: aceleração nula nas extremidades
  const v = Math.sin(Math.PI * x);
  return max * v * v;
}

export function phaseOf(cycle: number): { phase: Phase; t: number } {
  const c = mod(cycle, 720);
  if (c < 180) return { phase: 'admissao', t: c / 180 };
  if (c < 360) return { phase: 'compressao', t: (c - 180) / 180 };
  if (c < 540) return { phase: 'expansao', t: (c - 360) / 180 };
  return { phase: 'escape', t: (c - 540) / 180 };
}

/**
 * Deslocamento de ciclo de cada cilindro a partir da ordem de ignição.
 * Cilindro na posição k da ordem de ignição atinge o PMS de combustão k·(720/n) graus depois do cilindro 1.
 */
export function cycleOffsets(order: number[]) {
  const n = order.length;
  const off: number[] = new Array(n + 1).fill(0);
  order.forEach((cyl, k) => { off[cyl] = k * (720 / n); });
  return off;
}

export function engineSnapshot(crankDeg: number, g: EngineGeom, rpm: number, burning: boolean): EngineSnapshot {
  const r = g.stroke / 2;
  const l = g.rod;
  const top = r + l;
  const off = cycleOffsets(g.firingOrder);
  const adv = g.sparkAdvance(rpm);
  const cyl: CylSnapshot[] = [];
  let firingCyl: number | null = null;
  const omega = (rpm / 60) * 2 * Math.PI;
  for (let n = 1; n <= g.cylinders; n++) {
    const cycle = mod(crankDeg - off[n], 720);
    const th = (crankDeg - g.pinAngle[n - 1]) * D2R;
    const pinY = pinDistance(th, r, l);
    const pinX = r * Math.sin(th);
    const pinYc = r * Math.cos(th);
    const rodAngle = Math.asin((r * Math.sin(th)) / l);
    // velocidade analítica do pistão: dx/dθ · ω
    const s = Math.sin(th), c = Math.cos(th);
    const dx = -r * s - (r * r * s * c) / Math.sqrt(l * l - r * r * s * s);
    const ph = phaseOf(cycle);
    const sparkAt = 360 - adv;
    const spark = burning && Math.abs(mod(cycle - sparkAt + 360, 720) - 360) < 6;
    let burn = 0;
    if (burning) {
      const since = mod(cycle - sparkAt, 720);
      if (since < 90) burn = Math.max(0, 1 - since / 90) * Math.min(1, since / 8 + 0.2);
    }
    if (burn > 0.25) firingCyl = n;
    cyl.push({
      n, cycleDeg: cycle, phase: ph.phase, phaseT: ph.t,
      pinY, travel: top - pinY, rodAngle, pinX, pinYc,
      intakeLift: valveLift(cycle, g.timing.ivo, g.timing.ivc, g.timing.liftI),
      exhaustLift: valveLift(cycle, g.timing.evo, g.timing.evc, g.timing.liftE),
      spark, burning: burn, velocity: dx * omega,
    });
  }
  return { crankDeg: mod(crankDeg, 720), camDeg: mod(crankDeg / 2, 360), cyl, firingCyl };
}

export const PHASE_LABEL: Record<Phase, string> = {
  admissao: 'Admissão', compressao: 'Compressão', expansao: 'Combustão e expansão', escape: 'Escape',
};

/** Cilindrada calculada a partir de diâmetro e curso (m³ → cm³). */
export function displacementCc(bore: number, stroke: number, n: number) {
  return (Math.PI / 4) * bore * bore * stroke * n * 1e6;
}
