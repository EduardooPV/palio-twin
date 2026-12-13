// Layout compartilhado por todos os módulos 3D (metros).
// Sistema do veículo: X para a FRENTE, Y para CIMA, Z para a DIREITA. Origem no solo, no meio do entre-eixos.
// Cotas externas, bitolas, entre-eixos e pneus vêm do MAN (CONFIRMADA). Posições internas de conjuntos
// são reconstruções APROXIMADAS (lado de admissão/escape, alturas, distâncias entre eixos do câmbio).
import { num } from './spec';

const mm = (id: string, fb: number) => num(id, fb) / 1000;

export const GEO = {
  length: mm('dim.comprimento', 3735),
  width: mm('dim.largura', 1614),
  height: mm('dim.altura', 1445),
  wheelbase: mm('dim.entre_eixos', 2360),
  overhangF: mm('dim.balanco_dianteiro', 772),
  overhangR: mm('dim.balanco_traseiro', 603),
  trackF: mm('dim.bitola_dianteira', 1388),
  trackR: mm('dim.bitola_traseira', 1378),
  tireR: mm('rodas.raio_pneu', 289),
  tireW: mm('rodas.largura_pneu', 155),
  rimR: (num('rodas.aro', 13) * 25.4) / 2000,   // 0,165 m
  bore: mm('motor.diametro', 76),
  stroke: mm('motor.curso', 54.8),
  rod: mm('motor.biela', 110),
  pitch: mm('motor.passo_cilindros', 84),
};

const FX = GEO.wheelbase / 2;    // eixo dianteiro  X = +1,180
const RX = -GEO.wheelbase / 2;   // eixo traseiro   X = −1,180

export const L = {
  frontAxleX: FX,
  rearAxleX: RX,
  axleY: GEO.tireR,
  frontX: FX + GEO.overhangF,     // para-choque dianteiro  +1,952
  rearX: RX - GEO.overhangR,      // para-choque traseiro   −1,783
  wheelZF: GEO.trackF / 2,        // ±0,694
  wheelZR: GEO.trackR / 2,        // ±0,689
  floorY: 0.24,
  sillY: 0.2,
  firewallX: 0.82,
  windshieldBaseX: 0.80,
  hoodRearY: 0.97,
  hoodFrontY: 0.80,

  // ---------- trem de força (APROXIMADO) ----------
  /** eixo do virabrequim: paralelo a Z (motor transversal) */
  crank: { x: 1.265, y: 0.415 },
  /** Z do centro de cada cilindro (cil. 1 no lado da distribuição, direita +Z; cil. 4 junto ao câmbio) */
  cylZ: [0.246, 0.162, 0.078, -0.006],
  /** cilindros verticais; face superior do bloco */
  deckY: 0.415 + 0.172,
  headTopY: 0.415 + 0.172 + 0.105,
  camY: 0.415 + 0.172 + 0.075,
  /** admissão voltada para a frente (+X), escape para trás (−X) — INFERIDA */
  intakeSide: 1 as 1 | -1,
  /** plano da face do volante (lado esquerdo, −Z) */
  flywheelZ: -0.075,
  clutchZ: -0.105,
  bellhousingZ: -0.16,
  /** eixo primário: coaxial ao virabrequim, de Z −0,11 a −0,50 */
  primary: { x: 1.265, y: 0.415, z0: -0.11, z1: -0.5 },
  /** eixo secundário (saída), atrás e abaixo do primário */
  secondary: { x: 1.2, y: 0.375, z0: -0.17, z1: -0.5 },
  /** centro da caixa do diferencial (coroa 61 dentes); eixo dos semieixos paralelo a Z */
  diff: { x: 1.13, y: 0.305, z: -0.13 },
  gearboxEndZ: -0.52,
  /** cubos de roda dianteiros (centro) */
  hubF: (side: 1 | -1) => ({ x: FX, y: GEO.tireR, z: side * (GEO.trackF / 2) }),
  hubR: (side: 1 | -1) => ({ x: RX, y: GEO.tireR, z: side * (GEO.trackR / 2) }),

  // ---------- cofre (MAN PDF 201: bateria à esquerda, reservatório de freio atrás dela, filtro de ar à direita) ----------
  radiator: { x: 1.79, y: 0.47, z: 0.0, w: 0.56, h: 0.34 },
  fan: { x: 1.72, y: 0.47, z: 0.05 },
  battery: { x: 1.47, y: 0.69, z: -0.5 },
  brakeMaster: { x: 0.9, y: 0.74, z: -0.36 },
  servo: { x: 0.84, y: 0.74, z: -0.36 },
  airFilter: { x: 1.38, y: 0.84, z: 0.43 },
  expansionTank: { x: 1.02, y: 0.78, z: 0.52 },
  ecu: { x: 0.9, y: 0.78, z: 0.2 },
  fuseBox: { x: 1.55, y: 0.74, z: -0.62 },

  // ---------- cabine / traseira ----------
  steeringWheel: { x: 0.27, y: 0.93, z: -0.36 },
  pedals: { x: 0.62, y: 0.42, z: -0.36 },
  fuelTank: { x: -0.82, y: 0.27, z: 0.05 },
  muffler: { x: -1.5, y: 0.24, z: 0.32 },
  catalyst: { x: 0.4, y: 0.2, z: 0.0 },
};
