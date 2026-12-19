// Módulo CHASSI: suspensão (McPherson dianteira / eixo de torção traseiro), direção mecânica de
// pinhão e cremalheira, freios (disco/tambor, servo 8", circuitos em X) e rodas 5,0x13 + 155/80 R13.
// Tipos de sistema CONFIRMADOS (MAN PDF 243–246); toda a geometria é reconstrução paramétrica
// APROXIMADA (não é CAD de fábrica). Diâmetros de freio, molas e curso são DESCONHECIDOS.
//
// Hierarquia: peças registradas (ctx.part) são sempre "folhas"; a cinemática usa grupos simples
// (pivôs) entre o root e as peças. Peças presentes em vários cantos do carro (pastilhas, sapatas,
// cilindros de roda) usam "seguidores": subgrupos cuja matriz copia, a cada quadro, a pose de um
// quadro de referência do canto correspondente.
import * as THREE from 'three';
import type { BuildCtx, SimFrame, SystemModule } from './contract';
import type { Dependency, PartInfo, Relation, SourceRef, Status, SystemId } from '../core/types';
import { GEO, L } from '../data/layout';
import { CHASSIS_PARTS, CHASSIS_RELATIONS, CHASSIS_DEPS } from '../data/chassis-info';
import { V, lathe, spring, smoothShape, polyShape, plate, tube, rod, paramSurface, merge, rbox, cyl, cylZ, cylX, gear, warpShape } from '../render/geo/helpers';

type Side = 1 | -1;
type V3 = THREE.Vector3;
const SIDES: Side[] = [-1, 1];
const PI = Math.PI;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const deg = (d: number) => (d * PI) / 180;

// =====================================================================================
// Pontos-guia (metros). Cantos dianteiros/traseiros em referencial LOCAL espelhado:
// x relativo ao eixo, y absoluto, z = distância lateral para FORA (o grupo do canto tem escala z = lado).
// =====================================================================================
const FX = L.frontAxleX;
const RX = L.rearAxleX;
const TIRE_R = GEO.tireR;            // 0,289 (INFERIDA de 155/80 R13)
const TIRE_W = GEO.tireW;            // 0,155 (CONFIRMADA)
const RIM_R = GEO.rimR;              // 0,165 (aro 13")
const RIM_W = 5.0 * 0.0254;          // 5,0" (CONFIRMADA) entre flanges

const FC = {
  hub: V(0, TIRE_R, L.wheelZF),
  /** face de montagem da roda (offset ≈ 34 mm — APROXIMADA, não documentado) */
  mount: L.wheelZF + 0.034,
  /** centro do coxim superior / topo do amortecedor (coincide com a torre da carroceria) */
  top: V(-0.014, 0.8, 0.59),
  /** centro da esfera do pivô */
  ball: V(0.005, 0.16, 0.65),
  strutBot: V(-0.008, 0.36, 0.59),
  seatLowY: 0.607,
  seatUpY: 0.748,
  /** buchas internas da bandeja (eixo de articulação paralelo a X) */
  armF: V(0.15, 0.185, 0.36),
  armR: V(-0.18, 0.185, 0.36),
  /** centro da esfera do terminal de direção (braço de direção voltado para trás) */
  tie: V(-0.135, 0.37, 0.615),
  /** disco Ø ≈ 240 mm (DESCONHECIDO) */
  discR: 0.12,
  discIn: 0.075,
  discZ: 0.7,
  discT: 0.012,
  /** posição angular da pinça (atrás do eixo, levemente acima) */
  calAng: PI - 0.12,
  calR: 0.098,
};
const KP_AXIS = FC.top.clone().sub(FC.ball).normalize();             // eixo do pino mestre (local)
const STRUT_AXIS = FC.top.clone().sub(FC.strutBot).normalize();       // eixo do amortecedor (local)
const ARM_PIVOT = V(0, FC.armF.y, FC.armF.z);
const ARM_LEN = Math.hypot(FC.ball.y - ARM_PIVOT.y, FC.ball.z - ARM_PIVOT.z);
const ARM_A0 = Math.atan2(FC.ball.y - ARM_PIVOT.y, FC.ball.z - ARM_PIVOT.z);

const RC = {
  hub: V(0, TIRE_R, L.wheelZR),
  mount: L.wheelZR + 0.034,
  /** tambor Ø ≈ 185 mm (DESCONHECIDO) */
  drumR: 0.0925,
  drumZ0: 0.666,
  drumZ1: 0.723,
  /** chapa do braço 0,644–0,652; espelho 0,652–0,6545; flange da ponta de eixo 0,6545–0,662 */
  plateZ: 0.653,
  shoeZ: 0.69,
  shoeW: 0.032,
  /** cilindro de roda no alto, ancoragem fixa embaixo */
  wcY: 0.074,
  anchorY: -0.072,
};
/** buchas dianteiras dos braços longitudinais (X ≈ −0,75 m): eixo de giro do conjunto traseiro */
const RPIV = V(-0.75, 0.29, 0);
const R_ARM_LEN = Math.abs(RX - RPIV.x);
const BEAM_X = -1.08;
const RSPRING = { x: RX, z: 0.54, y0: 0.186, y1: 0.32, R: 0.052, wire: 0.0055, turns: 4.2 };
const RSHOCK = { low: V(-1.3, 0.225, 0.6), up: V(-1.34, 0.58, 0.555) };

const RACK = { x: 0.95, y: 0.42, half: 0.385, housing0: -0.3, housing1: 0.29, pinionZ: -0.255, travel: 0.07 };
const COL = {
  wheel: V(L.steeringWheel.x, L.steeringWheel.y, L.steeringWheel.z),
  low: V(0.74, 0.6, -0.36),
  uj1: V(0.775, 0.575, -0.356),
  uj2: V(0.93, 0.515, -0.266),
};
/** voltas do volante de batente a batente: 3,7 (MAN F-15, direção mecânica — kb dir-sistema) */
const STEER_TURNS = 3.7;
const MAX_STEER = deg(27);           // dir.esterco (INFERIDA) — roda externa

const BRK = {
  pedalPivot: V(0.72, 0.8, -0.33),
  pedalPad: V(0.6, 0.43, -0.33),
  clevis: V(0.718, 0.742, -0.33),
  servoRearX: L.firewallX + 0.006,
  servoFrontX: L.brakeMaster.x + 0.025,
  servoR: 0.1016,                    // 8" → Ø 203 mm (CONFIRMADA: servo de 8")
  axisY: L.servo.y,
  axisZ: L.servo.z,
  mcLen: 0.17,
  gap: 0.002,                        // folga pastilha/disco e lona/tambor EXAGERADA (didática)
};

// =====================================================================================
// Ajudantes de geometria locais
// =====================================================================================
const Y = V(0, 1, 0);
const q1 = new THREE.Quaternion();

function at(g: THREE.BufferGeometry, p: V3) { g.translate(p.x, p.y, p.z); return g; }
/** Orienta uma geometria construída ao longo de +Y para o eixo `dir`, com base em `p`. */
function along(g: THREE.BufferGeometry, p: V3, dir: V3) {
  q1.setFromUnitVectors(Y, dir.clone().normalize());
  g.applyQuaternion(q1);
  return at(g, p);
}
/** Sólido de revolução com eixo `dir` a partir de `p` (perfil [raio, posição axial]). */
function latheAt(profile: [number, number][], p: V3, dir: V3, seg = 40) {
  return along(lathe(profile, seg), p, dir);
}
/** Cilindro entre dois pontos (com segmentos próprios). */
function cylAB(a: V3, b: V3, r: number, seg = 16) { return rod(a, b, r, seg); }
/** Toro com eixo `dir` centrado em `p`. */
function torusAt(p: V3, dir: V3, R: number, r: number, segT = 36, segR = 10) {
  const g = new THREE.TorusGeometry(R, r, segR, segT);
  g.rotateX(-PI / 2); // eixo do toro: +Y
  return along(g, p, dir);
}
/** Cabeça sextavada + arruela, eixo `dir`, apoiada em `p`. */
function boltHead(p: V3, dir: V3, s = 0.007, h = 0.005) {
  const g = merge([place0(cyl(s * 1.15, h * 0.35, 16), 0, h * 0.175, 0), place0(cyl(s, h, 6), 0, h * 0.35 + h / 2, 0)]);
  return along(g, p, dir);
}
function place0(g: THREE.BufferGeometry, x: number, y: number, z: number) { g.translate(x, y, z); return g; }
/** Caixa arredondada centrada em `p`. */
function boxAt(w: number, h: number, d: number, p: V3, r = 0.003) { return at(rbox(w, h, d, r), p); }
/** Placa extrudada no plano YZ (contorno em [z, y]), espessura em X. */
function plateYZ(pts: [number, number][], thick: number, x = 0, bevel = 0.002) {
  const g = plate(polyShape(pts.map(([z, y]) => [-z, y] as [number, number])), thick, bevel);
  g.rotateY(PI / 2);
  g.translate(x, 0, 0);
  return g;
}
/** Placa extrudada no plano XZ (contorno em [x, z]), espessura em Y. */
function plateXZ(pts: [number, number][], thick: number, y = 0, bevel = 0.002, smooth = false) {
  const sh = smooth ? smoothShape(pts.map(([x, z]) => [x, -z] as [number, number]), 6) : polyShape(pts.map(([x, z]) => [x, -z] as [number, number]));
  const g = plate(sh, thick, bevel);
  g.rotateX(-PI / 2);
  g.translate(0, y, 0);
  return g;
}
/** Placa extrudada no plano XY (contorno em [x, y]), espessura em Z centrada em `z`. */
function plateXY(pts: [number, number][], thick: number, z = 0, bevel = 0.0015, smooth = false) {
  const sh = smooth ? smoothShape(pts, 6) : polyShape(pts);
  const g = plate(sh, thick, bevel);
  g.translate(0, 0, z);
  return g;
}
/** Grupo-pivô: posicionado em `p`, com filho deslocado de −p (filhos usam as coordenadas do pai). */
function pivot(parent: THREE.Object3D, p: V3, name: string) {
  const g = new THREE.Group();
  g.name = name;
  g.position.copy(p);
  const off = new THREE.Group();
  off.position.copy(p).multiplyScalar(-1);
  g.add(off);
  parent.add(g);
  return { g, off };
}
function group(parent: THREE.Object3D, name: string, p?: V3) {
  const g = new THREE.Group();
  g.name = name;
  if (p) g.position.copy(p);
  parent.add(g);
  return g;
}

/** Atualiza in-place a geometria de um tubo flexível (mangueira) entre pontos móveis. */
function retube(mesh: THREE.Mesh, pts: V3[], r: number, seg: number, radial: number) {
  const g = tube(pts, r, seg, radial);
  const dst = mesh.geometry as THREE.BufferGeometry;
  const pa = dst.getAttribute('position') as THREE.BufferAttribute;
  const na = dst.getAttribute('normal') as THREE.BufferAttribute;
  const ps = g.getAttribute('position') as THREE.BufferAttribute;
  const ns = g.getAttribute('normal') as THREE.BufferAttribute;
  if (pa && na && ps.count === pa.count) {
    (pa.array as Float32Array).set(ps.array as Float32Array);
    (na.array as Float32Array).set(ns.array as Float32Array);
    pa.needsUpdate = true;
    na.needsUpdate = true;
    dst.computeBoundingSphere();
  }
  g.dispose();
}

// =====================================================================================
// Estado de animação (referências guardadas no build)
// =====================================================================================
interface Follower { g: THREE.Group; target: THREE.Object3D }
interface FrontRig {
  s: Side;
  corner: THREE.Group;
  steer: THREE.Group;
  bump: THREE.Group;
  arm: THREE.Group;
  spin: THREE.Group;
  strutBody: THREE.Group;
  boot: THREE.Group;
  bootBase: V3;
  bootLen: number;
  spring: THREE.Group;
  springLen: number;
  springBase: V3;
  padIn: THREE.Group;
  padOut: THREE.Group;
  calBody: THREE.Group;
  piston: THREE.Group;
  tieBall: THREE.Object3D;
  hoseEnd: THREE.Object3D;
}
interface RearRig {
  s: Side;
  corner: THREE.Group;
  spin: THREE.Group;
  shoeF: THREE.Group[];
  shoeR: THREE.Group[];
  wcPistons: THREE.Group[];
  spring: THREE.Group | null;
  shockLow: THREE.Group | null;
  shockUp: THREE.Group | null;
  hoseEnd: THREE.Object3D;
}
interface Spinner { g: THREE.Group; q0: THREE.Quaternion; sign: number }
interface Hose { mesh: THREE.Mesh; a: V3; end: THREE.Object3D; r: number; seg: number; radial: number; droop: number }
const R: {
  root: THREE.Group | null;
  front: FrontRig[];
  rear: RearRig[];
  rearAxle: THREE.Group | null;
  followers: Follower[];
  rack: THREE.Group | null;
  spinners: Spinner[];
  boots: { s: Side; g: THREE.Group; len0: number; z0: number }[];
  tieRods: { s: Side; g: THREE.Group; len0: number; a: V3; ball: THREE.Object3D }[];
  wheelSpin: THREE.Group | null;
  pedal: THREE.Group | null;
  pushrod: THREE.Group | null;
  hoses: Hose[];
  last: string;
} = {
  root: null, front: [], rear: [], rearAxle: null, followers: [], rack: null, spinners: [], boots: [],
  tieRods: [], wheelSpin: null, pedal: null, pushrod: null, hoses: [], last: '',
};

function resetRig() {
  R.root = null; R.front = []; R.rear = []; R.rearAxle = null; R.followers = []; R.rack = null; R.spinners = []; R.boots = [];
  R.tieRods = []; R.wheelSpin = null; R.pedal = null; R.pushrod = null; R.hoses = []; R.last = '';
}

// =====================================================================================
// RODAS: pneu 155/80 R13, aro de aço 5,0x13, calota, parafusos (4 por roda — MAN PDF 166)
// =====================================================================================
const AXZ = V(0, 0, 1);

/** Perfil fechado com espessura a partir de uma polilinha [r, z] (offset para dentro). */
function thickProfile(pts: [number, number][], t: number): [number, number][] {
  const off: [number, number][] = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1];
    const n = Math.hypot(dr, dz) || 1;
    return [p[0] - (dz / n) * t, p[1] + (dr / n) * t];
  });
  return [...pts, ...off.reverse(), pts[0]];
}

/** Seção do pneu (meia largura 0,0775 = 155/2) amostrada por comprimento de arco. */
function tireSection(n: number) {
  const hw = TIRE_W / 2;
  const P: [number, number][] = [
    [0.1665, -0.058], [0.178, -0.067], [0.2, -0.0745], [0.228, -hw], [0.254, -0.0738], [0.271, -0.0665], [0.2825, -0.056],
    [0.2875, -0.045], [TIRE_R, -0.031], [TIRE_R, 0], [TIRE_R, 0.031], [0.2875, 0.045], [0.2825, 0.056], [0.271, 0.0665],
    [0.254, 0.0738], [0.228, hw], [0.2, 0.0745], [0.178, 0.067], [0.1665, 0.058],
  ];
  const c = new THREE.SplineCurve(P.map(([r, z]) => new THREE.Vector2(r, z)));
  return c.getSpacedPoints(n);
}

function tireGeo(center: V3, nu = 160, nv = 34) {
  const sec = tireSection(nv);
  const N = 32;                       // passo dos sulcos transversais (ilustrativo)
  return paramSurface((u, v) => {
    const p = sec[Math.round(v * nv)];
    let r = p.x;
    const z = p.y;
    const a = u * PI * 2;
    const az = Math.abs(z);
    if (r > 0.282 && az < 0.056) {
      // sulcos circunferenciais
      if (Math.abs(az - 0.021) < 0.0042) r -= 0.0075;
      // sulcos transversais inclinados, defasados entre os lados (ombros)
      const ph = u * N + (z > 0 ? 0.5 : 0) + az * 9;
      const fr = ph - Math.floor(ph);
      if (az > 0.026 && fr < 0.2) r -= 0.0068;
      if (az < 0.017 && Math.abs(fr - 0.5) < 0.07) r -= 0.004; // lamelas centrais
    }
    return V(center.x + r * Math.cos(a), center.y + r * Math.sin(a), center.z + z);
  }, nu, nv);
}

function rimGeo(center: V3) {
  const hw = RIM_W / 2;               // 0,0635 entre flanges
  const half: [number, number][] = [
    [0.1795, -hw - 0.0065], [0.1832, -hw - 0.003], [0.181, -hw + 0.001], [0.1722, -hw + 0.002], [0.1656, -hw + 0.0045],
    [0.165, -0.042], [0.1666, -0.038], [0.1655, -0.033], [0.144, -0.02], [0.1438, 0.016], [0.1655, 0.03], [0.1666, 0.037],
    [0.165, 0.042], [0.1656, hw - 0.0045], [0.1722, hw - 0.002], [0.181, hw - 0.001], [0.1832, hw + 0.003], [0.1795, hw + 0.0065],
  ];
  const barrel = latheAt(thickProfile(half, 0.0026), center, AXZ, 48);
  // disco central estampado: face de apoio plana, anel de reforço, cone com furos de ventilação
  const zOff = FC.mount - L.wheelZF;  // 0,034 (offset APROXIMADO)
  const zf = (r: number) => {
    if (r < 0.072) return zOff;
    if (r < 0.088) return lerp(zOff, zOff + 0.011, Math.sin(((r - 0.072) / 0.016) * PI / 2));
    if (r < 0.132) return lerp(zOff + 0.011, zOff + 0.002, (r - 0.088) / 0.044);
    return lerp(zOff + 0.002, zOff - 0.004, (r - 0.132) / 0.0115);
  };
  const sh = new THREE.Shape();
  sh.absarc(0, 0, 0.1435, 0, PI * 2, false);
  const hole = (x: number, y: number, r: number) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, PI * 2, true); sh.holes.push(p); };
  hole(0, 0, 0.0295);
  for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2; hole(0.049 * Math.cos(a), 0.049 * Math.sin(a), 0.0072); }
  for (let k = 0; k < 6; k++) {
    const a = (k * PI) / 3, r0 = 0.1125;
    const p = new THREE.Path();
    const pts: THREE.Vector2[] = [];
    for (let j = 0; j <= 16; j++) {
      const t = (j / 16) * PI * 2;
      const rr = r0 + 0.0075 * Math.cos(t), aa = a + 0.17 * Math.sin(t);
      pts.push(new THREE.Vector2(rr * Math.cos(aa), rr * Math.sin(aa)));
    }
    p.setFromPoints(pts.reverse());
    sh.holes.push(p);
  }
  const disc = warpShape(sh, (x, y) => V(center.x + x, center.y + y, center.z + zf(Math.hypot(x, y))), 0.02, 8);
  const weld = latheAt([[0.1436, -0.004], [0.1436, zOff - 0.004]], center, AXZ, 48);
  return { barrel, disc: merge([disc, weld]) };
}

function hubcapGeo(center: V3) {
  const prof: [number, number][] = [[0.001, 0.0792], [0.028, 0.0788], [0.034, 0.0755], [0.06, 0.0715], [0.095, 0.0735], [0.132, 0.0785], [0.158, 0.0815], [0.172, 0.0808], [0.178, 0.0755], [0.1765, 0.069]];
  const cap = latheAt(thickProfile(prof, 0.0022), center, AXZ, 48);
  // aberturas radiais (insertos escuros) e emblema central — desenho de calota APROXIMADO
  const slots: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k * PI * 2) / 10;
    const g = new THREE.BoxGeometry(0.034, 0.009, 0.003);
    g.translate(0.12, 0, 0);
    g.rotateZ(a);
    g.translate(center.x, center.y, center.z + 0.0772);
    slots.push(g);
  }
  const badge = latheAt([[0.001, 0.0805], [0.022, 0.0805], [0.024, 0.0795], [0.024, 0.0785]], center, AXZ, 32);
  return { cap, dark: merge([...slots, badge]) };
}

function buildWheel(ctx: BuildCtx, parent: THREE.Object3D, id: string, center: V3, mountZ: number) {
  const w = ctx.part(id, parent, [0, 0, 0.34], 'rodas');
  ctx.mesh(w, tireGeo(center), 'tire', { name: 'pneu 155/80 R13' });
  const rim = rimGeo(center);
  ctx.mesh(w, rim.barrel, 'steelDark', { name: 'aro 5,0x13 (tala)' });
  ctx.mesh(w, rim.disc, 'steelDark', { name: 'disco central estampado' });
  const bolts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = PI / 4 + (k * PI) / 2;
    const p = V(center.x + 0.049 * Math.cos(a), center.y + 0.049 * Math.sin(a), mountZ + 0.001);
    bolts.push(boltHead(p, AXZ, 0.0095, 0.012));
    bolts.push(at(cylZ(0.0062, 0.05, 12), p.clone().add(V(0, 0, -0.024))));
  }
  ctx.mesh(w, merge(bolts), 'zinc', { name: 'parafusos de roda (4)' });
  const valve = merge([
    cylAB(V(center.x, center.y + 0.147, center.z + 0.012), V(center.x, center.y + 0.152, center.z + 0.052), 0.0042, 10),
    cylAB(V(center.x, center.y + 0.152, center.z + 0.052), V(center.x, center.y + 0.1525, center.z + 0.062), 0.0035, 10),
  ]);
  ctx.mesh(w, valve, 'rubber', { name: 'válvula de enchimento' });
  const hc = hubcapGeo(center);
  ctx.mesh(w, hc.cap, 'steel', { name: 'calota (desenho APROXIMADO)', color: 0x9096a0 });
  ctx.mesh(w, hc.dark, 'blackPlastic', { name: 'aberturas e emblema da calota' });
  return w;
}

// =====================================================================================
// FREIO DIANTEIRO: disco sólido + pinça flutuante de 1 pistão (MAN F-13); medidas DESCONHECIDAS
// Referencial canônico da pinça: X radial (a partir do centro do cubo), Y tangencial, Z axial (para fora).
// =====================================================================================
function padGeo(inner: boolean) {
  const arc = (r: number, a0: number, a1: number, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [r * Math.cos(a), r * Math.sin(a)] as [number, number]; });
  const lin = [...arc(0.1175, -0.29, 0.29), ...arc(0.0785, 0.27, -0.27)];
  const back = [...arc(0.121, -0.36, 0.36), [0.104, 0.4] as [number, number], [0.094, 0.4] as [number, number], ...arc(0.075, 0.34, -0.34), [0.094, -0.4] as [number, number], [0.104, -0.4] as [number, number]];
  const zL = inner ? 0.689 : 0.711;
  const zB = inner ? 0.68375 : 0.71625;
  return { lining: plateXY(lin, 0.006, zL, 0.0008), backing: plateXY(back, 0.0045, zB, 0.0006) };
}

function discGeo(c: V3) {
  const prof: [number, number][] = [
    [FC.discIn, FC.discZ - FC.discT / 2], [FC.discR - 0.0006, FC.discZ - FC.discT / 2], [FC.discR, FC.discZ - FC.discT / 2 + 0.0008],
    [FC.discR, FC.discZ + FC.discT / 2 - 0.0008], [FC.discR - 0.0006, FC.discZ + FC.discT / 2], [0.0705, FC.discZ + FC.discT / 2],
    [0.0705, FC.mount - 0.0005], [0.069, FC.mount], [0.0302, FC.mount], [0.0302, FC.mount - 0.0055], [0.0665, FC.mount - 0.0055],
    [0.0665, FC.discZ + 0.002], [FC.discIn, FC.discZ - FC.discT / 2],
  ];
  const disc = latheAt(prof, V(c.x, c.y, 0), AXZ, 64);
  const screws: THREE.BufferGeometry[] = [];
  for (const a of [0, PI]) screws.push(at(cylZ(0.0055, 0.003, 12), V(c.x + 0.036 * Math.cos(a), c.y + 0.036 * Math.sin(a), FC.mount + 0.0012)));
  for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2; screws.push(at(cylZ(0.0068, 0.0012, 14), V(c.x + 0.049 * Math.cos(a), c.y + 0.049 * Math.sin(a), FC.mount + 0.0003))); }
  return { disc, marks: merge(screws) };
}

/** Pinça flutuante: suporte fixo na manga + corpo deslizante (ponte e dedos) + pistão. */
function buildCaliper(ctx: BuildCtx, frame: THREE.Group, id: string) {
  const p = ctx.part(id, frame, [0.12, 0, 0.14], 'freio dianteiro');
  const xP = FC.calR;
  // suporte (ancoragem) aparafusado na manga
  const sup: THREE.BufferGeometry[] = [];
  for (const t of [-1, 1]) {
    sup.push(boxAt(0.03, 0.022, 0.024, V(0.085, t * 0.052, 0.657), 0.004));
    sup.push(boxAt(0.016, 0.02, 0.074, V(0.128, t * 0.052, 0.69), 0.004));
    sup.push(boxAt(0.05, 0.016, 0.008, V(0.104, t * 0.052, 0.7235), 0.003));
  }
  ctx.mesh(p, merge(sup), 'castIron', { name: 'suporte da pinça' });
  ctx.mesh(p, merge([-1, 1].map(t => boltHead(V(0.085, t * 0.052, 0.645), V(0, 0, -1), 0.0075, 0.007))), 'zinc', { name: 'parafusos do suporte' });
  // corpo deslizante
  const body = group(p, 'corpo flutuante');
  const housing = latheAt([[0.001, 0.643], [0.029, 0.643], [0.0325, 0.647], [0.0325, 0.679], [0.001, 0.679]], V(xP, 0, 0), AXZ, 36);
  const bridge = boxAt(0.018, 0.074, 0.068, V(0.131, 0, 0.693), 0.004);
  const fingerShape = plateXY([[0.083, -0.035], [0.136, -0.038], [0.136, 0.038], [0.083, 0.035], [0.083, 0.012], [0.1, 0.008], [0.1, -0.008], [0.083, -0.012]], 0.0085, 0.7228, 0.0012);
  const ears = merge([-1, 1].map(t => boxAt(0.022, 0.03, 0.018, V(0.11, t * 0.047, 0.656), 0.004)));
  ctx.mesh(body, merge([housing, bridge, fingerShape, ears]), 'castIron', { name: 'corpo da pinça (ponte e dedos)' });
  const pins = merge([-1, 1].map(t => merge([cylAB(V(0.11, t * 0.058, 0.636), V(0.11, t * 0.058, 0.69), 0.0055, 12), boltHead(V(0.11, t * 0.058, 0.636), V(0, 0, -1), 0.0075, 0.006)])));
  ctx.mesh(body, pins, 'zinc', { name: 'pinos-guia' });
  ctx.mesh(body, merge([-1, 1].map(t => latheAt([[0.0056, 0], [0.0095, 0.002], [0.0088, 0.006], [0.0098, 0.01], [0.0088, 0.014], [0.0056, 0.018]], V(0.11, t * 0.058, 0.668), AXZ, 14))), 'rubber', { name: 'coifas dos pinos-guia' });
  const nipple = merge([cylAB(V(0.126, 0.02, 0.652), V(0.142, 0.02, 0.652), 0.0035, 10), at(cylX(0.005, 0.006, 6), V(0.137, 0.02, 0.652))]);
  ctx.mesh(body, nipple, 'brass', { name: 'sangrador' });
  const banjo = merge([at(cylZ(0.0075, 0.008, 6), V(0.105, -0.014, 0.638)), cylAB(V(0.105, -0.014, 0.634), V(0.105, -0.014, 0.628), 0.004, 10)]);
  ctx.mesh(body, banjo, 'zinc', { name: 'conexão da mangueira' });
  const hoseEnd = new THREE.Object3D();
  hoseEnd.position.set(0.105, -0.014, 0.626);
  body.add(hoseEnd);
  // pistão
  const piston = group(p, 'pistão');
  ctx.mesh(piston, latheAt([[0.001, 0.666], [0.0238, 0.666], [0.0238, 0.6813], [0.001, 0.6813]], V(xP, 0, 0), AXZ, 32), 'chrome', { name: 'pistão (Ø desconhecido)' });
  ctx.mesh(piston, latheAt([[0.0236, 0.6775], [0.028, 0.677], [0.0295, 0.6795], [0.0282, 0.681], [0.0238, 0.681]], V(xP, 0, 0), AXZ, 32), 'rubber', { name: 'guarda-pó do pistão' });
  return { body, piston, hoseEnd };
}

// =====================================================================================
// SUSPENSÃO DIANTEIRA McPHERSON (canto local espelhado)
// =====================================================================================
/** Ponto do eixo do amortecedor na altura y. */
function strutAt(y: number) { return FC.strutBot.clone().addScaledVector(STRUT_AXIS, (y - FC.strutBot.y) / STRUT_AXIS.y); }

function armOutline(): [number, number][] {
  return [[0.18, 0.334], [0.18, 0.39], [0.07, 0.53], [0.045, 0.632], [0.03, 0.676], [-0.02, 0.682], [-0.045, 0.64], [-0.095, 0.47], [-0.21, 0.397], [-0.21, 0.334], [-0.13, 0.346], [-0.05, 0.4], [0.02, 0.41], [0.09, 0.36]];
}

function buildFrontCorner(cS: BuildCtx, cF: BuildCtx, cW: BuildCtx, cD: BuildCtx, root: THREE.Group, s: Side): FrontRig {
  const tag = s < 0 ? 'e' : 'd';
  const tagW = s < 0 ? 'de' : 'dd';
  const corner = group(root, `canto dianteiro ${tag}`, V(FX, 0, 0));
  corner.scale.z = s;

  // ---------------- bandeja (braço oscilante triangular) ----------------
  const armP = pivot(corner, ARM_PIVOT, 'pivô da bandeja');
  const arm = cS.part(`susp.bandeja_${tag}`, armP.off, [0, -0.14, 0.06], 'suspensão dianteira');
  const tilt = (g: THREE.BufferGeometry) => { g.translate(0, -ARM_PIVOT.y, -ARM_PIVOT.z); g.rotateX(-ARM_A0); g.translate(0, ARM_PIVOT.y, ARM_PIVOT.z); return g; };
  const outline = armOutline();
  const armPlate = plateXZ(outline, 0.0055, ARM_PIVOT.y, 0.0018, true);
  const lip = tube([...outline, outline[0]].map(([x, z]) => V(x, ARM_PIVOT.y - 0.009, z)), 0.0055, 120, 8, true);
  const ribs = tube([V(0.12, ARM_PIVOT.y + 0.004, 0.37), V(0.03, ARM_PIVOT.y + 0.006, 0.52), V(-0.005, ARM_PIVOT.y + 0.004, 0.62)], 0.006, 24, 8);
  const eyes = merge([at(cylX(0.026, 0.056, 28), FC.armF.clone()), at(cylX(0.028, 0.05, 28), FC.armR.clone())]);
  ctx3(cS, arm, tilt(merge([armPlate, lip, ribs])), 'blackMetal', 'chapa estampada com abas');
  ctx3(cS, arm, tilt(eyes), 'blackMetal', 'olhais das buchas');
  const bjFlange = merge([
    at(cyl(0.036, 0.004, 28), V(FC.ball.x, FC.ball.y + 0.0105, FC.ball.z)),
    ...[0, 1, 2].map(k => { const a = (k * 2 * PI) / 3 + 0.4; return boltHead(V(FC.ball.x + 0.028 * Math.cos(a), FC.ball.y + 0.0125, FC.ball.z + 0.028 * Math.sin(a)), Y, 0.0055, 0.005); }),
  ]);
  ctx3(cS, arm, bjFlange, 'zinc', 'flange e parafusos do pivô');

  // pivô (rótula inferior) preso na ponta da bandeja
  const pv = cS.part(`susp.pivo_${tag}`, armP.off, [0, -0.07, 0.05], 'suspensão dianteira');
  cS.mesh(pv, latheAt([[0.001, -0.026], [0.018, -0.026], [0.024, -0.016], [0.024, 0.008], [0.02, 0.012], [0.001, 0.012]], FC.ball, Y, 32), 'steelDark', { name: 'carcaça da rótula' });
  cS.mesh(pv, latheAt([[0.012, 0.012], [0.024, 0.014], [0.026, 0.02], [0.02, 0.026], [0.024, 0.031], [0.012, 0.036]], FC.ball, Y, 28), 'rubber', { name: 'coifa do pivô' });
  cS.mesh(pv, latheAt([[0.001, 0.012], [0.009, 0.012], [0.0105, 0.036], [0.0085, 0.05], [0.006, 0.05], [0.006, 0.062], [0.001, 0.062]], FC.ball, Y, 20), 'steel', { name: 'pino cônico' });
  cS.mesh(pv, at(cyl(0.0095, 0.008, 6), V(FC.ball.x, FC.ball.y + 0.056, FC.ball.z)), 'zinc', { name: 'porca do pino' });

  // ---------------- conjunto que esterça (gira em torno do eixo do pino mestre) ----------------
  const st = pivot(corner, FC.top, 'pino mestre');
  const steer = st.g;

  // amortecedor: haste, coxim, prato superior e batente fixos no topo; corpo desliza com o curso
  const sh = cS.part(`susp.amortecedor_${tagW}`, st.off, [0, 0.28, -0.04], 'suspensão dianteira');
  const rodA = strutAt(0.615), rodB = strutAt(0.79);
  cS.mesh(sh, cylAB(rodA, rodB, 0.0105, 20), 'chrome', { name: 'haste do amortecedor' });
  cS.mesh(sh, latheAt([[0.0105, 0], [0.019, 0.003], [0.021, 0.01], [0.017, 0.015], [0.021, 0.02], [0.017, 0.026], [0.02, 0.031], [0.0105, 0.035]], strutAt(0.7), STRUT_AXIS, 24), 'rubber', { name: 'batente de compressão' });
  cS.mesh(sh, latheAt(thickProfile([[0.012, -0.012], [0.05, -0.006], [0.074, -0.002], [0.079, 0.006]], 0.0025), strutAt(FC.seatUpY), STRUT_AXIS, 40), 'steelDark', { name: 'prato superior da mola' });
  const mount = merge([
    latheAt([[0.012, 0], [0.058, 0], [0.062, 0.006], [0.062, 0.022], [0.056, 0.028], [0.012, 0.028]], strutAt(0.751), STRUT_AXIS, 36),
  ]);
  cS.mesh(sh, mount, 'rubber', { name: 'coxim superior (borracha)' });
  cS.mesh(sh, merge([
    latheAt(thickProfile([[0.06, 0.0], [0.064, 0.006], [0.066, 0.026], [0.06, 0.03], [0.02, 0.031]], 0.0022), strutAt(0.75), STRUT_AXIS, 36),
    latheAt([[0.0105, 0], [0.03, 0], [0.03, 0.0025], [0.0105, 0.0025]], strutAt(0.797), STRUT_AXIS, 24),
    latheAt([[0.0105, 0], [0.012, 0], [0.012, 0.007], [0.0105, 0.007]], strutAt(0.7995), STRUT_AXIS, 6),
    ...[0, 1, 2].map(k => { const a = (k * 2 * PI) / 3 + 0.5; const pt = strutAt(0.776).add(V(0.045 * Math.cos(a), 0, 0.045 * Math.sin(a))); return merge([cylAB(pt, pt.clone().add(V(0, 0.03, 0)), 0.004, 8), at(cyl(0.0075, 0.006, 6), pt.clone().add(V(0, 0.024, 0)))]); }),
  ]), 'zinc', { name: 'capa, porca central e prisioneiros do coxim' });
  const strutBody = group(sh, 'corpo do amortecedor (desliza)');
  cS.mesh(strutBody, latheAt([[0.001, -0.004], [0.019, -0.004], [0.0235, 0], [0.0235, FC.seatLowY - FC.strutBot.y + 0.03], [0.018, FC.seatLowY - FC.strutBot.y + 0.036], [0.0108, FC.seatLowY - FC.strutBot.y + 0.037]], FC.strutBot, STRUT_AXIS, 32), 'blackMetal', { name: 'tubo do amortecedor (bitubo, pressurizado: DESCONHECIDO)' });
  cS.mesh(strutBody, latheAt(thickProfile([[0.0236, -0.012], [0.03, -0.006], [0.07, -0.002], [0.081, 0.004], [0.083, 0.012]], 0.0025), strutAt(FC.seatLowY), STRUT_AXIS, 40), 'blackMetal', { name: 'prato inferior da mola' });
  cS.mesh(strutBody, merge([boxAt(0.014, 0.022, 0.008, strutAt(0.5).add(V(-0.026, 0, -0.005)), 0.002)]), 'blackMetal', { name: 'suporte da mangueira de freio' });
  // coifa sanfonada do amortecedor (comprime com o curso)
  const bootG = group(sh, 'coifa do amortecedor');
  const bootBase = strutAt(FC.seatLowY + 0.03);
  const bootLen = (0.7 - (FC.seatLowY + 0.03)) / STRUT_AXIS.y;
  const bp: [number, number][] = [];
  for (let i = 0; i <= 12; i++) bp.push([i % 2 ? 0.0215 : 0.0175, (i / 12) * bootLen]);
  cS.mesh(bootG, lathe(bp, 24), 'rubber', { name: 'coifa sanfonada' });
  bootG.position.copy(bootBase);
  bootG.quaternion.setFromUnitVectors(Y, STRUT_AXIS);

  // mola helicoidal
  const sp = cS.part(`susp.mola_${tagW}`, st.off, [0, 0.16, 0.12], 'suspensão dianteira');
  const springLen = (FC.seatUpY - FC.seatLowY - 0.004) / STRUT_AXIS.y;
  const springG = group(sp, 'mola (escala com o curso)');
  cS.mesh(springG, spring(0.064, 0.0058, 4.6, springLen, 230), 'redPaint', { name: 'mola helicoidal (rigidez DESCONHECIDA)', color: 0x2c3238 });
  const springBase = strutAt(FC.seatLowY + 0.002);
  springG.position.copy(springBase);
  springG.quaternion.setFromUnitVectors(Y, STRUT_AXIS);

  // ---------------- conjunto que sobe/desce com o curso ----------------
  const bump = group(st.off, 'curso da suspensão');
  const hub = FC.hub;

  // manga de eixo
  const mg = cS.part(`susp.manga_${tag}`, bump, [0, -0.02, -0.07], 'suspensão dianteira');
  const housing = latheAt([[0.036, 0.632], [0.057, 0.632], [0.0605, 0.637], [0.0605, 0.686], [0.056, 0.692], [0.036, 0.692], [0.036, 0.632]], V(hub.x, hub.y, 0), AXZ, 40);
  const upperWeb = plateYZ([[0.632, 0.338], [0.682, 0.338], [0.668, 0.372], [0.617, 0.398], [0.608, 0.452], [0.572, 0.452], [0.572, 0.388], [0.598, 0.35]], 0.034, 0, 0.003);
  const lowerWeb = plateYZ([[0.634, 0.242], [0.68, 0.242], [0.678, 0.205], [0.671, 0.176], [0.629, 0.176], [0.633, 0.205]], 0.032, 0, 0.003);
  const clamp = latheAt([[0.0245, 0], [0.0345, 0], [0.0355, 0.005], [0.0355, 0.077], [0.0345, 0.082], [0.0245, 0.082]], strutAt(0.37), STRUT_AXIS, 32);
  const clampEars = merge([boxAt(0.03, 0.074, 0.016, strutAt(0.411).add(V(-0.012, 0, 0.038)), 0.003)]);
  const boss = merge([at(cyl(0.021, 0.034, 24), V(FC.ball.x, 0.19, FC.ball.z)), at(cylX(0.012, 0.05, 12), V(FC.ball.x, 0.195, FC.ball.z - 0.02))]);
  const armEye = V(FC.tie.x, FC.tie.y + 0.026, FC.tie.z);
  const steerArm = merge([cylAB(V(-0.04, 0.352, 0.642), armEye, 0.0115, 14), at(cyl(0.0165, 0.02, 20), armEye)]);
  const calLug: THREE.BufferGeometry[] = [];
  for (const t of [-1, 1]) {
    const a = FC.calAng, r = 0.085, tt = t * 0.052;
    const p = V(hub.x + r * Math.cos(a) - tt * Math.sin(a), hub.y + r * Math.sin(a) + tt * Math.cos(a), 0.652);
    calLug.push(at(cylZ(0.0125, 0.026, 16), p.clone()));
    calLug.push(cylAB(p.clone().add(V(0, 0, -0.008)), V(hub.x - 0.045, hub.y + t * 0.032, 0.66), 0.009, 10));
  }
  cS.mesh(mg, merge([housing, upperWeb, lowerWeb, clamp, clampEars, boss, steerArm, ...calLug]), 'castIron', { name: 'manga de eixo (ferro fundido — material APROXIMADO)' });
  cS.mesh(mg, merge([
    ...[0.392, 0.43].map(yy => merge([cylAB(strutAt(yy).add(V(-0.03, 0, 0.038)), strutAt(yy).add(V(0.008, 0, 0.038)), 0.0055, 10), boltHead(strutAt(yy).add(V(0.008, 0, 0.038)), V(1, 0, 0), 0.0085, 0.007)])),
    boltHead(V(FC.ball.x + 0.025, 0.195, FC.ball.z - 0.02), V(1, 0, 0), 0.0075, 0.006),
  ]), 'zinc', { name: 'parafusos de aperto' });

  // cubo com rolamento (gira com a roda)
  const sp0 = pivot(bump, V(hub.x, hub.y, 0), 'giro da roda');
  const spin = sp0.g;
  const cb = cS.part(`susp.cubo_${tagW}`, sp0.off, [0, 0, 0.1], 'suspensão dianteira');
  cS.mesh(cb, merge([
    latheAt([[0.012, 0.632], [0.027, 0.632], [0.027, 0.71], [0.064, 0.712], [0.066, 0.716], [0.066, FC.mount - 0.006], [0.0292, FC.mount - 0.006], [0.0292, FC.mount + 0.009], [0.026, FC.mount + 0.011], [0.012, FC.mount + 0.011]], V(hub.x, hub.y, 0), AXZ, 40),
  ]), 'steel', { name: 'cubo (flange e guia central)' });
  cS.mesh(cb, merge([
    latheAt([[0.027, 0.634], [0.0362, 0.634], [0.0362, 0.69], [0.027, 0.69]], V(hub.x, hub.y, 0), AXZ, 32),
    ...Array.from({ length: 14 }, (_, k) => { const a = (k * PI * 2) / 14; return merge([0.648, 0.676].map(z => at(new THREE.SphereGeometry(0.0045, 8, 6), V(hub.x + 0.0315 * Math.cos(a), hub.y + 0.0315 * Math.sin(a), z)))); }),
  ]), 'steelDark', { name: 'rolamento de duas carreiras (esferas)' });
  cS.mesh(cb, merge([at(cylZ(0.0135, 0.012, 6), V(hub.x, hub.y, FC.mount + 0.017)), at(cylZ(0.017, 0.002, 24), V(hub.x, hub.y, FC.mount + 0.012))]), 'zinc', { name: 'porca do cubo e arruela' });

  // disco de freio (sólido, Ø ≈ 240 mm DESCONHECIDO)
  const dk = cF.part(`frei.disco_${tag}`, sp0.off, [0, 0, 0.2], 'freio dianteiro');
  const dg = discGeo(hub);
  cF.mesh(dk, dg.disc, 'castIron', { name: 'disco sólido (Ø desenhado ≈ 240 mm)' });
  cF.mesh(dk, dg.marks, 'zinc', { name: 'parafusos de posicionamento' });

  // roda completa
  buildWheel(cW, sp0.off, `roda.${tagW}`, hub, FC.mount);

  // pinça + quadros de referência das pastilhas
  const calFrame = group(bump, 'referencial da pinça', V(hub.x, hub.y, 0));
  calFrame.rotation.z = FC.calAng;
  const cal = buildCaliper(cF, calFrame, `frei.pinca_${tag}`);
  const padIn = group(calFrame, 'ref. pastilha interna');
  const padOut = group(calFrame, 'ref. pastilha externa');

  // terminal de direção (preso ao braço da manga)
  const te = cD.part(`dir.terminal_${tag}`, bump, [-0.08, 0.02, 0.0], 'direção');
  const rackRest = V(RACK.x - FX, RACK.y, RACK.half);
  const tdir = rackRest.clone().sub(FC.tie).normalize();
  const shankEnd = FC.tie.clone().addScaledVector(tdir, 0.06);
  cD.mesh(te, merge([
    latheAt([[0.001, -0.016], [0.016, -0.016], [0.0195, -0.008], [0.0195, 0.008], [0.016, 0.013], [0.001, 0.013]], FC.tie, Y, 28),
    cylAB(FC.tie.clone().addScaledVector(tdir, 0.012), shankEnd, 0.0095, 14),
    at(cyl(0.012, 0.012, 6), FC.tie.clone().addScaledVector(tdir, 0.045)),
  ]), 'steelDark', { name: 'corpo do terminal e haste roscada' });
  cD.mesh(te, latheAt([[0.006, 0.012], [0.017, 0.014], [0.018, 0.02], [0.009, 0.025]], FC.tie, Y, 20), 'rubber', { name: 'coifa do terminal' });
  cD.mesh(te, merge([latheAt([[0.001, 0.02], [0.0075, 0.02], [0.0062, 0.05], [0.001, 0.05]], FC.tie, Y, 12), at(cyl(0.0095, 0.008, 6), V(FC.tie.x, FC.tie.y + 0.045, FC.tie.z))]), 'zinc', { name: 'pino cônico e porca' });
  const tieBall = new THREE.Object3D();
  tieBall.position.copy(shankEnd);
  bump.add(tieBall);

  return { s, corner, steer, bump, arm: armP.g, spin, strutBody, boot: bootG, bootBase, bootLen, spring: springG, springLen, springBase, padIn, padOut, calBody: cal.body, piston: cal.piston, tieBall, hoseEnd: cal.hoseEnd };
}

// =====================================================================================
// TRASEIRA: eixo de torção (viga em U + braços longitudinais), cubos, tambores
// =====================================================================================
function drumGeo(c: V3) {
  const prof: [number, number][] = [
    [0.0215, RC.mount + 0.0105], [0.029, RC.mount + 0.0105], [0.029, RC.mount], [0.098, RC.mount], [0.102, RC.mount - 0.003],
    [0.104, 0.712], [0.1035, 0.702], [0.1065, 0.698], [0.1035, 0.693], [0.1065, 0.689], [0.1035, 0.684], [0.1065, 0.68],
    [0.1035, 0.675], [0.104, 0.67], [0.101, RC.drumZ0], [RC.drumR, RC.drumZ0], [RC.drumR, 0.716], [0.088, 0.7185],
    [0.036, 0.7185], [0.036, 0.664], [0.0215, 0.664], [0.0215, RC.mount + 0.0105],
  ];
  const drum = latheAt(prof, V(c.x, c.y, 0), AXZ, 56);
  const marks: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) { const a = PI / 4 + (k * PI) / 2; marks.push(at(cylZ(0.0068, 0.0012, 14), V(c.x + 0.049 * Math.cos(a), c.y + 0.049 * Math.sin(a), RC.mount + 0.0003))); }
  marks.push(at(cylZ(0.006, 0.0014, 12), V(c.x + 0.075, c.y, RC.mount + 0.0005)));
  const cap = latheAt([[0.001, RC.mount + 0.0105], [0.0205, RC.mount + 0.0105], [0.021, RC.mount + 0.017], [0.017, RC.mount + 0.023], [0.001, RC.mount + 0.024]], V(c.x, c.y, 0), AXZ, 28);
  return { drum, marks: merge(marks), cap };
}

/** Sapata (alma + mesa + lona) em arco centrado no ângulo `mid`. */
function shoeGeo(c: V3, mid: number, gap: number) {
  const rL = RC.drumR - gap;           // face da lona em repouso
  const rT = rL - 0.0045;              // mesa
  const zc = RC.shoeZ;
  const sec = (r0: number, r1: number, a0: number, a1: number, w: number) => {
    const pr: [number, number][] = [[r0, zc - w / 2], [r1, zc - w / 2], [r1, zc + w / 2], [r0, zc + w / 2], [r0, zc - w / 2]];
    // lathe gira em torno de Y: (r·sen φ, y, r·cos φ); após rotateX(+90°) → (r·sen φ, −r·cos φ, y): ângulo polar = φ − 90°
    const g = lathe(pr, 28, a0 + PI / 2, a1 - a0);
    g.rotateX(PI / 2);
    return at(g, V(c.x, c.y, 0));
  };
  // ângulos medidos a partir de +X no plano XY (sentido anti-horário)
  const lining = sec(rT, rL, mid - deg(60), mid + deg(60), RC.shoeW);
  const table = sec(rT - 0.0025, rT, mid - deg(70), mid + deg(68), RC.shoeW + 0.002);
  const arc = (r: number, a0: number, a1: number, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [c.x + r * Math.cos(a), c.y + r * Math.sin(a)] as [number, number]; });
  const web = plateXY([...arc(rT - 0.002, mid - deg(71), mid + deg(69)), ...arc(0.058, mid + deg(62), mid - deg(64))], 0.004, zc, 0.0008);
  return { lining, steel: merge([table, web]) };
}

function buildRearCorner(cS: BuildCtx, cF: BuildCtx, cW: BuildCtx, axleOff: THREE.Group, s: Side): RearRig {
  const tag = s < 0 ? 'te' : 'td';
  const side = s < 0 ? 'e' : 'd';
  const corner = group(axleOff, `canto traseiro ${side}`, V(RX, 0, 0));
  corner.scale.z = s;
  const hub = RC.hub;

  // ponta de eixo (cubo traseiro fixo) com rolamentos
  const pe = cS.part(`susp.cubo_${tag}`, corner, [0, 0, 0.12], 'suspensão traseira');
  const flange = plateXY([[-0.038, -0.03], [0.038, -0.03], [0.044, -0.022], [0.044, 0.022], [0.038, 0.03], [-0.038, 0.03], [-0.044, 0.022], [-0.044, -0.022]].map(([x, y]) => [hub.x + x, hub.y + y] as [number, number]), 0.0075, 0.658, 0.001);
  const spindle = latheAt([[0.001, 0.662], [0.022, 0.662], [0.02, 0.668], [0.02, 0.7], [0.0165, 0.703], [0.0165, 0.725], [0.012, 0.727], [0.012, 0.738], [0.001, 0.738]], V(hub.x, hub.y, 0), AXZ, 28);
  cS.mesh(pe, merge([flange, spindle]), 'steel', { name: 'ponta de eixo (flange e manga)' });
  cS.mesh(pe, merge([
    latheAt([[0.02, 0.669], [0.034, 0.669], [0.034, 0.684], [0.02, 0.684]], V(hub.x, hub.y, 0), AXZ, 28),
    latheAt([[0.0165, 0.706], [0.03, 0.706], [0.03, 0.717], [0.0165, 0.717]], V(hub.x, hub.y, 0), AXZ, 28),
  ]), 'steelDark', { name: 'rolamentos do cubo (interno e externo)' });
  cS.mesh(pe, merge([
    at(cylZ(0.0125, 0.008, 6), V(hub.x, hub.y, 0.732)),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => boltHead(V(hub.x + a * 0.031, hub.y + b * 0.02, 0.6615), AXZ, 0.006, 0.005)),
  ]), 'zinc', { name: 'porca do cubo e parafusos da flange' });

  // espelho (prato de ancoragem do freio)
  const es = cF.part(`frei.espelho_${tag}`, corner, [0, 0, 0.06], 'freio traseiro');
  const plateProf: [number, number][] = [[0.024, RC.plateZ], [0.07, RC.plateZ], [0.09, RC.plateZ + 0.004], [0.101, RC.plateZ + 0.009], [0.1055, RC.plateZ + 0.0145], [0.1065, RC.plateZ + 0.017]];
  cF.mesh(es, latheAt(thickProfile(plateProf, 0.0016), V(hub.x, hub.y, 0), AXZ, 48), 'blackMetal', { name: 'espelho estampado' });
  cF.mesh(es, merge([
    boxAt(0.042, 0.016, 0.045, V(hub.x, hub.y + RC.anchorY - 0.003, RC.plateZ + 0.024), 0.003),
    ...[-1, 1].map(t => at(cylZ(0.0035, 0.042, 8), V(hub.x + t * 0.064, hub.y + 0.004, RC.plateZ + 0.022))),
  ]), 'steelDark', { name: 'ancoragem das sapatas e pinos de retenção' });

  // tambor (gira com a roda)
  const sp0 = pivot(corner, V(hub.x, hub.y, 0), 'giro da roda traseira');
  const tb = cF.part(`frei.tambor_${tag}`, sp0.off, [0, 0, 0.22], 'freio traseiro');
  const dg = drumGeo(hub);
  cF.mesh(tb, dg.drum, 'castIron', { name: 'tambor com cubo integrado (Ø desenhado ≈ 185 mm)' });
  cF.mesh(tb, dg.marks, 'zinc', { name: 'parafuso de fixação e furos' });
  cF.mesh(tb, dg.cap, 'steel', { name: 'calota de graxa' });
  buildWheel(cW, sp0.off, `roda.${tag}`, hub, RC.mount);

  const hoseEnd = new THREE.Object3D();
  hoseEnd.position.set(-1.06 - RX, 0.292, 0.598);
  corner.add(hoseEnd);
  return { s, corner, spin: sp0.g, shoeF: [], shoeR: [], wcPistons: [], spring: null, shockLow: null, shockUp: null, hoseEnd };
}

function buildRearAxle(cS: BuildCtx, root: THREE.Group) {
  const ax = pivot(root, RPIV, 'eixo de giro do eixo traseiro');
  const et = cS.part('susp.eixo_torcao', ax.off, [0, -0.16, 0], 'suspensão traseira');
  // viga em U aberta para baixo (seção que torce)
  const u: [number, number][] = [[-0.045, -0.035], [-0.045, 0.028], [-0.033, 0.04], [0.033, 0.04], [0.045, 0.028], [0.045, -0.035], [0.041, -0.035], [0.041, 0.026], [0.031, 0.036], [-0.031, 0.036], [-0.041, 0.026], [-0.041, -0.035]];
  const beam = plate(polyShape(u), 1.17, 0.0015);
  beam.translate(BEAM_X, 0.255, 0);
  const arms: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    arms.push(tube([V(RPIV.x, RPIV.y, s * 0.555), V(-0.8, 0.284, s * 0.559), V(-0.95, 0.262, s * 0.574), V(BEAM_X, 0.255, s * 0.594), V(-1.16, 0.27, s * 0.624), V(-1.205, 0.284, s * 0.64)], 0.027, 40, 14));
    arms.push(at(cylZ(0.033, 0.062, 28), V(RPIV.x, RPIV.y, s * 0.555)));
    arms.push(plateXY([[-1.105, 0.225], [-1.105, 0.35], [-1.22, 0.355], [-1.27, 0.305], [-1.33, 0.245], [-1.33, 0.2], [-1.285, 0.192], [-1.2, 0.212]], 0.008, s * 0.648, 0.0015));
    // gusset viga–braço
    arms.push(plateXZ([[-1.035, s * 0.52], [-1.125, s * 0.52], [-1.16, s * 0.6], [-1.02, s * 0.6]].map(([x, z]) => [x, z] as [number, number]), 0.004, 0.292, 0.001));
    // suporte e prato inferior da mola
    arms.push(boxAt(0.07, 0.1, 0.012, V(RX, 0.232, s * 0.628), 0.003));
    arms.push(boxAt(0.09, 0.008, 0.16, V(RX, 0.178, s * 0.56), 0.003));
    arms.push(latheAt(thickProfile([[0.045, 0.006], [0.058, 0.004], [0.064, 0.012]], 0.002), V(RX, RSPRING.y0 - 0.006, s * RSPRING.z), Y, 36));
    // olhal inferior do amortecedor
    arms.push(boxAt(0.032, 0.034, 0.05, V(RSHOCK.low.x, RSHOCK.low.y, s * 0.624), 0.004));
    steel.push(at(cylZ(0.0065, 0.08, 12), V(RSHOCK.low.x, RSHOCK.low.y, s * 0.61)));
    steel.push(boltHead(V(RSHOCK.low.x, RSHOCK.low.y, s * 0.652), V(0, 0, s), 0.009, 0.007));
    // suporte da mangueira de freio no braço
    arms.push(boxAt(0.02, 0.012, 0.02, V(-1.06, 0.29, s * 0.6), 0.002));
  }
  cS.mesh(et, merge([beam, ...arms]), 'blackMetal', { name: 'viga em U, braços longitudinais e suportes' });
  cS.mesh(et, merge(steel), 'zinc', { name: 'parafusos dos amortecedores' });
  return ax;
}

// =====================================================================================
// TRAVESSA DIANTEIRA e BUCHAS (estáticas)
// =====================================================================================
function buildCrossmember(cS: BuildCtx, root: THREE.Group) {
  const tv = cS.part('susp.travessa', root, [0, -0.2, 0], 'suspensão dianteira');
  const g: THREE.BufferGeometry[] = [];
  const bx = FX + 0.22;                                 // viga transversal à frente das buchas dianteiras
  g.push(boxAt(0.07, 0.05, 1.0, V(bx, 0.2, 0), 0.008));
  for (const s of SIDES) {
    g.push(boxAt(0.06, 0.17, 0.055, V(bx, 0.29, s * 0.505), 0.006));          // torre de fixação à longarina
    g.push(boxAt(0.075, 0.012, 0.075, V(bx, 0.382, s * 0.515), 0.003));
    // braço traseiro (perna) até a bucha traseira
    g.push(tube([V(bx - 0.03, 0.2, s * 0.32), V(FX + 0.05, 0.198, s * 0.3), V(FX - 0.12, 0.2, s * 0.3), V(FX - 0.24, 0.205, s * 0.31)], 0.022, 24, 12));
    // orelhas das buchas (dianteira e traseira) — eixo paralelo a X
    for (const [xc, len] of [[FX + 0.15, 0.056], [FX - 0.18, 0.05]] as [number, number][]) {
      for (const t of [-1, 1]) g.push(plateYZ([[s * 0.33, 0.215], [s * 0.39, 0.215], [s * 0.39, 0.185], [s * 0.36, 0.155], [s * 0.33, 0.175]], 0.005, xc + t * (len / 2 + 0.004), 0.001));
      g.push(boxAt(len + 0.016, 0.008, 0.07, V(xc, 0.219, s * 0.355), 0.002));
    }
    // apoio traseiro na longarina, junto ao corta-fogo
    g.push(cylAB(V(FX - 0.24, 0.205, s * 0.31), V(0.87, 0.35, s * 0.5), 0.016, 12));
    g.push(boxAt(0.06, 0.012, 0.06, V(0.87, 0.36, s * 0.51), 0.003));
  }
  cS.mesh(tv, merge(g), 'blackMetal', { name: 'travessa (berço) dos braços oscilantes' });
  const bolts: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    bolts.push(boltHead(V(bx, 0.39, s * 0.515), Y, 0.0095, 0.008), boltHead(V(0.87, 0.368, s * 0.51), Y, 0.0095, 0.008));
    for (const [xc, len] of [[FX + 0.15, 0.056], [FX - 0.18, 0.05]] as [number, number][]) {
      bolts.push(cylAB(V(xc - len / 2 - 0.012, 0.185, s * 0.36), V(xc + len / 2 + 0.012, 0.185, s * 0.36), 0.006, 10));
      bolts.push(boltHead(V(xc + len / 2 + 0.0065, 0.185, s * 0.36), V(1, 0, 0), 0.009, 0.007));
    }
  }
  cS.mesh(tv, merge(bolts), 'zinc', { name: 'parafusos de fixação e eixos das buchas' });
}

function buildBushings(cS: BuildCtx, root: THREE.Group) {
  const bu = cS.part('susp.buchas', root, [0, -0.1, 0], 'suspensão');
  const rub: THREE.BufferGeometry[] = [];
  const met: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    for (const [xc, len, r] of [[FX + 0.15, 0.054, 0.024], [FX - 0.18, 0.048, 0.026]] as [number, number, number][]) {
      const c = V(xc, 0.185, s * 0.36);
      rub.push(latheAt([[0.0095, -len / 2 - 0.003], [r * 0.85, -len / 2 - 0.003], [r, -len / 2 + 0.003], [r, len / 2 - 0.003], [r * 0.85, len / 2 + 0.003], [0.0095, len / 2 + 0.003]], c, V(1, 0, 0), 28));
      met.push(latheAt([[0.0062, -len / 2 - 0.004], [0.0095, -len / 2 - 0.004], [0.0095, len / 2 + 0.004], [0.0062, len / 2 + 0.004]], c, V(1, 0, 0), 16));
    }
    // buchas dianteiras dos braços do eixo de torção + suportes na carroceria
    const c = V(RPIV.x, RPIV.y, s * 0.555);
    rub.push(latheAt([[0.011, -0.034], [0.026, -0.034], [0.0305, -0.026], [0.0305, 0.026], [0.026, 0.034], [0.011, 0.034]], c, AXZ, 28));
    met.push(latheAt([[0.0075, -0.046], [0.011, -0.046], [0.011, 0.046], [0.0075, 0.046]], c, AXZ, 16));
    for (const t of [-1, 1]) met.push(plateXY([[RPIV.x - 0.035, RPIV.y - 0.01], [RPIV.x + 0.035, RPIV.y - 0.01], [RPIV.x + 0.04, RPIV.y + 0.06], [RPIV.x - 0.04, RPIV.y + 0.06]], 0.004, s * (0.555 + t * 0.041), 0.001));
    met.push(boxAt(0.09, 0.008, 0.095, V(RPIV.x, RPIV.y + 0.064, s * 0.555), 0.002));
    met.push(boltHead(V(RPIV.x, RPIV.y, s * (0.555 + 0.045)), V(0, 0, s), 0.009, 0.007));
  }
  cS.mesh(bu, merge(rub), 'rubber', { name: 'buchas de borracha (bandejas e eixo traseiro)' });
  cS.mesh(bu, merge(met), 'steelDark', { name: 'buchas: luvas internas e suportes traseiros' });
}

/** Mola e amortecedor traseiros (presos à carroceria e ao braço; pose recalculada a cada quadro). */
function buildRearSpringShock(cS: BuildCtx, root: THREE.Group, rig: RearRig) {
  const s = rig.s;
  const tag = s < 0 ? 'te' : 'td';
  const ml = cS.part(`susp.mola_${tag}`, root, [0, 0.16, s * 0.08], 'suspensão traseira');
  const sg = group(ml, 'mola (escala com o curso)');
  const len = RSPRING.y1 - RSPRING.y0;
  cS.mesh(sg, spring(RSPRING.R, RSPRING.wire, RSPRING.turns, len, 200), 'redPaint', { name: 'mola helicoidal traseira (rigidez DESCONHECIDA)', color: 0x2c3238 });
  cS.mesh(ml, merge([
    latheAt(thickProfile([[0.02, 0], [0.05, -0.002], [0.062, -0.01]], 0.002), V(RSPRING.x, RSPRING.y1 + 0.002, s * RSPRING.z), Y, 32),
    latheAt([[0.035, -0.002], [0.058, -0.002], [0.058, 0.004], [0.035, 0.004]], V(RSPRING.x, RSPRING.y1, s * RSPRING.z), Y, 32),
  ]), 'rubber', { name: 'isolador e assento superior' });
  sg.position.set(RSPRING.x, RSPRING.y0, s * RSPRING.z);
  rig.spring = sg;

  const am = cS.part(`susp.amortecedor_${tag}`, root, [-0.06, 0.18, s * 0.08], 'suspensão traseira');
  const low = group(am, 'corpo (preso ao braço)');
  cS.mesh(low, merge([
    latheAt([[0.001, 0.0], [0.018, 0.012], [0.0185, 0.24], [0.012, 0.246], [0.001, 0.246]], V(), Y, 28),
  ]), 'blackMetal', { name: 'corpo do amortecedor' });
  cS.mesh(low, merge([at(cylZ(0.016, 0.03, 20), V()), at(cylZ(0.009, 0.034, 12), V())]), 'rubber', { name: 'olhal inferior com bucha' });
  const up = group(am, 'haste e guarda-pó (presos à carroceria)');
  cS.mesh(up, merge([
    latheAt([[0.0065, 0.004], [0.0065, 0.235]], V(), Y, 14),
    latheAt([[0.001, -0.006], [0.006, -0.006], [0.006, 0.012], [0.001, 0.012]], V(), Y, 12),
  ]), 'chrome', { name: 'haste' });
  cS.mesh(up, latheAt(thickProfile([[0.012, 0.02], [0.0225, 0.026], [0.0225, 0.135]], 0.0015), V(), Y, 28), 'blackPlastic', { name: 'guarda-pó' });
  cS.mesh(up, merge([latheAt([[0.006, 0.0], [0.024, 0.0], [0.026, 0.008], [0.024, 0.016], [0.006, 0.016]], V(), Y, 24)]), 'rubber', { name: 'coxim superior' });
  cS.mesh(am, merge([
    latheAt(thickProfile([[0.006, 0], [0.032, 0], [0.034, 0.003]], 0.002), RSHOCK.up.clone().setZ(s * RSHOCK.up.z).add(V(0, 0.012, 0)), Y, 24),
    at(cyl(0.008, 0.008, 6), RSHOCK.up.clone().setZ(s * RSHOCK.up.z).add(V(0, 0.022, 0))),
  ]), 'zinc', { name: 'arruela e porca superiores' });
  rig.shockLow = low;
  rig.shockUp = up;
}

// =====================================================================================
// DIREÇÃO MECÂNICA: caixa de pinhão e cremalheira, barras axiais, coluna com cruzetas e volante
// =====================================================================================
// pinhão À FRENTE da cremalheira: volante no sentido horário → cremalheira para a esquerda (−Z) → braços de direção
// (atrás do eixo) puxados para a esquerda → rodas apontam para a direita.
const PIN_C = V(RACK.x + 0.0125 + 0.0072, RACK.y, RACK.pinionZ);
const PIN_AXIS = COL.uj2.clone().sub(PIN_C).normalize();
const COL_DIR = COL.low.clone().sub(COL.wheel).normalize();        // do volante para a frente/baixo

/** Garfo de cruzeta no eixo local +Y (ou −Y se `down`), opcionalmente girado 90°. */
function yokeGeo(y: number, down: boolean, rot90: boolean, withCross: boolean) {
  const sgn = down ? -1 : 1;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(at(cyl(0.012, 0.014, 18), V(0, y - sgn * 0.016, 0)));
  for (const t of [-1, 1]) {
    const b = rbox(0.005, 0.024, 0.016, 0.002);
    b.translate(t * 0.0115, y - sgn * 0.004, 0);
    parts.push(b);
  }
  if (withCross) {
    parts.push(at(cylX(0.0042, 0.03, 10), V(0, y, 0)));
    parts.push(at(cylZ(0.0042, 0.03, 10), V(0, y, 0)));
    parts.push(at(new THREE.SphereGeometry(0.0062, 10, 8), V(0, y, 0)));
  }
  const g = merge(parts);
  if (rot90) g.rotateY(PI / 2);
  return g;
}

function spinner(parent: THREE.Object3D, a: V3, b: V3, name: string, sign = 1) {
  const g = group(parent, name, a);
  g.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
  const sp = { g, q0: g.quaternion.clone(), sign };
  R.spinners.push(sp);
  return { g, len: a.distanceTo(b) };
}

function buildSteering(cD: BuildCtx, root: THREE.Group) {
  // ---------------- caixa de direção ----------------
  const cx = cD.part('dir.caixa', root, [-0.12, 0.14, 0], 'direção');
  const housing = latheAt([
    [0.0135, RACK.housing0], [0.025, RACK.housing0], [0.034, RACK.housing0 + 0.012], [0.034, RACK.pinionZ + 0.036], [0.0235, RACK.pinionZ + 0.046],
    [0.0225, RACK.pinionZ + 0.07], [0.0225, 0.16], [0.0285, 0.166], [0.0285, 0.204], [0.0225, 0.21], [0.0225, RACK.housing1 - 0.012],
    [0.025, RACK.housing1 - 0.004], [0.025, RACK.housing1], [0.0135, RACK.housing1],
  ], V(RACK.x, RACK.y, 0), AXZ, 36);
  const tower = latheAt([[0.001, -0.034], [0.024, -0.034], [0.027, -0.028], [0.027, 0.048], [0.022, 0.055], [0.011, 0.056]], PIN_C, PIN_AXIS, 28);
  const brackets: THREE.BufferGeometry[] = [];
  for (const z of [-0.19, 0.185]) {
    brackets.push(torusAt(V(RACK.x, RACK.y, z), AXZ, 0.031, 0.0045, 28, 8));
    brackets.push(boxAt(0.12, 0.034, 0.042, V(0.875, RACK.y, z), 0.004));
    brackets.push(boxAt(0.012, 0.075, 0.06, V(0.814, RACK.y, z), 0.003));
  }
  cD.mesh(cx, merge([housing, tower]), 'aluminiumCast', { name: 'carcaça da caixa (alumínio fundido — APROXIMADA)' });
  cD.mesh(cx, merge(brackets), 'blackMetal', { name: 'abraçadeiras e suportes no corta-fogo' });
  cD.mesh(cx, merge([-0.19, 0.185].map(z => latheAt([[0.0225, -0.018], [0.029, -0.018], [0.029, 0.018], [0.0225, 0.018]], V(RACK.x, RACK.y, z), AXZ, 24))), 'rubber', { name: 'coxins da caixa' });
  cD.mesh(cx, merge([-0.19, 0.185].flatMap(z => [-1, 1].map(t => boltHead(V(0.818, RACK.y + t * 0.025, z), V(-1, 0, 0), 0.008, 0.007)))), 'zinc', { name: 'parafusos de fixação' });

  // ---------------- cremalheira (desliza em Z) ----------------
  const cr = cD.part('dir.cremalheira', root, [0, 0.1, 0], 'direção');
  const rack = group(cr, 'cremalheira (translação)');
  const teeth: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 31; i++) {
    const z = RACK.pinionZ - 0.0825 + i * 0.0055;
    teeth.push(at(new THREE.BoxGeometry(0.004, 0.017, 0.0024), V(RACK.x + 0.0125, RACK.y, z)));
  }
  cD.mesh(rack, cylAB(V(RACK.x, RACK.y, -RACK.half + 0.004), V(RACK.x, RACK.y, RACK.half - 0.004), 0.0125, 20), 'steel', { name: 'barra da cremalheira' });
  cD.mesh(rack, merge(teeth), 'steel', { name: 'dentes da cremalheira' });
  R.rack = rack;

  // ---------------- pinhão (gira com o volante) ----------------
  const ph = cD.part('dir.pinhao', root, [-0.04, 0.16, -0.04], 'direção');
  const pinLen = PIN_C.distanceTo(COL.uj2);
  // eixo do pinhão aponta para cima (contra o sentido da cadeia volante→pinhão): gira com sinal oposto
  const pin = spinner(ph, PIN_C, COL.uj2, 'pinhão (giro)', -1);
  const gg = gear({ teeth: 7, module: 0.002, width: 0.026, helix: 28 });
  gg.rotateX(-PI / 2);
  cD.mesh(pin.g, gg, 'steel', { name: 'pinhão helicoidal (7 dentes ilustrativos)' });
  cD.mesh(pin.g, merge([latheAt([[0.001, -0.03], [0.0085, -0.03], [0.0085, pinLen - 0.03], [0.001, pinLen - 0.03]], V(), Y, 16), latheAt([[0.0105, 0.03], [0.0125, 0.03], [0.0125, 0.042], [0.0105, 0.042]], V(), Y, 20)]), 'steel', { name: 'eixo do pinhão e rolamento' });
  cD.mesh(pin.g, yokeGeo(pinLen, false, false, true), 'steelDark', { name: 'garfo e cruzeta inferior' });

  // ---------------- coifas (sanfonas) da caixa ----------------
  const cf = cD.part('dir.coifas', root, [0, 0.08, 0], 'direção');
  for (const s of SIDES) {
    const z0 = s < 0 ? RACK.housing0 : RACK.housing1;
    const len0 = s * (s * RACK.half) - Math.abs(z0) + 0.022;
    const g = group(cf, `coifa ${s < 0 ? 'esquerda' : 'direita'}`, V(RACK.x, RACK.y, z0));
    g.quaternion.setFromUnitVectors(Y, V(0, 0, s));
    const pr: [number, number][] = [[0.0245, 0]];
    const n = 10;
    for (let i = 1; i < n; i++) pr.push([i % 2 ? 0.031 : 0.0215, (i / n) * len0 * 0.86]);
    pr.push([0.0115, len0 * 0.93], [0.0095, len0]);
    cD.mesh(g, lathe(pr, 28), 'rubber', { name: 'coifa sanfonada' });
    R.boots.push({ s, g, len0, z0 });
  }

  // ---------------- barras axiais (pose recalculada a cada quadro) ----------------
  for (const s of SIDES) {
    const rig = R.front.find(r => r.s === s);
    if (!rig) continue;
    const tag = s < 0 ? 'e' : 'd';
    const ba = cD.part(`dir.barra_axial_${tag}`, root, [0, 0.06, s * 0.08], 'direção');
    const g = group(ba, 'barra axial (pose)');
    const a = V(RACK.x, RACK.y, s * RACK.half);
    const b = V(FX + rig.tieBall.position.x, rig.tieBall.position.y, s * rig.tieBall.position.z);
    const len0 = a.distanceTo(b);
    cD.mesh(g, merge([latheAt([[0.001, -0.014], [0.014, -0.014], [0.0165, -0.004], [0.0165, 0.012], [0.0125, 0.024], [0.0082, 0.03], [0.0082, len0 - 0.004], [0.001, len0 - 0.004]], V(), Y, 20)]), 'steel', { name: 'barra axial com articulação interna' });
    cD.mesh(g, at(cyl(0.0115, 0.01, 6), V(0, len0 - 0.016, 0)), 'zinc', { name: 'contraporca de regulagem da convergência' });
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
    R.tieRods.push({ s, g, len0, a, ball: rig.tieBall });
  }

  // ---------------- coluna de direção ----------------
  const co = cD.part('dir.coluna', root, [-0.12, 0.1, 0], 'direção');
  const jTop = COL.wheel.clone().addScaledVector(COL_DIR, 0.075);
  cD.mesh(co, merge([
    cylAB(jTop, COL.low, 0.023, 24),
    latheAt([[0.023, 0], [0.032, 0.005], [0.032, 0.03], [0.023, 0.035]], jTop, COL_DIR, 24),
    latheAt([[0.0095, 0], [0.026, 0], [0.026, 0.02], [0.0095, 0.02]], COL.low.clone().addScaledVector(COL_DIR, -0.02), COL_DIR, 24),
  ]), 'blackMetal', { name: 'tubo (camisa) da coluna e mancais' });
  const brk = COL.wheel.clone().addScaledVector(COL_DIR, 0.27);
  cD.mesh(co, merge([
    boxAt(0.05, 0.02, 0.11, brk.clone().add(V(0, 0.028, 0)), 0.003),
    boxAt(0.02, 0.07, 0.11, brk.clone().add(V(-0.02, 0.058, 0)), 0.003),
  ]), 'steelDark', { name: 'suporte na travessa do painel' });
  const lock = COL.wheel.clone().addScaledVector(COL_DIR, 0.13);
  cD.mesh(co, merge([boxAt(0.06, 0.05, 0.05, lock.clone().add(V(0, 0, 0.03)), 0.008)]), 'aluminiumCast', { name: 'carcaça do comutador de ignição (APROXIMADA)' });
  const s1 = spinner(co, COL.low, COL.uj1, 'eixo superior (giro)');
  cD.mesh(s1.g, merge([latheAt([[0.001, -0.03], [0.0095, -0.03], [0.0095, s1.len - 0.016], [0.001, s1.len - 0.016]], V(), Y, 14), yokeGeo(s1.len, false, false, true)]), 'steel', { name: 'eixo superior e cruzeta superior' });
  const s2 = spinner(co, COL.uj1, COL.uj2, 'eixo intermediário (giro)');
  cD.mesh(s2.g, merge([yokeGeo(0, true, true, false), latheAt([[0.001, 0.014], [0.009, 0.014], [0.009, s2.len - 0.014], [0.001, s2.len - 0.014]], V(), Y, 14), yokeGeo(s2.len, false, true, false)]), 'steel', { name: 'eixo intermediário com garfos' });
  const tFw = (L.firewallX - COL.uj1.x) / (COL.uj2.x - COL.uj1.x);
  const fwP = COL.uj1.clone().lerp(COL.uj2, clamp(tFw, 0.1, 0.9));
  const sd = COL.uj2.clone().sub(COL.uj1).normalize();
  cD.mesh(co, latheAt([[0.0095, -0.03], [0.022, -0.026], [0.016, -0.016], [0.024, -0.006], [0.042, 0], [0.042, 0.004], [0.016, 0.01], [0.0095, 0.03]], fwP, sd, 24), 'rubber', { name: 'vedação no corta-fogo' });

  // ---------------- volante de 3 raios ----------------
  const vo = cD.part('dir.volante', root, [-0.18, 0.06, 0], 'direção');
  const base = group(vo, 'volante (referencial)', COL.wheel);
  const xL = V(0, 0, -1);
  const yL = COL_DIR.clone().cross(xL).normalize();
  base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xL, yL, COL_DIR));
  const spin = group(base, 'volante (giro)');
  const rim = new THREE.TorusGeometry(0.18, 0.0135, 12, 72);
  rim.translate(0, 0, -0.032);
  cD.mesh(spin, rim, 'blackPlastic', { name: 'aro (Ø ≈ 360 mm APROXIMADO)' });
  const spokes: THREE.BufferGeometry[] = [];
  for (const a of [0, PI, -PI / 2]) {
    const sp = rbox(0.13, 0.034, 0.012, 0.005);
    sp.translate(0.11, 0, -0.03);
    sp.rotateZ(a);
    spokes.push(sp);
  }
  spokes.push(latheAt([[0.001, -0.052], [0.036, -0.052], [0.047, -0.04], [0.05, -0.022], [0.038, -0.006], [0.024, 0.0], [0.024, 0.03], [0.001, 0.03]], V(), AXZ, 36));
  cD.mesh(spin, merge(spokes), 'blackPlastic', { name: 'raios e almofada central (buzina)' });
  cD.mesh(spin, at(cylZ(0.012, 0.004, 20), V(0, 0, -0.053)), 'chrome', { name: 'emblema central' });
  R.wheelSpin = spin;
}

// =====================================================================================
// FREIOS: acionamento (pedal, servo 8", cilindro mestre tandem, reservatório), circuitos em X,
// flexíveis, pastilhas/sapatas/cilindros de roda (seguidores) e freio de estacionamento por cabo
// =====================================================================================
const tmpM = new THREE.Matrix4();
const tmpV = new THREE.Vector3();

function follower(parent: THREE.Object3D, target: THREE.Object3D, name: string) {
  const g = new THREE.Group();
  g.name = name;
  g.matrixAutoUpdate = false;
  parent.add(g);
  R.followers.push({ g, target });
  return g;
}

function syncFollowers() {
  const root = R.root;
  if (!root) return;
  root.updateWorldMatrix(true, false);
  const inv = tmpM.copy(root.matrixWorld).invert();
  for (const f of R.followers) {
    f.target.updateWorldMatrix(true, false);
    f.g.matrix.multiplyMatrices(inv, f.target.matrixWorld);
    f.g.matrixWorldNeedsUpdate = true;
  }
}

/** Posição de um marcador no referencial do root. */
function rootPos(o: THREE.Object3D, out: V3) {
  o.updateWorldMatrix(true, false);
  out.setFromMatrixPosition(o.matrixWorld);
  if (R.root) { R.root.updateWorldMatrix(true, false); out.applyMatrix4(tmpM.copy(R.root.matrixWorld).invert()); }
  return out;
}

function hosePts(h: Hose, e: V3) {
  const a = h.a;
  const s = Math.sign(a.z) || 1;
  const p1 = a.clone().add(V(0, -h.droop, s * 0.02));
  const p2 = e.clone().add(V(0, h.droop * 0.7, -s * 0.035));
  return [a, p1, p1.clone().lerp(p2, 0.5).add(V(0, -h.droop * 0.4, 0)), p2, e];
}

function updateHoses() {
  for (const h of R.hoses) {
    const e = rootPos(h.end, new THREE.Vector3());
    retube(h.mesh, hosePts(h, e), h.r, h.seg, h.radial);
  }
}

const MC_A = () => V(BRK.servoFrontX + 0.06, BRK.axisY - 0.004, BRK.axisZ - 0.046);   // circuito 1: DE + TD
const MC_B = () => V(BRK.servoFrontX + 0.12, BRK.axisY - 0.004, BRK.axisZ - 0.046);   // circuito 2: DD + TE
const BRK_F = (s: Side) => V(FX - 0.11, 0.52, s * 0.556);
const BRK_R = (s: Side) => V(-1.0, 0.352, s * 0.494);

function buildBrakeActuation(cF: BuildCtx, root: THREE.Group, axleOff: THREE.Group) {
  const ax = V(1, 0, 0);
  const C = (x: number) => V(x, BRK.axisY, BRK.axisZ);
  // ---------------- pedal suspenso ----------------
  const pd = cF.part('frei.pedal', root, [-0.16, 0, 0], 'acionamento do freio');
  const pz = BRK.pedalPivot.z;
  cF.mesh(pd, merge([
    ...[-1, 1].map(t => plateXY([[0.68, 0.76], [0.79, 0.76], [0.79, 0.86], [0.7, 0.86]], 0.004, pz + t * 0.022, 0.001)),
    boxAt(0.11, 0.006, 0.05, V(0.745, 0.862, pz), 0.002),
  ]), 'blackMetal', { name: 'pedaleira (suporte no corta-fogo)' });
  cF.mesh(pd, at(cylZ(0.0055, 0.06, 12), BRK.pedalPivot.clone()), 'zinc', { name: 'eixo do pedal' });
  const pv = pivot(pd, BRK.pedalPivot, 'pivô do pedal');
  const pp = BRK.pedalPivot, pa = BRK.pedalPad;
  cF.mesh(pv.off, merge([
    plateXY([[pp.x + 0.016, pp.y + 0.012], [pp.x - 0.014, pp.y + 0.012], [pp.x - 0.032, pp.y - 0.08], [0.648, 0.56], [pa.x - 0.004, pa.y + 0.022], [pa.x + 0.012, pa.y + 0.018], [0.668, 0.56], [pp.x - 0.002, pp.y - 0.08]], 0.008, pz, 0.0015),
    at(cylZ(0.015, 0.03, 20), pp.clone()),
    boxAt(0.012, 0.022, 0.028, BRK.clevis.clone(), 0.002),
  ]), 'blackMetal', { name: 'haste do pedal' });
  const padG = boxAt(0.014, 0.072, 0.07, pa.clone().add(V(-0.006, 0, 0)), 0.006);
  padG.translate(-pa.x, -pa.y, -pa.z); padG.rotateZ(-0.18); padG.translate(pa.x, pa.y, pa.z);
  cF.mesh(pv.off, padG, 'rubber', { name: 'sapata de borracha do pedal' });
  cF.mesh(pv.off, spring(0.006, 0.0012, 9, 0.07, 90).translate(0, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(0.5)).translate(pp.x - 0.01, pp.y - 0.05, pz + 0.02), 'steel', { name: 'mola de retorno' });
  R.pedal = pv.g;

  // ---------------- servofreio a vácuo de 8" ----------------
  const sv = cF.part('frei.servo', root, [0.02, 0.16, -0.06], 'acionamento do freio');
  const d = BRK.servoFrontX - BRK.servoRearX;
  const r = BRK.servoR;
  const shellProf: [number, number][] = [[0.001, 0], [0.03, 0], [0.07, d * 0.04], [0.094, d * 0.15], [r, d * 0.32], [r, d * 0.47], [r + 0.0035, d * 0.49], [r + 0.0035, d * 0.53], [r, d * 0.55], [r, d * 0.7], [0.094, d * 0.86], [0.07, d * 0.96], [0.03, d], [0.001, d]];
  cF.mesh(sv, latheAt(shellProf, C(BRK.servoRearX), ax, 56), 'blackMetal', { name: 'carcaça do servofreio (Ø 8")' });
  cF.mesh(sv, merge([
    ...[0, 1, 2, 3].map(k => { const a = PI / 4 + (k * PI) / 2; const p = C(BRK.servoRearX).add(V(0, 0.05 * Math.cos(a), 0.05 * Math.sin(a))); return merge([cylAB(p, p.clone().add(V(-0.03, 0, 0)), 0.004, 8), at(cylX(0.0075, 0.006, 6), p.clone().add(V(-0.022, 0, 0)))]); }),
  ]), 'zinc', { name: 'prisioneiros e porcas no corta-fogo' });
  const cv = C(BRK.servoFrontX - 0.012).add(V(0, 0.066, 0.03));
  cF.mesh(sv, merge([latheAt([[0.006, 0], [0.012, 0], [0.012, 0.012], [0.006, 0.012]], cv, ax, 16), cylAB(cv.clone().add(V(0.012, 0, 0)), cv.clone().add(V(0.03, 0.015, 0)), 0.006, 10)]), 'blackPlastic', { name: 'válvula de retenção do vácuo' });
  cF.mesh(sv, tube([cv.clone().add(V(0.03, 0.015, 0)), V(0.98, 0.835, -0.31), V(1.1, 0.8, -0.2), V(1.27, 0.72, -0.06), V(1.4, 0.66, 0.0)], 0.0075, 48, 10), 'hose', { name: 'mangueira de vácuo ao coletor (traçado APROXIMADO)' });
  const prd = group(sv, 'haste de entrada (avança)');
  const pIn = C(BRK.servoRearX);
  cF.mesh(prd, merge([cylAB(BRK.clevis.clone().add(V(0.006, 0, 0)), pIn.clone().add(V(0.01, 0, 0)), 0.0045, 10), at(cylX(0.007, 0.018, 6), BRK.clevis.clone().lerp(pIn, 0.35))]), 'steel', { name: 'haste de comando (do pedal ao servo)' });
  cF.mesh(sv, latheAt([[0.0045, -0.03], [0.012, -0.026], [0.009, -0.018], [0.014, -0.01], [0.022, 0], [0.004, 0.002]], pIn.clone(), ax, 20), 'rubber', { name: 'coifa da haste' });
  R.pushrod = prd;

  // ---------------- cilindro mestre tandem ----------------
  const mc = cF.part('frei.cilindro_mestre', root, [0.16, 0.08, 0], 'acionamento do freio');
  const x0 = BRK.servoFrontX;
  cF.mesh(mc, merge([
    latheAt([[0.001, 0], [0.024, 0], [0.024, BRK.mcLen - 0.012], [0.021, BRK.mcLen - 0.004], [0.014, BRK.mcLen], [0.001, BRK.mcLen]], C(x0), ax, 32),
    boxAt(0.01, 0.034, 0.12, C(x0 + 0.006), 0.004),
    ...[0.04, 0.11].map(dx => at(cyl(0.012, 0.024, 16), C(x0 + dx).add(V(0, 0.028, 0)))),
    ...[MC_A(), MC_B()].map(p => cylAB(p.clone().add(V(0, 0, 0.026)), p, 0.009, 12)),
  ]), 'aluminiumCast', { name: 'corpo do cilindro mestre (2 câmaras em tandem)' });
  cF.mesh(mc, merge([
    ...[-1, 1].map(t => at(cylX(0.0085, 0.007, 6), C(x0 + 0.014).add(V(0, 0, t * 0.046)))),
    ...[MC_A(), MC_B()].map(p => at(cylZ(0.0075, 0.009, 6), p.clone().add(V(0, 0, -0.002)))),
  ]), 'zinc', { name: 'porcas de fixação e conexões das saídas' });

  // ---------------- reservatório ----------------
  const rs = cF.part('frei.reservatorio', root, [0.1, 0.26, 0], 'acionamento do freio');
  const rc = C(x0 + 0.075).add(V(0, 0.092, 0));
  cF.mesh(rs, boxAt(0.125, 0.072, 0.078, rc, 0.012), 'lensClear', { name: 'reservatório translúcido' });
  cF.mesh(rs, boxAt(0.115, 0.046, 0.068, rc.clone().add(V(0, -0.01, 0)), 0.008), 'oil', { name: 'fluido DOT 4 (nível ilustrativo)', color: 0xc8a34a });
  cF.mesh(rs, merge([latheAt([[0.001, 0], [0.026, 0], [0.027, 0.006], [0.026, 0.018], [0.02, 0.022], [0.001, 0.022]], rc.clone().add(V(-0.02, 0.036, 0)), Y, 24), ...[-1, 1].map(t => boxAt(0.05, 0.002, 0.0015, rc.clone().add(V(0.02, t * 0.018, -0.0395)), 0.0005))]), 'blackPlastic', { name: 'tampa e marcas MÍN/MÁX' });
  cF.mesh(rs, merge([0.04, 0.11].map(dx => at(cyl(0.008, 0.03, 12), C(x0 + dx).add(V(0, 0.048, 0))))), 'blackPlastic', { name: 'bocais de alimentação' });

  // ---------------- tubulações rígidas (circuitos em X) ----------------
  const tb = cF.part('frei.tubulacoes', root, [0, -0.12, 0], 'circuito hidráulico');
  const A = MC_A(), B = MC_B();
  const lines: V3[][] = [
    // circuito 1 → dianteira esquerda
    [A, A.clone().add(V(0, 0, -0.03)), V(0.98, 0.66, -0.47), V(1.03, 0.58, -0.53), BRK_F(-1).add(V(0, 0, 0.012))],
    // circuito 2 → dianteira direita (atravessa pelo corta-fogo)
    [B, B.clone().add(V(0, -0.02, -0.025)), V(1.06, 0.655, -0.42), V(0.9, 0.61, -0.41), V(0.852, 0.6, -0.3), V(0.852, 0.6, 0.3), V(0.9, 0.59, 0.46), V(1.02, 0.55, 0.53), BRK_F(1).add(V(0, 0, -0.012))],
    // circuito 1 → traseira direita (cruza sob o assoalho, à frente do tanque)
    [A, A.clone().add(V(-0.01, -0.03, -0.035)), V(0.9, 0.62, -0.452), V(0.84, 0.5, -0.452), V(0.815, 0.4, -0.448), V(0.78, 0.31, -0.445), V(0.7, 0.228, -0.44), V(0.55, 0.214, -0.432), V(0, 0.214, -0.432), V(-0.48, 0.216, -0.432), V(-0.535, 0.233, -0.3), V(-0.545, 0.234, 0.2), V(-0.56, 0.232, 0.37), V(-0.63, 0.222, 0.385), V(-0.94, 0.222, 0.385), V(-0.985, 0.3, 0.45), BRK_R(1).add(V(0, 0, -0.008))],
    // circuito 2 → traseira esquerda
    [B, B.clone().add(V(-0.01, -0.035, -0.022)), V(0.91, 0.63, -0.465), V(0.85, 0.5, -0.466), V(0.825, 0.4, -0.462), V(0.79, 0.31, -0.459), V(0.71, 0.224, -0.455), V(0.55, 0.21, -0.446), V(0, 0.21, -0.446), V(-0.6, 0.212, -0.446), V(-0.94, 0.216, -0.446), V(-0.985, 0.3, -0.47), BRK_R(-1).add(V(0, 0, 0.008))],
  ];
  cF.mesh(tb, merge(lines.map(p => tube(p, 0.0024, Math.max(24, p.length * 10), 6))), 'zinc', { name: 'tubos rígidos de aço (4,75 mm — APROXIMADO)' });
  const clips: THREE.BufferGeometry[] = [];
  for (const p of [V(0.3, 0.226, -0.439), V(-0.3, 0.226, -0.439), V(-0.8, 0.234, 0.385), V(-0.8, 0.228, -0.446)]) clips.push(boxAt(0.02, 0.008, 0.03, p, 0.002));
  for (const s of SIDES) { clips.push(boxAt(0.03, 0.03, 0.006, BRK_F(s), 0.002)); clips.push(boxAt(0.03, 0.006, 0.03, BRK_R(s).add(V(0, 0.006, 0)), 0.002)); }
  cF.mesh(tb, merge(clips), 'blackPlastic', { name: 'presilhas e suportes' });
  // trechos rígidos sobre os braços traseiros (acompanham o eixo de torção)
  {
    const fg = follower(tb, axleOff, 'tubos sobre o eixo traseiro');
    const g: THREE.BufferGeometry[] = [];
    for (const s of SIDES) g.push(tube([V(-1.062, 0.296, s * 0.61), V(-1.1, 0.305, s * 0.616), V(-1.15, 0.338, s * 0.634), V(RX - 0.012, 0.289 + RC.wcY, s * 0.64)], 0.0024, 24, 6));
    cF.mesh(fg, merge(g), 'zinc', { name: 'tubos rígidos dos braços traseiros' });
  }
}

function buildBrakeWheelParts(cF: BuildCtx, root: THREE.Group) {
  // ---------------- pastilhas (seguem as pinças) ----------------
  const pa = cF.part('frei.pastilhas', root, [0, 0.13, 0], 'freio dianteiro');
  for (const rig of R.front) {
    for (const inner of [true, false]) {
      const fg = follower(pa, inner ? rig.padIn : rig.padOut, `pastilha ${inner ? 'interna' : 'externa'} ${rig.s < 0 ? 'E' : 'D'}`);
      const g = padGeo(inner);
      cF.mesh(fg, g.lining, 'friction', { name: 'material de atrito' });
      cF.mesh(fg, g.backing, 'steelDark', { name: 'plaqueta de aço' });
    }
  }
  // ---------------- sapatas, molas e regulador (seguem os cantos traseiros) ----------------
  const sa = cF.part('frei.sapatas', root, [0, 0.11, 0], 'freio traseiro');
  const cr = cF.part('frei.cilindro_roda', root, [0, 0.16, 0], 'freio traseiro');
  for (const rig of R.rear) {
    const hub = RC.hub;
    const fg = follower(sa, rig.corner, `sapatas ${rig.s < 0 ? 'E' : 'D'}`);
    const anchor = V(hub.x, hub.y + RC.anchorY, 0);
    for (const front of [true, false]) {
      const pvt = pivot(fg, anchor, front ? 'sapata dianteira' : 'sapata traseira');
      const g = shoeGeo(hub, front ? 0 : PI, BRK.gap);
      cF.mesh(pvt.off, g.lining, 'friction', { name: 'lona' });
      cF.mesh(pvt.off, g.steel, 'steelDark', { name: front ? 'sapata primária (alma e mesa)' : 'sapata secundária (alma e mesa)' });
      if (!front) {
        cF.mesh(pvt.off, plateXY([[hub.x - 0.05, hub.y + 0.056], [hub.x - 0.04, hub.y + 0.056], [hub.x - 0.036, hub.y - 0.04], [hub.x - 0.043, hub.y - 0.05], [hub.x - 0.052, hub.y - 0.046]], 0.0035, RC.shoeZ - 0.006, 0.0008), 'steel', { name: 'alavanca do freio de estacionamento' });
        rig.shoeR.push(pvt.g);
      } else rig.shoeF.push(pvt.g);
    }
    const springs = merge([
      along(spring(0.0045, 0.0011, 11, 0.052, 66), V(hub.x - 0.026, hub.y + 0.056, RC.shoeZ + 0.004), V(1, 0, 0)),
      along(spring(0.0045, 0.0011, 10, 0.05, 60), V(hub.x - 0.025, hub.y - 0.05, RC.shoeZ + 0.004), V(1, 0, 0)),
    ]);
    cF.mesh(fg, springs, 'steel', { name: 'molas de retorno', color: 0x7a8a3a });
    cF.mesh(fg, merge([
      cylAB(V(hub.x - 0.062, hub.y + 0.036, RC.shoeZ + 0.007), V(hub.x + 0.062, hub.y + 0.036, RC.shoeZ + 0.007), 0.0028, 8),
      along(gear({ teeth: 14, module: 0.0011, width: 0.006 }).rotateX(-PI / 2), V(hub.x + 0.018, hub.y + 0.036, RC.shoeZ + 0.007), V(1, 0, 0)),
    ]), 'zinc', { name: 'regulador automático (barra e roda dentada)' });
    // ---------------- cilindro de roda ----------------
    const wg = follower(cr, rig.corner, `cilindro de roda ${rig.s < 0 ? 'E' : 'D'}`);
    const wc = V(hub.x, hub.y + RC.wcY, RC.shoeZ - 0.004);
    cF.mesh(wg, merge([
      cylAB(wc.clone().add(V(-0.022, 0, 0)), wc.clone().add(V(0.022, 0, 0)), 0.0115, 20),
      cylAB(V(wc.x, wc.y, RC.plateZ + 0.002), V(wc.x, wc.y, wc.z - 0.006), 0.012, 16),
      boxAt(0.04, 0.026, 0.006, V(wc.x, wc.y, RC.plateZ - 0.004), 0.002),
    ]), 'castIron', { name: 'corpo do cilindro de roda' });
    cF.mesh(wg, merge([cylAB(V(wc.x + 0.012, wc.y + 0.007, RC.plateZ - 0.002), V(wc.x + 0.012, wc.y + 0.007, RC.plateZ - 0.018), 0.0032, 8), at(cylZ(0.0045, 0.005, 6), V(wc.x + 0.012, wc.y + 0.007, RC.plateZ - 0.01))]), 'brass', { name: 'sangrador' });
    for (const t of [-1, 1]) {
      const pg = group(wg, t < 0 ? 'pistão traseiro' : 'pistão dianteiro');
      cF.mesh(pg, merge([latheAt([[0.006, 0], [0.0125, 0.001], [0.013, 0.004], [0.0118, 0.008], [0.0045, 0.009]], wc.clone().add(V(t * 0.022, 0, 0)), V(t, 0, 0), 20)]), 'rubber', { name: 'guarda-pó' });
      cF.mesh(pg, cylAB(wc.clone().add(V(t * 0.026, 0, 0)), wc.clone().add(V(t * 0.033, 0, 0)), 0.003, 8), 'steel', { name: 'pino de apoio da sapata' });
      pg.userData.dir = t;
      rig.wcPistons.push(pg);
    }
  }

  // ---------------- flexíveis (pose recalculada) ----------------
  const fx = cF.part('frei.flexiveis', root, [0, -0.06, 0], 'circuito hidráulico');
  const fit: THREE.BufferGeometry[] = [];
  const mk = (a: V3, end: THREE.Object3D, droop: number) => {
    const h: Hose = { mesh: null as unknown as THREE.Mesh, a, end, r: 0.0055, seg: 40, radial: 8, droop };
    const e = rootPos(end, new THREE.Vector3());
    h.mesh = cF.mesh(fx, tube(hosePts(h, e), h.r, h.seg, h.radial), 'hose', { name: 'mangueira flexível de freio' });
    R.hoses.push(h);
    fit.push(at(cyl(0.0085, 0.016, 6), a.clone()));
  };
  for (const rig of R.front) mk(BRK_F(rig.s), rig.hoseEnd, 0.06);
  for (const rig of R.rear) mk(BRK_R(rig.s), rig.hoseEnd, 0.025);
  cF.mesh(fx, merge(fit), 'zinc', { name: 'terminais sextavados' });
}

function buildParkingBrake(cF: BuildCtx, root: THREE.Group) {
  const fm = cF.part('frei.freio_mao', root, [0, 0.18, 0], 'freio de estacionamento');
  const pv = V(0.06, 0.295, -0.02);
  const grip = V(-0.19, 0.41, -0.02);
  cF.mesh(fm, merge([
    boxAt(0.12, 0.012, 0.07, V(0.03, 0.248, -0.02), 0.003),
    ...[-1, 1].map(t => plateXY([[0.0, 0.25], [0.09, 0.25], [0.08, 0.31], [0.03, 0.32]], 0.003, -0.02 + t * 0.016, 0.0006)),
  ]), 'blackMetal', { name: 'base no túnel' });
  cF.mesh(fm, merge([
    cylAB(pv, grip.clone().lerp(pv, 0.25), 0.011, 12),
    along(gear({ teeth: 40, module: 0.0016, width: 0.004 }).rotateX(-PI / 2), pv.clone(), AXZ),
  ]), 'steelDark', { name: 'alavanca e setor de catraca' });
  cF.mesh(fm, latheAt([[0.001, 0], [0.016, 0.004], [0.017, 0.1], [0.012, 0.11], [0.001, 0.112]], grip.clone().lerp(pv, 0.27), grip.clone().sub(pv).normalize(), 24), 'blackPlastic', { name: 'empunhadura' });
  cF.mesh(fm, at(cylX(0.006, 0.012, 14), grip.clone().add(grip.clone().sub(pv).normalize().multiplyScalar(0.003))), 'chrome', { name: 'botão de destravamento' });
  // cabo primário, equalizador e cabos secundários até as sapatas traseiras
  const eq = V(-0.15, 0.192, -0.02);
  cF.mesh(fm, merge([cylAB(V(0.07, 0.27, -0.02), eq, 0.0035, 8), boxAt(0.016, 0.012, 0.07, eq.clone().add(V(-0.008, 0, 0)), 0.002), at(cylX(0.007, 0.01, 6), eq.clone().add(V(0.012, 0, 0)))]), 'zinc', { name: 'tirante, porca de regulagem e equalizador' });
  const cables = [
    [eq.clone().add(V(-0.014, 0, -0.028)), V(-0.3, 0.19, -0.2), V(-0.5, 0.19, -0.37), V(-0.95, 0.19, -0.37), V(-1.08, 0.18, -0.6), V(-1.22, 0.18, -0.636), V(RX - 0.05, 0.214, -0.655)],
    [eq.clone().add(V(-0.014, 0, 0.028)), V(-0.3, 0.18, 0.12), V(-0.55, 0.158, 0.28), V(-1.0, 0.158, 0.3), V(-1.06, 0.168, 0.45), V(-1.09, 0.178, 0.6), V(-1.22, 0.18, 0.636), V(RX - 0.05, 0.214, 0.655)],
  ];
  cF.mesh(fm, merge(cables.map(p => tube(p, 0.0042, 70, 8))), 'hose', { name: 'cabos com conduíte (até as sapatas traseiras)' });
}

/** Atalho: malha com nome. */
function ctx3(c: BuildCtx, parent: THREE.Object3D, g: THREE.BufferGeometry, k: Parameters<BuildCtx['mesh']>[2], name: string) {
  return c.mesh(parent, g, k, { name });
}

// =====================================================================================
// Construção
// =====================================================================================
type Ctx = (s: SystemId) => BuildCtx;

function buildAll(ctxFor: Ctx, root: THREE.Group) {
  resetRig();
  R.root = root;
  const cS = ctxFor('suspensao');
  const cD = ctxFor('direcao');
  const cF = ctxFor('freios');
  const cW = ctxFor('rodas');
  for (const s of SIDES) R.front.push(buildFrontCorner(cS, cF, cW, cD, root, s));
  const ax = buildRearAxle(cS, root);
  R.rearAxle = ax.g;
  for (const s of SIDES) R.rear.push(buildRearCorner(cS, cF, cW, ax.off, s));
  for (const rig of R.rear) buildRearSpringShock(cS, root, rig);
  buildCrossmember(cS, root);
  buildBushings(cS, root);
  buildSteering(cD, root);
  buildBrakeActuation(cF, root, ax.off);
  buildBrakeWheelParts(cF, root);
  buildParkingBrake(cF, root);
  applyPose({ steer: 0, dF: 0, dR: 0, contact: 0, brake: 0, wl: 0, wr: 0, w: 0 });
  updateHoses();
}

// =====================================================================================
// Atualização por quadro: só poses a partir do SimFrame (nenhuma física nova)
// =====================================================================================
/** Curso didático da suspensão (m) para bump = ±1 — APROXIMADO (curso real DESCONHECIDO). */
const TRAVEL_F = 0.055;
const TRAVEL_R = 0.05;
/** Curso do volante até o batente: 3,7 voltas de batente a batente (MAN F-15) → ±1,85 volta. */
const SW_MAX = (STEER_TURNS / 2) * 2 * PI;
/** Ângulo do pedal no fim de curso (APROXIMADO). */
const PEDAL_MAX = 0.24;
const KP_SPAN = 2 * FC.ball.z;

/** Ackermann aproximado: roda interna a partir da externa (cot δi = cot δo − b/L). */
function ackermannInner(dOut: number) {
  if (dOut < 1e-4) return 0;
  const c = 1 / Math.tan(dOut) - KP_SPAN / GEO.wheelbase;
  return c <= 0.05 ? deg(38) : Math.min(deg(38), Math.atan(1 / c));
}

interface Pose { steer: number; dF: number; dR: number; contact: number; brake: number; wl: number; wr: number; w: number }
const tq = new THREE.Quaternion();
const tA = new THREE.Vector3();
const tB = new THREE.Vector3();

function rotRear(p: V3, gam: number, out: V3) {
  const c = Math.cos(gam), sn = Math.sin(gam);
  const dx = p.x - RPIV.x, dy = p.y - RPIV.y;
  return out.set(RPIV.x + dx * c - dy * sn, RPIV.y + dx * sn + dy * c, p.z);
}

function applyPose(p: Pose) {
  // ---------------- direção ----------------
  const rackZ = -p.steer * RACK.travel;
  if (R.rack) R.rack.position.z = rackZ;
  const sw = p.steer * SW_MAX;
  if (R.wheelSpin) R.wheelSpin.rotation.z = sw;
  for (const sp of R.spinners) sp.g.quaternion.copy(sp.q0).multiply(tq.setFromAxisAngle(Y, sw * sp.sign));
  for (const b of R.boots) {
    const joint = b.s * RACK.half + rackZ;
    const len = b.s * joint - Math.abs(b.z0) + 0.022;
    b.g.scale.y = Math.max(0.2, len / b.len0);
  }
  const dOut = Math.abs(p.steer) * MAX_STEER;
  const dIn = ackermannInner(dOut);
  const sg = Math.sign(p.steer);

  // ---------------- cantos dianteiros ----------------
  for (const rig of R.front) {
    const s = rig.s;
    const inner = p.steer > 0 ? s > 0 : s < 0;        // esterço positivo = curva à direita
    const delta = (inner ? dIn : dOut) * sg;          // ângulo da roda (+ = aponta para a direita)
    rig.steer.quaternion.setFromAxisAngle(KP_AXIS, -s * delta);
    rig.bump.position.copy(STRUT_AXIS).multiplyScalar(p.dF);
    rig.strutBody.position.copy(rig.bump.position);
    rig.spring.position.copy(rig.springBase).addScaledVector(STRUT_AXIS, p.dF);
    rig.spring.scale.y = Math.max(0.3, (rig.springLen - p.dF) / rig.springLen);
    rig.boot.position.copy(rig.bootBase).addScaledVector(STRUT_AXIS, p.dF);
    rig.boot.scale.y = Math.max(0.12, (rig.bootLen - p.dF) / rig.bootLen);
    const by = FC.ball.y + p.dF * STRUT_AXIS.y;
    const ang = Math.asin(clamp((by - ARM_PIVOT.y) / ARM_LEN, -0.95, 0.95));
    rig.arm.rotation.x = -(ang - ARM_A0);
    rig.spin.rotation.z = -(s < 0 ? p.wl : p.wr);     // parte de cima da roda vai para +X andando para a frente
    const g = BRK.gap * p.contact;
    rig.padIn.position.z = g;
    rig.piston.position.z = g;
    rig.calBody.position.z = -g;
    rig.padOut.position.z = -g;
  }

  // ---------------- eixo traseiro ----------------
  const gam = -p.dR / R_ARM_LEN;
  if (R.rearAxle) R.rearAxle.rotation.z = gam;
  const eps = (BRK.gap / Math.abs(RC.wcY - RC.anchorY)) * p.contact;
  for (const rig of R.rear) {
    const s = rig.s;
    rig.spin.rotation.z = -p.w;
    for (const g of rig.shoeF) g.rotation.z = -eps;
    for (const g of rig.shoeR) g.rotation.z = eps;
    for (const pg of rig.wcPistons) pg.position.x = (pg.userData.dir as number) * BRK.gap * p.contact;
    if (rig.spring) {
      rotRear(tA.set(RSPRING.x, RSPRING.y0, s * RSPRING.z), gam, tB);
      rig.spring.position.copy(tB);
      rig.spring.scale.y = Math.max(0.3, (RSPRING.y1 - tB.y) / (RSPRING.y1 - RSPRING.y0));
    }
    if (rig.shockLow && rig.shockUp) {
      const low = rotRear(tA.set(RSHOCK.low.x, RSHOCK.low.y, s * RSHOCK.low.z), gam, new THREE.Vector3());
      const up = V(RSHOCK.up.x, RSHOCK.up.y, s * RSHOCK.up.z);
      const dir = up.clone().sub(low).normalize();
      rig.shockLow.position.copy(low);
      rig.shockLow.quaternion.setFromUnitVectors(Y, dir);
      rig.shockUp.position.copy(up);
      rig.shockUp.quaternion.setFromUnitVectors(Y, dir.negate());
    }
  }

  // ---------------- barras axiais (entre a cremalheira e o terminal) ----------------
  for (const tr of R.tieRods) {
    const a = tA.set(RACK.x, RACK.y, tr.s * RACK.half + rackZ);
    const b = rootPos(tr.ball, tB);
    tr.g.position.copy(a);
    const d = b.clone().sub(a);
    const len = d.length();
    tr.g.quaternion.setFromUnitVectors(Y, d.multiplyScalar(1 / Math.max(len, 1e-6)));
    tr.g.scale.y = len / tr.len0;
  }

  // ---------------- acionamento do freio ----------------
  const beta = PEDAL_MAX * p.brake;
  if (R.pedal) R.pedal.rotation.z = beta;
  if (R.pushrod) R.pushrod.position.x = (BRK.pedalPivot.y - BRK.clevis.y) * Math.sin(beta);
  syncFollowers();
}

function update(f: SimFrame) {
  if (!R.root) return;
  const inp = f.inputs;
  const steer = clamp(Number(inp.steer) || 0, -1, 1);
  const bump = clamp(Number(inp.bump) || 0, -1, 1);
  const speed = Math.abs(f.drive?.speed ?? 0);
  // "vida" em movimento: oscilação pequena e lenta (efeito visual, não é dinâmica veicular)
  const amp = speed > 1 ? 0.1 * Math.min(1, (speed - 1) / 6) : 0;
  const t = f.t || 0;
  const oscF = amp * Math.sin(t * 2 * PI * 0.55);
  const oscR = amp * Math.sin(t * 2 * PI * 0.55 - 0.9);
  const brake = clamp(Number(inp.brakePedal) || 0, 0, 1);
  const c0 = clamp(brake / 0.18, 0, 1);
  const contact = c0 * c0 * (3 - 2 * c0);
  const d = f.drive;
  const pose: Pose = {
    steer,
    dF: clamp(bump + oscF, -1.1, 1.1) * TRAVEL_F,
    dR: clamp(bump + oscR, -1.1, 1.1) * TRAVEL_R,
    contact,
    brake,
    wl: d?.wheelAngleL ?? 0,
    wr: d?.wheelAngleR ?? 0,
    w: d?.wheelAngle ?? 0,
  };
  applyPose(pose);
  const key = `${steer.toFixed(3)}|${pose.dF.toFixed(4)}|${pose.dR.toFixed(4)}`;
  if (key !== R.last) { R.last = key; updateHoses(); }
}

// =====================================================================================
// Fichas técnicas
// =====================================================================================
const PARTS: PartInfo[] = CHASSIS_PARTS;
const RELATIONS: Relation[] = CHASSIS_RELATIONS;
const DEPS: Dependency[] = CHASSIS_DEPS;

export const chassisModule: SystemModule = {
  id: 'chassis',
  label: 'Chassi: suspensão, direção, freios e rodas',
  systems: ['suspensao', 'direcao', 'freios', 'rodas'],
  parts: PARTS,
  relations: RELATIONS,
  deps: DEPS,
  build: (ctxFor, root) => buildAll(ctxFor, root),
  update,
};

// tipos auxiliares usados pelas fichas (evita import não usado durante a escrita incremental)
export type { SourceRef, Status };
