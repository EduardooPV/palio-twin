// Módulo "fluids": arrefecimento, lubrificação, alimentação de combustível, escape e elétrica
// do Fiat Palio 1.0 EDX (motor 178A3011, injeção/ignição Magneti Marelli IAW-1G7).
//
// Geometria = reconstrução paramétrica APROXIMADA (não há CAD original). Números técnicos vêm de
// data/spec.ts e data/kb.json; posições não documentadas estão declaradas em cada ficha (PartInfo).
// Pontos de ligação com peças de outros módulos (bomba d'água, cabeçote, sensores…) são lidos da cena
// já construída quando a peça existe perto do local esperado; senão usa-se a posição adotada aqui.
// As linhas de fluxo (FlowLine) são animação DIDÁTICA: velocidades visuais, não físicas.
import * as THREE from 'three';
import type { BuildCtx, SimFrame, SystemModule } from './contract';
import type { Dependency, DocId, PartCode, PartInfo, Relation, SourceRef, Status } from '../core/types';
import { GEO, L } from '../data/layout';
import { num } from '../data/spec';
import { V, lathe, rbox, cyl, merge, plate, polyShape, smoothShape, warpShape, rod } from '../render/geo/helpers';
import { clipPlanes, type MatKey } from '../render/materials';

type V3 = THREE.Vector3;

// =====================================================================================
// Layout derivado (APROXIMADO) — tudo a partir de L/GEO compartilhados
// =====================================================================================
const CR = L.crank;
const CZ = L.cylZ;                       // cil. 1..4 (1 no lado da distribuição, +Z)
const IN = L.intakeSide;                 // +1: admissão para a frente (INFERIDA no layout)
const PITCH = GEO.pitch;
const BORE_R = GEO.bore / 2;
const DECK = L.deckY, CAMY = L.camY, HEADTOP = L.headTopY;
const ZMAX = Math.max(...CZ), ZMIN = Math.min(...CZ), ZMID = (ZMAX + ZMIN) / 2;
const BLOCK_Z1 = ZMAX + 0.07;            // extremidade da distribuição (+Z)
const BLOCK_Z0 = ZMIN - 0.07;            // extremidade do volante / câmbio (−Z)
const CZ_DESC = [...CZ].sort((a, b) => b - a);
/** 5 mancais: nas pontas e entre cilindros. */
const BEAR_Z = [CZ_DESC[0] + PITCH / 2, ...CZ_DESC.slice(0, -1).map((z, i) => (z + CZ_DESC[i + 1]) / 2), CZ_DESC[CZ_DESC.length - 1] - PITCH / 2];
const LIFT = num('dist.levante', 8) / 1000;

/** Centros esperados das peças de outros módulos (plano B quando não encontradas na cena). */
const EXP = {
  head: V(CR.x, DECK + 0.05, ZMID),
  waterPump: V(CR.x + IN * 0.1, CR.y + 0.09, BLOCK_Z1 + 0.01),
  exhMan: V(CR.x - IN * 0.15, DECK - 0.03, ZMID),
  rail: V(CR.x + IN * 0.13, DECK + 0.045, ZMID),
  regulator: V(CR.x + IN * 0.13, DECK + 0.05, ZMAX + 0.06),
  intakeMan: V(CR.x + IN * 0.17, DECK + 0.03, ZMID),
  throttle: V(CR.x + IN * 0.25, DECK + 0.11, ZMAX - 0.02),
  airFilter: V(L.airFilter.x, L.airFilter.y, L.airFilter.z),
  starter: V(CR.x + IN * 0.1, CR.y - 0.01, L.bellhousingZ - 0.02),
  alternator: V(CR.x + IN * 0.16, CR.y + 0.04, BLOCK_Z1 + 0.02),
  map: V(CR.x + IN * 0.2, DECK + 0.12, ZMIN + 0.03),
  tps: V(CR.x + IN * 0.25, DECK + 0.11, ZMAX + 0.02),
  iac: V(CR.x + IN * 0.27, DECK + 0.09, ZMAX - 0.03),
  ect: V(CR.x + IN * 0.03, CAMY - 0.04, BLOCK_Z0 - 0.02),
  ess: V(CR.x + IN * 0.1, CR.y - 0.07, L.flywheelZ - 0.01),
  ks: V(CR.x + IN * 0.075, CR.y + 0.08, (CZ[1] + CZ[2]) / 2),
  inj: CZ.map(z => V(CR.x + IN * 0.12, DECK + 0.045, z)),
  coil14: V(CR.x - IN * 0.03, HEADTOP + 0.04, BLOCK_Z0 - 0.03),
  coil23: V(CR.x + IN * 0.04, HEADTOP + 0.04, BLOCK_Z0 - 0.03),
  oilFilter: V(CR.x + IN * 0.11, CR.y - 0.01, 0.2),
  oilPump: V(CR.x, CR.y - 0.02, BLOCK_Z1 + 0.012),
  sump: V(CR.x, CR.y - 0.12, ZMID),
  gearbox: V(L.primary.x - 0.03, L.primary.y + 0.02, (L.primary.z0 + L.primary.z1) / 2),
  twistBeam: V(L.rearAxleX + 0.15, L.axleY, 0),
};

// =====================================================================================
// Linhas de fluxo animadas
// =====================================================================================
export const flowKinds = ['arrefecimento', 'lubrificacao', 'combustivel', 'escape', 'eletrica', 'admissao'] as const;
export type FlowKind = (typeof flowKinds)[number];

const flowOn: Record<FlowKind, boolean> = { arrefecimento: false, lubrificacao: false, combustivel: false, escape: false, eletrica: false, admissao: false };
const flowGroups: Partial<Record<FlowKind, THREE.Group>> = {};

/** Liga/desliga a visualização de um circuito animado (pode ser chamada antes do build). */
export function setFlowVisibility(kind: FlowKind, on: boolean) {
  if (!(kind in flowOn)) return;
  flowOn[kind] = on;
  const g = flowGroups[kind];
  if (g) g.visible = on;
}

/** Cores por fluido (animação didática). */
export const FLOW_COLORS = {
  agua: 0x2fd6c8, aguaFria: 0x3a7dff, aguaQuente: 0xff8a4a,
  oleo: 0xffa21f, combustivel: 0xffe03a, vapor: 0xd9e68a,
  escapeQuente: 0xff7a2e, escapeFrio: 0xa0a0a0,
  energia: 0xfff2b0, sinal: 0x3ff2ff, ar: 0xcfe9ff,
};

interface FlowOpts { color: number; size: number; spacing: number; closed?: boolean; stretch?: number; pulse?: number; gradient?: [number, number]; name?: string }

const PARTICLE = new THREE.OctahedronGeometry(1, 0);
const flowMatCache = new Map<string, THREE.MeshBasicMaterial>();
function flowMat(color: number, tinted = false) {
  const key = color.toString(16) + (tinted ? ':v' : '');
  let m = flowMatCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: tinted ? 0xffffff : color, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    m.clippingPlanes = clipPlanes;
    flowMatCache.set(key, m);
  }
  return m;
}

const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4(), _c = new THREE.Color(), _c2 = new THREE.Color();
const YAXIS = new THREE.Vector3(0, 1, 0);

/**
 * Curva Catmull-Rom percorrida por cápsulas emissivas (InstancedMesh). Velocidade (m/s visual),
 * densidade (fração de partículas visíveis) e pulsos (pacotes) são parametrizados a cada quadro.
 */
class FlowLine {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly count: number;
  readonly mesh: THREE.InstancedMesh;
  private lut: THREE.Vector3[];
  private tan: THREE.Vector3[];
  private n: number;
  phase = Math.random();
  speed = 0;
  target = 0;
  level = 0;
  density = 1;
  pulseAmp = 0;

  constructor(pts: V3[], private o: FlowOpts) {
    this.curve = new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal');
    this.length = Math.max(0.01, this.curve.getLength());
    this.count = Math.max(2, Math.floor(this.length / o.spacing));
    this.n = THREE.MathUtils.clamp(Math.ceil(this.length / 0.006), 24, 900);
    this.lut = this.curve.getSpacedPoints(this.n);
    this.tan = [];
    for (let i = 0; i <= this.n; i++) this.tan.push(this.curve.getTangentAt(Math.min(1, i / this.n)));
    this.mesh = new THREE.InstancedMesh(PARTICLE, flowMat(o.color, !!o.gradient), this.count);
    this.mesh.frustumCulled = false;
    this.mesh.userData.pickable = false;
    this.mesh.name = 'fluxo:' + (o.name ?? '');
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < this.count; i++) {
      this.mesh.setMatrixAt(i, _m);
      if (o.gradient) this.mesh.setColorAt(i, _c.setHex(o.gradient[0]));
    }
  }

  step(dt: number) {
    this.level += (this.target - this.level) * Math.min(1, dt * 3);
    if (this.target === 0 && this.level < 0.01) { this.level = 0; if (this.mesh.visible) this.mesh.visible = false; return; }
    this.mesh.visible = true;
    this.phase = (this.phase + (this.speed * dt) / this.length) % 1;
    if (this.phase < 0) this.phase += 1;
    const closed = !!this.o.closed;
    const st = this.o.stretch ?? 2.2;
    const pl = this.o.pulse ?? 0;
    const g = this.o.gradient;
    for (let i = 0; i < this.count; i++) {
      let u = i / this.count + this.phase;
      u -= Math.floor(u);
      const f = u * this.n;
      const j = Math.min(this.n - 1, Math.floor(f));
      const w = f - j;
      _p.lerpVectors(this.lut[j], this.lut[j + 1], w);
      _t.lerpVectors(this.tan[j], this.tan[j + 1], w).normalize();
      let s = this.o.size * this.level;
      if (!closed) s *= Math.min(1, u / 0.04, (1 - u) / 0.04);
      if ((i * 0.61803398875) % 1 > this.density) s = 0;
      if (pl > 0 && this.pulseAmp > 0) s *= 1 - this.pulseAmp * 0.5 * (1 - Math.cos((2 * Math.PI * i * this.o.spacing) / pl));
      _q.setFromUnitVectors(YAXIS, _t);
      _s.set(s, s * st, s);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      if (g) this.mesh.setColorAt(i, _c.setHex(g[0]).lerp(_c2.setHex(g[1]), u));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (g && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Conjuntos de linhas por papel no circuito (o update ajusta velocidade/densidade de cada um). */
const F = {
  all: new Map<FlowKind, FlowLine[]>(),
  coolMain: [] as FlowLine[], coolBypass: [] as FlowLine[], coolHeater: [] as FlowLine[], coolRad: [] as FlowLine[], coolExp: [] as FlowLine[],
  oil: [] as FlowLine[], oilDrain: [] as FlowLine[],
  fuelFeed: [] as FlowLine[], fuelReturn: [] as FlowLine[], fuelInj: [] as FlowLine[], fuelVapor: [] as FlowLine[], fuelPurge: [] as FlowLine[],
  airMain: [] as FlowLine[], airRunner: [] as FlowLine[],
  exhMain: [] as FlowLine[], exhRunner: [] as FlowLine[],
  elPower: [] as FlowLine[], elCmd: [] as FlowLine[], elIac: [] as FlowLine[], elSensor: [] as FlowLine[], elEss: [] as FlowLine[],
  elPump: [] as FlowLine[], elStarter: [] as FlowLine[], elCharge: [] as FlowLine[], elFan: [] as FlowLine[],
};

function addFlow(kind: FlowKind, bucket: FlowLine[], pts: V3[], o: FlowOpts) {
  const g = flowGroups[kind];
  const clean = dedupe(pts);
  if (!g || clean.length < 2) return null;
  const l = new FlowLine(clean, o);
  g.add(l.mesh);
  bucket.push(l);
  F.all.get(kind)?.push(l);
  return l;
}

const FS = {
  agua: { color: FLOW_COLORS.agua, size: 0.0052, spacing: 0.03 },
  oleo: { color: FLOW_COLORS.oleo, size: 0.004, spacing: 0.022 },
  comb: { color: FLOW_COLORS.combustivel, size: 0.0042, spacing: 0.05 },
  vapor: { color: FLOW_COLORS.vapor, size: 0.0035, spacing: 0.08 },
  ar: { color: FLOW_COLORS.ar, size: 0.0075, spacing: 0.045 },
  esc: { color: 0xffffff, size: 0.0085, spacing: 0.05, gradient: [FLOW_COLORS.escapeQuente, FLOW_COLORS.escapeFrio] as [number, number], pulse: 0.35 },
  energia: { color: FLOW_COLORS.energia, size: 0.0036, spacing: 0.04 },
  sinal: { color: FLOW_COLORS.sinal, size: 0.003, spacing: 0.035 },
};

// =====================================================================================
// Estado visual guardado no build e usado no update
// =====================================================================================
const VIS = {
  fanRotor: null as THREE.Object3D | null,
  fanSpeed: 0,
  thermoValve: null as THREE.Object3D | null,
  thermoValveZ: 0,
  expLiquid: null as THREE.Object3D | null,
  coolMat: null as THREE.MeshBasicMaterial | null,
};

/** Pontos de ligação compartilhados entre os sub-builders (preenchidos no build). */
const P = {
  thermo: V(), thermoOut: V(), heaterOut: V(), bypassOut: V(), retStart: V(),
  pumpC: V(), pumpIn: V(), pumpRet: V(), blockIn: V(),
  radIn: V(), radOut: V(), radVent: V(), radInTank: V(), radOutTank: V(), switchConn: V(),
  fanMotorConn: V(), fwIn: V(), fwOut: V(), heaterCore: V(), expTop: V(), expBottom: V(),
  lambdaConn: V(), canpConn: V(), pumpConn: V(),
  relayIn: V(), relayOut: V(), relayPump: V(), ecuConn: V(),
  ppos: V(), pneg: V(), fuseTop: V(), fuseFront: V(), fanRelay: V(),
};
const CURVES = {
  lower: null as THREE.CatmullRomCurve3 | null,
  upperPts: [] as V3[], lowerPts: [] as V3[], heaterSupply: [] as V3[], heaterReturn: [] as V3[], retPipe: [] as V3[], bypass: [] as V3[],
  expVent: [] as V3[], expReturn: [] as V3[], headGal: [] as V3[],
  exhaust: [] as V3[],
};

function resetState() {
  for (const k of Object.keys(F) as (keyof typeof F)[]) {
    const v = F[k];
    if (Array.isArray(v)) v.length = 0;
  }
  F.all.clear();
  VIS.fanRotor = null; VIS.thermoValve = null; VIS.expLiquid = null; VIS.fanSpeed = 0;
}

// =====================================================================================
// Âncoras: lê a caixa envolvente de peças de outros módulos (já construídas)
// =====================================================================================
let ANCHOR_ROOT: THREE.Object3D | null = null;
let ANCHOR_IDX: BuildCtx['idx'] | null = null;

function boxOf(id: string): THREE.Box3 | null {
  if (!ANCHOR_IDX || !ANCHOR_ROOT) return null;
  const h = ANCHOR_IDX.get(id);
  if (!h) return null;
  h.outer.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(ANCHOR_ROOT.matrixWorld).invert();
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  const walk = (o: THREE.Object3D) => {
    for (const ch of o.children) {
      if (ch.name.startsWith('part:')) continue; // peça aninhada de outro id
      const m = ch as THREE.Mesh;
      if (m.isMesh && m.geometry && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
          box.union(tmp);
        }
      }
      walk(ch);
    }
  };
  walk(h.inner);
  if (box.isEmpty()) return null;
  const c = box.getCenter(new THREE.Vector3());
  return Number.isFinite(c.x + c.y + c.z) ? box : null;
}

/** Caixa da peça `id` se o centro estiver a menos de `tol` do esperado e o tamanho for plausível. */
function near(id: string, expect: V3, tol = 0.25, maxSize = 1.2): THREE.Box3 | null {
  const b = boxOf(id);
  if (!b) return null;
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getSize(new THREE.Vector3()).length();
  if (c.distanceTo(expect) > tol || s > maxSize) return null;
  return b;
}
/** Ponto da superfície da caixa mais próximo de `from` (ou plano B). */
function surf(id: string, expect: V3, from: V3, fallback?: V3, tol = 0.25, maxSize = 1.2): V3 {
  const b = near(id, expect, tol, maxSize);
  return b ? b.clampPoint(from, new THREE.Vector3()) : (fallback ?? expect).clone();
}
function ctr(id: string, expect: V3, tol = 0.25, maxSize = 1.2): V3 {
  const b = near(id, expect, tol, maxSize);
  return b ? b.getCenter(new THREE.Vector3()) : expect.clone();
}

// =====================================================================================
// Geometria auxiliar local
// =====================================================================================
const UP = new THREE.Vector3(0, 1, 0);
function dedupe(pts: V3[], eps = 0.002) {
  const out: V3[] = [];
  for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) > eps) out.push(p.clone());
  return out;
}
function alignY<G extends THREE.BufferGeometry>(g: G, dir: V3): G {
  const d = dir.clone().normalize();
  if (d.lengthSq() < 1e-9) return g;
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d));
  return g;
}
function at<G extends THREE.BufferGeometry>(g: G, p: V3): G { g.translate(p.x, p.y, p.z); return g; }
function curveOf(pts: V3[], closed = false) { return new THREE.CatmullRomCurve3(dedupe(pts), closed, 'centripetal'); }
/** Cilindro centrado em p com eixo `dir`. */
function cylAt(p: V3, dir: V3, r: number, h: number, seg = 16, rTop?: number) { return at(alignY(cyl(r, h, seg, rTop), dir), p); }
function latheAt(profile: [number, number][], p: V3, dir: V3, seg = 24) { return at(alignY(lathe(profile, seg), dir), p); }
function torusAt(p: V3, dir: V3, R: number, r: number, seg = 18) {
  const g = new THREE.TorusGeometry(R, r, 6, seg);
  g.rotateX(Math.PI / 2);
  return at(alignY(g, dir), p);
}
function boxAt(w: number, h: number, d: number, p: V3) { return at(new THREE.BoxGeometry(w, h, d), p); }
function rboxAt(w: number, h: number, d: number, r: number, p: V3) { return at(rbox(w, h, d, r, 2), p); }
/** Bocal de mangueira: tubo curto com espiga (bead) para a abraçadeira. */
function neckGeo(p: V3, dir: V3, r: number, len: number, seg = 20) {
  return latheAt([[r, 0], [r, len * 0.72], [r * 1.16, len * 0.8], [r, len * 0.9], [r * 0.96, len]], p, dir, seg);
}
/** Mangueira por pontos com abraçadeiras nas pontas. */
function hoseParts(pts: V3[], r: number, seg = 64, radial = 12, clamps = true) {
  const c = curveOf(pts);
  const geo = new THREE.TubeGeometry(c, seg, r, radial, false);
  if (!clamps) return { geo, clamps: null as THREE.BufferGeometry | null, curve: c };
  const t0 = c.getTangentAt(0), t1 = c.getTangentAt(1);
  const cl = merge([
    torusAt(c.getPointAt(0).addScaledVector(t0, r * 1.6), t0, r * 1.1, r * 0.17),
    torusAt(c.getPointAt(1).addScaledVector(t1, -r * 1.6), t1, r * 1.1, r * 0.17),
  ]);
  return { geo, clamps: cl as THREE.BufferGeometry | null, curve: c };
}
/** Fio/cabo com segmentação proporcional ao comprimento. */
function wireGeo(pts: V3[], r: number, radial = 6) {
  const c = curveOf(pts);
  const seg = THREE.MathUtils.clamp(Math.ceil(c.getLength() * 45), 10, 180);
  return new THREE.TubeGeometry(c, seg, r, radial, false);
}
/** Cordoalha chata extrudada ao longo de uma curva. */
function strapGeo(pts: V3[], w: number, t: number, steps = 24) {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, -t / 2); sh.lineTo(w / 2, -t / 2); sh.lineTo(w / 2, t / 2); sh.lineTo(-w / 2, t / 2); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { steps, bevelEnabled: false, extrudePath: curveOf(pts) });
}
/** Terminal de anel (olhal) orientado. */
function ringLug(p: V3, dir: V3, r = 0.008) { return torusAt(p, dir, r, r * 0.3, 14); }
/** Conector elétrico (corpo + trava) com eixo longo ao longo de `dir`. */
function connectorGeo(p: V3, dir: V3, w = 0.02, h = 0.026, d = 0.015) {
  const g = rbox(w, h, d, 0.002, 1);
  return at(alignY(g, dir), p);
}
function roundRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Aletas em zigue-zague entre tubos de trocador de calor (linhas em Z, profundidade em X). */
function finRows(z0: number, z1: number, rows: [number, number][], x0: number, x1: number, pitch: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [yb, yt] of rows) {
    const n = Math.max(2, Math.round((z1 - z0) / (pitch / 2)));
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n;
      const y = i % 2 ? yt : yb;
      pos.push(x0, y, z, x1, y, z);
    }
    for (let i = 0; i < n; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Contorno da união de círculos alinhados (camisa d'água siamesa). Pontos (a = z, b = x). */
function chainOutline(centers: number[], R: number, d: number, n = 12): [number, number][] {
  const cs = [...centers].sort((a, b) => a - b);
  const t0 = d < 2 * R ? Math.acos(d / (2 * R)) : 0;
  const top: [number, number][] = [];
  const bot: [number, number][] = [];
  cs.forEach((c, i) => {
    const a0 = i === 0 ? Math.PI : Math.PI - t0;
    const a1 = i === cs.length - 1 ? 0 : t0;
    for (let k = i === 0 ? 0 : 1; k <= n; k++) { const t = a0 + ((a1 - a0) * k) / n; top.push([c + R * Math.cos(t), R * Math.sin(t)]); }
  });
  for (let i = cs.length - 1; i >= 0; i--) {
    const c = cs[i];
    const a0 = i === cs.length - 1 ? 0 : -t0;
    const a1 = i === 0 ? -Math.PI : -(Math.PI - t0);
    for (let k = i === cs.length - 1 ? 0 : 1; k <= n; k++) { const t = a0 + ((a1 - a0) * k) / n; bot.push([c + R * Math.cos(t), R * Math.sin(t)]); }
  }
  return [...top, ...bot.slice(1, -1)];
}
/** Pá do eletroventilador: contorno em foice torcido (passo variável). Eixo do rotor = X. */
function fanBladeGeo(rHub: number, rTip: number, chord: number, pitch0: number, pitch1: number, sweep: number) {
  const m = (rHub + rTip) / 2;
  const shape = smoothShape([
    [rHub, -chord * 0.32], [m, -chord * 0.5 + sweep * 0.4], [rTip - 0.004, -chord * 0.4 + sweep], [rTip, sweep * 0.8],
    [rTip - 0.006, chord * 0.42 + sweep], [m, chord * 0.5 + sweep * 0.35], [rHub, chord * 0.32],
  ], 6);
  return warpShape(shape, (u, v) => {
    const r = Math.max(rHub * 0.9, u);
    const t = THREE.MathUtils.clamp((r - rHub) / (rTip - rHub), 0, 1);
    const a = THREE.MathUtils.degToRad(pitch0 + (pitch1 - pitch0) * t);
    const phi = (v * Math.cos(a)) / r;
    return new THREE.Vector3(v * Math.sin(a), r * Math.cos(phi), r * Math.sin(phi));
  }, 0.012);
}
function nearestIdx(pts: V3[], p: V3) {
  let best = 0, bd = Infinity;
  pts.forEach((q, i) => { const d = q.distanceToSquared(p); if (d < bd) { bd = d; best = i; } });
  return best;
}
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// =====================================================================================
// ARREFECIMENTO
// =====================================================================================
function buildCooling(c: BuildCtx, root: THREE.Group) {
  // ---------------- referências do motor ----------------
  const headB = near('motor.cabecote', EXP.head, 0.25);
  const T = headB
    ? V((headB.min.x + headB.max.x) / 2 + IN * 0.015, Math.min(CAMY, (headB.min.y + headB.max.y) / 2) - 0.005, THREE.MathUtils.clamp(headB.min.z - 0.028, -0.17, -0.06))
    : V(CR.x + IN * 0.015, CAMY - 0.01, BLOCK_Z0 - 0.028);
  P.thermo.copy(T);
  const pumpB = near('motor.bomba_agua', EXP.waterPump, 0.25, 0.5);
  const pumpC = pumpB ? pumpB.getCenter(V()) : EXP.waterPump.clone();
  P.pumpC.copy(pumpC);
  P.pumpIn.copy(pumpB ? pumpB.clampPoint(V(pumpC.x + IN * 0.2, pumpC.y - 0.03, pumpC.z + 0.03), V()) : pumpC.clone().add(V(IN * 0.035, -0.01, 0.005)));
  P.pumpRet.copy(pumpB ? pumpB.clampPoint(V(pumpC.x, pumpC.y, pumpC.z - 0.2), V()) : pumpC.clone().add(V(0, 0, -0.03)));
  P.retStart.set(CR.x + IN * 0.1, CR.y + 0.055, BLOCK_Z0 - 0.005);
  P.blockIn.set(CR.x + IN * 0.052, CR.y + 0.11, BLOCK_Z1 - 0.008);

  // ---------------- radiador (fluxo cruzado, colmeia de alumínio, tanques laterais) ----------------
  const rad = c.part('arr.radiador', root, [0.32, 0.03, 0], 'arrefecimento');
  const RC = V(L.radiator.x, L.radiator.y, L.radiator.z);
  const tankW = 0.05, coreW = L.radiator.w - 2 * tankW, coreH = L.radiator.h - 0.02, coreD = 0.024;
  const zL = RC.z - coreW / 2, zR = RC.z + coreW / 2, yB = RC.y - coreH / 2, yT = RC.y + coreH / 2;
  const nT = 24, stepY = coreH / nT;
  const tubes: THREE.BufferGeometry[] = [];
  const rows: [number, number][] = [];
  for (let i = 0; i < nT; i++) {
    const y = yB + stepY * (i + 0.5);
    tubes.push(boxAt(coreD, 0.0024, coreW, V(RC.x, y, RC.z)));
    if (i < nT - 1) rows.push([y + 0.0012, y + stepY - 0.0012]);
  }
  c.mesh(rad, merge(tubes), 'aluminium', { name: 'tubos achatados' });
  c.mesh(rad, finRows(zL + 0.002, zR - 0.002, rows, RC.x - coreD / 2 + 0.0015, RC.x + coreD / 2 - 0.0015, 0.0045), 'aluminium', { name: 'aletas da colmeia' });
  c.mesh(rad, merge([boxAt(coreD + 0.006, 0.008, coreW, V(RC.x, yB - 0.004, RC.z)), boxAt(coreD + 0.006, 0.008, coreW, V(RC.x, yT + 0.004, RC.z))]), 'aluminium', { name: 'chapas laterais' });
  c.mesh(rad, merge([-1, 1].map(s => rboxAt(coreD + 0.012, coreH + 0.03, 0.006, 0.002, V(RC.x, RC.y, RC.z + s * (coreW / 2 + 0.003))))), 'aluminium', { name: 'espelhos crimpados' });
  const tz = (s: number) => RC.z + s * (coreW / 2 + tankW / 2 + 0.003);
  c.mesh(rad, merge([-1, 1].map(s => rboxAt(0.046, coreH + 0.026, tankW, 0.013, V(RC.x - 0.004, RC.y, tz(s))))), 'blackPlastic', { name: 'tanques laterais' });
  const back = RC.x - 0.004 - 0.023;
  const inBase = V(back, yT - 0.04, tz(-1)), outBase = V(back, yB + 0.035, tz(1));
  const nx = V(-1, 0, 0);
  const ventBase = V(RC.x - 0.016, yT + 0.013, tz(1));
  c.mesh(rad, merge([neckGeo(inBase, nx, 0.0165, 0.045), neckGeo(outBase, nx, 0.0165, 0.045), neckGeo(ventBase, UP, 0.0042, 0.026, 12)]), 'blackPlastic', { name: 'bocais' });
  P.radIn.copy(inBase).add(V(-0.038, 0, 0));
  P.radOut.copy(outBase).add(V(-0.038, 0, 0));
  P.radVent.copy(ventBase).add(V(0, 0.024, 0));
  P.radInTank.set(RC.x - 0.004, inBase.y, tz(-1));
  P.radOutTank.set(RC.x - 0.004, outBase.y, tz(1));
  c.mesh(rad, merge([-1, 1].flatMap(s => [cylAt(V(RC.x + 0.004, yT + 0.022, tz(s)), UP, 0.008, 0.02, 12), cylAt(V(RC.x - 0.004, yB - 0.022, tz(s)), UP, 0.008, 0.02, 12)])), 'rubber', { name: 'coxins' });

  // ---------------- interruptor térmico ("cebolão") no tanque direito ----------------
  const sw = c.part('arr.interruptor_termico', root, [0.12, 0, 0.14], 'arrefecimento');
  const swFace = tz(1) + tankW / 2;
  const SWP = V(RC.x - 0.004, yB + 0.075, swFace);
  const zp = V(0, 0, 1);
  c.mesh(sw, merge([cylAt(SWP.clone().add(V(0, 0, 0.005)), zp, 0.013, 0.01, 6), cylAt(SWP.clone().add(V(0, 0, 0.017)), zp, 0.0105, 0.016, 18)]), 'brass', { name: 'corpo roscado' });
  c.mesh(sw, connectorGeo(SWP.clone().add(V(0, 0, 0.033)), zp, 0.018, 0.016, 0.02), 'blackPlastic', { name: 'conector' });
  P.switchConn.copy(SWP).add(V(0, 0, 0.045));

  // ---------------- eletroventilador ----------------
  const fan = c.part('arr.ventoinha', root, [-0.2, 0.05, 0], 'arrefecimento');
  const FC = V(L.fan.x, L.fan.y, L.fan.z);
  const shroudX = RC.x - 0.035;
  const holeR = 0.158;
  const shs = roundRect(0.44, 0.31, 0.025);
  const hole = new THREE.Path();
  hole.absarc(FC.z - RC.z, FC.y - RC.y, holeR, 0, Math.PI * 2, true);
  shs.holes.push(hole);
  const shroud = plate(shs, 0.004, 0.001);
  shroud.rotateY(-Math.PI / 2);
  shroud.translate(shroudX, RC.y, RC.z);
  const lip = latheAt([[holeR, 0], [holeR, 0.032], [holeR + 0.004, 0.032], [holeR + 0.004, 0]], V(shroudX, FC.y, FC.z), nx, 48);
  c.mesh(fan, merge([shroud, lip]), 'blackPlastic', { name: 'defletor' });
  const motorC = V(FC.x - 0.03, FC.y, FC.z);
  c.mesh(fan, merge([
    cylAt(motorC, V(1, 0, 0), 0.045, 0.064, 28),
    latheAt([[0.045, 0], [0.04, 0.008], [0.02, 0.013], [0.001, 0.014]], motorC.clone().add(V(-0.032, 0, 0)), nx, 28),
  ]), 'blackMetal', { name: 'motor elétrico' });
  const arms: THREE.BufferGeometry[] = [];
  for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 + (4 * Math.PI) / 3]) {
    const d = V(0, Math.cos(a), Math.sin(a));
    arms.push(rod(motorC.clone().add(V(0.02, 0, 0)).addScaledVector(d, 0.042), V(shroudX - 0.02, FC.y, FC.z).addScaledVector(d, holeR), 0.005, 8));
  }
  c.mesh(fan, merge(arms), 'blackPlastic', { name: 'braços de fixação' });
  const rotor = new THREE.Group();
  rotor.position.set(shroudX - 0.018, FC.y, FC.z);
  fan.add(rotor);
  VIS.fanRotor = rotor;
  const blade = fanBladeGeo(0.04, 0.146, 0.072, 34, 20, 0.018);
  const NB = 5;
  const blades: THREE.BufferGeometry[] = [];
  for (let k = 0; k < NB; k++) blades.push(blade.clone().rotateX((k * 2 * Math.PI) / NB));
  c.mesh(rotor, merge(blades), 'blackPlastic', { name: 'hélice (5 pás)' });
  c.mesh(rotor, latheAt([[0.001, -0.014], [0.03, -0.014], [0.041, -0.008], [0.041, 0.012], [0.03, 0.017], [0.001, 0.018]], V(0, 0, 0), V(1, 0, 0), 28), 'blackPlastic', { name: 'cubo' });
  P.fanMotorConn.copy(motorC).add(V(-0.035, 0.035, -0.02));
  c.mesh(fan, connectorGeo(P.fanMotorConn, UP, 0.016, 0.02, 0.012), 'greyPlastic', { name: 'conector' });

  // ---------------- caixa da válvula termostática ----------------
  const th = c.part('arr.termostato', root, [0, 0.12, -0.14], 'arrefecimento');
  const zAx = V(0, 0, -1);
  P.thermoOut.copy(T).add(V(IN * 0.066, 0, 0));
  const hDir = V(-IN, 0.7, 0).normalize();
  P.heaterOut.copy(T).addScaledVector(hDir, 0.031 + 0.03);
  P.bypassOut.copy(T).add(V(0, -0.031 - 0.026, 0));
  c.mesh(th, rboxAt(0.076, 0.064, 0.008, 0.004, V(T.x, T.y, T.z + 0.026)), 'aluminiumCast', { name: 'flange' });
  c.mesh(th, merge([
    cylAt(V(T.x, T.y, T.z + 0.004), zAx, 0.031, 0.04, 28),
    latheAt([[0.031, 0], [0.029, 0.008], [0.02, 0.014], [0.001, 0.016]], V(T.x, T.y, T.z - 0.016), zAx, 28),
    neckGeo(V(T.x + IN * 0.024, T.y, T.z), V(IN, 0, 0), 0.017, 0.042),
    neckGeo(T.clone().addScaledVector(hDir, 0.028), hDir, 0.0085, 0.032, 14),
    neckGeo(V(T.x, T.y - 0.028, T.z), V(0, -1, 0), 0.0075, 0.03, 14),
  ]), 'aluminiumCast', { name: 'caixa da termostática' });
  const valve = new THREE.Group();
  valve.position.set(T.x, T.y, T.z + 0.012);
  th.add(valve);
  c.mesh(valve, cylAt(V(0, 0, 0), zAx, 0.022, 0.003, 24), 'brass', { name: 'válvula (prato)' });
  c.mesh(valve, cylAt(V(0, 0, -0.014), zAx, 0.009, 0.022, 16), 'copper', { name: 'elemento de cera' });
  VIS.thermoValve = valve;
  VIS.thermoValveZ = valve.position.z;
  CURVES.bypass = dedupe([P.bypassOut, V(T.x + IN * 0.03, CR.y + 0.12, T.z + 0.012), V(P.retStart.x, P.retStart.y + 0.035, P.retStart.z), P.retStart]);
  const byp = hoseParts(CURVES.bypass, 0.0075, 32, 10);
  c.mesh(th, byp.geo, 'hose', { name: 'mangueira de by-pass' });
  if (byp.clamps) c.mesh(th, byp.clamps, 'steel');

  // ---------------- mangueira superior ----------------
  const ms = c.part('arr.mangueira_superior', root, [0.06, 0.16, -0.06], 'arrefecimento');
  CURVES.upperPts = dedupe([P.thermoOut, P.thermoOut.clone().add(V(IN * 0.05, 0.008, -0.025)), V(1.5, 0.635, -0.215), V(1.66, 0.612, P.radIn.z - 0.004), P.radIn]);
  const up = hoseParts(CURVES.upperPts, 0.0165, 72, 14);
  c.mesh(ms, up.geo, 'hose', { name: 'mangueira superior' });
  if (up.clamps) c.mesh(ms, up.clamps, 'steel', { name: 'abraçadeiras' });

  // ---------------- mangueira inferior ----------------
  const mi = c.part('arr.mangueira_inferior', root, [0.06, -0.12, 0.08], 'arrefecimento');
  CURVES.lowerPts = dedupe([P.radOut, V(1.66, P.radOut.y - 0.006, P.radOut.z + 0.03), V(1.52, 0.37, 0.33), P.pumpIn.clone().add(V(IN * 0.06, -0.01, 0.01)), P.pumpIn]);
  const lo = hoseParts(CURVES.lowerPts, 0.0165, 72, 14);
  CURVES.lower = lo.curve;
  c.mesh(mi, lo.geo, 'hose', { name: 'mangueira inferior' });
  if (lo.clamps) c.mesh(mi, lo.clamps, 'steel', { name: 'abraçadeiras' });

  // ---------------- mangueiras do aquecedor + tubo metálico de retorno ----------------
  const ma = c.part('arr.mangueiras_aquecedor', root, [-0.12, 0.12, 0], 'arrefecimento');
  P.fwIn.set(L.firewallX + 0.012, 0.64, -0.02);
  P.fwOut.set(L.firewallX + 0.012, 0.58, -0.1);
  CURVES.heaterSupply = dedupe([P.heaterOut, P.heaterOut.clone().add(V(-0.04, 0.03, 0.005)), V(1.1, 0.72, -0.06), V(0.96, 0.685, -0.03), P.fwIn]);
  CURVES.heaterReturn = dedupe([P.fwOut, V(0.98, 0.575, -0.15), V(1.17, 0.55, -0.165), V(1.3, 0.5, -0.125), P.retStart]);
  CURVES.retPipe = dedupe([P.retStart, V(P.retStart.x + 0.005, P.retStart.y, ZMIN + 0.04), V(P.retStart.x + 0.005, P.retStart.y + 0.005, ZMAX - 0.02), P.pumpRet]);
  const hs = hoseParts(CURVES.heaterSupply, 0.0085, 64, 10);
  const hr = hoseParts(CURVES.heaterReturn, 0.0085, 64, 10);
  c.mesh(ma, merge([hs.geo, hr.geo]), 'hose', { name: 'mangueiras do aquecedor' });
  c.mesh(ma, merge([hs.clamps, hr.clamps].filter((g): g is THREE.BufferGeometry => !!g)), 'steel', { name: 'abraçadeiras' });
  const rp = hoseParts(CURVES.retPipe, 0.0085, 48, 10, false);
  c.mesh(ma, merge([rp.geo, ...[0.25, 0.6].map(u => torusAt(rp.curve.getPointAt(u), rp.curve.getTangentAt(u), 0.0105, 0.0025))]), 'steel', { name: 'tubo metálico de retorno' });
  c.mesh(ma, merge([torusAt(P.fwIn.clone().add(V(-0.01, 0, 0)), V(1, 0, 0), 0.013, 0.004), torusAt(P.fwOut.clone().add(V(-0.01, 0, 0)), V(1, 0, 0), 0.013, 0.004)]), 'rubber', { name: 'passa-mangueiras do corta-fogo' });

  // ---------------- radiador do aquecedor (cabine) ----------------
  const hc = c.part('arr.aquecedor', root, [-0.16, 0.06, 0], 'arrefecimento');
  const HC = V(L.firewallX - 0.11, 0.6, -0.065);
  P.heaterCore.copy(HC);
  const hz0 = HC.z - 0.09, hz1 = HC.z + 0.09, hy0 = HC.y - 0.065;
  const htubes: THREE.BufferGeometry[] = [];
  const hrows: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const y = hy0 + 0.013 * (i + 0.5);
    htubes.push(boxAt(0.03, 0.002, 0.18, V(HC.x, y, HC.z)));
    if (i < 9) hrows.push([y + 0.001, y + 0.012]);
  }
  c.mesh(hc, merge(htubes), 'aluminium', { name: 'tubos' });
  c.mesh(hc, finRows(hz0, hz1, hrows, HC.x - 0.014, HC.x + 0.014, 0.004), 'aluminium', { name: 'aletas' });
  c.mesh(hc, rboxAt(0.036, 0.14, 0.026, 0.006, V(HC.x, HC.y, hz1 + 0.013)), 'blackPlastic', { name: 'tanque' });
  c.mesh(hc, merge([
    new THREE.TubeGeometry(curveOf([V(HC.x + 0.012, 0.64, hz1 + 0.012), V(0.79, 0.64, -0.005), P.fwIn.clone().add(V(0.006, 0, 0))]), 24, 0.0075, 8),
    new THREE.TubeGeometry(curveOf([V(HC.x + 0.012, 0.575, hz1 + 0.012), V(0.79, 0.58, -0.06), P.fwOut.clone().add(V(0.006, 0, 0))]), 24, 0.0075, 8),
  ]), 'aluminium', { name: 'tubos de ligação' });

  // ---------------- reservatório de expansão (MIN/MAX) ----------------
  const res = c.part('arr.reservatorio', root, [0, 0.22, 0.14], 'arrefecimento');
  const ET = V(L.expansionTank.x, L.expansionTank.y, L.expansionTank.z);
  c.mesh(res, rboxAt(0.16, 0.14, 0.1, 0.018, ET), 'lensClear', { name: 'corpo translúcido' });
  const liq = new THREE.Group();
  liq.position.set(ET.x, ET.y - 0.062, ET.z);
  res.add(liq);
  const lg = new THREE.BoxGeometry(0.146, 0.122, 0.086);
  lg.translate(0, 0.061, 0);
  c.mesh(liq, lg, 'coolant', { name: 'líquido de arrefecimento' });
  liq.scale.y = 0.6;
  VIS.expLiquid = liq;
  const capP = V(ET.x - 0.03, ET.y + 0.07, ET.z);
  c.mesh(res, merge([
    latheAt([[0.022, 0], [0.022, 0.014], [0.026, 0.016], [0.026, 0.03], [0.02, 0.034], [0.001, 0.035]], capP, UP, 24),
  ]), 'blackPlastic', { name: 'tampa com válvula' });
  const face = ET.z - 0.051;
  c.mesh(res, merge([
    boxAt(0.035, 0.003, 0.002, V(ET.x + 0.03, ET.y - 0.03, face)), boxAt(0.035, 0.003, 0.002, V(ET.x + 0.03, ET.y + 0.02, face)),
    boxAt(0.003, 0.05, 0.002, V(ET.x + 0.012, ET.y - 0.005, face)),
    boxAt(0.02, 0.012, 0.03, V(ET.x - 0.07, ET.y - 0.06, ET.z)),
  ]), 'blackPlastic', { name: 'marcas MIN/MAX e suporte' });
  const eTop = V(ET.x + 0.04, ET.y + 0.07, ET.z), eBot = V(ET.x, ET.y - 0.07, ET.z);
  c.mesh(res, merge([neckGeo(eTop, UP, 0.0045, 0.018, 12), neckGeo(eBot, V(0, -1, 0), 0.0065, 0.02, 12)]), 'greyPlastic', { name: 'bicos' });
  P.expTop.copy(eTop).add(V(0, 0.016, 0));
  P.expBottom.copy(eBot).add(V(0, -0.018, 0));

  // ---------------- mangueiras do reservatório (respiro e reposição) ----------------
  const me = c.part('arr.mangueira_expansao', root, [0.04, 0.15, 0.1], 'arrefecimento');
  const join = CURVES.lower ? CURVES.lower.getPointAt(0.78) : P.pumpIn.clone();
  CURVES.expVent = dedupe([P.radVent, V(1.72, 0.69, 0.33), V(1.55, 0.7, 0.45), V(1.25, 0.72, 0.47), V(1.1, 0.8, 0.5), P.expTop]);
  CURVES.expReturn = dedupe([P.expBottom, V(1.04, 0.62, 0.48), V(1.25, 0.45, 0.42), V(1.4, 0.38, 0.36), join]);
  const ev = hoseParts(CURVES.expVent, 0.004, 80, 8);
  const er = hoseParts(CURVES.expReturn, 0.006, 64, 8);
  c.mesh(me, merge([ev.geo, er.geo]), 'hose', { name: 'mangueiras do reservatório' });
  c.mesh(me, merge([ev.clamps, er.clamps].filter((g): g is THREE.BufferGeometry => !!g)), 'steel', { name: 'abraçadeiras' });

  // ---------------- passagens de água (camisas) — visíveis com o motor fantasma ----------------
  const pas = c.part('arr.passagens', root, [0, 0.05, 0], 'arrefecimento');
  const outer = chainOutline(CZ, 0.0505, PITCH, 12);
  const inner = chainOutline(CZ, BORE_R + 0.0055, PITCH, 12);
  const jshape = new THREE.Shape(outer.map(([a, b]) => new THREE.Vector2(b, -a)));
  jshape.holes.push(new THREE.Path(inner.map(([a, b]) => new THREE.Vector2(b, -a))));
  const jacket = new THREE.ExtrudeGeometry(jshape, { depth: 0.11, bevelEnabled: false, curveSegments: 4 });
  jacket.rotateX(-Math.PI / 2);
  jacket.translate(CR.x, DECK - 0.118, 0);
  c.mesh(pas, jacket, 'coolant', { name: "camisas d'água do bloco" });
  const holes: THREE.BufferGeometry[] = [];
  for (const z of CZ) for (const s of [-1, 1]) holes.push(cylAt(V(CR.x + s * 0.047, DECK + 0.003, z), UP, 0.0045, 0.024, 10));
  CURVES.headGal = dedupe([V(CR.x - IN * 0.036, DECK + 0.028, ZMAX + 0.045), V(CR.x - IN * 0.036, DECK + 0.03, ZMIN), V(CR.x - IN * 0.012, DECK + 0.04, BLOCK_Z0 + 0.012), V(T.x, T.y - 0.004, T.z + 0.03)]);
  const galI = [V(CR.x + IN * 0.036, DECK + 0.028, ZMAX + 0.04), V(CR.x + IN * 0.036, DECK + 0.03, ZMIN), V(CR.x + IN * 0.012, DECK + 0.04, BLOCK_Z0 + 0.012), V(T.x, T.y - 0.004, T.z + 0.03)];
  c.mesh(pas, merge([
    ...holes,
    new THREE.TubeGeometry(curveOf(CURVES.headGal), 48, 0.0075, 10),
    new THREE.TubeGeometry(curveOf(galI), 48, 0.0065, 10),
    rod(P.pumpC, P.blockIn, 0.009, 14),
  ]), 'coolant', { name: 'galerias do cabeçote e entrada da bomba' });

  // ---------------- fluxos do arrefecimento ----------------
  VIS.coolMat = flowMat(FLOW_COLORS.agua);
  addFlow('arrefecimento', F.coolMain, [P.pumpC, P.blockIn], { ...FS.agua, name: 'bomba→bloco' });
  for (const y of [DECK - 0.09, DECK - 0.035]) {
    addFlow('arrefecimento', F.coolMain, chainOutline(CZ, 0.047, PITCH, 8).map(([a, b]) => V(CR.x + b, y, a)), { ...FS.agua, closed: true, name: 'camisas' });
  }
  for (const z of CZ) addFlow('arrefecimento', F.coolMain, [V(CR.x - IN * 0.047, DECK - 0.03, z), V(CR.x - IN * 0.045, DECK + 0.005, z), V(CR.x - IN * 0.036, DECK + 0.03, z - 0.012)], { ...FS.agua, spacing: 0.02, name: 'bloco→cabeçote' });
  addFlow('arrefecimento', F.coolMain, CURVES.headGal, { ...FS.agua, name: 'galeria do cabeçote' });
  addFlow('arrefecimento', F.coolBypass, [T, ...CURVES.bypass, ...CURVES.retPipe], { ...FS.agua, name: 'by-pass' });
  const coreU = [V(HC.x + 0.012, 0.64, hz1 + 0.012), V(HC.x, 0.645, HC.z), V(HC.x - 0.005, 0.6, hz0 + 0.01), V(HC.x, 0.56, HC.z), V(HC.x + 0.012, 0.575, hz1 + 0.012)];
  addFlow('arrefecimento', F.coolHeater, [T, ...CURVES.heaterSupply, P.fwIn.clone().add(V(-0.03, 0, 0.005)), ...coreU, P.fwOut.clone().add(V(-0.03, 0, 0)), ...CURVES.heaterReturn, ...CURVES.retPipe.slice(1)], { ...FS.agua, name: 'aquecedor' });
  addFlow('arrefecimento', F.coolRad, [T, ...CURVES.upperPts, P.radInTank, P.radInTank.clone().setY(yB + 0.02)], { ...FS.agua, name: 'mangueira superior' });
  for (let k = 0; k < 5; k++) {
    const y = yB + 0.03 + ((coreH - 0.06) * k) / 4;
    addFlow('arrefecimento', F.coolRad, [V(RC.x, y, zL - 0.015), V(RC.x, y, zR + 0.015)], { ...FS.agua, name: 'colmeia' });
  }
  addFlow('arrefecimento', F.coolRad, [P.radOutTank.clone().setY(yT - 0.02), P.radOutTank, ...CURVES.lowerPts], { ...FS.agua, name: 'mangueira inferior' });
  addFlow('arrefecimento', F.coolExp, CURVES.expVent, { ...FS.agua, size: 0.0035, spacing: 0.05, name: 'respiro' });
  addFlow('arrefecimento', F.coolExp, CURVES.expReturn, { ...FS.agua, size: 0.004, spacing: 0.05, name: 'reposição' });
}

// =====================================================================================
// LUBRIFICAÇÃO
// =====================================================================================
function buildLube(c: BuildCtx, root: THREE.Group) {
  const g = c.part('lub.galerias', root, [0, -0.07, 0], 'lubrificacao');
  const GX = CR.x + IN * 0.055, GY = CR.y + 0.03;
  const pumpB = near('motor.bomba_oleo', EXP.oilPump, 0.2, 0.5);
  const pumpOut = pumpB ? pumpB.clampPoint(V(CR.x + IN * 0.1, CR.y, BLOCK_Z1), V()) : V(CR.x + IN * 0.03, CR.y - 0.03, BLOCK_Z1 + 0.005);
  const filB = near('motor.filtro_oleo', EXP.oilFilter, 0.25, 0.5);
  const filPt = filB ? filB.clampPoint(V(CR.x, CR.y, (filB.min.z + filB.max.z) / 2), V()) : V(CR.x + IN * 0.08, CR.y - 0.01, 0.2);
  const sumpB = near('motor.carter', EXP.sump, 0.25, 1.0);
  const sumpBottom = sumpB ? V((sumpB.min.x + sumpB.max.x) / 2, sumpB.min.y + 0.02, (sumpB.min.z + sumpB.max.z) / 2) : V(CR.x, CR.y - 0.13, ZMID);
  const fz = THREE.MathUtils.clamp(filPt.z, BLOCK_Z0 + 0.03, BLOCK_Z1 - 0.03);

  const geos: THREE.BufferGeometry[] = [];
  geos.push(rod(V(GX, GY, BLOCK_Z0 + 0.012), V(GX, GY, BLOCK_Z1 - 0.008), 0.0045, 12));
  for (const zb of BEAR_Z) {
    geos.push(rod(V(GX, GY, zb), V(CR.x + IN * 0.02, CR.y + 0.013, zb), 0.0032, 10));
    geos.push(at(new THREE.TorusGeometry(0.0262, 0.0018, 6, 30), V(CR.x, CR.y, zb)));
  }
  const pf = [pumpOut, V(CR.x + IN * 0.075, CR.y - 0.03, BLOCK_Z1 - 0.03), filPt];
  const fg = [filPt, V(GX, GY - 0.012, fz), V(GX, GY, fz)];
  const riser = [V(GX, GY, BLOCK_Z0 + 0.02), V(CR.x + IN * 0.05, DECK - 0.03, BLOCK_Z0 + 0.02), V(CR.x + IN * 0.03, DECK + 0.03, BLOCK_Z0 + 0.025), V(CR.x + IN * 0.01, CAMY + 0.008, BLOCK_Z0 + 0.03)];
  const camG = [V(CR.x + IN * 0.01, CAMY + 0.008, BLOCK_Z0 + 0.03), V(CR.x + IN * 0.01, CAMY + 0.008, BLOCK_Z1 - 0.02)];
  const drain = [V(CR.x - IN * 0.05, CAMY - 0.015, BLOCK_Z1 - 0.025), V(CR.x - IN * 0.055, DECK - 0.04, BLOCK_Z1 - 0.03), V(CR.x - IN * 0.055, CR.y - 0.02, BLOCK_Z1 - 0.035), V(CR.x - IN * 0.04, CR.y - 0.1, BLOCK_Z1 - 0.045)];
  geos.push(new THREE.TubeGeometry(curveOf(pf), 24, 0.004, 8));
  geos.push(new THREE.TubeGeometry(curveOf(fg), 16, 0.004, 8));
  geos.push(new THREE.TubeGeometry(curveOf(riser), 32, 0.0038, 8));
  geos.push(rod(camG[0], camG[1], 0.0038, 10));
  for (const z of [BLOCK_Z0 + 0.06, ZMID, BLOCK_Z1 - 0.06]) geos.push(rod(V(camG[0].x, camG[0].y, z), V(CR.x, CAMY - 0.002, z), 0.0025, 8));
  geos.push(new THREE.TubeGeometry(curveOf(drain), 32, 0.005, 8));
  c.mesh(g, merge(geos), 'oil', { name: 'galerias de óleo' });

  // vareta de nível (MIN–MAX ≈ 1 L, MAN PDF 204–205); posição APROXIMADA
  const vr = c.part('lub.vareta', root, [0.1, 0.2, 0], 'lubrificacao');
  const vz = BLOCK_Z0 + 0.025;
  const vpts = [V(CR.x + IN * 0.07, CR.y - 0.07, vz), V(CR.x + IN * 0.1, CR.y + 0.05, vz), V(CR.x + IN * 0.15, DECK + 0.02, vz - 0.01), V(CR.x + IN * 0.16, DECK + 0.115, vz - 0.015)];
  const vc = curveOf(vpts);
  c.mesh(vr, new THREE.TubeGeometry(vc, 40, 0.005, 8), 'steelDark', { name: 'tubo-guia' });
  const top = vc.getPointAt(1), tt = vc.getTangentAt(1);
  c.mesh(vr, merge([torusAt(top.clone().addScaledVector(tt, 0.022), V(0, 0, 1), 0.014, 0.0035, 18), cylAt(top.clone().addScaledVector(tt, 0.004), tt, 0.008, 0.012, 12)]), 'wireYellow', { name: 'alça da vareta' });

  // fluxos
  addFlow('lubrificacao', F.oil, [sumpBottom, V(CR.x + 0.01, CR.y - 0.09, BLOCK_Z1 - 0.06), pumpOut], { ...FS.oleo, name: 'pescador→bomba' });
  addFlow('lubrificacao', F.oil, [...pf, ...fg.slice(1)], { ...FS.oleo, name: 'bomba→filtro→galeria' });
  addFlow('lubrificacao', F.oil, [V(GX, GY, fz), V(GX, GY, BLOCK_Z1 - 0.01)], { ...FS.oleo, name: 'galeria (distribuição)' });
  addFlow('lubrificacao', F.oil, [V(GX, GY, fz), V(GX, GY, BLOCK_Z0 + 0.015)], { ...FS.oleo, name: 'galeria (volante)' });
  for (const zb of BEAR_Z) {
    addFlow('lubrificacao', F.oil, [V(GX, GY, zb), V(CR.x + IN * 0.02, CR.y + 0.013, zb)], { ...FS.oleo, spacing: 0.012, name: 'mancal' });
    const ring: V3[] = [];
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; ring.push(V(CR.x + 0.0262 * Math.cos(a), CR.y + 0.0262 * Math.sin(a), zb)); }
    addFlow('lubrificacao', F.oil, ring, { ...FS.oleo, size: 0.0028, spacing: 0.014, closed: true, name: 'filme de óleo' });
  }
  addFlow('lubrificacao', F.oil, [...riser, camG[1]], { ...FS.oleo, name: 'subida ao cabeçote' });
  addFlow('lubrificacao', F.oilDrain, drain, { ...FS.oleo, name: 'retorno ao cárter' });
}

// =====================================================================================
// ALIMENTAÇÃO DE COMBUSTÍVEL
// =====================================================================================
function buildFuel(c: BuildCtx, root: THREE.Group) {
  const TK = V(L.fuelTank.x, L.fuelTank.y, L.fuelTank.z);
  // ---------------- tanque (48 L, MAN PDF 253) ----------------
  const tk = c.part('comb.tanque', root, [0, -0.22, 0], 'alimentacao');
  const prof = polyShape([[-0.21, -0.085], [0.16, -0.1], [0.21, -0.06], [0.21, 0.088], [0.185, 0.1], [-0.19, 0.1], [-0.21, 0.08]]);
  const body = plate(prof, 0.6, 0.012);
  body.translate(TK.x, TK.y, TK.z);
  c.mesh(tk, body, 'blackPlastic', { name: 'reservatório' });
  const straps: THREE.BufferGeometry[] = [];
  for (const dz of [-0.2, 0.2]) {
    const z = TK.z + dz;
    straps.push(strapGeo([V(TK.x + 0.235, TK.y + 0.1, z), V(TK.x + 0.232, TK.y - 0.06, z), V(TK.x + 0.17, TK.y - 0.117, z), V(TK.x - 0.2, TK.y - 0.102, z), V(TK.x - 0.228, TK.y + 0.1, z)], 0.028, 0.003, 30));
  }
  c.mesh(tk, merge(straps), 'steelDark', { name: 'cintas de fixação' });
  const neckPts = [V(TK.x - 0.05, TK.y + 0.1, TK.z + 0.24), V(TK.x - 0.15, TK.y + 0.2, TK.z + 0.41), V(TK.x - 0.32, TK.y + 0.38, TK.z + 0.57), V(TK.x - 0.4, TK.y + 0.46, 0.68)];
  const nc = curveOf(neckPts);
  c.mesh(tk, merge([new THREE.TubeGeometry(nc, 48, 0.022, 14), new THREE.TubeGeometry(curveOf(neckPts.map(p => p.clone().add(V(0.03, -0.01, -0.02)))), 48, 0.006, 8)]), 'steelDark', { name: 'gargalo de abastecimento e respiro' });
  const nEnd = nc.getPointAt(1), nT = nc.getTangentAt(1);
  c.mesh(tk, latheAt([[0.03, 0], [0.032, 0.006], [0.032, 0.016], [0.026, 0.02], [0.001, 0.021]], nEnd, nT, 24), 'blackPlastic', { name: 'tampa do tanque' });
  const TV = V(TK.x - 0.05, TK.y + 0.1, TK.z + 0.15);
  c.mesh(tk, neckGeo(TV, UP, 0.004, 0.02, 10), 'greyPlastic', { name: 'saída de vapores' });

  // ---------------- bomba elétrica imersa ----------------
  const pb = c.part('comb.bomba', root, [0, 0.28, 0], 'alimentacao');
  const PF = V(TK.x + 0.05, TK.y + 0.102, TK.z - 0.1);
  c.mesh(pb, merge([
    latheAt([[0.001, 0], [0.06, 0], [0.062, 0.004], [0.062, 0.01], [0.04, 0.014], [0.001, 0.015]], PF, UP, 32),
    torusAt(PF.clone().add(V(0, 0.003, 0)), UP, 0.064, 0.004, 32),
  ]), 'blackPlastic', { name: 'flange e anel de trava' });
  const feedN = PF.clone().add(V(0.025, 0.014, 0)), retN = PF.clone().add(V(-0.005, 0.014, 0.025));
  c.mesh(pb, merge([neckGeo(feedN, UP, 0.0045, 0.028, 10), neckGeo(retN, UP, 0.0045, 0.028, 10)]), 'steel', { name: 'bicos de alimentação e retorno' });
  P.pumpConn.copy(PF).add(V(-0.022, 0.03, -0.028));
  c.mesh(pb, connectorGeo(P.pumpConn.clone().add(V(0, -0.008, 0)), UP, 0.02, 0.016, 0.014), 'greyPlastic', { name: 'conector elétrico' });
  const pbody = PF.clone().add(V(0, -0.09, 0));
  c.mesh(pb, merge([
    cylAt(pbody, UP, 0.02, 0.1, 20),
    rod(PF.clone().add(V(0.035, 0, 0)), PF.clone().add(V(0.035, -0.13, 0)), 0.003, 6),
    rod(PF.clone().add(V(-0.035, 0, 0)), PF.clone().add(V(-0.035, -0.13, 0)), 0.003, 6),
  ]), 'steel', { name: 'bomba e suporte' });
  c.mesh(pb, boxAt(0.08, 0.012, 0.06, V(PF.x, TK.y - 0.083, PF.z)), 'greyPlastic', { name: 'pré-filtro (tela)' });
  const pumpFeed = feedN.clone().add(V(0, 0.026, 0)), pumpRet = retN.clone().add(V(0, 0.026, 0));

  // ---------------- filtro de combustível ----------------
  const fl = c.part('comb.filtro', root, [0, -0.12, -0.1], 'alimentacao');
  const FF = V(-0.3, 0.19, -0.24);
  const xd = V(1, 0, 0);
  c.mesh(fl, latheAt([[0.006, -0.088], [0.006, -0.07], [0.012, -0.066], [0.028, -0.062], [0.032, -0.052], [0.032, 0.05], [0.028, 0.06], [0.012, 0.064], [0.006, 0.068], [0.006, 0.088]], FF, xd, 28), 'steel', { name: 'carcaça' });
  c.mesh(fl, merge([torusAt(FF, xd, 0.0335, 0.003, 28), rod(FF.clone().add(V(0, 0.033, 0)), V(FF.x, L.floorY - 0.005, FF.z), 0.004, 8)]), 'steelDark', { name: 'abraçadeira de fixação' });
  const filterIn = FF.clone().add(V(-0.088, 0, 0)), filterOut = FF.clone().add(V(0.088, 0, 0));

  // ---------------- linhas (alimentação, retorno, vapores) ----------------
  const ln = c.part('comb.linhas', root, [0, -0.08, -0.1], 'alimentacao');
  const railB = near('motor.flauta', EXP.rail, 0.3, 0.6);
  const railIn = railB ? railB.clampPoint(V(1.0, 0.6, -0.25), V()) : V(CR.x + IN * 0.13, DECK + 0.05, ZMIN - 0.05);
  const regPt = surf('motor.regulador_pressao', EXP.regulator, V(CR.x + IN * 0.3, DECK, ZMAX + 0.1), undefined, 0.3, 0.3);
  const feed1 = [pumpFeed, pumpFeed.clone().add(V(0, 0.03, 0)), V(TK.x + 0.26, TK.y + 0.09, -0.12), V(TK.x + 0.3, 0.21, -0.22), V(filterIn.x - 0.08, 0.19, -0.24), filterIn];
  const feed2 = [filterOut, V(0.2, 0.19, -0.24), V(0.7, 0.195, -0.24), V(0.86, 0.26, -0.24), V(0.92, 0.45, -0.22), V(1.0, 0.6, -0.19), V(railIn.x - 0.1, railIn.y + 0.02, railIn.z - 0.06), railIn];
  const retFront = regPt.z > ZMID ? [V(regPt.x + IN * 0.06, regPt.y - 0.03, regPt.z + 0.02), V(CR.x + IN * 0.21, CR.y + 0.17, ZMAX), V(CR.x + IN * 0.22, CR.y + 0.16, ZMIN)] : [V(regPt.x + IN * 0.05, regPt.y - 0.03, regPt.z - 0.03)];
  const retPts = [regPt, ...retFront, V(1.0, 0.58, -0.21), V(0.92, 0.43, -0.26), V(0.86, 0.245, -0.262), V(0.7, 0.18, -0.262), V(0.2, 0.18, -0.262), V(TK.x + 0.32, 0.2, -0.262), V(TK.x + 0.25, TK.y + 0.08, -0.14), pumpRet.clone().add(V(0, 0.03, 0)), pumpRet];
  const CN = V(0.98, 0.49, -0.5);
  const cnTank = V(CN.x - 0.02, CN.y + 0.11, CN.z + 0.02), cnPurge = V(CN.x + 0.022, CN.y + 0.11, CN.z + 0.01);
  const vapor = [TV.clone().add(V(0, 0.018, 0)), TV.clone().add(V(0, 0.05, 0)), V(TK.x + 0.25, TK.y + 0.07, -0.1), V(TK.x + 0.32, 0.215, -0.285), V(0.2, 0.205, -0.285), V(0.7, 0.205, -0.285), V(0.88, 0.27, -0.34), V(0.93, 0.5, -0.44), V(0.95, 0.62, -0.47), cnTank];
  c.mesh(ln, merge([wireGeo(feed1, 0.004, 8), wireGeo(feed2, 0.004, 8), wireGeo(retPts, 0.004, 8)]), 'steel', { name: 'tubos de alimentação e retorno' });
  c.mesh(ln, wireGeo(vapor, 0.0035, 6), 'hose', { name: 'tubo de vapores' });
  const sleeves: THREE.BufferGeometry[] = [];
  for (const pts of [feed1, feed2, retPts]) {
    const cv = curveOf(pts);
    for (const u of [0.01, 0.99]) sleeves.push(cylAt(cv.getPointAt(u), cv.getTangentAt(u), 0.0062, 0.03, 10));
  }
  const clips: THREE.BufferGeometry[] = [];
  for (const x of [-0.05, 0.25, 0.55]) clips.push(boxAt(0.02, 0.012, 0.075, V(x, 0.2, -0.262)));
  c.mesh(ln, merge(sleeves), 'hose', { name: 'luvas flexíveis' });
  c.mesh(ln, merge(clips), 'blackPlastic', { name: 'grampos' });

  // ---------------- canister (carvão ativado) ----------------
  const cn = c.part('comb.canister', root, [0, 0.12, -0.15], 'alimentacao');
  c.mesh(cn, latheAt([[0.001, -0.09], [0.046, -0.09], [0.05, -0.084], [0.05, 0.084], [0.046, 0.09], [0.001, 0.092]], CN, UP, 32), 'blackPlastic', { name: 'corpo' });
  c.mesh(cn, merge([neckGeo(cnTank.clone().add(V(0, -0.02, 0)), UP, 0.004, 0.02, 10), neckGeo(cnPurge.clone().add(V(0, -0.02, 0)), UP, 0.004, 0.02, 10), neckGeo(CN.clone().add(V(0, -0.092, 0)), V(0, -1, 0), 0.005, 0.015, 10)]), 'greyPlastic', { name: 'bicos (tanque, purga, atmosfera)' });
  c.mesh(cn, merge([torusAt(CN.clone().add(V(0, 0.03, 0)), UP, 0.052, 0.003, 32), boxAt(0.05, 0.03, 0.004, V(CN.x, CN.y + 0.03, CN.z - 0.055))]), 'blackMetal', { name: 'suporte' });

  // ---------------- eletroválvula de purga do canister (CANP) ----------------
  const cp = c.part('comb.valvula_purga', root, [0.05, 0.12, -0.08], 'alimentacao');
  const PV = V(1.18, 0.7, -0.26);
  const pvd = V(1, 0, 0.4).normalize();
  c.mesh(cp, cylAt(PV, pvd, 0.016, 0.045, 20), 'blackPlastic', { name: 'corpo da válvula' });
  c.mesh(cp, merge([neckGeo(PV.clone().addScaledVector(pvd, -0.022), pvd.clone().negate(), 0.0045, 0.02, 10), neckGeo(PV.clone().addScaledVector(pvd, 0.022), pvd, 0.0045, 0.02, 10)]), 'greyPlastic', { name: 'bicos' });
  P.canpConn.copy(PV).add(V(0, 0.028, 0));
  c.mesh(cp, connectorGeo(P.canpConn.clone().add(V(0, -0.006, 0)), UP, 0.018, 0.014, 0.012), 'greyPlastic', { name: 'conector' });
  const manPt = surf('motor.coletor_admissao', EXP.intakeMan, V(1.3, 0.7, -0.1), EXP.intakeMan.clone().add(V(-0.02, 0, -0.15)), 0.3, 0.8);
  const purge1 = [cnPurge, cnPurge.clone().add(V(0, 0.04, 0)), V(1.05, 0.7, -0.38), PV.clone().addScaledVector(pvd, -0.04)];
  const purge2 = [PV.clone().addScaledVector(pvd, 0.04), V(1.3, 0.7, -0.17), manPt];
  c.mesh(cp, merge([wireGeo(purge1, 0.0035, 6), wireGeo(purge2, 0.0035, 6)]), 'hose', { name: 'mangueiras de purga' });

  // ---------------- fluxos ----------------
  addFlow('combustivel', F.fuelFeed, [V(PF.x, TK.y - 0.08, PF.z), pbody, PF, pumpFeed], { ...FS.comb, spacing: 0.025, name: 'bomba imersa' });
  addFlow('combustivel', F.fuelFeed, [...feed1, ...feed2], { ...FS.comb, name: 'alimentação 3 bar' });
  const railEnd = railB ? railB.clampPoint(regPt, V()) : V(railIn.x, railIn.y, ZMAX + 0.05);
  addFlow('combustivel', F.fuelFeed, [railIn, V(railIn.x, railIn.y, (railIn.z + railEnd.z) / 2), railEnd, regPt], { ...FS.comb, spacing: 0.03, name: 'flauta' });
  CZ.forEach((z, i) => {
    const b = near('motor.injetor_' + (i + 1), EXP.inj[i], 0.4, 0.3);
    const top = b ? V((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2) : EXP.inj[i].clone().add(V(0, 0.02, 0));
    const tip = b ? V((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2) : V(CR.x + IN * 0.07, DECK + 0.015, z);
    addFlow('combustivel', F.fuelInj, [top, tip, tip.clone().add(V(-IN * 0.03, -0.012, 0))], { ...FS.comb, spacing: 0.012, size: 0.0035, name: 'injetor ' + (i + 1) });
  });
  addFlow('combustivel', F.fuelReturn, [...retPts, PF.clone().add(V(-0.005, -0.06, 0.025))], { ...FS.comb, spacing: 0.07, name: 'retorno' });
  addFlow('combustivel', F.fuelVapor, vapor, { ...FS.vapor, name: 'vapores' });
  addFlow('combustivel', F.fuelPurge, [...purge1, PV, ...purge2], { ...FS.vapor, spacing: 0.04, name: 'purga' });
}

// =====================================================================================
// ESCAPE
// =====================================================================================
function buildExhaust(c: BuildCtx, root: THREE.Group) {
  const exhB = near('motor.coletor_escape', EXP.exhMan, 0.3, 0.8);
  const exC = exhB ? exhB.getCenter(V()) : EXP.exhMan.clone();
  const S = exhB ? V(exC.x, Math.max(0.35, exhB.min.y + 0.005), exC.z) : V(CR.x - IN * 0.16, CR.y + 0.06, 0.12);
  const CAT = V(L.catalyst.x, L.catalyst.y, L.catalyst.z);
  const CAT_IN = CAT.clone().add(V(0.215, 0, 0)), CAT_OUT = CAT.clone().add(V(-0.215, 0, 0));
  const pipeR = 0.0215;
  const flange = (p: V3, d: V3) => merge([cylAt(p, d, 0.042, 0.008, 24), ...[0, 1, 2].map(k => {
    const a = (k * 2 * Math.PI) / 3; const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    return cylAt(p.clone().add(V(0.032 * Math.cos(a), 0, 0.032 * Math.sin(a)).applyQuaternion(q)), d, 0.005, 0.022, 6);
  })]);

  // ---------------- tubo dianteiro ----------------
  const td = c.part('esc.tubo_dianteiro', root, [0.05, -0.15, 0], 'escape');
  const tdPts = dedupe([S, V(S.x - 0.01, S.y - 0.06, S.z - 0.005), V(S.x - 0.07, 0.29, S.z - 0.03), V(0.86, 0.205, 0.04), V(0.7, 0.195, 0.012), CAT_IN]);
  const tdc = curveOf(tdPts);
  c.mesh(td, new THREE.TubeGeometry(tdc, 96, pipeR, 16), 'steelDark', { name: 'tubo' });
  c.mesh(td, merge([flange(S, tdc.getTangentAt(0)), flange(CAT_IN.clone().add(V(0.004, 0, 0)), V(1, 0, 0))]), 'steel', { name: 'flanges' });
  const fu = 0.68, fp = tdc.getPointAt(fu), ft = tdc.getTangentAt(fu);
  const flex: [number, number][] = [[pipeR + 0.002, -0.05]];
  for (let k = 0; k <= 10; k++) flex.push([pipeR + (k % 2 ? 0.0065 : 0.0035), -0.04 + k * 0.008]);
  flex.push([pipeR + 0.002, 0.05]);
  c.mesh(td, latheAt(flex, fp, ft, 28), 'steel', { name: 'junta flexível (malha)' });

  // ---------------- sonda lambda aquecida ----------------
  const sl = c.part('esc.sonda_lambda', root, [0, 0.12, 0.05], 'escape');
  const lu = 0.16, lp = tdc.getPointAt(lu), lt = tdc.getTangentAt(lu);
  const ld = UP.clone().addScaledVector(lt, -lt.dot(UP)).add(V(-0.25, 0, 0)).normalize();
  const lb = lp.clone().addScaledVector(ld, pipeR);
  c.mesh(sl, merge([cylAt(lb.clone().addScaledVector(ld, 0.004), ld, 0.012, 0.01, 6), cylAt(lb.clone().addScaledVector(ld, 0.016), ld, 0.0125, 0.014, 6)]), 'steel', { name: 'bucha e sextavado' });
  c.mesh(sl, latheAt([[0.0095, 0], [0.009, 0.026], [0.007, 0.032], [0.007, 0.038]], lb.clone().addScaledVector(ld, 0.023), ld, 18), 'steel', { name: 'corpo' });
  c.mesh(sl, cylAt(lb.clone().addScaledVector(ld, 0.066), ld, 0.006, 0.014, 12), 'rubber', { name: 'passa-fio' });
  const ltop = lb.clone().addScaledVector(ld, 0.072);
  P.lambdaConn.set(ltop.x - 0.07, Math.min(0.68, ltop.y + 0.24), ltop.z - 0.06);
  c.mesh(sl, wireGeo([ltop, ltop.clone().add(V(-0.03, 0.1, -0.02)), P.lambdaConn.clone().add(V(0.02, -0.04, 0)), P.lambdaConn], 0.0028, 6), 'wireBlack', { name: 'cabo de 4 fios' });
  c.mesh(sl, connectorGeo(P.lambdaConn, UP, 0.02, 0.026, 0.015), 'greyPlastic', { name: 'conector' });

  // ---------------- catalisador de 3 vias ----------------
  const ct = c.part('esc.catalisador', root, [0, -0.15, 0], 'escape');
  const catG = lathe([[0.0225, -0.215], [0.0225, -0.19], [0.05, -0.152], [0.055, -0.142], [0.055, -0.138], [0.0565, -0.134], [0.0565, -0.128], [0.055, -0.124], [0.055, 0.124], [0.0565, 0.128], [0.0565, 0.134], [0.055, 0.138], [0.055, 0.142], [0.05, 0.152], [0.0225, 0.19], [0.0225, 0.215]], 40);
  catG.rotateZ(-Math.PI / 2);
  catG.scale(1, 1, 1.55);
  catG.translate(CAT.x, CAT.y, CAT.z);
  c.mesh(ct, catG, 'steel', { name: 'carcaça (monólito cerâmico interno)' });
  const shield = lathe([[0.066, -0.13], [0.068, -0.12], [0.068, 0.12], [0.066, 0.13]], 32, Math.PI, Math.PI);
  shield.rotateZ(-Math.PI / 2);
  shield.scale(1, 1, 1.55);
  shield.translate(CAT.x, CAT.y, CAT.z);
  c.mesh(ct, shield, 'zinc', { name: 'protetor térmico' });
  c.mesh(ct, merge([flange(CAT_IN, V(1, 0, 0)), flange(CAT_OUT, V(-1, 0, 0))]), 'steel', { name: 'flanges' });

  // ---------------- silencioso intermediário ----------------
  const si = c.part('esc.silencioso_intermediario', root, [0, -0.15, 0], 'escape');
  const SI = V(-0.26, 0.195, 0.08);
  c.mesh(si, latheAt([[0.0225, -0.17], [0.0225, -0.155], [0.05, -0.15], [0.056, -0.146], [0.058, -0.14], [0.058, 0.14], [0.056, 0.146], [0.05, 0.15], [0.0225, 0.155], [0.0225, 0.17]], SI, V(1, 0, 0), 36), 'steelDark', { name: 'câmara' });
  c.mesh(si, merge([-1, 1].map(s => torusAt(SI.clone().add(V(s * 0.143, 0, 0)), V(1, 0, 0), 0.058, 0.0025, 36))), 'steel', { name: 'costuras' });
  const SI_IN = SI.clone().add(V(0.17, 0, 0)), SI_OUT = SI.clone().add(V(-0.17, 0, 0));

  // ---------------- tubo intermediário ----------------
  const ti = c.part('esc.tubo_intermediario', root, [0, -0.12, 0.05], 'escape');
  const beamB = near('susp.eixo_torcao', EXP.twistBeam, 0.5, 1.8);
  const kickY = beamB ? THREE.MathUtils.clamp(beamB.max.y + 0.035, 0.3, 0.42) : 0.33;
  const MU = V(L.muffler.x, L.muffler.y, L.muffler.z);
  const MU_IN = MU.clone().add(V(0.122, 0.01, 0.1)), MU_OUT = MU.clone().add(V(-0.122, -0.005, 0.13));
  const tiA = dedupe([CAT_OUT, V(0.05, 0.19, 0.02), V(SI_IN.x + 0.06, SI.y, SI.z - 0.008), SI_IN]);
  const tiB = dedupe([SI_OUT, V(-0.5, 0.2, 0.18), V(-0.64, 0.21, 0.43), V(-0.98, 0.215, 0.455), V(-1.1, kickY, 0.45), V(-1.26, kickY - 0.03, 0.44), MU_IN.clone().add(V(0.03, 0, 0)), MU_IN]);
  c.mesh(ti, merge([new THREE.TubeGeometry(curveOf(tiA), 48, pipeR, 14), new THREE.TubeGeometry(curveOf(tiB), 120, pipeR, 14)]), 'steelDark', { name: 'tubos' });
  const hangers = [V(0.05, 0.19, 0.02), V(-0.98, 0.215, 0.455)];
  c.mesh(ti, merge(hangers.map(p => torusAt(p.clone().add(V(0, 0.05, 0)), V(1, 0, 0), 0.014, 0.005, 16))), 'rubber', { name: 'coxins' });
  c.mesh(ti, merge(hangers.flatMap(p => [rod(p.clone().add(V(0, pipeR, 0)), p.clone().add(V(0, 0.04, 0)), 0.0035, 6), rod(p.clone().add(V(0, 0.06, 0)), p.clone().add(V(0, 0.085, 0)), 0.0035, 6)])), 'steel', { name: 'ganchos' });

  // ---------------- silencioso traseiro ----------------
  const mu = c.part('esc.silencioso', root, [-0.12, -0.15, 0], 'escape');
  const mg = lathe([[0.001, -0.21], [0.05, -0.21], [0.061, -0.206], [0.065, -0.198], [0.065, 0.198], [0.061, 0.206], [0.05, 0.21], [0.001, 0.21]], 40);
  mg.rotateX(Math.PI / 2);
  mg.scale(1.85, 1, 1);
  mg.translate(MU.x, MU.y, MU.z);
  c.mesh(mu, mg, 'steelDark', { name: 'carcaça oval' });
  const seams = [-1, 1].map(s => { const g = new THREE.TorusGeometry(0.065, 0.0028, 6, 40); g.scale(1.85, 1, 1); g.translate(MU.x, MU.y, MU.z + s * 0.2); return g; });
  c.mesh(mu, merge(seams), 'steel', { name: 'costuras' });
  const muHang = [V(MU.x + 0.05, MU.y + 0.065, MU.z - 0.15), V(MU.x - 0.05, MU.y + 0.065, MU.z + 0.15)];
  c.mesh(mu, merge(muHang.map(p => torusAt(p.clone().add(V(0, 0.025, 0)), V(0, 0, 1), 0.013, 0.005, 16))), 'rubber', { name: 'coxins' });

  // ---------------- tubo final (ponteira) ----------------
  const tf = c.part('esc.tubo_final', root, [-0.15, -0.05, 0], 'escape');
  const tailEnd = V(L.rearX - 0.025, MU_OUT.y - 0.02, MU_OUT.z);
  const tfPts = dedupe([MU_OUT, V(MU_OUT.x - 0.1, MU_OUT.y - 0.01, MU_OUT.z), tailEnd]);
  const tfc = curveOf(tfPts);
  c.mesh(tf, new THREE.TubeGeometry(tfc, 24, 0.02, 14), 'steel', { name: 'tubo' });
  c.mesh(tf, latheAt([[0.021, 0], [0.024, 0.01], [0.024, 0.045], [0.0225, 0.05], [0.0205, 0.05], [0.0205, 0.004]], tailEnd.clone().add(V(0.035, 0, 0)), V(-1, 0, 0), 24), 'chrome', { name: 'ponteira' });

  // ---------------- fluxos ----------------
  CURVES.exhaust = dedupe([...tdPts, CAT, ...tiA, SI, ...tiB, MU.clone().add(V(0, 0, 0.1)), ...tfPts, tailEnd.clone().add(V(-0.1, 0.01, 0)), tailEnd.clone().add(V(-0.3, 0.05, 0))]);
  addFlow('escape', F.exhMain, CURVES.exhaust, { ...FS.esc, name: 'gases de escape' });
  CZ.forEach((z, i) => {
    const port = V(CR.x - IN * 0.045, DECK + 0.035, z);
    addFlow('escape', F.exhRunner, [port, V(exC.x, (exC.y + port.y) / 2, (z + S.z) / 2), S], { ...FS.esc, spacing: 0.025, size: 0.0065, pulse: 0, name: 'coletor cil. ' + (i + 1) });
  });
}

// =====================================================================================
// ELÉTRICA
// =====================================================================================
function buildElectrical(c: BuildCtx, root: THREE.Group) {
  const B = V(L.battery.x, L.battery.y, L.battery.z);
  const BX = 0.207, BY = 0.175, BZ = 0.175;
  const topY = B.y + BY / 2;
  P.ppos.set(B.x + 0.068, topY + 0.012, B.z + 0.058);
  P.pneg.set(B.x - 0.068, topY + 0.012, B.z + 0.058);

  // ---------------- bateria 12 V 32 Ah ----------------
  const bt = c.part('ele.bateria', root, [0, 0.28, -0.12], 'eletrica');
  c.mesh(bt, rboxAt(BX, BY - 0.016, BZ, 0.006, V(B.x, B.y - 0.008, B.z)), 'battery', { name: 'caixa' });
  c.mesh(bt, rboxAt(BX + 0.003, 0.018, BZ + 0.003, 0.004, V(B.x, topY - 0.009, B.z)), 'greyPlastic', { name: 'tampa' });
  const caps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++) caps.push(cylAt(V(B.x - 0.075 + k * 0.03, topY + 0.002, B.z - 0.03), UP, 0.0085, 0.006, 14));
  c.mesh(bt, merge(caps), 'blackPlastic', { name: 'bujões dos elementos' });
  c.mesh(bt, merge([P.ppos, P.pneg].map(p => latheAt([[0.0105, 0], [0.0095, 0.008], [0.0085, 0.018], [0.001, 0.0185]], p.clone().add(V(0, -0.012, 0)), UP, 18))), 'zinc', { name: 'polos de chumbo' });
  c.mesh(bt, merge([boxAt(0.018, 0.002, 0.005, V(P.ppos.x, topY + 0.001, B.z - 0.065)), boxAt(0.005, 0.002, 0.018, V(P.ppos.x, topY + 0.001, B.z - 0.065))]), 'redPaint', { name: 'marca +' });
  c.mesh(bt, boxAt(0.018, 0.002, 0.005, V(P.pneg.x, topY + 0.001, B.z - 0.065)), 'blackPlastic', { name: 'marca −' });
  c.mesh(bt, merge([boxAt(BX + 0.03, 0.01, BZ + 0.03, V(B.x, B.y - BY / 2 - 0.005, B.z)), boxAt(0.02, 0.02, BZ + 0.01, V(B.x - BX / 2 - 0.005, B.y - BY / 2 + 0.008, B.z)), boxAt(0.02, 0.02, BZ + 0.01, V(B.x + BX / 2 + 0.005, B.y - BY / 2 + 0.008, B.z))]), 'blackMetal', { name: 'bandeja e fixação' });

  // ---------------- cabos da bateria ----------------
  const cb = c.part('ele.cabos_bateria', root, [0, 0.2, -0.05], 'eletrica');
  const starterPt = surf('motor.motor_partida', EXP.starter, V(1.5, 0.55, -0.25), undefined, 0.3, 0.5);
  const altPt = surf('motor.alternador', EXP.alternator, V(1.56, 0.5, 0.25), undefined, 0.3, 0.5);
  const gbPt = surf('cam.carcaca', EXP.gearbox, V(1.3, 0.72, -0.38), V(1.27, 0.56, -0.36), 0.35, 1.0);
  P.fuseTop.set(L.fuseBox.x + 0.02, L.fuseBox.y + 0.035, L.fuseBox.z + 0.02);
  const pp = P.ppos.clone().add(V(0, 0.016, 0)), pn = P.pneg.clone().add(V(0, 0.016, 0));
  const cStarter = [pp, V(pp.x + 0.03, topY + 0.05, pp.z + 0.05), V(1.56, 0.66, -0.36), V(1.5, 0.52, -0.28), starterPt.clone().add(V(0.05, 0.03, 0)), starterPt];
  const cFuse = [pp, V(pp.x + 0.012, topY + 0.06, pp.z - 0.06), V(L.fuseBox.x + 0.02, L.fuseBox.y + 0.07, L.fuseBox.z + 0.05), P.fuseTop];
  const cAlt = [altPt, altPt.clone().add(V(IN * 0.06, 0.02, -0.03)), V(1.54, 0.47, 0.18), V(1.56, 0.47, -0.1), V(1.58, 0.56, -0.33), V(pp.x + 0.04, topY + 0.03, pp.z + 0.03), pp.clone().add(V(0.012, -0.004, 0))];
  const cNeg = [pn, V(pn.x - 0.02, topY + 0.05, pn.z + 0.05), V(1.33, 0.66, -0.38), gbPt.clone().add(V(0.02, 0.04, 0)), gbPt];
  c.mesh(cb, merge([wireGeo(cStarter, 0.0065, 10), wireGeo(cFuse, 0.005, 8), wireGeo(cAlt, 0.004, 8)]), 'wireRed', { name: 'cabos positivos' });
  c.mesh(cb, wireGeo(cNeg, 0.0065, 10), 'wireBlack', { name: 'cabo negativo' });
  c.mesh(cb, merge([boxAt(0.026, 0.016, 0.022, P.ppos.clone().add(V(0, 0.004, 0))), boxAt(0.026, 0.016, 0.022, P.pneg.clone().add(V(0, 0.004, 0))), ringLug(starterPt, V(1, 0, 0)), ringLug(gbPt, UP), ringLug(altPt, V(0, 0, 1), 0.006)]), 'zinc', { name: 'terminais' });
  c.mesh(cb, latheAt([[0.018, 0], [0.018, 0.012], [0.012, 0.022], [0.001, 0.024]], P.ppos.clone().add(V(0, -0.004, 0)), UP, 18), 'redPaint', { name: 'capa do polo +' });

  // ---------------- aterramentos ----------------
  const at_ = c.part('ele.aterramentos', root, [0, 0.16, -0.12], 'eletrica');
  const gb2 = surf('cam.carcaca', EXP.gearbox, V(1.15, 0.64, -0.5), V(1.18, 0.56, -0.46), 0.35, 1.0);
  const headB = near('motor.cabecote', EXP.head, 0.25);
  const hPt = headB ? headB.clampPoint(V(1.0, 0.72, BLOCK_Z0 - 0.02), V()) : V(CR.x - IN * 0.09, DECK + 0.07, BLOCK_Z0 + 0.01);
  const body1 = V(1.17, 0.66, -0.63), body2 = V(L.firewallX + 0.008, 0.72, -0.14), body3 = V(B.x - 0.1, B.y - 0.02, -0.63);
  c.mesh(at_, merge([strapGeo([gb2, V(1.15, 0.64, -0.55), body1], 0.016, 0.003), strapGeo([hPt, V(1.05, 0.73, -0.12), body2], 0.014, 0.003)]), 'zinc', { name: 'cordoalhas de massa' });
  c.mesh(at_, wireGeo([pn, V(pn.x - 0.04, topY + 0.02, pn.z - 0.1), body3.clone().add(V(0.02, 0.03, 0.02)), body3], 0.004, 8), 'wireBlack', { name: 'cabo negativo–carroceria' });
  c.mesh(at_, merge([ringLug(body1, V(0, 0, 1)), ringLug(body2, V(1, 0, 0)), ringLug(body3, V(0, 0, 1)), ringLug(gb2, UP), ringLug(hPt, V(1, 0, 0)), cylAt(body1, V(0, 0, 1), 0.007, 0.006, 6), cylAt(body2, V(1, 0, 0), 0.007, 0.006, 6), cylAt(body3, V(0, 0, 1), 0.007, 0.006, 6)]), 'zinc', { name: 'olhais e parafusos de massa' });

  // ---------------- central de fusíveis do cofre ----------------
  const fb = c.part('ele.central_fusiveis', root, [0.05, 0.22, -0.1], 'eletrica');
  const FB = V(L.fuseBox.x, L.fuseBox.y, L.fuseBox.z);
  c.mesh(fb, rboxAt(0.11, 0.06, 0.065, 0.005, FB), 'blackPlastic', { name: 'base' });
  const lid = rbox(0.115, 0.07, 0.012, 0.004, 2);
  lid.rotateX(-0.25);
  lid.translate(FB.x, FB.y + 0.062, FB.z - 0.04);
  c.mesh(fb, lid, 'greyPlastic', { name: 'tampa aberta' });
  const fuseColors = [0x2f9a3a, 0xe08a12, 0xc0261c, 0x2d5fbf, 0x2f9a3a];
  fuseColors.forEach((col, k) => c.mesh(fb, rboxAt(0.014, 0.016, 0.03, 0.002, V(FB.x - 0.04 + k * 0.018, FB.y + 0.035, FB.z + 0.004)), 'lensClear', { color: col, name: ['30 A injeção/Fiat CODE', '40 A ignição', '50 A', '60 A', '30 A eletroventilador'][k] }));
  c.mesh(fb, boxAt(0.014, 0.004, 0.03, V(FB.x + 0.05, FB.y + 0.031, FB.z + 0.004)), 'blackPlastic', { name: 'posição sem dados' });
  P.fuseFront.set(FB.x + 0.055, FB.y, FB.z + 0.01);

  // ---------------- relé duplo (posição DESCONHECIDA) ----------------
  const rd = c.part('ele.rele_duplo', root, [0.12, 0.08, 0.05], 'eletrica');
  const RD = V(L.firewallX + 0.03, 0.74, 0.38);
  c.mesh(rd, rboxAt(0.032, 0.055, 0.07, 0.004, RD), 'blackPlastic', { name: 'corpo do relé duplo' });
  c.mesh(rd, rboxAt(0.034, 0.014, 0.072, 0.002, RD.clone().add(V(0, -0.033, 0))), 'greyPlastic', { name: 'soquete' });
  c.mesh(rd, merge([boxAt(0.004, 0.03, 0.02, V(RD.x - 0.018, RD.y + 0.018, RD.z)), cylAt(V(RD.x - 0.02, RD.y + 0.026, RD.z), V(1, 0, 0), 0.0045, 0.006, 6)]), 'zinc', { name: 'aba de fixação' });
  P.relayIn.set(RD.x + 0.01, RD.y - 0.042, RD.z - 0.022);
  P.relayOut.set(RD.x + 0.01, RD.y - 0.042, RD.z + 0.005);
  P.relayPump.set(RD.x + 0.01, RD.y - 0.042, RD.z + 0.027);

  // ---------------- relé da ventoinha ----------------
  const rv = c.part('ele.rele_ventoinha', root, [0.08, 0.14, -0.08], 'eletrica');
  const FR = V(1.66, 0.71, -0.45);
  P.fanRelay.copy(FR);
  c.mesh(rv, rboxAt(0.03, 0.035, 0.03, 0.003, FR), 'blackPlastic', { name: 'relé' });
  c.mesh(rv, rboxAt(0.032, 0.012, 0.032, 0.002, FR.clone().add(V(0, -0.023, 0))), 'greyPlastic', { name: 'soquete' });
  const frb = FR.clone().add(V(0, -0.03, 0));
  const wFan = [frb, V(1.66, 0.62, -0.3), V(1.67, 0.56, -0.1), P.fanMotorConn.clone().add(V(0, 0.03, -0.01)), P.fanMotorConn];
  const wSw = [P.switchConn, V(1.75, 0.34, P.switchConn.z + 0.01), V(1.74, 0.29, 0.0), V(1.72, 0.3, -0.3), V(1.68, 0.5, -0.42), frb.clone().add(V(0.01, 0, 0))];
  const wFeed = [P.fuseFront, V(1.63, 0.73, -0.52), FR.clone().add(V(0, 0, -0.016))];
  c.mesh(rv, merge([wireGeo(wFan, 0.003, 6), wireGeo(wSw, 0.0025, 6), wireGeo(wFeed, 0.003, 6)]), 'wireBlack', { name: 'fiação da ventoinha' });

  // ---------------- central IAW-1G7 (35 vias) ----------------
  const ec = c.part('ele.ecu', root, [-0.06, 0.18, 0], 'eletrica');
  const E = V(L.ecu.x, L.ecu.y, L.ecu.z);
  c.mesh(ec, rboxAt(0.042, 0.125, 0.165, 0.006, E), 'aluminiumCast', { name: 'carcaça de alumínio' });
  const ribs: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) ribs.push(boxAt(0.004, 0.1, 0.004, V(E.x + 0.022, E.y - 0.005, E.z - 0.06 + k * 0.02)));
  c.mesh(ec, merge(ribs), 'aluminiumCast', { name: 'nervuras' });
  c.mesh(ec, boxAt(0.001, 0.035, 0.06, V(E.x + 0.0215, E.y + 0.035, E.z + 0.03)), 'zinc', { name: 'etiqueta' });
  c.mesh(ec, merge([-1, 1].map(s => boxAt(0.06, 0.02, 0.012, V(E.x - 0.03, E.y - 0.045, E.z + s * 0.088))), ), 'blackMetal', { name: 'suportes no corta-fogo' });
  c.mesh(ec, rboxAt(0.03, 0.028, 0.105, 0.003, V(E.x + 0.002, E.y + 0.0625 + 0.014, E.z)), 'blackPlastic', { name: 'conector de 35 vias' });
  c.mesh(ec, boxAt(0.034, 0.004, 0.09, V(E.x + 0.002, E.y + 0.0625 + 0.03, E.z)), 'greyPlastic', { name: 'trava do conector' });
  P.ecuConn.set(E.x + 0.002, E.y + 0.0625 + 0.032, E.z);

  // ---------------- chicote do motor ----------------
  const ch = c.part('ele.chicote_motor', root, [0, 0.14, 0], 'eletrica');
  const trunkA = curveOf([P.ecuConn, V(E.x + 0.02, E.y + 0.11, E.z - 0.01), V(1.0, HEADTOP + 0.075, 0.15), V(1.18, HEADTOP + 0.085, 0.1), V(1.34, HEADTOP + 0.075, 0.07), V(CR.x + IN * 0.19, DECK + 0.165, 0.04), V(CR.x + IN * 0.2, DECK + 0.15, -0.06), V(CR.x + IN * 0.17, DECK + 0.1, BLOCK_Z0 - 0.04), V(CR.x + IN * 0.1, DECK + 0.085, BLOCK_Z0 - 0.07)]);
  const TA = trunkA.getSpacedPoints(70);
  const jA = nearestIdx(TA, V(CR.x + IN * 0.19, DECK + 0.165, 0.04));
  const trunkB = curveOf([TA[jA], V(CR.x + IN * 0.2, DECK + 0.16, 0.18), V(CR.x + IN * 0.19, DECK + 0.15, BLOCK_Z1 + 0.005)]);
  const TB = trunkB.getSpacedPoints(30);
  const pathTo = (end: V3) => {
    const ia = nearestIdx(TA, end), ib = nearestIdx(TB, end);
    if (TB[ib].distanceToSquared(end) < TA[ia].distanceToSquared(end)) return { J: TB[ib], path: [...TA.slice(0, jA + 1), ...TB.slice(1, ib + 1)] };
    return { J: TA[ia], path: TA.slice(0, ia + 1) };
  };
  const branchGeos: THREE.BufferGeometry[] = [];
  const connS: THREE.BufferGeometry[] = [];
  const connA: THREE.BufferGeometry[] = [];
  const branch = (end: V3, sensor: boolean, conn = true) => {
    const { J, path } = pathTo(end);
    const pts = J.distanceTo(end) < 0.03 ? [J, end] : [J, J.clone().lerp(end, 0.5).add(V(0, 0.02, 0)), end];
    branchGeos.push(wireGeo(pts, 0.0032, 6));
    const cv = curveOf(pts);
    if (conn) (sensor ? connS : connA).push(connectorGeo(end, cv.getTangentAt(1), 0.02, 0.022, 0.015));
    return dedupe([...path, ...pts.slice(1)]);
  };
  const above = (p: V3) => p.clone().add(V(0, 0.15, 0));
  const sensorEnd = (id: string, e: V3, from?: V3) => surf(id, e, from ?? above(e), undefined, 0.6, 0.4);
  const ends = {
    map: sensorEnd('motor.map', EXP.map),
    tps: sensorEnd('motor.tps', EXP.tps),
    iac: sensorEnd('motor.iac', EXP.iac),
    ect: sensorEnd('motor.sensor_temperatura', EXP.ect),
    ess: sensorEnd('motor.sensor_rotacao', EXP.ess, EXP.ess.clone().add(V(IN * 0.1, 0.1, 0))),
    ks: sensorEnd('motor.sensor_detonacao', EXP.ks, EXP.ks.clone().add(V(IN * 0.12, 0.05, 0))),
    inj: CZ.map((_, i) => sensorEnd('motor.injetor_' + (i + 1), EXP.inj[i])),
    coil14: sensorEnd('motor.bobina_14', EXP.coil14),
    coil23: sensorEnd('motor.bobina_23', EXP.coil23),
    act: surf('motor.coletor_admissao', EXP.intakeMan, V(EXP.intakeMan.x, DECK + 0.3, ZMAX - 0.03), V(CR.x + IN * 0.18, DECK + 0.09, ZMAX - 0.03), 0.3, 0.8),
  };
  const paths = {
    map: branch(ends.map, true), tps: branch(ends.tps, true), iac: branch(ends.iac, false), ect: branch(ends.ect, true),
    ess: branch(ends.ess, true), ks: branch(ends.ks, true), act: branch(ends.act, true),
    inj: ends.inj.map(e => branch(e, false)), coil14: branch(ends.coil14, false), coil23: branch(ends.coil23, false),
    hego: branch(P.lambdaConn, true, false), canp: branch(P.canpConn, false, false),
  };
  const feeder = [P.relayOut, V(P.relayOut.x + 0.03, P.relayOut.y - 0.05, P.relayOut.z - 0.03), V(E.x + 0.035, E.y + 0.1, E.z + 0.07), TA[3]];
  const fuseToRelay = [P.fuseTop, V(L.fuseBox.x - 0.06, 0.86, L.fuseBox.z), V(1.2, 0.87, -0.64), V(0.845, 0.87, -0.55), V(0.845, 0.875, 0.1), V(0.87, 0.8, 0.3), V(P.relayIn.x + 0.02, P.relayIn.y - 0.03, P.relayIn.z - 0.01), P.relayIn];
  c.mesh(ch, merge([new THREE.TubeGeometry(trunkA, 140, 0.0075, 8), new THREE.TubeGeometry(trunkB, 50, 0.0065, 8), wireGeo(feeder, 0.005, 6)]), 'wireBlack', { name: 'tronco do chicote' });
  c.mesh(ch, merge(branchGeos), 'wireBlack', { name: 'ramais' });
  c.mesh(ch, wireGeo(fuseToRelay, 0.0035, 6), 'wireRed', { name: 'alimentação 30 A injeção' });
  if (connS.length) c.mesh(ch, merge(connS), 'greyPlastic', { name: 'conectores de sensores' });
  if (connA.length) c.mesh(ch, merge(connA), 'blackPlastic', { name: 'conectores de atuadores' });
  const clipsG: THREE.BufferGeometry[] = [];
  for (const u of [0.2, 0.45, 0.7, 0.9]) clipsG.push(torusAt(trunkA.getPointAt(u), trunkA.getTangentAt(u), 0.0095, 0.0025, 12));
  c.mesh(ch, merge(clipsG), 'wireYellow', { name: 'fitas de identificação' });

  // ---------------- fiação da bomba de combustível ----------------
  const fw = c.part('ele.fiacao_bomba', root, [0, 0.1, 0.12], 'eletrica');
  const pumpWire = [P.relayPump, V(P.relayPump.x + 0.02, P.relayPump.y - 0.07, P.relayPump.z + 0.03), V(L.firewallX + 0.005, 0.6, 0.44), V(0.7, 0.3, 0.5), V(0.3, 0.255, 0.53), V(-0.4, 0.255, 0.53), V(-0.62, 0.33, 0.36), V(P.pumpConn.x + 0.03, P.pumpConn.y + 0.05, P.pumpConn.z + 0.08), P.pumpConn];
  c.mesh(fw, wireGeo(pumpWire, 0.0035, 6), 'wireBlack', { name: 'fios da bomba' });
  c.mesh(fw, merge([torusAt(V(L.firewallX + 0.005, 0.6, 0.44), V(1, 0, 0), 0.008, 0.003, 12), connectorGeo(P.pumpConn.clone().add(V(0, 0.012, 0)), UP, 0.02, 0.016, 0.014)]), 'rubber', { name: 'passa-fio e conector' });

  // ---------------- fluxos elétricos ----------------
  const rev = (a: V3[]) => [...a].reverse();
  addFlow('eletrica', F.elPower, [pp, ...cFuse.slice(1), ...fuseToRelay.slice(1), P.relayOut, ...feeder.slice(1), ...rev(TA.slice(0, 3))], { ...FS.energia, name: 'bateria→fusível→relé→central' });
  for (const p of [...paths.inj, paths.coil14, paths.coil23, paths.canp]) addFlow('eletrica', F.elCmd, p, { ...FS.sinal, name: 'comando' });
  addFlow('eletrica', F.elIac, paths.iac, { ...FS.sinal, name: 'IAC' });
  for (const p of [paths.map, paths.tps, paths.ect, paths.ks, paths.act, paths.hego]) addFlow('eletrica', F.elSensor, rev(p), { ...FS.sinal, name: 'sinal de sensor' });
  addFlow('eletrica', F.elEss, rev(paths.ess), { ...FS.sinal, name: 'rotação' });
  addFlow('eletrica', F.elPump, pumpWire, { ...FS.energia, name: 'bomba de combustível' });
  addFlow('eletrica', F.elStarter, cStarter, { ...FS.energia, size: 0.0065, spacing: 0.035, name: 'partida' });
  addFlow('eletrica', F.elCharge, cAlt, { ...FS.energia, name: 'recarga' });
  addFlow('eletrica', F.elFan, [...cFuse.slice(0, -1), P.fuseTop, P.fuseFront, ...wFeed.slice(1), FR, ...wFan], { ...FS.energia, name: 'eletroventilador' });
  addFlow('eletrica', F.elSensor, wSw, { ...FS.sinal, name: 'interruptor térmico' });
}

// =====================================================================================
// ADMISSÃO (só fluxo; as peças são do módulo motor)
// =====================================================================================
function buildIntakeFlows() {
  const filt = ctr('motor.filtro_ar', EXP.airFilter, 0.3, 0.8);
  const duct = ctr('motor.duto_ar', EXP.throttle.clone().lerp(EXP.airFilter, 0.5), 0.35, 0.9);
  const thr = ctr('motor.corpo_borboleta', EXP.throttle, 0.3, 0.4);
  const man = ctr('motor.coletor_admissao', EXP.intakeMan, 0.3, 0.8);
  addFlow('admissao', F.airMain, [filt.clone().add(V(0.14, 0.02, 0.05)), filt, duct, thr, man], { ...FS.ar, name: 'ar: filtro→coletor' });
  CZ.forEach((z, i) => {
    const port = V(CR.x + IN * 0.035, DECK + 0.035, z);
    addFlow('admissao', F.airRunner, [man, V((man.x + port.x) / 2 + IN * 0.04, (man.y + port.y) / 2 + 0.03, z), port, V(CR.x + IN * 0.015, DECK + 0.005, z)], { ...FS.ar, spacing: 0.025, size: 0.006, name: 'duto cil. ' + (i + 1) });
  });
}

// =====================================================================================
// Fichas técnicas (PartInfo)
// =====================================================================================
const ref = (doc: DocId, page?: string, note?: string): SourceRef => ({ doc, page, note });
const R = {
  MAN240: ref('MAN', 'PDF 240 (F-10)', 'arrefecimento e lubrificação'),
  MAN206: ref('MAN', 'PDF 206 (E-14)', 'reservatório de expansão separado, MIN/MAX'),
  MAN253: ref('MAN', 'PDF 253 (F-23)', 'capacidades'),
  MAN255: ref('MAN', 'PDF 255 (F-25)', 'fluidos e lubrificantes'),
  MAN195: ref('MAN', 'PDF 195–197 (E-3 a E-5)', 'plano de manutenção'),
  MAN204: ref('MAN', 'PDF 204–205 (E-12/E-13)', 'verificação do nível de óleo'),
  MAN238: ref('MAN', 'PDF 238 (F-8)', 'alimentação e ignição'),
  MAN136: ref('MAN', 'PDF 136', 'catalisador, sonda lambda e canister'),
  MAN247: ref('MAN', 'PDF 247 (F-17)', 'sistema elétrico e bateria'),
  MAN248: ref('MAN', 'PDF 248 (F-18)', 'alternador e motor de partida'),
  MAN181: ref('MAN', 'PDF 181', 'central de fusíveis do cofre'),
  MAN201: ref('MAN', 'PDF 201 (E-9)', 'layout do cofre ED/EDX'),
  MAN254: ref('MAN', 'PDF 253–254 (F-23/F-24)', 'combustível: gasolina tipo C'),
  INJ8: ref('INJ', 'PDF 8', 'códigos de peça'),
  INJ10: ref('INJ', 'PDF 10', 'códigos de falha (Tabela A)'),
  INJ17: ref('INJ', 'PDF 17–20', 'pinagem 35 vias e relé duplo'),
  INJ22: ref('INJ', 'PDF 22–24', 'sonda lambda HEGO'),
  INJ32: ref('INJ', 'PDF 32–35', 'sensor MAP'),
  INJ37: ref('INJ', 'PDF 37–40', 'eletroinjetores'),
  DIS125: ref('DIS', 'PDF 125', 'ficha MY98 (INFERIDA para o MY97)'),
  ENG: ref('ENG', undefined, 'geometria reconstruída pelo projeto'),
};
const lv = (oque: string, paraque: string, como: string, conecta: string, defeito: string, diagnostico: string, manutencao: string) => ({ oque, paraque, como, conecta, defeito, diagnostico, manutencao });
const code = (c: string, desc: string, note: string, status: Status = 'INFERIDA'): PartCode => ({ code: c, desc, status, src: R.INJ8, note });

const PARTS: PartInfo[] = [
  // ------------------------------------------------------------------ arrefecimento
  {
    id: 'arr.radiador', name: 'Radiador', popular: 'Radiador (colmeia)', technical: 'Trocador de calor de fluxo cruzado: colmeia de tubos achatados e aletas de alumínio com tanques laterais',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Radiador'],
    location: 'Frente do cofre, atrás da grade, apoiado na travessa do radiador.',
    geometry: 'APROXIMADA',
    geometryNote: 'Envelope 0,56 × 0,34 m adotado no layout (sem cota documentada). Colmeia ≈ 0,46 × 0,32 m (≈ 14,7 dm²), coerente com os 14,4 dm² da ficha MY98 (DIS PDF 125, INFERIDA). Fluxo cruzado, tanques plásticos e posição dos bocais são reconstrução.',
    motion: 'Estático. O líquido só atravessa a colmeia quando a válvula termostática abre (fluxo animado proporcional à abertura).',
    receives: 'Líquido quente vindo do cabeçote pela mangueira superior; ar de impacto e ar puxado pelo eletroventilador.',
    transmits: 'Líquido resfriado para a bomba d\'água pela mangueira inferior; calor para o ar.',
    levels: lv(
      'É o trocador de calor principal do motor: dezenas de tubos achatados de alumínio, com aletas finas entre eles, ligam dois tanques laterais. O líquido atravessa os tubos de um tanque ao outro (fluxo cruzado).',
      'Retira do líquido de arrefecimento o calor recolhido nas camisas do bloco e no cabeçote, mantendo o motor na temperatura de trabalho. Sem ele o motor superaquece em poucos minutos.',
      'O calor passa do líquido para a parede do tubo por convecção, atravessa o alumínio por condução e é levado pelo ar que cruza as aletas, que multiplicam a área de troca. Quanto maior a diferença de temperatura e a vazão de ar, maior a troca. O circuito trabalha pressurizado, o que eleva o ponto de ebulição do líquido.',
      'O tanque esquerdo recebe a mangueira superior (da caixa da termostática); o tanque direito entrega à mangueira inferior (para a bomba). Um respiro no topo manda bolhas ao reservatório de expansão; o interruptor térmico fica rosqueado no tanque e o eletroventilador está logo atrás.',
      'Colmeia entupida por dentro (borra, falta de aditivo) ou por fora (insetos, barro) reduz a troca e leva ao superaquecimento. Vazamentos aparecem nas juntas tubo-tanque e nos bocais; aletas amassadas bloqueiam a passagem do ar.',
      'Com o motor quente, compare a temperatura das mangueiras superior e inferior e procure regiões frias na colmeia (tubos obstruídos). Faça teste de pressão no circuito e procure resíduo seco de aditivo nos tanques.',
      'Use a mistura do MAN: 30% Paraflu + 70% água, 6,6 L (MAN PDF 253, 255), trocando a cada 2 anos (MAN PDF 195–197). Limpe a colmeia por fora com jato fraco no sentido inverso ao do ar; nunca complete só com água.',
    ),
    symptoms: ['Temperatura alta em subidas e no trânsito', 'Perda de líquido sem vazamento visível no motor', 'Crostas esbranquiçadas nos tanques ou bocais'],
    causes: ['Colmeia obstruída por depósitos internos', 'Aletas sujas ou amassadas', 'Trinca na junta tubo-tanque', 'Líquido sem aditivo (corrosão do alumínio)'],
    care: ['Verificar o nível no reservatório com o motor frio', 'Não abrir o circuito quente (está pressurizado)', 'Trocar o líquido a cada 2 anos'],
    specs: ['arref.sistema', 'arref.capacidade', 'arref.radiador'],
    refs: [R.MAN240, R.MAN253, R.MAN255, R.MAN195, R.DIS125],
    tags: ['colmeia', 'radiador de água', 'trocador de calor', 'radiador de alumínio', 'fluxo cruzado'],
    removable: true,
  },
  {
    id: 'arr.ventoinha', name: 'Eletroventilador do radiador', popular: 'Ventoinha', technical: 'Ventilador axial aspirante com motor elétrico de corrente contínua e defletor',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Eletroventilador'],
    location: 'Atrás do radiador, do lado do motor, preso ao radiador pelo defletor.',
    geometry: 'APROXIMADA',
    geometryNote: 'Diâmetro (≈ 0,30 m), número de pás (5 no desenho) e forma do defletor não documentados; reconstrução visual.',
    motion: 'A hélice gira (animação) quando a simulação liga o eletroventilador; aceleração e parada suavizadas.',
    receives: '12 V pelo relé da ventoinha, comandado pelo interruptor térmico.',
    transmits: 'Fluxo de ar forçado através da colmeia do radiador.',
    levels: lv(
      'É um ventilador elétrico de pás plásticas montado numa moldura (defletor) presa atrás do radiador. Um motor de corrente contínua gira a hélice.',
      'Garante passagem de ar pela colmeia quando o carro está parado ou devagar, quando o ar de impacto não basta. Em velocidade de estrada quase não é necessário.',
      'As pás inclinadas aceleram o ar no sentido do eixo e criam depressão atrás do radiador, puxando ar através das aletas. O MAN cita eletroventilador comandado pela temperatura (PDF 240); a ficha MY98 indica liga a 92 ± 2 °C e desliga a 87 ± 2 °C (DIS PDF 125, INFERIDA). Essa histerese evita liga-desliga contínuo.',
      'O defletor fica preso ao radiador; o motor é alimentado pelo relé da ventoinha, protegido pelo fusível de 30 A do eletroventilador na central do cofre (MAN PDF 181). O interruptor térmico no tanque do radiador comanda o relé.',
      'Escovas gastas ou rolamento travado no motor, relé ou interruptor térmico com defeito e fusível queimado fazem a ventoinha não ligar: o motor esquenta parado no trânsito e esfria andando.',
      'Com o motor aquecendo em marcha lenta, a ventoinha deve ligar antes de o ponteiro passar muito do meio. Se não ligar, alimente o motor direto com 12 V: se girar, o defeito está no relé, fusível ou interruptor; se não girar, no motor.',
      'Verifique ruído de rolamento e folga da hélice e mantenha os conectores limpos. Pás trincadas devem ser trocadas, pois desbalanceiam o conjunto.',
    ),
    symptoms: ['Superaquecimento no trânsito, normal na estrada', 'Ventoinha não liga ou não desliga', 'Ruído ou vibração atrás do radiador'],
    causes: ['Fusível de 30 A do eletroventilador queimado', 'Relé da ventoinha com defeito', 'Interruptor térmico aberto', 'Motor elétrico gasto'],
    care: ['Observar se a ventoinha liga em marcha lenta prolongada', 'Não encostar na hélice com a chave ligada: pode partir sozinha'],
    specs: ['arref.sistema', 'elet.fusiveis'],
    refs: [R.MAN240, R.MAN181, R.DIS125],
    tags: ['ventoinha', 'eletroventilador', 'ventilador do radiador', 'ventuinha', 'hélice'],
    removable: true,
  },
  {
    id: 'arr.mangueira_superior', name: 'Mangueira superior do radiador', popular: 'Mangueira de cima', technical: 'Mangueira de borracha reforçada com lona: saída do cabeçote → entrada do radiador',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Mangueiras', 'Superior'],
    location: 'Da caixa da válvula termostática, na extremidade do cabeçote, ao tanque esquerdo do radiador.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado e diâmetro reconstruídos. O lado da saída do cabeçote é DESCONHECIDO; o desenho adota o lado do câmbio.',
    motion: 'Estática; o líquido passa quando a termostática abre.',
    receives: 'Líquido quente da caixa da termostática.',
    transmits: 'Líquido quente ao tanque de entrada do radiador.',
    levels: lv(
      'É o duto flexível que leva o líquido mais quente do circuito, já saindo do cabeçote, até o radiador. É feita de borracha com reforço têxtil e presa por abraçadeiras.',
      'Permite a ligação entre o motor, que vibra sobre os coxins, e o radiador, fixo na carroceria, sem trincar.',
      'Quando a válvula termostática abre, a bomba empurra o líquido aquecido por ela até o radiador. A pressão interna e a temperatura são as maiores do circuito, por isso é a mangueira que mais envelhece.',
      'Liga a caixa da termostática (arr.termostato) ao radiador (arr.radiador).',
      'Ressecamento, trincas e amolecimento levam a vazamento ou estouro com o motor quente; abraçadeira frouxa causa gotejamento.',
      'Com o motor frio, aperte a mangueira: deve estar firme, sem estalos nem partes moles ou estufadas. Com o motor aquecido e a termostática aberta, ela fica quente e dura.',
      'Inspecione a cada revisão e troque ao primeiro sinal de trinca; reaperte as abraçadeiras após a troca e sangre o ar do circuito.',
    ),
    symptoms: ['Vazamento perto da extremidade do cabeçote ou do radiador', 'Mangueira estufada ou mole', 'Cheiro adocicado de aditivo com o motor quente'],
    causes: ['Envelhecimento da borracha', 'Abraçadeira frouxa ou corroída', 'Sobrepressão por tampa do reservatório com defeito'],
    care: ['Não abrir o circuito quente', 'Usar abraçadeira adequada ao diâmetro'],
    specs: ['arref.sistema'], refs: [R.MAN240, R.ENG],
    tags: ['mangote', 'mangueira do radiador', 'mangueira de cima', 'mangueira superior'],
    removable: true,
  },
  {
    id: 'arr.mangueira_inferior', name: 'Mangueira inferior do radiador', popular: 'Mangueira de baixo', technical: 'Mangueira de borracha reforçada: saída do radiador → sucção da bomba d\'água',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Mangueiras', 'Inferior'],
    location: 'Do tanque direito do radiador (parte baixa) até a entrada da bomba d\'água, no lado da distribuição.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado reconstruído; a entrada da bomba é lida da peça do módulo motor quando existe, senão adotada. Acionamento e posição da bomba não documentados (spec arref.bomba_acionamento).',
    motion: 'Estática; o líquido frio volta por ela quando a termostática está aberta.',
    receives: 'Líquido resfriado do radiador.',
    transmits: 'Líquido à sucção da bomba d\'água.',
    levels: lv(
      'É a mangueira de retorno do líquido já resfriado, do radiador até a bomba d\'água.',
      'Fecha o circuito principal: tudo o que passou pelo radiador volta à bomba para recomeçar o ciclo.',
      'Trabalha do lado da sucção da bomba centrífuga, com pressão menor. Por isso precisa resistir a ser achatada quando a bomba gira forte em alta rotação.',
      'Liga o radiador (arr.radiador) à bomba d\'água (motor.bomba_agua); recebe também a reposição vinda do reservatório de expansão.',
      'Se amolece, pode colapsar em alta rotação e reduzir a vazão; trincas na parte baixa causam perda lenta de líquido.',
      'Procure manchas sob o carro na frente do motor; com o motor quente e a termostática aberta a mangueira fica morna, bem menos quente que a superior. Uma diferença grande indica radiador trocando bem.',
      'Inspecionar junto com a superior; após a troca completar com a mistura correta (30% Paraflu) e sangrar o ar.',
    ),
    symptoms: ['Gotejamento sob a frente do motor', 'Superaquecimento só em alta rotação', 'Mangueira achatada'],
    causes: ['Borracha envelhecida', 'Abraçadeira frouxa', 'Óleo contaminando a borracha'],
    care: ['Inspecionar a cada revisão', 'Completar só com a mistura indicada no MAN'],
    specs: ['arref.sistema', 'arref.bomba_acionamento'], refs: [R.MAN240, R.ENG],
    tags: ['mangueira de baixo', 'mangueira inferior', 'mangote inferior', 'retorno do radiador'],
    removable: true,
  },
  {
    id: 'arr.mangueiras_aquecedor', name: 'Mangueiras do aquecedor e tubo de retorno', popular: 'Mangueiras do ar quente', technical: 'Mangueiras de ida e volta ao radiador do aquecedor e tubo metálico de retorno ao longo do bloco',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Mangueiras', 'Aquecedor'],
    location: 'Da caixa da termostática até o corta-fogo (ida e volta) e tubo metálico na frente do bloco até a bomba.',
    geometry: 'APROXIMADA',
    geometryNote: 'Existência de circuito de aquecimento INFERIDA; traçado, diâmetros e o tubo metálico de retorno são reconstrução (não documentados).',
    motion: 'Estáticas; o líquido circula por elas sempre que a bomba gira, mesmo com a termostática fechada.',
    receives: 'Líquido quente da caixa da termostática.',
    transmits: 'Líquido ao radiador do aquecedor e de volta à sucção da bomba.',
    levels: lv(
      'São duas mangueiras finas que atravessam a parede corta-fogo: uma leva líquido quente ao pequeno radiador do aquecedor da cabine e a outra o traz de volta.',
      'Permitem aquecer a cabine e desembaçar o para-brisa usando o calor que o motor rejeita.',
      'A derivação sai antes da válvula termostática, então o líquido circula pelo aquecedor desde o motor frio, ajudando a aquecê-lo por igual. O retorno junta-se ao tubo metálico que volta à sucção da bomba.',
      'Ligam a caixa da termostática (arr.termostato) ao radiador do aquecedor (arr.aquecedor) e este à bomba d\'água pelo tubo de retorno.',
      'Mangueiras ressecadas vazam dentro do cofre; vazamento no radiador do aquecedor aparece como cheiro adocicado e vidro embaçado na cabine.',
      'Com o motor quente, as duas mangueiras devem estar quentes; se a de volta estiver fria, há obstrução ou ar no aquecedor.',
      'Inspecionar junto com as demais mangueiras; após qualquer troca, sangrar o ar com o aquecedor no quente.',
    ),
    symptoms: ['Aquecedor sopra frio com o motor quente', 'Cheiro de aditivo na cabine', 'Gotejamento junto ao corta-fogo'],
    causes: ['Ar preso no circuito', 'Radiador do aquecedor obstruído', 'Mangueira ressecada'],
    care: ['Sangrar o circuito com o aquecedor no quente', 'Manter a mistura com aditivo para evitar corrosão'],
    specs: ['arref.sistema'], refs: [R.MAN240, R.ENG],
    tags: ['mangueira do aquecedor', 'ar quente', 'tubo d\'água', 'cano de retorno'],
    removable: true,
  },
  {
    id: 'arr.reservatorio', name: 'Reservatório de expansão', popular: 'Garrafinha d\'água', technical: 'Vaso de expansão pressurizado, separado do radiador, com marcas MIN/MAX',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Reservatório de expansão'],
    location: 'Lado direito do cofre, junto à caixa de roda e ao corta-fogo (posição APROXIMADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Existência separada do radiador e marcas MIN/MAX CONFIRMADAS (MAN PDF 206, E-14); forma, volume e posição exata são reconstrução.',
    motion: 'O nível do líquido sobe com a temperatura (animação da dilatação térmica).',
    receives: 'Bolhas e líquido dilatado pelo respiro do radiador.',
    transmits: 'Líquido de reposição à sucção da bomba quando o circuito esfria.',
    levels: lv(
      'É um frasco translúcido com tampa, ligado ao circuito por duas mangueiras finas. Nele se verifica e completa o líquido de arrefecimento.',
      'Absorve a dilatação do líquido ao esquentar, separa bolhas de ar e mantém o circuito cheio. Também é onde fica a tampa que limita a pressão do sistema.',
      'O líquido dilata cerca de alguns por cento ao aquecer; o excesso sobe ao reservatório e o ar acima dele é comprimido, pressurizando o circuito. Ao esfriar, a depressão puxa o líquido de volta. A válvula da tampa alivia sobrepressão e admite ar em depressão (valores não documentados).',
      'Recebe o respiro do radiador e devolve pela mangueira de reposição à sucção da bomba (arr.mangueira_expansao).',
      'Tampa com válvula vencida faz o líquido ferver cedo ou ser expelido; trincas no frasco causam perda de líquido; líquido marrom ou com óleo indica corrosão ou problema na junta do cabeçote.',
      'Confira o nível com o motor frio, entre MIN e MAX (MAN PDF 206). Nível que baixa sempre sem vazamento externo pede teste de pressão e de gases de combustão no líquido.',
      'Completar só com a mistura 30% Paraflu + 70% água (MAN PDF 255) e trocar o líquido a cada 2 anos. Nunca abrir a tampa com o motor quente.',
    ),
    symptoms: ['Nível abaixo do MIN', 'Líquido borbulhando no reservatório com o motor quente', 'Líquido escuro ou com óleo'],
    causes: ['Vazamento no circuito', 'Tampa com válvula defeituosa', 'Junta do cabeçote danificada (gases no líquido)'],
    care: ['Verificar o nível semanalmente com o motor frio', 'Abrir a tampa só com o motor frio'],
    specs: ['arref.sistema', 'arref.capacidade'], refs: [R.MAN206, R.MAN240, R.MAN253, R.MAN255],
    tags: ['garrafinha', 'vaso de expansão', 'reservatório de água', 'tanque de expansão', 'MIN MAX'],
    removable: true,
  },
  {
    id: 'arr.termostato', name: 'Válvula termostática e caixa', popular: 'Termostática', technical: 'Válvula termostática de elemento de cera com by-pass, em caixa de liga leve na saída do cabeçote',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Válvula termostática'],
    location: 'Saída de água do cabeçote. O lado (distribuição ou câmbio) é DESCONHECIDO; o desenho adota a extremidade do lado do câmbio.',
    geometry: 'APROXIMADA',
    geometryNote: 'Válvula com by-pass CONFIRMADA (MAN PDF 240). Posição, forma da caixa, bicos e mangueira de by-pass são reconstrução; temperatura de abertura não documentada (simulação usa ≈ 87 °C).',
    motion: 'O prato da válvula desloca-se conforme a abertura calculada pela simulação.',
    receives: 'Líquido aquecido vindo das galerias do cabeçote.',
    transmits: 'Fechada: líquido pelo by-pass à bomba (e ao aquecedor). Aberta: líquido ao radiador.',
    levels: lv(
      'É uma válvula automática instalada na saída de água do motor. Um elemento de cera dentro de uma cápsula empurra o prato da válvula quando esquenta.',
      'Faz o motor atingir rápido a temperatura de trabalho e a mantém estável: fechada, não deixa o líquido ir ao radiador; aberta, libera a troca de calor.',
      'A cera se funde e dilata numa faixa estreita de temperatura, empurrando uma haste contra a mola e abrindo o prato. Com a válvula fechada o líquido circula pelo by-pass direto à bomba (MAN PDF 240). A abertura é proporcional: em clima frio ela fica parcialmente aberta.',
      'Recebe das galerias do cabeçote (arr.passagens) e distribui para a mangueira superior (arr.mangueira_superior), o by-pass e as mangueiras do aquecedor.',
      'Travada fechada causa superaquecimento rápido com a mangueira superior fria; travada aberta faz o motor demorar a aquecer, aumenta consumo e deixa o aquecedor fraco.',
      'Acompanhe a mangueira superior aquecendo: ela deve ficar fria e esquentar de repente quando a válvula abre. Fora do carro, aqueça a válvula em água com termômetro e observe a abertura.',
      'Troque com a junta da caixa quando houver sintoma; nunca rode sem a válvula, pois o motor trabalha frio e o fluxo fica desbalanceado.',
    ),
    symptoms: ['Ponteiro sobe rápido e mangueira superior fria', 'Motor demora a aquecer, aquecedor fraco', 'Ponteiro oscilando'],
    causes: ['Elemento de cera travado', 'Depósitos no assento da válvula', 'Mola fraca'],
    care: ['Usar líquido com aditivo para evitar depósitos', 'Trocar a junta da caixa ao remover'],
    specs: ['arref.sistema', 'arref.termostato'], refs: [R.MAN240, R.ENG],
    tags: ['termostática', 'válvula termostática', 'termostato', 'by-pass', 'cebolinha'],
    removable: true,
  },
  {
    id: 'arr.passagens', name: 'Passagens de água do motor', popular: 'Camisas d\'água', technical: 'Camisas de arrefecimento em volta dos cilindros, furos de transferência pela junta e galerias do cabeçote',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Passagens internas'],
    location: 'Dentro do bloco, em volta dos cilindros, e dentro do cabeçote até a caixa da termostática.',
    geometry: 'APROXIMADA',
    geometryNote: 'Representação didática dos vazios internos (não é peça física). Forma siamesa, altura da camisa e galerias são reconstrução; visível principalmente com o motor fantasma.',
    motion: 'Fluxo animado contorna os cilindros e sobe ao cabeçote sempre que a bomba gira.',
    receives: 'Líquido empurrado pela bomba d\'água.',
    transmits: 'Líquido aquecido à caixa da termostática.',
    levels: lv(
      'São os canais fundidos no bloco e no cabeçote por onde o líquido de arrefecimento passa encostado nas paredes mais quentes: cilindros, câmaras de combustão e sedes de válvulas.',
      'Retiram o calor que atravessa as paredes dos cilindros e do cabeçote, impedindo que o óleo se degrade, que os pistões engripem e que haja detonação.',
      'A bomba empurra o líquido para o bloco; ele contorna os cilindros, sobe pelos furos da junta do cabeçote e percorre as câmaras em volta das velas e válvulas, onde a carga térmica é maior. O fluxo forçado (convecção forçada) troca muito mais calor que a água parada.',
      'Começam na saída da bomba (motor.bomba_agua), atravessam a junta do cabeçote (motor.junta_cabecote) e terminam na caixa da termostática (arr.termostato).',
      'Depósitos de calcário e corrosão reduzem a troca e criam pontos quentes; trinca no bloco ou falha da junta mistura líquido com óleo ou gases de combustão.',
      'Óleo com aspecto de café com leite, bolhas constantes no reservatório e fumaça branca no escape indicam comunicação entre camisas e câmara ou cárter.',
      'Manter a proporção de aditivo (30% Paraflu) e a troca a cada 2 anos; nunca usar só água, que corrói e forma depósitos.',
    ),
    symptoms: ['Pontos quentes e detonação', 'Óleo emulsionado', 'Bolhas no reservatório'],
    causes: ['Depósitos por falta de aditivo', 'Junta do cabeçote danificada', 'Superaquecimento anterior'],
    care: ['Trocar o líquido no prazo', 'Não completar só com água'],
    specs: ['arref.sistema', 'arref.capacidade'], refs: [R.MAN240, R.MAN253, R.ENG],
    tags: ['camisas d\'água', 'jaqueta d\'água', 'galerias de água', 'canais de arrefecimento'],
    removable: false,
  },
  {
    id: 'arr.aquecedor', name: 'Radiador do aquecedor', popular: 'Radiadorzinho do ar quente', technical: 'Pequeno trocador de calor líquido-ar dentro da caixa de ventilação da cabine',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Aquecedor da cabine'],
    location: 'Atrás do corta-fogo, dentro da caixa de ventilação sob o painel.',
    geometry: 'APROXIMADA',
    geometryNote: 'Existência INFERIDA pelo circuito de aquecimento; dimensões e posição são reconstrução.',
    motion: 'Estático; o líquido circula sempre que a bomba gira.',
    receives: 'Líquido quente pelas mangueiras do aquecedor.',
    transmits: 'Calor ao ar da cabine; líquido de volta à bomba.',
    levels: lv(
      'É uma miniatura do radiador principal, com tubos e aletas, montada dentro da caixa de ventilação.',
      'Aquece o ar que entra na cabine e desembaça os vidros usando o calor do motor.',
      'O ventilador da cabine força ar pelas aletas; o calor passa do líquido ao ar. A temperatura do ar é ajustada misturando ar que passou e que não passou pelo radiador ou limitando a vazão de líquido (solução do EDX não documentada).',
      'Recebe e devolve líquido pelas mangueiras do aquecedor (arr.mangueiras_aquecedor) através do corta-fogo.',
      'Entupimento deixa o ar morno; vazamento molha o carpete do passageiro e embaça os vidros com cheiro adocicado.',
      'Compare a temperatura das duas mangueiras no corta-fogo com o motor quente; procure umidade no carpete.',
      'Preservado pela troca regular do líquido; sangrar o ar após qualquer intervenção.',
    ),
    symptoms: ['Ar morno com o motor quente', 'Vidros embaçando com cheiro adocicado', 'Carpete úmido'],
    causes: ['Obstrução interna', 'Ar preso', 'Corrosão'],
    care: ['Trocar o líquido a cada 2 anos'],
    specs: ['arref.sistema'], refs: [R.MAN240, R.ENG],
    tags: ['radiador do aquecedor', 'ar quente', 'caixa de ventilação', 'trocador da cabine'],
    removable: true,
  },
  {
    id: 'arr.interruptor_termico', name: 'Interruptor térmico do eletroventilador', popular: 'Cebolão', technical: 'Interruptor bimetálico rosqueado no tanque do radiador',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Interruptor térmico'],
    location: 'Rosqueado no tanque do radiador (tanque e altura APROXIMADOS).',
    geometry: 'APROXIMADA',
    geometryNote: 'Comando do eletroventilador por interruptor termostático CONFIRMADO (MAN PDF 240); posição e forma reconstruídas.',
    motion: 'Estático.',
    receives: 'Temperatura do líquido no radiador.',
    transmits: 'Sinal de liga/desliga ao relé da ventoinha.',
    levels: lv(
      'É um sensor do tipo liga/desliga com um disco bimetálico, mergulhado no líquido do radiador.',
      'Liga o eletroventilador quando o líquido passa do limite e desliga quando volta a esfriar, sem depender da central de injeção.',
      'O disco bimetálico, feito de dois metais com dilatações diferentes, muda de forma bruscamente numa temperatura e fecha o contato. A ficha MY98 cita 92 ± 2 °C para ligar e 87 ± 2 °C para desligar (DIS PDF 125, INFERIDA).',
      'Fica no radiador (arr.radiador) e comanda o relé da ventoinha (ele.rele_ventoinha).',
      'Contato que não fecha deixa a ventoinha desligada e o motor superaquece no trânsito; contato colado mantém a ventoinha sempre ligada.',
      'Com o motor quente e a ventoinha parada, desligue o conector e faça uma ponte nos dois terminais: se a ventoinha ligar, o interruptor está aberto.',
      'Trocar com o motor frio, com arruela nova e completando o líquido; não apertar demais no tanque plástico.',
    ),
    symptoms: ['Ventoinha nunca liga', 'Ventoinha sempre ligada'],
    causes: ['Bimetálico fatigado', 'Contatos oxidados', 'Conector corroído'],
    care: ['Testar quando houver superaquecimento no trânsito'],
    specs: ['arref.sistema'], refs: [R.MAN240, R.DIS125],
    tags: ['cebolão', 'interruptor térmico', 'sensor da ventoinha', 'termointerruptor', 'bulbo da ventoinha'],
    removable: true,
  },
  {
    id: 'arr.mangueira_expansao', name: 'Mangueiras do reservatório de expansão', popular: 'Mangueirinhas da garrafinha', technical: 'Mangueira de respiro (radiador → reservatório) e mangueira de reposição (reservatório → sucção da bomba)',
    system: 'arrefecimento', path: ['Veículo', 'Arrefecimento', 'Mangueiras', 'Reservatório'],
    location: 'Do topo do radiador ao reservatório e do fundo do reservatório à mangueira inferior.',
    geometry: 'APROXIMADA', geometryNote: 'Traçado e pontos de ligação são reconstrução (não documentados).',
    motion: 'Estáticas; fluxo lento de desaeração e reposição.',
    receives: 'Bolhas e líquido dilatado do radiador.',
    transmits: 'Líquido de reposição à sucção da bomba.',
    levels: lv(
      'São duas mangueiras finas que ligam o reservatório de expansão ao circuito principal.',
      'Uma retira o ar e o excesso de volume do ponto mais alto do radiador; a outra devolve líquido sem bolhas à sucção da bomba.',
      'O ar, mais leve, sobe ao ponto alto e segue pelo respiro; no reservatório ele se separa e o líquido desce pela reposição até a região de menor pressão do circuito, a entrada da bomba.',
      'Ligam radiador (arr.radiador), reservatório (arr.reservatorio) e mangueira inferior (arr.mangueira_inferior).',
      'Respiro obstruído prende ar no radiador e no cabeçote, criando bolsas de vapor; reposição furada faz o reservatório esvaziar.',
      'Com o motor aquecendo, deve haver pequeno retorno visível no reservatório; ausência total pode indicar respiro entupido.',
      'Inspecionar junto com as demais mangueiras; após trocar, sangrar o circuito.',
    ),
    symptoms: ['Ar no circuito e temperatura oscilando', 'Reservatório esvaziando'],
    causes: ['Mangueira entupida ou dobrada', 'Ressecamento'],
    care: ['Evitar dobras ao reinstalar'],
    specs: ['arref.sistema'], refs: [R.MAN206, R.ENG],
    tags: ['respiro', 'mangueira do reservatório', 'desaeração', 'sangria'],
    removable: true,
  },
  // ------------------------------------------------------------------ lubrificação
  {
    id: 'lub.galerias', name: 'Galerias de óleo', popular: 'Canais de óleo', technical: 'Galeria principal no bloco, derivações aos 5 mancais, subida ao cabeçote e retorno ao cárter',
    system: 'lubrificacao', path: ['Veículo', 'Motor', 'Lubrificação', 'Galerias de óleo'],
    location: 'Usinadas/fundidas no bloco e no cabeçote; a galeria principal corre ao longo do bloco acima do virabrequim.',
    geometry: 'APROXIMADA',
    geometryNote: 'Lubrificação forçada com bomba de engrenagens e filtro de vazão total CONFIRMADA (MAN PDF 240). Traçado das galerias, número de derivações e retorno são representação didática (INFERIDA).',
    motion: 'Fluxo animado com velocidade proporcional à pressão de óleo da simulação.',
    receives: 'Óleo filtrado e pressurizado pela bomba de óleo.',
    transmits: 'Óleo aos mancais do virabrequim, bielas, comando e tuchos; retorno por gravidade ao cárter.',
    levels: lv(
      'São os canais internos que levam o óleo sob pressão a todas as partes móveis do motor.',
      'Garantem um filme de óleo entre as superfícies que deslizam (bronzinas, munhões, cames), reduzindo atrito e desgaste e levando calor embora.',
      'A bomba de engrenagens aspira o óleo do cárter e o empurra pelo filtro de vazão total até a galeria principal (MAN PDF 240). Dela saem furos para cada mancal; furos no virabrequim levam o óleo aos moentes das bielas. Outra derivação sobe ao cabeçote e o óleo volta ao cárter por gravidade. A válvula limitadora da bomba evita pressão excessiva.',
      'Recebem óleo do filtro (motor.filtro_oleo) e alimentam bronzinas (motor.bronzinas), virabrequim (motor.virabrequim) e comando (motor.comando), voltando ao cárter (motor.carter).',
      'Óleo vencido, borra ou nível baixo causam queda de pressão: bronzinas batem e o comando se desgasta. Galeria obstruída leva a engripamento localizado.',
      'Luz de pressão de óleo acesa com o motor funcionando exige parar imediatamente. Meça a pressão com manômetro: a ficha MY98 indica mais de 4,5 bar a 4000 rpm e 100 °C (DIS PDF 125, INFERIDA).',
      'Óleo SELENIA 20W50 API SH, 3,2 L (3,5 L com filtro), troca a cada 20.000 km ou 18 meses com o filtro (MAN PDF 195–197, 253, 255).',
    ),
    symptoms: ['Luz de óleo acesa ou piscando em marcha lenta', 'Batida de bronzina', 'Ruído de tuchos'],
    causes: ['Nível baixo', 'Óleo vencido ou diluído', 'Bomba gasta ou pescador obstruído', 'Bronzinas com folga'],
    care: ['Conferir o nível na vareta com o carro no plano', 'Trocar óleo e filtro no prazo do MAN'],
    specs: ['lub.sistema', 'lub.oleo', 'lub.pressao', 'man.oleo'], refs: [R.MAN240, R.MAN253, R.MAN255, R.MAN195, R.DIS125],
    tags: ['canais de óleo', 'galeria principal', 'dutos de óleo', 'circuito de óleo', 'lubrificação forçada'],
    removable: false,
  },
  {
    id: 'lub.vareta', name: 'Vareta de nível de óleo', popular: 'Vareta do óleo', technical: 'Vareta graduada MIN–MAX em tubo-guia até o cárter',
    system: 'lubrificacao', path: ['Veículo', 'Motor', 'Lubrificação', 'Vareta de nível'],
    location: 'Tubo-guia preso ao bloco, com alça acessível pelo cofre (posição APROXIMADA).',
    geometry: 'APROXIMADA', geometryNote: 'Uso e marcas MIN/MAX CONFIRMADOS (MAN PDF 204–205); posição e traçado do tubo reconstruídos.',
    motion: 'Estática.',
    receives: 'Contato com o óleo no cárter.', transmits: 'Indicação visual do nível.',
    levels: lv(
      'É uma lâmina metálica longa, com marcas de mínimo e máximo, que mergulha no óleo do cárter através de um tubo-guia.',
      'Permite conferir o nível de óleo sem ferramentas, a parte de manutenção mais simples e importante do motor.',
      'Com o carro no plano e o motor desligado há alguns minutos, o óleo escorre ao cárter; a vareta retirada mostra a altura do óleo. Entre MIN e MAX há cerca de 1 litro (MAN PDF 204–205).',
      'Mede o óleo no cárter (motor.carter).',
      'Nível acima do MAX faz o virabrequim bater no óleo e espumá-lo; abaixo do MIN aquece o óleo e pode faltar lubrificação em curvas e frenagens.',
      'Retire, limpe, insira até o fim e retire de novo para ler. Óleo leitoso indica água; cheiro de gasolina indica diluição.',
      'Verificar a cada abastecimento ou semanalmente; nunca passar do MAX (MAN PDF 204–205).',
    ),
    symptoms: ['Nível baixando entre trocas', 'Óleo escuro e grosso'],
    causes: ['Consumo de óleo pelos anéis ou guias', 'Vazamentos'],
    care: ['Ler com o carro no plano e o motor parado alguns minutos'],
    specs: ['lub.oleo', 'man.oleo'], refs: [R.MAN204, R.MAN253],
    tags: ['vareta', 'nível de óleo', 'medidor de óleo'],
    removable: true,
  },
  // ------------------------------------------------------------------ alimentação
  {
    id: 'comb.tanque', name: 'Tanque de combustível', popular: 'Tanque de gasolina', technical: 'Reservatório de combustível de 48 L sob o banco traseiro, com gargalo, respiro e saída de vapores',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Combustível', 'Tanque'],
    location: 'Sob o assoalho, abaixo do banco traseiro, preso por cintas.',
    geometry: 'APROXIMADA',
    geometryNote: 'Capacidade 48 L (reserva 5 a 7 L) CONFIRMADA (MAN PDF 253). Forma, material (desenho em polímero), cintas e lado do bocal de abastecimento não documentados.',
    motion: 'Estático.',
    receives: 'Combustível pelo bocal; retorno do regulador de pressão.',
    transmits: 'Combustível à bomba imersa; vapores ao canister.',
    levels: lv(
      'É o reservatório de gasolina do carro, com bocal de abastecimento, abertura para a bomba e saída de vapores.',
      'Armazena o combustível com segurança, longe do motor e protegido de impactos, e mantém a bomba sempre submersa.',
      'A bomba imersa fica dentro dele; o combustível que o regulador não deixa ir para a flauta volta pela linha de retorno. Os vapores formados pelo aquecimento seguem ao canister em vez de irem para a atmosfera.',
      'Abriga a bomba (comb.bomba), recebe a linha de retorno (comb.linhas) e envia vapores ao canister (comb.canister).',
      'Rodar sempre na reserva aquece a bomba e aspira sujeira do fundo; amassados reduzem o volume; vazamentos geram cheiro de gasolina.',
      'Cheiro de combustível sob o carro, marcador errado ou bomba ruidosa com pouco combustível pedem inspeção do tanque e da boia.',
      'Use gasolina tipo C com 21 a 23% de álcool (MAN PDF 253–254) e evite rodar na reserva (5 a 7 L).',
    ),
    symptoms: ['Cheiro de gasolina', 'Marcador inconsistente', 'Falhas com pouco combustível'],
    causes: ['Vazamento na junta da bomba ou no gargalo', 'Sujeira acumulada', 'Amassado'],
    care: ['Evitar a reserva', 'Abastecer em postos confiáveis'],
    specs: ['alim.tanque', 'alim.emissoes'], refs: [R.MAN253, R.MAN254, R.MAN136],
    tags: ['tanque de gasolina', 'reservatório de combustível', 'tanque 48 litros'],
    removable: true,
  },
  {
    id: 'comb.bomba', name: 'Bomba de combustível imersa', popular: 'Bomba de gasolina', technical: 'Eletrobomba imersa no tanque, com pré-filtro (tela) e flange de fixação',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Combustível', 'Bomba'],
    location: 'Dentro do tanque, presa ao flange superior acessível por baixo do banco traseiro (acesso INFERIDO).',
    geometry: 'APROXIMADA',
    geometryNote: 'Bomba elétrica imersa CONFIRMADA (MAN PDF 238). Forma, flange e posição no tanque são reconstrução.',
    motion: 'Estática; o fluxo de combustível aparece quando a simulação liga a bomba.',
    receives: '12 V do relé duplo; gasolina pelo pré-filtro.',
    transmits: 'Combustível pressurizado à linha de alimentação.',
    levels: lv(
      'É uma bomba elétrica que fica mergulhada na gasolina dentro do tanque, presa a um flange com conexões e conector elétrico.',
      'Envia combustível sob pressão até a flauta dos injetores. O MAN indica pressão de 3 bar (PDF 238).',
      'Um motor elétrico gira um rotor que empurra o combustível; a vazão é maior que o consumo e o regulador devolve o excesso ao tanque, mantendo a pressão constante. A gasolina ao redor resfria e lubrifica a bomba. Ao ligar a chave, a central aciona o relé por alguns segundos para pressurizar a linha.',
      'Alimentada pelo relé duplo via fiação própria (ele.fiacao_bomba); envia combustível pela linha (comb.linhas) ao filtro (comb.filtro) e à flauta (motor.flauta).',
      'Bomba gasta perde pressão: falhas em alta carga, dificuldade de partida e motor morrendo. Pré-filtro entupido tem o mesmo efeito.',
      'Ao ligar a chave deve-se ouvir a bomba funcionar alguns segundos. Meça a pressão na flauta com manômetro: 3 bar com o motor em funcionamento (MAN PDF 238).',
      'Troca do filtro de combustível a cada 40 mil km (MAN PDF 195–197) protege a bomba; evitar rodar na reserva.',
    ),
    symptoms: ['Motor não pega e não se ouve a bomba', 'Falha em aceleração forte', 'Zumbido alto vindo do tanque'],
    causes: ['Bomba gasta', 'Relé duplo ou fusível com defeito', 'Pré-filtro obstruído', 'Conector oxidado'],
    care: ['Não rodar com o tanque quase vazio', 'Trocar o filtro no prazo'],
    codes: [code('46443198', 'Bomba de combustível', 'Código citado pelo manual EasyCar (INJ PDF 8); conferir na peça.')],
    specs: ['alim.bomba', 'alim.pressao', 'alim.sistema', 'man.velas'], refs: [R.MAN238, R.MAN195, R.INJ8],
    tags: ['bomba de gasolina', 'bomba elétrica', 'bomba imersa', 'refil da bomba'],
    removable: true,
  },
  {
    id: 'comb.filtro', name: 'Filtro de combustível', popular: 'Filtro de gasolina', technical: 'Filtro de linha com elemento de papel, carcaça metálica e seta de sentido de fluxo',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Combustível', 'Filtro'],
    location: 'Na linha de alimentação sob o assoalho, à frente do tanque (posição APROXIMADA).',
    geometry: 'APROXIMADA', geometryNote: 'Existência e intervalo de troca CONFIRMADOS (MAN PDF 195–197); posição e dimensões reconstruídas.',
    motion: 'Estático.',
    receives: 'Combustível da bomba.', transmits: 'Combustível filtrado à flauta.',
    levels: lv(
      'É um cilindro metálico instalado na linha de combustível, com um elemento filtrante de papel dentro.',
      'Retém partículas e ferrugem que entupiriam os bicos injetores e o regulador de pressão.',
      'O combustível atravessa o papel plissado, que retém partículas finas. Tem sentido de montagem indicado por seta; montado invertido, solta a sujeira acumulada para o motor.',
      'Entre a bomba (comb.bomba) e a flauta (motor.flauta), na linha de alimentação (comb.linhas).',
      'Entupido, reduz a vazão: o motor falha em alta rotação e subida, mesmo com a bomba boa.',
      'Se a pressão na flauta cai em aceleração e volta em marcha lenta, suspeite do filtro antes da bomba.',
      'Trocar a cada 40 mil km (MAN PDF 195–197), respeitando a seta e com o sistema despressurizado.',
    ),
    symptoms: ['Falha em alta rotação', 'Perda de potência em subidas'],
    causes: ['Elemento saturado', 'Combustível contaminado'],
    care: ['Respeitar a seta de fluxo', 'Despressurizar antes de soltar as conexões'],
    specs: ['man.velas', 'alim.pressao'], refs: [R.MAN195, R.MAN238],
    tags: ['filtro de gasolina', 'filtro de linha', 'filtro de combustível'],
    removable: true,
  },
  {
    id: 'comb.linhas', name: 'Linhas de combustível', popular: 'Canos de gasolina', technical: 'Tubos rígidos e luvas flexíveis de alimentação, retorno e vapores',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Combustível', 'Linhas'],
    location: 'Do tanque, sob o assoalho (lado esquerdo do túnel no desenho), até o cofre do motor.',
    geometry: 'APROXIMADA', geometryNote: 'Existência de alimentação, retorno e vapores INFERIDA (sistema com regulador e canister); traçado reconstruído e DESCONHECIDO.',
    motion: 'Estáticas; fluxo animado de alimentação, retorno e vapores.',
    receives: 'Combustível da bomba e retorno do regulador; vapores do tanque.',
    transmits: 'Combustível à flauta; excesso ao tanque; vapores ao canister.',
    levels: lv(
      'São os tubos que levam a gasolina do tanque ao motor e trazem o excesso de volta, além do tubo de vapores.',
      'Conduzem o combustível sob pressão com segurança, longe do escapamento e protegidos de pedras.',
      'A linha de alimentação trabalha a 3 bar (MAN PDF 238); o regulador na flauta devolve o excesso ao tanque pela linha de retorno, que tem pressão baixa. Trechos flexíveis absorvem o movimento do motor.',
      'Ligam bomba (comb.bomba), filtro (comb.filtro), flauta (motor.flauta), regulador (motor.regulador_pressao), tanque (comb.tanque) e canister (comb.canister).',
      'Corrosão dos tubos, luvas ressecadas e conexões frouxas vazam; tubo amassado restringe a vazão.',
      'Cheiro de gasolina, manchas sob o carro e queda de pressão na flauta indicam vazamento ou restrição.',
      'Inspecionar trechos flexíveis e grampos; nunca usar mangueira comum em linha pressurizada.',
    ),
    symptoms: ['Cheiro de gasolina', 'Gotejamento sob o carro', 'Pressão baixa'],
    causes: ['Luvas ressecadas', 'Tubo corroído ou amassado'],
    care: ['Usar mangueiras próprias para combustível', 'Despressurizar antes de soltar'],
    specs: ['alim.pressao', 'alim.sistema'], refs: [R.MAN238, R.ENG],
    tags: ['tubulação de combustível', 'linha de retorno', 'cano de gasolina', 'mangueira de combustível'],
    removable: true,
  },
  {
    id: 'comb.canister', name: 'Canister', popular: 'Filtro de carvão', technical: 'Recipiente de carvão ativado para retenção dos vapores de combustível',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Emissões evaporativas', 'Canister'],
    location: 'No cofre, lado esquerdo junto ao corta-fogo (posição DESCONHECIDA; adotada no desenho).',
    geometry: 'APROXIMADA', geometryNote: 'Existência CONFIRMADA (MAN PDF 136); posição, forma e volume não documentados.',
    motion: 'Estático.',
    receives: 'Vapores de gasolina do tanque.', transmits: 'Vapores à válvula de purga e daí ao coletor.',
    levels: lv(
      'É um recipiente plástico cheio de carvão ativado, ligado ao tanque e ao coletor de admissão.',
      'Impede que os vapores de gasolina do tanque escapem para a atmosfera, reduzindo poluição e cheiro.',
      'O carvão ativado tem enorme área interna e adsorve os vapores enquanto o carro está parado. Com o motor funcionando, a central abre a válvula de purga e o vácuo do coletor puxa ar através do carvão, levando os vapores para serem queimados.',
      'Recebe do tanque (comb.tanque) e entrega à válvula de purga (comb.valvula_purga).',
      'Carvão saturado ou encharcado (abastecer além do automático) causa cheiro de gasolina e marcha lenta irregular.',
      'Cheiro de combustível no cofre e mistura rica em lenta podem vir do canister; verifique mangueiras soltas.',
      'Não completar o tanque além do desarme da bomba do posto.',
    ),
    symptoms: ['Cheiro de gasolina no cofre', 'Marcha lenta irregular após abastecer'],
    causes: ['Carvão saturado', 'Mangueira solta ou rachada'],
    care: ['Não forçar o abastecimento além do automático'],
    specs: ['alim.emissoes'], refs: [R.MAN136],
    tags: ['cânister', 'filtro de carvão ativado', 'EVAP', 'vapores de combustível'],
    removable: true,
  },
  {
    id: 'comb.valvula_purga', name: 'Eletroválvula de purga do canister', popular: 'Válvula do canister', technical: 'Eletroválvula CANP comandada pela central (pino 22)',
    system: 'alimentacao', path: ['Veículo', 'Alimentação', 'Emissões evaporativas', 'Válvula de purga'],
    location: 'Entre o canister e o coletor de admissão (posição DESCONHECIDA).',
    geometry: 'APROXIMADA', geometryNote: 'Ligação ao pino 22 e resistência 20–30 Ω (par 22 da central – borne 6 do relé) do INJ, condicionada à IAW-1G7. Forma e posição reconstruídas.',
    motion: 'Estática; fluxo de purga com o motor funcionando.',
    receives: 'Vapores do canister; comando elétrico da central.', transmits: 'Vapores ao coletor de admissão.',
    levels: lv(
      'É uma pequena válvula elétrica na mangueira entre o canister e o coletor de admissão.',
      'Controla quando e quanto vapor do canister vai para o motor, sem atrapalhar a mistura.',
      'A central alimenta a bobina da válvula pelo relé duplo e a aciona pelo pino 22, abrindo-a em pulsos. O vácuo do coletor aspira os vapores; a sonda lambda permite à central corrigir a mistura (estratégia exata não documentada).',
      'Entre o canister (comb.canister) e o coletor (motor.coletor_admissao); comandada pela central (ele.ecu) pelo chicote (ele.chicote_motor).',
      'Válvula travada aberta enriquece a lenta e dificulta a partida a quente; travada fechada satura o canister.',
      'Meça a resistência entre o pino 22 da central e o borne 6 do relé: 20 a 30 Ω (INJ). Com a válvula sem alimentação, soprar não deve passar ar.',
      'Verificar mangueiras e conector na autodiagnose dos 40.000 km (MAN PDF 195–197).',
    ),
    symptoms: ['Lenta instável', 'Partida difícil a quente', 'Cheiro de gasolina'],
    causes: ['Bobina aberta', 'Válvula travada', 'Mangueira rachada'],
    care: ['Checar mangueiras na revisão'],
    specs: ['alim.emissoes', 'elet.ecu'], refs: [R.INJ17, R.MAN136, R.MAN195],
    tags: ['CANP', 'válvula de purga', 'eletroválvula do canister', 'solenoide do canister'],
    removable: true,
  },
  // ------------------------------------------------------------------ escape
  {
    id: 'esc.tubo_dianteiro', name: 'Tubo dianteiro do escapamento', popular: 'Tubo do motor', technical: 'Tubo de descida do coletor ao catalisador, com junta flexível e flanges',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Tubo dianteiro'],
    location: 'Da saída do coletor de escape, atrás do motor, descendo até o túnel do assoalho.',
    geometry: 'APROXIMADA', geometryNote: 'Traçado do escapamento DESCONHECIDO (lacuna documental); desenho com flanges, junta flexível e diâmetro adotados.',
    motion: 'Estático; pulsos de gases animados com o motor em combustão.',
    receives: 'Gases quentes do coletor de escape.', transmits: 'Gases ao catalisador.',
    levels: lv(
      'É o primeiro tubo do escapamento, preso ao coletor de escape por flange e prensado por prisioneiros.',
      'Conduz os gases quentes para baixo do carro e abriga a sonda lambda antes do catalisador.',
      'Os gases saem do coletor em pulsos a cada abertura de válvula de escape. A junta flexível absorve o balanço do motor sobre os coxins, evitando trincas.',
      'Liga o coletor (motor.coletor_escape) ao catalisador (esc.catalisador); recebe a sonda lambda (esc.sonda_lambda).',
      'Junta flexível rompida ou flange vazando causa ronco, cheiro de gases no cofre e leitura errada da sonda (ar entrando).',
      'Ruído de escape com o motor frio que diminui ao aquecer indica vazamento em flange; procure fuligem em volta das juntas.',
      'Trocar juntas de flange sempre que desmontar; manter os coxins do escapamento em bom estado.',
    ),
    symptoms: ['Ronco ou estalo na frente do carro', 'Cheiro de escape no cofre'],
    causes: ['Junta flexível rompida', 'Junta de flange queimada', 'Prisioneiros soltos'],
    care: ['Usar juntas novas', 'Evitar impactos em valetas'],
    specs: ['alim.emissoes'], refs: [R.MAN136, R.ENG],
    tags: ['downpipe', 'tubo do motor', 'cano de descarga', 'tubo de descida'],
    removable: true,
  },
  {
    id: 'esc.sonda_lambda', name: 'Sonda lambda aquecida', popular: 'Sonda', technical: 'Sensor de oxigênio HEGO aquecido, 4 fios',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Sonda lambda'],
    location: 'Rosqueada no tubo dianteiro, antes do catalisador (posição APROXIMADA).',
    geometry: 'APROXIMADA', geometryNote: 'Sonda aquecida de 4 fios CORROBORADA (INJ PDF 22 + MAN PDF 136); posição no tubo e forma são reconstrução.',
    motion: 'Estática; sinal animado para a central com a chave ligada.',
    receives: 'Gases de escape; alimentação do aquecimento pelo relé duplo.',
    transmits: 'Sinal de tensão (riqueza da mistura) à central.',
    levels: lv(
      'É um sensor de oxigênio com ponta de cerâmica (zircônia) exposta aos gases de escape e um resistor interno de aquecimento.',
      'Informa à central se a mistura está rica ou pobre, permitindo a correção em malha fechada que mantém o catalisador eficiente.',
      'A zircônia aquecida conduz íons de oxigênio: a diferença de oxigênio entre os gases e o ar de referência gera tensão de cerca de 100 a 900 mV (alta = rica, baixa = pobre). Com o motor a 95 °C em lenta o sinal oscila entre 300 e 600 mV (INJ PDF 22–24). O aquecedor faz a sonda funcionar logo após a partida.',
      'Rosqueada no tubo dianteiro (esc.tubo_dianteiro); fios aos pinos 29, 12 e 17 da central (INJ) e aquecimento pelo relé duplo (ele.rele_duplo).',
      'Sonda contaminada (chumbo, silicone, óleo) ou envelhecida fica lenta: consumo alto, CO fora e código 046. Aquecedor aberto atrasa a malha fechada.',
      'Com o motor quente em lenta, o sinal deve oscilar rapidamente. Sinal travado baixo indica entrada de ar ou sonda ruim; travado alto, mistura rica. Código 046 = falha na sonda lambda (INJ PDF 10).',
      'Não usar silicone de cura acética no motor e evitar combustível adulterado; aplicar antiengripante só na rosca.',
    ),
    symptoms: ['Consumo elevado', 'Marcha lenta irregular', 'Código 046 na autodiagnose'],
    causes: ['Contaminação da cerâmica', 'Aquecedor interrompido', 'Fio danificado pelo calor', 'Entrada de ar no escape'],
    care: ['Evitar combustível adulterado', 'Não bater no sensor'],
    codes: [code('46447841', 'Sonda lambda HEGO', 'Código citado pelo manual EasyCar (INJ PDF 8); conferir na peça.')],
    specs: ['alim.emissoes', 'alim.sistema'], refs: [R.INJ22, R.INJ17, R.INJ10, R.MAN136, R.INJ8],
    tags: ['HEGO', 'sensor de oxigênio', 'sonda O2', 'lambda', 'sensor lambda'],
    removable: true,
  },
  {
    id: 'esc.catalisador', name: 'Catalisador de 3 vias', popular: 'Catalisador', technical: 'Conversor catalítico de três vias com monólito cerâmico e protetor térmico',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Catalisador'],
    location: 'Sob o assoalho, no túnel central.',
    geometry: 'APROXIMADA', geometryNote: 'Catalisador de 3 vias CONFIRMADO (MAN PDF 136); dimensões e posição (L.catalyst) reconstruídas; traçado DESCONHECIDO.',
    motion: 'Estático.',
    receives: 'Gases do tubo dianteiro (CO, HC, NOx).', transmits: 'Gases convertidos (CO₂, H₂O, N₂) ao tubo intermediário.',
    levels: lv(
      'É uma carcaça de aço com um monólito cerâmico em colmeia, revestido de metais nobres (platina, paládio, ródio).',
      'Reduz as emissões de monóxido de carbono, hidrocarbonetos e óxidos de nitrogênio exigidas pela legislação.',
      'Acima de cerca de 300 °C, os metais catalisam três reações ao mesmo tempo: oxidação do CO e dos HC e redução dos NOx. As três só ocorrem juntas com mistura muito perto da estequiométrica, por isso a sonda lambda e a central corrigem a injeção o tempo todo.',
      'Entre o tubo dianteiro (esc.tubo_dianteiro) e o tubo intermediário (esc.tubo_intermediario); depende da malha fechada com a sonda (esc.sonda_lambda).',
      'Falhas de ignição e mistura rica superaquecem e derretem o monólito, entupindo o escape; batidas trincam a cerâmica (chocalho).',
      'Perda de potência progressiva e escape quente demais indicam entupimento; meça a contrapressão. Barulho de chocalho ao bater indica monólito solto.',
      'Corrigir falhas de ignição imediatamente; não empurrar o carro para pegar; usar só gasolina sem chumbo (tipo C, MAN PDF 253).',
    ),
    symptoms: ['Perda de potência', 'Chocalho sob o carro', 'Cheiro de ovo podre'],
    causes: ['Falha de ignição prolongada', 'Mistura rica', 'Impacto', 'Óleo queimando no motor'],
    care: ['Corrigir falhas de vela e cabo logo', 'Evitar impactos em valetas'],
    specs: ['alim.emissoes'], refs: [R.MAN136, R.MAN253],
    tags: ['conversor catalítico', 'cat', 'catalítico', 'três vias'],
    removable: true,
  },
  {
    id: 'esc.tubo_intermediario', name: 'Tubo intermediário do escapamento', popular: 'Cano do meio', technical: 'Tubos entre catalisador, silencioso intermediário e silencioso traseiro, com coxins',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Tubo intermediário'],
    location: 'Sob o assoalho, passando ao lado do tanque e sobre o eixo traseiro (traçado APROXIMADO).',
    geometry: 'APROXIMADA', geometryNote: 'Traçado do escapamento DESCONHECIDO (lacuna documental). Desenho evita o tanque e sobe sobre o eixo de torção.',
    motion: 'Estático.',
    receives: 'Gases do catalisador.', transmits: 'Gases aos silenciosos.',
    levels: lv(
      'São os tubos de aço que levam os gases do catalisador até os silenciosos, presos à carroceria por coxins de borracha.',
      'Conduzem os gases para a traseira, contornando o tanque e a suspensão traseira.',
      'Os coxins de borracha deixam o conjunto oscilar com o motor sem transmitir vibração à carroceria. A curva sobre o eixo traseiro dá folga ao movimento da suspensão.',
      'Do catalisador (esc.catalisador) ao silencioso intermediário (esc.silencioso_intermediario) e ao traseiro (esc.silencioso).',
      'Corrosão por condensação, coxins rompidos e pancadas causam furos, batidas no assoalho e ruído.',
      'Batidas ao passar em lombadas indicam coxim rompido; ruído grave constante indica furo.',
      'Trocar coxins ressecados; inspecionar corrosão nas soldas.',
    ),
    symptoms: ['Batida sob o carro', 'Ronco grave'],
    causes: ['Coxim rompido', 'Corrosão'],
    care: ['Inspecionar coxins na revisão'],
    specs: ['alim.emissoes'], refs: [R.ENG],
    tags: ['cano do meio', 'tubo intermediário', 'escapamento do meio'],
    removable: true,
  },
  {
    id: 'esc.silencioso_intermediario', name: 'Silencioso intermediário', popular: 'Abafador do meio', technical: 'Câmara de atenuação cilíndrica no tubo intermediário',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Silencioso intermediário'],
    location: 'Sob o assoalho, logo atrás do catalisador (posição APROXIMADA).',
    geometry: 'APROXIMADA', geometryNote: 'Existência de mais de um silencioso INFERIDA (comum na família, não documentada para o EDX); forma e posição reconstruídas.',
    motion: 'Estático.',
    receives: 'Gases do tubo intermediário.', transmits: 'Gases ao silencioso traseiro.',
    levels: lv(
      'É uma câmara cilíndrica de aço no meio do escapamento, com tubos perfurados e material absorvente.',
      'Reduz parte do ruído do escape, principalmente as frequências mais altas, antes do silencioso traseiro.',
      'As ondas de pressão dos pulsos de escape se expandem, refletem e se cancelam parcialmente nas câmaras; o material fibroso transforma energia sonora em calor.',
      'Faz parte da linha entre o tubo intermediário (esc.tubo_intermediario) e o silencioso traseiro (esc.silencioso).',
      'Corrosão interna solta os defletores (chocalho) e furos aumentam o ruído.',
      'Bata com a mão (escape frio): chocalho indica defletor solto.',
      'Inspeção visual de corrosão a cada revisão.',
    ),
    symptoms: ['Chocalho', 'Aumento de ruído'],
    causes: ['Corrosão interna'], care: ['Inspecionar corrosão'],
    specs: ['alim.emissoes'], refs: [R.ENG],
    tags: ['abafador', 'pré-silencioso', 'ressonador', 'panela do meio'],
    removable: true,
  },
  {
    id: 'esc.silencioso', name: 'Silencioso traseiro', popular: 'Panela do escapamento', technical: 'Silencioso traseiro oval transversal com câmaras e tubos perfurados',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Silencioso traseiro'],
    location: 'Atrás do eixo traseiro, sob o porta-malas (L.muffler).',
    geometry: 'APROXIMADA', geometryNote: 'Posição adotada no layout; forma oval transversal, dimensões e entradas/saídas reconstruídas.',
    motion: 'Estático.',
    receives: 'Gases do tubo intermediário.', transmits: 'Gases ao tubo final.',
    levels: lv(
      'É o maior silencioso do escapamento, uma caixa oval de aço com câmaras internas.',
      'Abaixa o ruído do escape ao nível legal e confortável sem criar contrapressão excessiva.',
      'Combina câmaras de expansão, tubos perfurados e ressonadores que fazem as ondas sonoras se cancelarem; a perda de carga precisa ser pequena para não roubar potência.',
      'Recebe do tubo intermediário (esc.tubo_intermediario) e entrega ao tubo final (esc.tubo_final).',
      'Por trabalhar mais frio, acumula água condensada e corrói por dentro; furos aumentam o ronco.',
      'Ronco crescente e fuligem em pontos da carcaça indicam furos; gotejar água na ponteira após a partida é normal (condensação).',
      'Rodar trajetos longos de vez em quando evapora a água acumulada.',
    ),
    symptoms: ['Ronco alto', 'Fuligem na carcaça'],
    causes: ['Corrosão por condensação', 'Coxins rompidos'],
    care: ['Fazer trajetos longos periodicamente'],
    specs: ['alim.emissoes'], refs: [R.ENG],
    tags: ['panela', 'abafador traseiro', 'silencioso', 'escapamento traseiro'],
    removable: true,
  },
  {
    id: 'esc.tubo_final', name: 'Tubo final (ponteira)', popular: 'Ponteira', technical: 'Tubo de saída do silencioso traseiro com ponteira',
    system: 'escape', path: ['Veículo', 'Escapamento', 'Tubo final'],
    location: 'Saída sob o para-choque traseiro, lado direito no desenho (APROXIMADO).',
    geometry: 'APROXIMADA', geometryNote: 'Lado e forma da saída não documentados; reconstrução.',
    motion: 'Estático; pluma de gases animada.',
    receives: 'Gases do silencioso traseiro.', transmits: 'Gases à atmosfera, atrás do carro.',
    levels: lv(
      'É o trecho final do escapamento, que sai do silencioso e termina na ponteira.',
      'Leva os gases para fora da carroceria, atrás do para-choque, longe da cabine.',
      'A posição da saída evita que os gases entrem pela tampa traseira ou se acumulem sob o carro.',
      'Ligado ao silencioso traseiro (esc.silencioso).',
      'Ponteira amassada restringe a saída; fumaça azul indica óleo queimando, branca persistente indica líquido de arrefecimento e preta indica mistura rica.',
      'Observe a cor da fumaça e a fuligem na ponteira: fuligem preta e seca sugere mistura rica; oleosa, consumo de óleo.',
      'Manter livre de amassados e obstruções.',
    ),
    symptoms: ['Fumaça anormal', 'Fuligem excessiva'],
    causes: ['Mistura rica', 'Consumo de óleo'], care: ['Observar a cor da fumaça'],
    specs: ['alim.emissoes'], refs: [R.ENG],
    tags: ['ponteira', 'rabicho', 'saída do escapamento', 'tubo final'],
    removable: true,
  },
  // ------------------------------------------------------------------ elétrica
  {
    id: 'ele.bateria', name: 'Bateria', popular: 'Bateria', technical: 'Acumulador chumbo-ácido 12 V, 32 Ah / 160 A (EDX sem A/C)',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Bateria'],
    location: 'Lado esquerdo do cofre, à frente do reservatório do freio (MAN PDF 201).',
    geometry: 'APROXIMADA', geometryNote: 'Lado esquerdo do cofre (MAN PDF 201, APROXIMADA) e capacidade 32 Ah / 160 A (MAN PDF 247, CONFIRMADA); dimensões da caixa adotadas.',
    motion: 'Estática; corrente animada na partida, com a chave ligada e na recarga.',
    receives: 'Corrente de recarga do alternador.',
    transmits: 'Energia ao motor de partida, à central de fusíveis e a todo o sistema 12 V.',
    levels: lv(
      'É o acumulador de energia elétrica do carro: seis elementos de chumbo e ácido em série, totalizando 12 V nominais.',
      'Fornece a corrente alta do motor de partida e alimenta o sistema com o motor desligado; também estabiliza a tensão do alternador.',
      'Na descarga, o ácido sulfúrico reage com as placas formando sulfato de chumbo e liberando elétrons; na carga, o alternador inverte a reação. O sistema é 12 V com negativo à massa (MAN PDF 247). 32 Ah indica a carga armazenada e 160 A a corrente de partida a frio.',
      'Polo positivo ao motor de partida e à central de fusíveis (ele.cabos_bateria); negativo à massa pela carroceria e pelo câmbio (ele.aterramentos); recarregada pelo alternador (motor.alternador).',
      'Placas sulfatadas, terminais oxidados e fuga de corrente descarregam a bateria; com tensão baixa a central registra o código 057 (tensão fora da faixa, INJ PDF 10).',
      'Em repouso deve ter cerca de 12,6 V; na partida não deve cair muito abaixo de 10 V; com o motor funcionando o alternador eleva para perto de 14 V. Teste de carga confirma o estado.',
      'Manter terminais limpos e apertados; ao desligar, soltar primeiro o negativo. Trocar por bateria de mesma capacidade (32 Ah no EDX; 40 Ah com A/C, MAN PDF 247).',
    ),
    symptoms: ['Partida lenta', 'Luzes fracas', 'Código 057 na autodiagnose'],
    causes: ['Bateria envelhecida (sulfatação)', 'Terminais oxidados', 'Alternador sem carga', 'Fuga de corrente'],
    care: ['Limpar terminais', 'Desligar primeiro o negativo', 'Não deixar consumidores ligados com o motor parado'],
    specs: ['elet.sistema', 'elet.bateria', 'carr.cofre'], refs: [R.MAN247, R.MAN201, R.INJ10],
    tags: ['acumulador', 'bateria 12 V', 'bateria 32 Ah'],
    removable: true,
  },
  {
    id: 'ele.cabos_bateria', name: 'Cabos da bateria', popular: 'Cabos da bateria', technical: 'Cabo positivo da partida, alimentação da central de fusíveis, cabo B+ do alternador e cabo negativo',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Cabos da bateria'],
    location: 'Dos polos da bateria ao motor de partida, à central de fusíveis, ao alternador e ao câmbio.',
    geometry: 'APROXIMADA', geometryNote: 'Ligações típicas de sistema 12 V negativo à massa; traçado, bitolas e pontos de fixação reconstruídos (esquema elétrico completo não disponível).',
    motion: 'Estáticos; corrente animada (partida em fluxo grosso, recarga do alternador).',
    receives: 'Energia da bateria; recarga do alternador.', transmits: 'Corrente ao motor de partida e à central de fusíveis.',
    levels: lv(
      'São os cabos grossos de cobre que ligam a bateria ao motor de partida, à central de fusíveis, ao alternador e à massa.',
      'Conduzem correntes altas com pouca queda de tensão; o cabo da partida chega a centenas de ampères.',
      'A queda de tensão num cabo é corrente × resistência: por isso o cabo da partida é grosso e curto. O motor de partida (0,8/0,9 kW, MAN PDF 248) exige a maior corrente do carro. O alternador de 65 A (MAN PDF 248) recarrega a bateria pelo cabo B+.',
      'Ligam bateria (ele.bateria), motor de partida (motor.motor_partida), central de fusíveis (ele.central_fusiveis), alternador (motor.alternador) e câmbio (cam.carcaca).',
      'Terminais oxidados ou frouxos causam partida falhando com estalo do automático, luzes piscando e carga deficiente.',
      'Meça a queda de tensão durante a partida entre o polo e o terminal do motor de partida: acima de cerca de 0,5 V indica mau contato.',
      'Limpar e apertar terminais; aplicar protetor após o aperto.',
    ),
    symptoms: ['Estalo e partida falhando', 'Terminal esquentando', 'Zinabre nos polos'],
    causes: ['Terminal oxidado', 'Cabo rompido por dentro', 'Fixação frouxa'],
    care: ['Inspecionar terminais na revisão'],
    specs: ['elet.sistema', 'elet.partida', 'elet.alternador'], refs: [R.MAN247, R.MAN248],
    tags: ['cabo positivo', 'cabo negativo', 'cabo da partida', 'cabo do alternador', 'B+'],
    removable: true,
  },
  {
    id: 'ele.aterramentos', name: 'Aterramentos (massa)', popular: 'Fio terra', technical: 'Cordoalhas motor/câmbio–carroceria, cabeçote–corta-fogo e negativo–carroceria',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Aterramentos'],
    location: 'Entre câmbio e longarina esquerda, cabeçote e corta-fogo, negativo e caixa de roda (pontos APROXIMADOS).',
    geometry: 'APROXIMADA', geometryNote: 'Sistema negativo à massa CONFIRMADO (MAN PDF 247); quantidade e pontos de aterramento reconstruídos.',
    motion: 'Estáticos.',
    receives: 'Corrente de retorno de todos os consumidores.', transmits: 'Retorno ao polo negativo da bateria.',
    levels: lv(
      'São cordoalhas e cabos que ligam motor, câmbio e carroceria ao polo negativo da bateria.',
      'Fecham o circuito elétrico de todos os componentes: no sistema negativo à massa, a carroceria e o bloco são o "fio de volta".',
      'O motor fica apoiado em coxins de borracha, que isolam; sem a cordoalha a corrente de retorno da partida e dos sensores procuraria caminhos indevidos (cabos de acelerador, embreagem). Sensores de baixa tensão são muito sensíveis a diferenças de potencial entre massas.',
      'Ligam bloco/câmbio (motor.bloco, cam.carcaca) e carroceria (est.longarinas) à bateria (ele.bateria).',
      'Massa oxidada causa sintomas estranhos: partida fraca, leituras erradas de sensores, marcha lenta instável e lâmpadas fracas.',
      'Meça a queda de tensão entre bloco e negativo da bateria durante a partida (deve ser baixa). A central exige 0 Ω entre os pinos 17/34 e a massa (INJ PDF 17–20).',
      'Limpar e apertar os pontos de massa quando houver falha elétrica intermitente.',
    ),
    symptoms: ['Falhas intermitentes de injeção', 'Partida fraca', 'Lâmpadas oscilando'],
    causes: ['Cordoalha rompida', 'Ponto de massa oxidado'],
    care: ['Verificar após trocas de motor ou câmbio'],
    specs: ['elet.sistema'], refs: [R.MAN247, R.INJ17],
    tags: ['massa', 'terra', 'cordoalha', 'fio terra', 'negativo'],
    removable: true,
  },
  {
    id: 'ele.central_fusiveis', name: 'Central de fusíveis do cofre', popular: 'Caixa de fusíveis do motor', technical: 'Porta-fusíveis de alta corrente: 30 A injeção/Fiat CODE, 40 A ignição, 50 A, 60 A, 30 A eletroventilador',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Central de fusíveis do cofre'],
    location: 'Lado esquerdo do cofre, junto à bateria (L.fuseBox, APROXIMADA).',
    geometry: 'APROXIMADA', geometryNote: 'Valores dos fusíveis CONFIRMADOS (MAN PDF 181) — 30 A injeção/Fiat CODE, 40 A ignição, 50 A, 60 A, 30 A eletroventilador (40 A com A/C); demais posições não lidas. Forma e posição reconstruídas; cores pelo padrão comercial.',
    motion: 'Estática.',
    receives: 'Positivo direto da bateria.', transmits: 'Alimentação protegida ao relé duplo, ao eletroventilador e aos demais circuitos.',
    levels: lv(
      'É uma caixa plástica no cofre com os fusíveis de alta corrente, ligada direto ao positivo da bateria.',
      'Protege os chicotes contra curto-circuito: o fusível se rompe antes que o fio esquente e pegue fogo.',
      'O fusível é um elo calibrado que funde quando a corrente passa do valor por tempo suficiente (efeito Joule). No EDX: 30 A para injeção/Fiat CODE, 40 A para ignição, 50 A, 60 A e 30 A para o eletroventilador (MAN PDF 181).',
      'Recebe o cabo positivo (ele.cabos_bateria) e alimenta o relé duplo (ele.rele_duplo) e o relé da ventoinha (ele.rele_ventoinha).',
      'Fusível queimado corta o circuito inteiro: o de 30 A da injeção deixa o motor sem partida; o do eletroventilador provoca superaquecimento no trânsito.',
      'Teste a continuidade com multímetro ou lâmpada de teste; fusível que queima de novo indica curto no circuito, não fusível fraco.',
      'Substituir sempre por fusível de mesma amperagem; manter a tampa fechada contra água.',
    ),
    symptoms: ['Motor sem partida e sem ruído da bomba', 'Ventoinha não liga'],
    causes: ['Curto no chicote', 'Consumidor travado', 'Terminal oxidado'],
    care: ['Nunca aumentar a amperagem', 'Manter a tampa fechada'],
    specs: ['elet.fusiveis', 'elet.sistema'], refs: [R.MAN181, R.MAN201],
    tags: ['caixa de fusíveis', 'maxi-fusíveis', 'fusível 30 A', 'fusível da injeção'],
    removable: true,
  },
  {
    id: 'ele.rele_duplo', name: 'Relé duplo da injeção', popular: 'Relé da bomba', technical: 'Relé duplo de potência da IAW-1G7: alimenta central, injetores, bobinas, sonda, canister e bomba',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Injeção eletrônica', 'Relé duplo'],
    location: 'Posição DESCONHECIDA; desenhado no corta-fogo, perto da central.',
    geometry: 'APROXIMADA', geometryNote: 'Funções e bornes do INJ (PDF 17–20), condicionados à IAW-1G7. Posição DESCONHECIDA (lacuna documental); forma reconstruída.',
    motion: 'Estático; energia animada com a chave ligada.',
    receives: '12 V do fusível de 30 A; comando da central (pinos 4 e 23).',
    transmits: 'Alimentação à central (pino 35), injetores, bobinas, aquecimento da sonda, válvula do canister e bomba.',
    levels: lv(
      'É um relé com dois contatos de potência num só corpo, dedicado ao sistema de injeção e ignição.',
      'Liga a alimentação da central e dos atuadores com a chave e mantém a bomba funcionando só quando a central manda, evitando bombear combustível com o motor parado.',
      'Um primeiro estágio alimenta a central e os atuadores com a chave ligada; o segundo é comandado pela central, que aterra a bobina do relé. Bornes de potência alimentam injetores, bobinas, central, sonda e canister (bornes 4, 13, 1, 6, INJ PDF 17–20); a alimentação da bomba pelo relé é INFERIDA.',
      'Recebe da central de fusíveis (ele.central_fusiveis), é comandado pela central (ele.ecu) e alimenta o chicote (ele.chicote_motor) e a bomba (ele.fiacao_bomba).',
      'Relé com contato queimado deixa o motor sem partida ou morrendo de repente; solda fria interna causa falhas intermitentes. Tensão baixa pode gerar o código 057.',
      'Com a chave ligada deve haver ≥ 11,5 V no pino 35 e no pino 4 da central (INJ PDF 17–20). Ouça o clique do relé e o funcionamento da bomba por alguns segundos.',
      'Ao trocar, usar relé de mesma especificação; limpar o soquete.',
    ),
    symptoms: ['Motor não pega e a bomba não funciona', 'Motor morre de repente e volta'],
    causes: ['Contato queimado', 'Solda interna trincada', 'Soquete oxidado'],
    care: ['Ter um relé de reserva para teste por substituição'],
    codes: [code('7767971', 'Relé duplo', 'Código citado pelo manual EasyCar (INJ PDF 8); conferir na peça.')],
    specs: ['elet.ecu', 'elet.fusiveis', 'alim.sistema'], refs: [R.INJ17, R.INJ8, R.INJ10],
    tags: ['relé duplo', 'relé da injeção', 'relé principal', 'relé da bomba'],
    removable: true,
  },
  {
    id: 'ele.rele_ventoinha', name: 'Relé do eletroventilador', popular: 'Relé da ventoinha', technical: 'Relé de potência do eletroventilador e fiação até o motor e o interruptor térmico',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Relé do eletroventilador'],
    location: 'Frente esquerda do cofre, perto da central de fusíveis (posição DESCONHECIDA).',
    geometry: 'APROXIMADA', geometryNote: 'Uso de relé e ligação ao interruptor térmico INFERIDOS; posição e fiação reconstruídas.',
    motion: 'Estático; energia animada quando a ventoinha liga.',
    receives: 'Alimentação do fusível de 30 A; comando do interruptor térmico.', transmits: '12 V ao motor do eletroventilador.',
    levels: lv(
      'É um relé que liga o motor do eletroventilador quando recebe o comando do interruptor térmico.',
      'Poupa o interruptor térmico de conduzir a corrente alta do motor, que gastaria seus contatos.',
      'Uma pequena corrente na bobina do relé cria um campo magnético que fecha o contato de potência. Assim um contato pequeno controla um motor de dezenas de ampères.',
      'Recebe do fusível de 30 A (ele.central_fusiveis), é comandado pelo interruptor térmico (arr.interruptor_termico) e alimenta a ventoinha (arr.ventoinha).',
      'Contato queimado deixa a ventoinha parada; contato colado a mantém ligada e descarrega a bateria.',
      'Com o interruptor em ponte, deve-se ouvir o clique e a ventoinha ligar; meça 12 V na saída.',
      'Teste por substituição e limpeza do soquete.',
    ),
    symptoms: ['Ventoinha não liga', 'Ventoinha não desliga'],
    causes: ['Relé queimado', 'Soquete oxidado'], care: ['Testar ao diagnosticar superaquecimento'],
    specs: ['elet.fusiveis', 'arref.sistema'], refs: [R.MAN181, R.MAN240],
    tags: ['relé da ventoinha', 'relé do eletroventilador', 'relé do radiador'],
    removable: true,
  },
  {
    id: 'ele.ecu', name: 'Central de injeção e ignição IAW-1G7', popular: 'Módulo de injeção', technical: 'Unidade de comando Magneti Marelli IAW-1G7 (MC), conector de 35 vias',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Injeção eletrônica', 'Central IAW-1G7'],
    location: 'No cofre, presa à parede corta-fogo; posição exata DESCONHECIDA (adotada em L.ecu).',
    geometry: 'APROXIMADA', geometryNote: 'Conector de 35 vias e montagem na parede corta-fogo segundo o INJ; posição exata DESCONHECIDA; carcaça e dimensões reconstruídas.',
    motion: 'Estática; sinais animados entrando (sensores) e saindo (comandos).',
    receives: 'Alimentação pelo relé duplo (pino 35); sinais de rotação (11/28), MAP (32), TPS (30), ECT (13), ACT (31), sonda (29/12/17) e detonação.',
    transmits: 'Comando dos injetores (18: banco 1-4; 25: banco 2-3), das bobinas (1 e 19), do IAC (2/3/20/21), do canister (22) e do relé duplo (4/23).',
    levels: lv(
      'É o computador do motor: um circuito com microprocessador e memórias numa caixa de alumínio, com um conector de 35 vias.',
      'Decide, a cada rotação, quanto combustível injetar e quando soltar a faísca, integrando injeção e ignição (MAN PDF 238).',
      'Calcula a massa de ar pela pressão do coletor, temperatura do ar e rotação (speed-density, INJ PDF 32) e consulta mapas para o tempo de injeção e o avanço. Os injetores abrem em dois bancos, semi-sequencial (pino 18 para 1-4 e 25 para 2-3); as bobinas de centelha perdida são comandadas pelos pinos 1 e 19. A sonda lambda fecha a malha corrigindo a mistura.',
      'Ligada pelo conector de 35 vias ao chicote do motor (ele.chicote_motor), alimentada e protegida pelo relé duplo (ele.rele_duplo) e aterrada pelos pinos 17 e 34.',
      'Falhas reais da central são raras: costumam vir de alimentação ou massa ruins, umidade ou partida com bateria auxiliar invertida. Códigos internos: 091 parâmetros auto-adaptativos, 093 RAM, 095 ROM, 097 EEPROM, 099 microprocessador (INJ PDF 10).',
      'Leia a autodiagnose: 015/016 injetores 1-4/2-3, 018/021 bobinas, 035 IAC, 038 TPS, 042 MAP, 046 sonda, 049 ECT, 053 ACT, 057 tensão da bateria, 063 detonação, 067 rotação (INJ PDF 10). Antes de condenar a central, confira ≥ 11,5 V no pino 35 e 0 Ω dos pinos 17 e 34 à massa (INJ PDF 17–20).',
      'Autodiagnose de injeção/ignição a cada 40.000 km (MAN PDF 195–197). Desligar a bateria antes de soltar o conector e nunca fazer solda elétrica com a central ligada.',
    ),
    symptoms: ['Luz de injeção acesa', 'Motor sem partida com bomba e faísca ausentes', 'Funcionamento em emergência'],
    causes: ['Alimentação ou massa deficiente', 'Umidade no conector', 'Picos de tensão'],
    care: ['Desligar a bateria antes de mexer no conector', 'Não lavar o cofre com jato forte sobre a central'],
    codes: [code('46530990', 'Módulo de comando IAW-1G7', 'Código citado pelo manual EasyCar (INJ PDF 8); ficha MY98 cita 1G7SD/10 (DIS PDF 125). Conferir etiqueta.')],
    specs: ['elet.ecu', 'alim.sistema', 'alim.injetores', 'alim.dosagem', 'ign.sistema', 'ign.bobinas'],
    refs: [R.INJ17, R.INJ10, R.INJ8, R.INJ32, R.MAN238, R.MAN195, R.DIS125],
    tags: ['módulo de injeção', 'centralina', 'MC', 'UCE', 'ECU', 'IAW-1G7', 'computador de bordo', 'cérebro'],
    removable: true,
  },
  {
    id: 'ele.chicote_motor', name: 'Chicote do motor', popular: 'Fiação da injeção', technical: 'Chicote da IAW-1G7: tronco, ramais e conectores até sensores e atuadores; alimentação do relé duplo',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Injeção eletrônica', 'Chicote do motor'],
    location: 'Da central no corta-fogo, sobre o motor e ao longo do coletor de admissão, com ramais a cada sensor e atuador.',
    geometry: 'APROXIMADA',
    geometryNote: 'Ligações por pino do INJ (PDF 17–39). Traçado, posição dos conectores e localização de MAP, ECT, KS, bobinas e relé são DESCONHECIDOS; os ramais terminam nas peças do módulo motor quando encontradas, senão em posições adotadas. O ramal do ACT (pino 31) termina no coletor.',
    motion: 'Estático; sinais animados: sensores → central (ciano) e central → atuadores (ciano), energia (branco-amarelo).',
    receives: 'Potência do relé duplo e comandos da central.', transmits: 'Sinais dos sensores à central e comandos aos atuadores.',
    levels: lv(
      'É o conjunto de fios, protegido por conduítes, que liga a central a todos os sensores e atuadores do motor, com conectores travados em cada ponta.',
      'Leva energia e informação: sinais fracos dos sensores até a central e correntes de comando até injetores, bobinas e motor de passo.',
      'Sensores recebem 5 V de referência (pino 14 para TPS e MAP) e massa comum (pino 16) e devolvem uma tensão proporcional (MAP 32, TPS 30, ECT 13, ACT 31). Os atuadores recebem 12 V do relé duplo e a central os aciona aterrando o outro fio (injetores 18/25, bobinas 1/19, IAC 2/3/20/21, canister 22). O sensor de rotação gera sinal próprio nos pinos 11 e 28 (INJ PDF 17–39).',
      'Liga a central (ele.ecu) a MAP, TPS, IAC, ECT, sensor de rotação, detonação, sonda lambda, 4 injetores, 2 bobinas e válvula do canister; recebe potência do relé duplo (ele.rele_duplo).',
      'Fios partidos por vibração ou calor do escape, conectores oxidados e pinos frouxos causam falhas intermitentes e códigos de sensor.',
      'Meça continuidade pino a pino com o conector da central solto. Valores de referência do INJ: ESS 570–790 Ω (11–28), injetor 15–17 Ω (7–9 Ω por banco), bobina 0,5–0,6 Ω no primário, IAC 40–60 Ω por bobina (2–20 e 3–21), TPS 0,45–0,75 V em lenta e 4,0–5,0 V em plena, MAP ≈ 4,1 V a 0 bar e 0,9 V a −0,6 bar. Códigos: 015, 016, 018, 021, 035, 038, 042, 046, 049, 053, 063, 067.',
      'Manter o chicote preso longe do coletor de escape; não puxar pelos fios; limpar conectores com produto próprio.',
    ),
    symptoms: ['Falhas intermitentes', 'Códigos de sensores diferentes ao mexer no chicote', 'Motor morrendo em buracos'],
    causes: ['Fio partido', 'Conector oxidado', 'Isolamento derretido pelo escape'],
    care: ['Não puxar conectores pelos fios', 'Fixar o chicote nas presilhas originais'],
    specs: ['elet.ecu', 'alim.injetores', 'ign.bobinas', 'alim.dosagem'], refs: [R.INJ17, R.INJ32, R.INJ37, R.INJ22, R.INJ10],
    tags: ['fiação do motor', 'chicote da injeção', 'chicote elétrico', 'conectores', 'fios'],
    removable: true,
  },
  {
    id: 'ele.fiacao_bomba', name: 'Fiação da bomba de combustível', popular: 'Fio da bomba', technical: 'Circuito de alimentação da bomba imersa a partir do relé duplo',
    system: 'eletrica', path: ['Veículo', 'Elétrica', 'Injeção eletrônica', 'Fiação da bomba'],
    location: 'Do relé duplo, atravessando o corta-fogo, sob o carpete pela lateral direita até o flange da bomba.',
    geometry: 'APROXIMADA', geometryNote: 'Alimentação da bomba pelo relé duplo INFERIDA (padrão do sistema); traçado e passa-fios reconstruídos.',
    motion: 'Estática; energia animada quando a simulação liga a bomba.',
    receives: '12 V do relé duplo.', transmits: 'Alimentação ao motor da bomba imersa.',
    levels: lv(
      'É o par de fios que leva energia do relé duplo, no cofre, até a bomba dentro do tanque, atravessando a cabine.',
      'Alimenta a bomba só quando a central autoriza, por segurança em caso de colisão ou motor parado.',
      'A bomba consome alguns ampères continuamente; mau contato aumenta a resistência, reduz a tensão na bomba e, com ela, a pressão de combustível.',
      'Do relé duplo (ele.rele_duplo) à bomba (comb.bomba).',
      'Conector do flange oxidado ou fio rompido sob o banco deixam a bomba muda ou intermitente.',
      'Com a chave ligada meça a tensão no conector da bomba nos primeiros segundos; compare com a tensão da bateria.',
      'Ao remover o banco traseiro, verificar o conector e o passa-fio.',
    ),
    symptoms: ['Bomba não funciona', 'Falha intermitente ao passar em buracos'],
    causes: ['Conector oxidado', 'Fio rompido'], care: ['Inspecionar ao acessar a bomba'],
    specs: ['alim.bomba', 'elet.sistema'], refs: [R.INJ17, R.MAN238],
    tags: ['fio da bomba', 'alimentação da bomba', 'chicote traseiro'],
    removable: true,
  },
];

// =====================================================================================
// Relações e dependências de montagem
// =====================================================================================
const rel = (from: string, to: string, kind: Relation['kind'], label: string, status: Status = 'CONFIRMADA'): Relation => ({ from, to, kind, label, status });

const RELATIONS: Relation[] = [
  // arrefecimento — fluido (sentido do escoamento)
  rel('motor.bomba_agua', 'arr.passagens', 'fluido', 'Bomba centrífuga empurra o líquido para as camisas do bloco (MAN PDF 240)'),
  rel('arr.passagens', 'arr.termostato', 'fluido', 'Líquido aquecido sobe ao cabeçote e chega à caixa da termostática', 'INFERIDA'),
  rel('arr.termostato', 'arr.mangueira_superior', 'fluido', 'Válvula aberta: líquido segue ao radiador'),
  rel('arr.mangueira_superior', 'arr.radiador', 'fluido', 'Entrada no tanque do radiador'),
  rel('arr.radiador', 'arr.mangueira_inferior', 'fluido', 'Líquido resfriado sai pelo tanque oposto'),
  rel('arr.mangueira_inferior', 'motor.bomba_agua', 'fluido', 'Retorno à sucção da bomba'),
  rel('arr.termostato', 'motor.bomba_agua', 'fluido', 'Válvula fechada: by-pass direto à bomba, sem passar pelo radiador (MAN PDF 240)'),
  rel('arr.termostato', 'arr.mangueiras_aquecedor', 'fluido', 'Derivação ao aquecedor da cabine', 'INFERIDA'),
  rel('arr.mangueiras_aquecedor', 'arr.aquecedor', 'fluido', 'Ida ao radiador do aquecedor pelo corta-fogo', 'INFERIDA'),
  rel('arr.aquecedor', 'motor.bomba_agua', 'fluido', 'Retorno pela mangueira e pelo tubo metálico até a bomba (traçado APROXIMADO)', 'INFERIDA'),
  rel('arr.radiador', 'arr.mangueira_expansao', 'fluido', 'Respiro: bolhas e excesso de volume sobem ao reservatório', 'INFERIDA'),
  rel('arr.mangueira_expansao', 'arr.reservatorio', 'fluido', 'Chegada do respiro ao reservatório', 'INFERIDA'),
  rel('arr.reservatorio', 'arr.mangueira_inferior', 'fluido', 'Reposição pela sucção da bomba (ponto de ligação APROXIMADO)', 'INFERIDA'),
  rel('motor.junta_cabecote', 'arr.passagens', 'funcional', 'Furos da junta comunicam bloco e cabeçote e vedam o líquido', 'INFERIDA'),
  rel('arr.ventoinha', 'arr.radiador', 'funcional', 'Força o ar através da colmeia'),
  rel('arr.interruptor_termico', 'ele.rele_ventoinha', 'eletrica', 'Fecha o comando do relé quando o líquido esquenta (92 ± 2 °C liga / 87 ± 2 °C desliga, ficha MY98)', 'INFERIDA'),
  rel('ele.rele_ventoinha', 'arr.ventoinha', 'eletrica', 'Alimenta o motor do eletroventilador', 'INFERIDA'),
  rel('ele.central_fusiveis', 'ele.rele_ventoinha', 'eletrica', 'Fusível de 30 A do eletroventilador (MAN PDF 181)'),
  rel('arr.radiador', 'est.travessa_radiador', 'fisica', 'Apoiado em coxins na travessa do radiador', 'INFERIDA'),
  rel('arr.interruptor_termico', 'arr.radiador', 'fisica', 'Rosqueado no tanque do radiador (posição APROXIMADA)', 'INFERIDA'),
  rel('arr.ventoinha', 'arr.radiador', 'fisica', 'Defletor preso ao radiador', 'INFERIDA'),
  rel('arr.passagens', 'motor.bloco', 'fisica', 'Camisas d\'água fundidas no bloco', 'INFERIDA'),
  rel('arr.passagens', 'motor.cabecote', 'fisica', 'Câmaras d\'água do cabeçote', 'INFERIDA'),
  rel('arr.termostato', 'motor.cabecote', 'fisica', 'Caixa fixada na saída de água do cabeçote (lado DESCONHECIDO)', 'DESCONHECIDA'),
  rel('arr.mangueiras_aquecedor', 'est.corta_fogo', 'fisica', 'Atravessam o corta-fogo por passa-mangueiras', 'INFERIDA'),
  rel('arr.aquecedor', 'carr.painel', 'fisica', 'Dentro da caixa de ventilação sob o painel', 'INFERIDA'),
  rel('arr.reservatorio', 'est.caixas_roda', 'fisica', 'Fixado junto à caixa de roda direita (posição APROXIMADA)', 'APROXIMADA'),
  rel('motor.sensor_temperatura', 'ele.ecu', 'eletrica', 'Sinal ECT no pino 13, comum no pino 16 (INJ, condicionado à IAW-1G7)'),
  // lubrificação
  rel('motor.bomba_oleo', 'motor.filtro_oleo', 'fluido', 'Bomba de engrenagens envia o óleo ao filtro de vazão total (MAN PDF 240)'),
  rel('motor.filtro_oleo', 'lub.galerias', 'fluido', 'Óleo filtrado entra na galeria principal', 'INFERIDA'),
  rel('lub.galerias', 'motor.bronzinas', 'fluido', 'Derivações levam óleo sob pressão aos 5 mancais', 'INFERIDA'),
  rel('lub.galerias', 'motor.virabrequim', 'fluido', 'Furos do virabrequim levam o óleo dos munhões aos moentes das bielas', 'INFERIDA'),
  rel('lub.galerias', 'motor.comando', 'fluido', 'Subida ao cabeçote lubrifica mancais e cames do comando', 'INFERIDA'),
  rel('lub.galerias', 'motor.tuchos', 'fluido', 'Óleo do cabeçote lubrifica tuchos e hastes de válvula', 'INFERIDA'),
  rel('lub.galerias', 'motor.carter', 'fluido', 'Retorno por gravidade ao cárter', 'INFERIDA'),
  rel('lub.galerias', 'motor.bloco', 'fisica', 'Canais no bloco e no cabeçote', 'INFERIDA'),
  rel('lub.vareta', 'motor.carter', 'funcional', 'Mede o nível de óleo do cárter: MIN–MAX ≈ 1 L (MAN PDF 204–205)'),
  rel('lub.vareta', 'motor.bloco', 'fisica', 'Tubo-guia fixado no bloco (posição APROXIMADA)', 'APROXIMADA'),
  // alimentação
  rel('comb.tanque', 'comb.bomba', 'fluido', 'Bomba imersa aspira pelo pré-filtro (MAN PDF 238)'),
  rel('comb.bomba', 'comb.linhas', 'fluido', 'Linha de alimentação pressurizada'),
  rel('comb.linhas', 'comb.filtro', 'fluido', 'Passagem pelo filtro de combustível', 'INFERIDA'),
  rel('comb.filtro', 'motor.flauta', 'fluido', 'Combustível filtrado chega à flauta a 3 bar (MAN PDF 238)'),
  rel('motor.regulador_pressao', 'comb.tanque', 'fluido', 'Excesso volta ao tanque pela linha de retorno', 'INFERIDA'),
  rel('comb.tanque', 'comb.canister', 'fluido', 'Vapores retidos no carvão ativado (MAN PDF 136)'),
  rel('comb.canister', 'comb.valvula_purga', 'fluido', 'Vapores aguardam a purga', 'INFERIDA'),
  rel('comb.valvula_purga', 'motor.coletor_admissao', 'fluido', 'Purga: vácuo do coletor aspira os vapores para queima', 'INFERIDA'),
  rel('ele.ecu', 'comb.valvula_purga', 'eletrica', 'Comando da purga pelo pino 22 (INJ, condicionado à IAW-1G7)'),
  rel('ele.rele_duplo', 'ele.fiacao_bomba', 'eletrica', 'Saída de potência do relé duplo para a bomba', 'INFERIDA'),
  rel('ele.fiacao_bomba', 'comb.bomba', 'eletrica', 'Alimentação da bomba imersa', 'INFERIDA'),
  rel('comb.bomba', 'comb.tanque', 'fisica', 'Montada no flange superior do tanque'),
  rel('comb.tanque', 'est.assoalho', 'fisica', 'Preso por cintas sob o banco traseiro', 'INFERIDA'),
  rel('comb.linhas', 'est.assoalho', 'fisica', 'Presas por grampos sob o assoalho (traçado APROXIMADO)', 'APROXIMADA'),
  // escape
  rel('motor.coletor_escape', 'esc.tubo_dianteiro', 'fluido', 'Gases saem do coletor de escape', 'INFERIDA'),
  rel('esc.tubo_dianteiro', 'esc.catalisador', 'fluido', 'Gases chegam ao catalisador de 3 vias', 'INFERIDA'),
  rel('esc.catalisador', 'esc.tubo_intermediario', 'fluido', 'Gases convertidos seguem para trás', 'INFERIDA'),
  rel('esc.tubo_intermediario', 'esc.silencioso_intermediario', 'fluido', 'Passagem pelo silencioso intermediário', 'INFERIDA'),
  rel('esc.silencioso_intermediario', 'esc.silencioso', 'fluido', 'Pelo trecho traseiro do tubo intermediário ao silencioso traseiro', 'INFERIDA'),
  rel('esc.silencioso', 'esc.tubo_final', 'fluido', 'Saída para a atmosfera', 'INFERIDA'),
  rel('esc.sonda_lambda', 'esc.tubo_dianteiro', 'fisica', 'Rosqueada no tubo antes do catalisador (posição APROXIMADA)', 'INFERIDA'),
  rel('esc.sonda_lambda', 'ele.ecu', 'eletrica', 'Sinal de oxigênio nos pinos 29, 12 e 17 (INJ, condicionado à IAW-1G7)'),
  rel('ele.rele_duplo', 'esc.sonda_lambda', 'eletrica', 'Alimentação do aquecimento da sonda pelo relé duplo (INJ PDF 17–20)'),
  rel('esc.sonda_lambda', 'esc.catalisador', 'funcional', 'Malha fechada mantém a mistura na janela estequiométrica do catalisador de 3 vias'),
  rel('esc.silencioso', 'est.assoalho', 'fisica', 'Pendurado por coxins de borracha', 'INFERIDA'),
  // elétrica
  rel('ele.bateria', 'ele.cabos_bateria', 'eletrica', 'Polos + e − do sistema 12 V negativo à massa (MAN PDF 247)'),
  rel('ele.cabos_bateria', 'motor.motor_partida', 'eletrica', 'Cabo positivo grosso: corrente de partida (motor 0,8/0,9 kW, MAN PDF 248)'),
  rel('ele.cabos_bateria', 'ele.central_fusiveis', 'eletrica', 'Alimentação direta da central de fusíveis do cofre', 'INFERIDA'),
  rel('ele.cabos_bateria', 'cam.carcaca', 'eletrica', 'Cabo negativo aterrado no câmbio (ponto APROXIMADO)', 'INFERIDA'),
  rel('ele.bateria', 'ele.rele_duplo', 'eletrica', 'Pelo fusível de 30 A injeção/Fiat CODE (MAN PDF 181)', 'INFERIDA'),
  rel('ele.central_fusiveis', 'ele.rele_duplo', 'eletrica', 'Fusível de 30 A injeção/Fiat CODE (MAN PDF 181)', 'INFERIDA'),
  rel('ele.rele_duplo', 'ele.ecu', 'eletrica', 'Alimentação da central no pino 35, ≥ 11,5 V (INJ, condicionado à IAW-1G7)'),
  rel('ele.ecu', 'ele.rele_duplo', 'eletrica', 'Comando do relé pelos pinos 4 e 23 (INJ, condicionado à IAW-1G7)'),
  rel('ele.rele_duplo', 'ele.chicote_motor', 'eletrica', 'Potência para injetores, bobinas, sonda e canister (bornes 4, 13, 1, 6 — INJ)'),
  rel('ele.ecu', 'motor.injetor_1', 'eletrica', 'Banco 1-4 pelo pino 18 (semi-sequencial, INJ PDF 38)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.injetor_4', 'eletrica', 'Banco 1-4 pelo pino 18 (semi-sequencial, INJ PDF 38)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.injetor_2', 'eletrica', 'Banco 2-3 pelo pino 25 (semi-sequencial, INJ PDF 38)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.injetor_3', 'eletrica', 'Banco 2-3 pelo pino 25 (semi-sequencial, INJ PDF 38)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.bobina_14', 'eletrica', 'Comando do primário pelos pinos 1/19 (pino de cada bobina não especificado; par 1-4 INFERIDO)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.bobina_23', 'eletrica', 'Comando do primário pelos pinos 1/19 (pino de cada bobina não especificado; par 2-3 INFERIDO)', 'CORROBORADA'),
  rel('ele.ecu', 'motor.iac', 'eletrica', 'Motor de passo pelos pinos 2, 3, 20 e 21 (INJ, condicionado à IAW-1G7)'),
  rel('motor.map', 'ele.ecu', 'eletrica', 'Pressão absoluta no pino 32; 5 V pelo 14 e massa pelo 16 (INJ PDF 32–35)'),
  rel('motor.tps', 'ele.ecu', 'eletrica', 'Posição da borboleta no pino 30; 5 V pelo 14 e massa pelo 16 (INJ)'),
  rel('motor.sensor_rotacao', 'ele.ecu', 'eletrica', 'Rotação e PMS nos pinos 11 e 28, 570–790 Ω (INJ)'),
  rel('motor.sensor_detonacao', 'ele.ecu', 'eletrica', 'Sinal de detonação (pino não citado no INJ)', 'DESCONHECIDA'),
  rel('motor.alternador', 'ele.bateria', 'eletrica', 'Recarga pelo cabo B+ (alternador 65 A com regulador incorporado, MAN PDF 248)'),
  rel('ele.aterramentos', 'ele.bateria', 'eletrica', 'Retorno da corrente ao polo negativo pela massa (MAN PDF 247)'),
  rel('ele.aterramentos', 'motor.bloco', 'fisica', 'Cordoalha motor/câmbio–carroceria', 'INFERIDA'),
  rel('ele.aterramentos', 'est.longarinas', 'fisica', 'Ponto de massa na carroceria (posição APROXIMADA)', 'APROXIMADA'),
  rel('ele.chicote_motor', 'ele.ecu', 'fisica', 'Conector de 35 vias da central (INJ)'),
  ...['motor.map', 'motor.tps', 'motor.iac', 'motor.sensor_temperatura', 'motor.sensor_rotacao', 'motor.sensor_detonacao', 'motor.bobina_14', 'motor.bobina_23', 'motor.injetor_1', 'motor.injetor_2', 'motor.injetor_3', 'motor.injetor_4', 'esc.sonda_lambda', 'comb.valvula_purga']
    .map(id => rel('ele.chicote_motor', id, 'fisica', 'Conector do ramal do chicote (posição APROXIMADA)', 'APROXIMADA')),
  rel('ele.ecu', 'est.corta_fogo', 'fisica', 'Fixada na parede corta-fogo (posição exata DESCONHECIDA)', 'INFERIDA'),
  rel('ele.bateria', 'est.caixas_roda', 'fisica', 'Bandeja no lado esquerdo do cofre (MAN PDF 201)', 'APROXIMADA'),
  rel('ele.central_fusiveis', 'est.caixas_roda', 'fisica', 'Ao lado da bateria (posição APROXIMADA)', 'APROXIMADA'),
  rel('ele.rele_duplo', 'est.corta_fogo', 'fisica', 'Posição DESCONHECIDA; desenhado no corta-fogo', 'DESCONHECIDA'),
];

const dep = (blocker: string, blocked: string, why: string, status: Status = 'INFERIDA'): Dependency => ({ blocker, blocked, why, status });
const DEPS: Dependency[] = [
  dep('arr.mangueira_superior', 'arr.radiador', 'Soltar a mangueira superior do bocal do radiador.'),
  dep('arr.mangueira_inferior', 'arr.radiador', 'Soltar a mangueira inferior (drenar o líquido antes).'),
  dep('arr.mangueira_expansao', 'arr.radiador', 'Desligar o respiro do topo do radiador.'),
  dep('arr.ventoinha', 'arr.radiador', 'O defletor do eletroventilador é preso ao radiador e sai antes.'),
  dep('arr.mangueira_superior', 'arr.termostato', 'A mangueira superior sai da caixa da termostática.'),
  dep('arr.mangueiras_aquecedor', 'arr.termostato', 'Soltar a mangueira de ida ao aquecedor da caixa.'),
  dep('arr.mangueira_expansao', 'arr.reservatorio', 'Desligar as duas mangueiras do reservatório.'),
  dep('arr.mangueiras_aquecedor', 'arr.aquecedor', 'Soltar as mangueiras no corta-fogo.'),
  dep('carr.painel', 'arr.aquecedor', 'O radiador do aquecedor fica na caixa de ventilação sob o painel.'),
  dep('carr.bancos', 'comb.bomba', 'Acesso ao flange da bomba pelo assento do banco traseiro (acesso INFERIDO).'),
  dep('ele.fiacao_bomba', 'comb.bomba', 'Desligar o conector elétrico da bomba.'),
  dep('comb.linhas', 'comb.tanque', 'Desconectar alimentação, retorno e vapores do tanque.'),
  dep('ele.fiacao_bomba', 'comb.tanque', 'Desligar o conector da bomba antes de baixar o tanque.'),
  dep('esc.tubo_intermediario', 'comb.tanque', 'O tubo do escapamento passa ao lado do tanque (traçado APROXIMADO).', 'APROXIMADA'),
  dep('esc.sonda_lambda', 'esc.tubo_dianteiro', 'Retirar a sonda antes evita danificar o sensor e o cabo.'),
  dep('ele.cabos_bateria', 'ele.bateria', 'Desligar os cabos (negativo primeiro) antes de soltar a bateria.'),
];

// =====================================================================================
// Update: só poses e efeitos a partir do SimFrame
// =====================================================================================
function setL(ls: FlowLine[], target: number, speed: number, density = 1) {
  for (const l of ls) { l.target = target; l.speed = speed; l.density = density; }
}

function update(f: SimFrame) {
  const dt = f.dt;
  const fl = f.fluids;
  const rpm = Math.abs(f.drive.rpm);
  // eletroventilador: aceleração/parada suavizadas (visual)
  if (VIS.fanRotor) {
    const target = fl.fanOn ? 32 : 0;
    VIS.fanSpeed += (target - VIS.fanSpeed) * Math.min(1, dt * 1.2);
    VIS.fanRotor.rotation.x = (VIS.fanRotor.rotation.x + VIS.fanSpeed * dt) % (Math.PI * 2);
  }
  const open = clamp01(fl.thermostatOpen);
  if (VIS.thermoValve) VIS.thermoValve.position.z = VIS.thermoValveZ - open * 0.008;
  if (VIS.expLiquid) VIS.expLiquid.scale.y = 0.5 + 0.3 * clamp01((fl.coolantTemp - 20) / 80);
  if (VIS.coolMat) {
    _c.setHex(FLOW_COLORS.aguaFria).lerp(_c2.setHex(FLOW_COLORS.agua), clamp01((fl.coolantTemp - 25) / 65));
    if (fl.coolantTemp > 98) _c.lerp(_c2.setHex(FLOW_COLORS.aguaQuente), clamp01((fl.coolantTemp - 98) / 12) * 0.6);
    VIS.coolMat.color.copy(_c);
  }
  // arrefecimento: com a termostática fechada só bloco/cabeçote/aquecedor/by-pass; abrindo, radiador proporcional
  const vc = fl.pumpRpm > 30 ? 0.06 + 0.3 * Math.min(1, fl.pumpRpm / 3000) : 0;
  const on = vc > 0 ? 1 : 0;
  setL(F.coolMain, on, vc);
  setL(F.coolHeater, on, vc * 0.8);
  setL(F.coolBypass, on, vc * (1 - 0.65 * open), 1 - 0.8 * open);
  setL(F.coolRad, on && open > 0.02 ? 1 : 0, vc * (0.3 + 0.7 * open), Math.min(1, 0.2 + open));
  setL(F.coolExp, on, vc * 0.25, 0.6);
  // óleo: velocidade proporcional à pressão
  const op = clamp01(fl.oilPressure);
  const vo = op > 0.02 ? 0.04 + 0.22 * op : 0;
  setL(F.oil, vo > 0 ? 1 : 0, vo, 0.35 + 0.65 * op);
  setL(F.oilDrain, vo > 0 ? 1 : 0, vo * 0.5, 0.6);
  // combustível
  const pumpOn = fl.fuelPumpOn ? 1 : 0;
  const run = f.drive.combustion && rpm > 30 ? 1 : 0;
  setL(F.fuelFeed, pumpOn, 0.22);
  setL(F.fuelReturn, pumpOn, 0.16, 0.8);
  setL(F.fuelInj, run && pumpOn ? 1 : 0, 0.12 + 0.25 * Math.min(1, rpm / 6000));
  setL(F.fuelVapor, fl.ignitionOn ? 1 : 0, 0.03, 0.5);
  setL(F.fuelPurge, run, 0.06, 0.6);
  // admissão: proporcional à rotação; dutos pulsam com a válvula de admissão de cada cilindro
  const va = rpm > 30 ? 0.1 + 1.1 * Math.min(1, rpm / 6000) : 0;
  setL(F.airMain, va > 0 ? 1 : 0, va);
  F.airRunner.forEach((l, i) => {
    const cy = f.engine.cyl[i];
    const k = cy ? Math.min(1, cy.intakeLift / LIFT) : 0;
    l.target = va > 0 ? 1 : 0; l.speed = va * (0.3 + 0.9 * k); l.density = 0.15 + 0.85 * k;
  });
  // escape: pulsos do coletor ao tubo final com combustão
  const ve = run ? 0.15 + 1.5 * Math.min(1, rpm / 6000) : 0;
  for (const l of F.exhMain) { l.target = run; l.speed = ve; l.density = 1; l.pulseAmp = 0.65; }
  F.exhRunner.forEach((l, i) => {
    const cy = f.engine.cyl[i];
    const k = cy ? Math.min(1, cy.exhaustLift / LIFT) : 0;
    l.target = run; l.speed = ve * (0.3 + k); l.density = 0.1 + 0.9 * k;
  });
  // elétrica
  const ign = fl.ignitionOn ? 1 : 0;
  const turning = ign && rpm > 30 ? 1 : 0;
  setL(F.elPower, ign, 0.45);
  setL(F.elIac, ign, 0.3);
  setL(F.elSensor, ign, 0.3);
  setL(F.elEss, turning, 0.35);
  setL(F.elCmd, turning, 0.4);
  setL(F.elPump, pumpOn, 0.5);
  setL(F.elStarter, fl.starterOn ? 1 : 0, 0.9);
  setL(F.elCharge, fl.chargeOn ? 1 : 0, 0.45);
  setL(F.elFan, fl.fanOn ? 1 : 0, 0.45);
  // o sinal do interruptor térmico só existe com a ventoinha comandada
  const swLine = F.elSensor[F.elSensor.length - 1];
  if (swLine && swLine.mesh.name.endsWith('interruptor térmico')) swLine.target = fl.fanOn ? 1 : 0;
  for (const k of flowKinds) if (flowOn[k]) for (const l of F.all.get(k) ?? []) l.step(dt);
}

// =====================================================================================
// Módulo
// =====================================================================================
export const fluidsModule: SystemModule = {
  id: 'fluids',
  label: 'Fluidos e elétrica',
  systems: ['arrefecimento', 'lubrificacao', 'alimentacao', 'escape', 'eletrica'],
  parts: PARTS,
  relations: RELATIONS,
  deps: DEPS,
  build(ctxFor, root) {
    resetState();
    root.updateWorldMatrix(true, false);
    ANCHOR_ROOT = root;
    const cA = ctxFor('arrefecimento'), cL = ctxFor('lubrificacao'), cF = ctxFor('alimentacao'), cE = ctxFor('escape'), cEl = ctxFor('eletrica');
    ANCHOR_IDX = cA.idx;
    const flowsRoot = new THREE.Group();
    flowsRoot.name = 'flows';
    flowsRoot.userData.pickable = false;
    root.add(flowsRoot);
    for (const k of flowKinds) {
      const g = new THREE.Group();
      g.name = 'flows:' + k;
      g.visible = flowOn[k];
      g.userData.pickable = false;
      flowsRoot.add(g);
      flowGroups[k] = g;
      F.all.set(k, []);
    }
    const steps: [string, () => void][] = [
      ['arrefecimento', () => buildCooling(cA, root)],
      ['lubrificação', () => buildLube(cL, root)],
      ['alimentação', () => buildFuel(cF, root)],
      ['escape', () => buildExhaust(cE, root)],
      ['elétrica', () => buildElectrical(cEl, root)],
      ['admissão', () => buildIntakeFlows()],
    ];
    for (const [name, fn] of steps) {
      try { fn(); } catch (err) { console.error('fluids: falha ao construir', name, err); }
    }
    ANCHOR_IDX = null;
    ANCHOR_ROOT = null;
  },
  update,
};
