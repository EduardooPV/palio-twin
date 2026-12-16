// Carroceria e estrutura (monobloco) do Fiat Palio EDX 4 portas — 1ª geração, código 178226 (MAN PDF 236).
// Cotas externas, entre-eixos, balanços, bitolas e pneus vêm do MAN (PDF 251/246) via GEO/L (CONFIRMADA).
// Todas as superfícies são reconstruções paramétricas APROXIMADAS: contorno lateral (x,y) → z = lado·meiaLargura(x,y),
// contornos em planta (x,z) → y para capô/teto e contornos (z,y) → x para frente/traseira. Não é CAD de fábrica.
import * as THREE from 'three';
import type { BuildCtx, SimFrame, SystemModule } from './contract';
import type { Dependency, PartInfo, Relation, SourceRef, Status } from '../core/types';
import type { PartHandle } from '../render/parts';
import { GEO, L } from '../data/layout';
import { V, lathe, rbox, cyl, cylX, tube, rod, smoothShape, polyShape, plate, ruled, paramSurface, merge } from '../render/geo/helpers';

// ================================================================== utilidades
type P2 = [number, number];
type Side = 1 | -1;
const SIDES: Side[] = [-1, 1];
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function sstep(e0: number, e1: number, x: number) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

// ================================================================== linhas-guia da carroceria (APROXIMADAS)
const HALF = GEO.width / 2;      // 0,807 m (largura 1614 mm, MAN PDF 251)
const FX = L.frontX;             // +1,952 (para-choque dianteiro)
const RX = L.rearX;              // −1,783 (para-choque traseiro)
const AXF = L.frontAxleX;        // +1,180
const AXR = L.rearAxleX;         // −1,180
const WY = L.axleY;              // 0,289 (raio do pneu 155/80 R13)
const ARCH = 0.335;              // raio do arco de roda (APROXIMADO)

/** Linha central do capô: Y≈0,97 na base do para-brisa (X≈0,80) até Y≈0,80 na frente (X≈1,88). */
function hoodCY(x: number) {
  const s = clamp01((x - L.windshieldBaseX) / 1.08);
  return L.hoodRearY - (L.hoodRearY - L.hoodFrontY) * s * s;
}
/** Borda lateral do capô (linha do para-lama). */
const hoodEY = (x: number) => hoodCY(x) - 0.035;
/** Linha de cintura: 0,935 na base do para-brisa subindo até ≈0,99 na coluna C; na frente segue o capô. */
function belt(x: number) {
  return x >= 0.8 ? hoodEY(x) : hoodEY(0.8) + (0.8 - x) * 0.026;
}
/** Meia-largura em planta (máx. 0,807), afinando nas extremidades. */
function planHW(x: number) {
  let w = HALF;
  if (x > 1.35) { const t = (x - 1.35) / (FX - 1.35); w -= 0.17 * t * t; }
  if (x < -1.25) { const t = (-1.25 - x) / (-1.25 - RX); w -= 0.09 * t * t; }
  return w;
}
/** Meia-largura da superfície externa em (x,y): leve recolhimento na soleira e tumblehome acima da cintura. */
function hw(x: number, y: number) {
  const p = planHW(x);
  const b = belt(x);
  if (y <= b) {
    const k = y - 0.62;
    return k > 0 ? p - 0.018 * (k / Math.max(0.05, b - 0.62)) ** 2 : p - 0.03 * (k / 0.45) ** 2;
  }
  const t = clamp01((y - b) / (1.42 - b));
  return p - 0.018 - 0.16 * t * (0.8 + 0.2 * t) * (p / HALF); // ≈0,79 na cintura → ≈0,63 no teto
}
/** Linha central do teto: 1,40 no topo do para-brisa, 1,445 (altura total, MAN PDF 251) no meio. */
function roofCY(x: number) {
  return 1.4 + (GEO.height - 1.4) * sstep(0.105, -0.35, x) - 0.03 * sstep(-1.05, -1.305, x);
}
const roofEY = (x: number) => roofCY(x) - 0.025;
const doorTopY = (x: number) => roofEY(x) - 0.02;
const A0: P2 = [0.778, belt(0.778)];          // base da coluna A
const A1: P2 = [0.118, doorTopY(0.118)];      // topo da coluna A
function aLineY(x: number) { return lerp(A0[1], A1[1], clamp01((A0[0] - x) / (A0[0] - A1[0]))); }
function archY(x: number, cx: number, r: number) { const d = x - cx; return Math.abs(d) < r ? WY + Math.sqrt(r * r - d * d) : -9; }
const frontWinTop = (x: number) => (x >= A1[0] ? aLineY(x) : doorTopY(x));
function rearWinTop(x: number) {
  const c = -0.78;
  if (x >= c) return doorTopY(x);
  return doorTopY(x) - 0.075 * Math.pow(clamp01((c - x) / 0.072), 1.6);
}
/** Topo da lateral traseira: sob a borda do teto e descendo pela borda do vidro traseiro. */
function latTop(x: number) {
  const xr = -1.29;
  if (x >= xr) return roofEY(x) - 0.008;
  return lerp(roofEY(xr) - 0.008, 0.975, clamp01((xr - x) / (xr + 1.7)));
}
/** Face dianteira (faróis/grade): x(z,y). */
const xFace = (z: number, y: number) => 1.905 - 0.045 * (z / 0.685) ** 2 - 0.02 * (y - 0.588) / 0.147;
/** Face da tampa traseira: x(y, z normalizado). */
const tailX = (y: number, zn: number) => lerp(-1.776, -1.726, clamp01((y - 0.552) / 0.423)) + 0.034 * zn * zn;

// ================================================================== geometria auxiliar
function resample(poly: P2[], n: number): P2[] {
  const d = [0];
  for (let i = 1; i < poly.length; i++) d.push(d[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
  const total = d[d.length - 1] || 1;
  const out: P2[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / (n - 1)) * total;
    while (k < d.length - 2 && d[k + 1] < s) k++;
    const seg = d[k + 1] - d[k] || 1;
    const t = clamp01((s - d[k]) / seg);
    out.push([lerp(poly[k][0], poly[k + 1][0], t), lerp(poly[k][1], poly[k + 1][1], t)]);
  }
  return out;
}

function dens(pts: P2[], step = 0.03): P2[] {
  const out: P2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 1; k <= n; k++) out.push([lerp(x0, x1, k / n), lerp(y0, y1, k / n)]);
  }
  return out;
}

function sampleX(x0: number, x1: number, n: number, f: (x: number) => number): P2[] {
  const o: P2[] = [];
  for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); o.push([x, f(x)]); }
  return o;
}

const onSide = (pts: P2[], side: Side, off: number) => pts.map(([x, y]) => V(x, y, side * (hw(x, y) + off)));

/** Malha indexada a partir de uma grade de pontos rows[j][i]; orienta as faces para `outAt` (seção/corte). */
function gridGeo(rows: THREE.Vector3[][], outAt?: (j: number, i: number, p: THREE.Vector3) => THREE.Vector3, closedU = false) {
  const nv = rows.length, nu = rows[0].length;
  const pos: number[] = [];
  for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z);
  const idx: number[] = [];
  const iu = closedU ? nu : nu - 1;
  let score = 0;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nr = new THREE.Vector3();
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < iu; i++) {
    const i2 = (i + 1) % nu;
    const a = j * nu + i, b = j * nu + i2, c = (j + 1) * nu + i, d = (j + 1) * nu + i2;
    idx.push(a, b, c, b, d, c);
    if (outAt) {
      const pa = rows[j][i];
      e1.subVectors(rows[j][i2], pa); e2.subVectors(rows[j + 1][i], pa); nr.crossVectors(e1, e2);
      score += nr.dot(outAt(j, i, pa));
    }
  }
  if (outAt && score < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Garante faces frontais voltadas para fora (importante para a cor de corte nas faces internas). */
function orientGeo(g: THREE.BufferGeometry, out: (p: THREE.Vector3) => THREE.Vector3) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const index = g.index;
  if (!index) return g;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let score = 0;
  for (let k = 0; k < index.count; k += 3) {
    a.fromBufferAttribute(pos, index.getX(k)); b.fromBufferAttribute(pos, index.getX(k + 1)); c.fromBufferAttribute(pos, index.getX(k + 2));
    b.sub(a); c.sub(a);
    score += b.cross(c).dot(out(a));
  }
  if (score < 0) {
    const arr = index.array as unknown as { [k: number]: number; length: number };
    for (let k = 0; k < arr.length; k += 3) { const t = arr[k + 1]; arr[k + 1] = arr[k + 2]; arr[k + 2] = t; }
    index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

/** Linhas de um painel lateral: base amostrada por comprimento de arco, topo = topY(x), z = lado·(hw+off). */
function rowsFor(b: P2[], topY: (x: number) => number, nv: number, side: Side, off: number) {
  const rows: THREE.Vector3[][] = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    rows.push(b.map(([x, y0]) => { const y = lerp(y0, Math.max(y0, topY(x)), v); return V(x, y, side * (hw(x, y) + off)); }));
  }
  return rows;
}

function sidePanel(bottom: P2[], topY: (x: number) => number, n: number, nv: number, side: Side, off = 0) {
  return gridGeo(rowsFor(resample(bottom, n), topY, nv, side, off), () => V(0, 0, side));
}

function perimeter(rows: THREE.Vector3[][]) {
  const last = rows.length - 1, nu = rows[0].length;
  const p: THREE.Vector3[] = [];
  for (let i = 0; i < nu; i++) p.push(rows[0][i]);
  for (let j = 1; j <= last; j++) p.push(rows[j][nu - 1]);
  for (let i = nu - 2; i >= 0; i--) p.push(rows[last][i]);
  for (let j = last - 1; j >= 0; j--) p.push(rows[j][0]);
  return p;
}

/** Retângulo arredondado (perfil de seção fechada). */
function rrect(w: number, h: number, r: number, nc = 3): P2[] {
  const out: P2[] = [];
  const cs: [number, number, number][] = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of cs) for (let k = 0; k <= nc; k++) { const a = a0 + (k / nc) * (Math.PI / 2); out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}

/** Varredura de um perfil (u lateral, v "para cima") ao longo de um caminho 3D. */
function sweep(path: THREE.Vector3[], profile: P2[], closed = true, up = V(0, 1, 0), smoothN = 0) {
  let pts = path;
  if (smoothN > 0) pts = new THREE.CatmullRomCurve3(path, false, 'centripetal').getSpacedPoints(smoothN);
  const n = pts.length;
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i < n; i++) {
    const T = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    let N = up.clone().sub(T.clone().multiplyScalar(up.dot(T)));
    if (N.lengthSq() < 1e-6) N = V(1, 0, 0).sub(T.clone().multiplyScalar(T.x));
    N.normalize();
    const S = new THREE.Vector3().crossVectors(T, N);
    rows.push(profile.map(([u, v]) => pts[i].clone().addScaledVector(S, u).addScaledVector(N, v)));
  }
  return gridGeo(rows, closed ? (j, _i, p) => p.clone().sub(pts[j]) : undefined, closed);
}

/** Para-choque: perfil (d para fora, y) varrido ao longo de um contorno em planta (x,z). */
function bumperSweep(plan: P2[], interior: P2, prof: (P: THREE.Vector3) => P2[], samples: number, keep?: (P: THREE.Vector3) => boolean) {
  const curve = new THREE.CatmullRomCurve3(plan.map(([x, z]) => V(x, 0, z)), false, 'centripetal');
  const pts = curve.getSpacedPoints(samples);
  const rows: THREE.Vector3[][] = [];
  const outs: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const P = pts[i];
    if (keep && !keep(P)) continue;
    const T = pts[Math.min(samples, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const N = V(T.z, 0, -T.x).normalize();
    if (N.x * (P.x - interior[0]) + N.z * (P.z - interior[1]) < 0) N.negate();
    rows.push(prof(P).map(([d, y]) => V(P.x + N.x * d, y, P.z + N.z * d)));
    outs.push(N);
  }
  return gridGeo(rows, j => outs[j]);
}

/** Extrusão de contorno (x,y) entre z0 e z1. */
function extrudeZ(pts: P2[], z0: number, z1: number, bevel = 0.003, smooth = false) {
  const g = plate(smooth ? smoothShape(pts, 6) : polyShape(pts), Math.abs(z1 - z0), bevel);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
}
/** Extrusão de contorno (z,y) entre x0 e x1. */
function extrudeX(pts: P2[], x0: number, x1: number, bevel = 0.002, smooth = false) {
  const sp = pts.map(([z, y]) => [-z, y] as P2);
  const g = plate(smooth ? smoothShape(sp, 6) : polyShape(sp), Math.abs(x1 - x0), bevel);
  g.rotateY(Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, 0);
  return g;
}

/** Marca malhas de uma peça aninhada para que a peça-mãe não as reivindique na indexação. */
function tagPart(g: THREE.Object3D, id: string) {
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) o.userData.partId = id; });
}

function glow(m: THREE.Mesh, hex: number) {
  const mm = m.material as THREE.MeshPhysicalMaterial;
  mm.emissive.setHex(hex);
  mm.emissiveIntensity = 1;
  mm.userData.baseEmissive = hex;
}

// ================================================================== estado visual (update)
const R: {
  hoodPivot?: THREE.Group;
  hoodHandle?: PartHandle;
  speedo?: THREE.Object3D;
  temp?: THREE.Object3D;
  fuel?: THREE.Object3D;
  lampCharge?: THREE.Mesh;
  lampOil?: THREE.Mesh;
} = {};
const HINGE = { x: 0.872, y: 0.958 };
const HOOD_LIFT = 0.6;

// ================================================================== construção: painéis externos
function hoodPoint(u: number, v: number, dy = 0, inset = 0) {
  const zn = u * 2 - 1, a = Math.abs(zn);
  const x = lerp(0.868 + 0.008 * zn * zn, 1.888 - 0.032 * zn * zn, v);
  const zh = hw(x, hoodEY(x)) - 0.008 - inset;
  let y = hoodCY(x) - 0.035 * zn * zn;
  if (a > 0.94) y -= 0.02 * ((a - 0.94) / 0.06) ** 2;
  if (v > 0.95) y -= 0.018 * ((v - 0.95) / 0.05) ** 2;
  return V(x, y + dy, zn * zh);
}

function buildHood(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.capo', root, [0.1, HOOD_LIFT, 0], 'externo');
  const pivot = new THREE.Group();
  pivot.position.set(HINGE.x, HINGE.y, 0);
  g.add(pivot);
  const off = new THREE.Group();
  off.position.set(-HINGE.x, -HINGE.y, 0);
  pivot.add(off);
  C.mesh(off, orientGeo(paramSurface((u, v) => hoodPoint(u, v), 44, 30), () => V(0, 1, 0)), 'paint', { name: 'capô — chapa externa' });
  // reforço interno: moldura perimetral + cruzeta
  const loop: THREE.Vector3[] = [];
  const P = (u: number, v: number) => hoodPoint(u, v, -0.022, 0.05);
  for (let k = 0; k <= 10; k++) loop.push(P(lerp(0.06, 0.94, k / 10), 0.06));
  for (let k = 1; k <= 10; k++) loop.push(P(0.94, lerp(0.06, 0.9, k / 10)));
  for (let k = 1; k <= 10; k++) loop.push(P(lerp(0.94, 0.06, k / 10), 0.9));
  for (let k = 1; k < 10; k++) loop.push(P(0.06, lerp(0.9, 0.06, k / 10)));
  const inner = [tube(loop, 0.012, 120, 8, true)];
  for (const [ua, ub] of [[0.12, 0.88], [0.88, 0.12]]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) pts.push(hoodPoint(lerp(ua, ub, k / 8), lerp(0.1, 0.86, k / 8), -0.028, 0.05));
    inner.push(tube(pts, 0.009, 32, 6));
  }
  C.mesh(off, merge(inner), 'paintDark', { name: 'capô — reforço interno' });
  // dobradiças, batedor do fecho
  const hinges: THREE.BufferGeometry[] = [];
  for (const u of [0.13, 0.87]) { const p = hoodPoint(u, 0.01, -0.025); const b = rbox(0.07, 0.03, 0.018, 0.004); b.translate(p.x - 0.01, p.y, p.z); hinges.push(b); }
  C.mesh(off, merge(hinges), 'steelDark', { name: 'dobradiças' });
  const s = hoodPoint(0.5, 0.965, -0.02);
  C.mesh(off, merge([rod(V(s.x, s.y, -0.02), V(s.x, s.y - 0.05, -0.02), 0.004), rod(V(s.x, s.y, 0.02), V(s.x, s.y - 0.05, 0.02), 0.004), rod(V(s.x, s.y - 0.05, -0.022), V(s.x, s.y - 0.05, 0.022), 0.004)]), 'steel', { name: 'batedor do fecho' });
  R.hoodPivot = pivot;
  R.hoodHandle = C.idx.get('carr.capo');
}

function fenderBottom(): P2[] {
  const pts: P2[] = [];
  for (let x = 0.8; x <= 1.855 + 1e-6; x += 0.01) pts.push([x, Math.max(0.28, archY(x, AXF, ARCH), 0.26 + 0.235 * sstep(1.42, 1.5, x))]);
  return pts;
}

function archFlange(C: BuildCtx, g: THREE.Object3D, b: P2[], cx: number, side: Side) {
  const arc = b.filter(([x, y]) => Math.abs(x - cx) < ARCH && y > 0.3 && Math.abs(y - archY(x, cx, ARCH)) < 0.004);
  if (arc.length > 2) C.mesh(g, ruled(onSide(arc, side, 0), onSide(arc, side, -0.04), 1), 'paint', { name: 'aba do arco' });
}

function buildFenders(C: BuildCtx, root: THREE.Group) {
  for (const side of SIDES) {
    const g = C.part(side < 0 ? 'carr.paralama_e' : 'carr.paralama_d', root, [0.12, 0.02, side * 0.45], 'externo');
    const b = resample(fenderBottom(), 64);
    const rows = rowsFor(b, belt, 22, side, 0);
    C.mesh(g, gridGeo(rows, () => V(0, 0, side)), 'paint', { name: 'para-lama' });
    archFlange(C, g, b, AXF, side);
    const top = rows[rows.length - 1];
    C.mesh(g, ruled(top, top.map(p => V(p.x, p.y - 0.012, p.z - side * 0.035)), 1), 'paint', { name: 'aba de fixação superior' });
  }
}

function doorShell(C: BuildCtx, g: THREE.Object3D, bottom: P2[], side: Side, n: number) {
  const b = resample(bottom, n);
  const outer = rowsFor(b, belt, 20, side, 0);
  const inner = rowsFor(b, belt, 20, side, -0.075);
  C.mesh(g, gridGeo(outer, () => V(0, 0, side)), 'paint', { name: 'painel externo' });
  C.mesh(g, gridGeo(inner, () => V(0, 0, -side)), 'interior', { name: 'forro interno' });
  // a borda (face de batente) liga os perímetros externo e interno
  C.mesh(g, ruled(perimeter(outer), perimeter(inner), 1), 'paint', { name: 'batente' });
}

function windowParts(C: BuildCtx, g: THREE.Object3D, side: Side, x0: number, x1: number, top: (x: number) => number, outline: P2[]) {
  C.mesh(g, sidePanel(sampleX(x0, x1, 24, belt), top, 30, 10, side, -0.014), 'glass', { name: 'vidro' });
  C.mesh(g, tube(onSide(outline, side, -0.004), 0.011, Math.max(48, outline.length * 2), 8), 'blackPlastic', { name: 'moldura do vidro (borracha de vedação)' });
  C.mesh(g, tube(onSide(sampleX(x0, x1, 20, x => belt(x) + 0.004), side, 0.002), 0.006, 40, 6), 'rubber', { name: 'friso de vedação' });
}

function frontOutline(): P2[] {
  const x0 = 0.772, x1 = -0.045;
  const pts: P2[] = [[x1, belt(x1)], [x1, frontWinTop(x1)]];
  for (let x = x1 + 0.03; x < x0; x += 0.03) pts.push([x, frontWinTop(x)]);
  pts.push([x0, frontWinTop(x0)]);
  return dens(pts, 0.03);
}
function rearOutline(): P2[] {
  const x0 = -0.075, x1 = -0.852;
  const pts: P2[] = [[x0, belt(x0)], [x0, rearWinTop(x0)]];
  for (let x = x0 - 0.03; x > x1; x -= 0.015) pts.push([x, rearWinTop(x)]);
  pts.push([x1, rearWinTop(x1)], [x1, belt(x1)]);
  return dens(pts, 0.03);
}

function rearDoorBottom(): P2[] {
  const pts: P2[] = [[-0.066, 0.25], [-0.827, 0.25]];
  const r = 0.355, th1 = Math.acos((-0.86 - AXR) / r);
  for (let k = 1; k <= 10; k++) { const th = lerp(-0.11, th1, k / 10); pts.push([AXR + r * Math.cos(th), WY + r * Math.sin(th)]); }
  return pts;
}

function buildMirror(C: BuildCtx, door: THREE.Object3D, side: Side) {
  const id = side < 0 ? 'carr.retrovisor_e' : 'carr.retrovisor_d';
  const g = C.part(id, door, [0, 0.06, side * 0.16], 'externo');
  // base triangular (sail) no canto do vidro
  C.mesh(g, sidePanel(sampleX(0.775, 0.655, 6, belt), x => Math.max(belt(x), aLineY(x) - 0.004), 8, 6, side, 0.004), 'blackPlastic', { name: 'base' });
  const bx = 0.712, by = belt(bx) + 0.05, bz = side * (hw(bx, by) + 0.006);
  const outline: P2[] = [[0.03, -0.045], [0.165, -0.05], [0.185, -0.012], [0.178, 0.05], [0.06, 0.058], [0.022, 0.02]];
  const sh = outline.map(([a, b]) => [side < 0 ? a : -a, b] as P2);
  const housing = plate(smoothShape(sh, 6), 0.07, 0.006);
  housing.rotateY(Math.PI / 2);
  housing.translate(bx + 0.01, by, bz);
  C.mesh(g, housing, 'blackPlastic', { name: 'carcaça' });
  const inset = outline.map(([a, b]) => [side < 0 ? 0.1 + (a - 0.1) * 0.86 : -(0.1 + (a - 0.1) * 0.86), 0.004 + b * 0.84] as P2);
  const glass = plate(smoothShape(inset, 6), 0.003, 0);
  glass.rotateY(Math.PI / 2);
  glass.translate(bx + 0.01 - 0.043, by, bz);
  C.mesh(g, glass, 'chrome', { name: 'espelho' });
  const arm = rbox(0.04, 0.026, 0.05, 0.006);
  arm.translate(bx + 0.012, by - 0.03, bz + side * 0.015);
  C.mesh(g, arm, 'blackPlastic', { name: 'braço' });
  tagPart(g, id);
}

function buildDoors(C: BuildCtx, root: THREE.Group) {
  const fOut = frontOutline(), rOut = rearOutline();
  for (const side of SIDES) {
    // ---- dianteira
    const idF = side < 0 ? 'carr.porta_de' : 'carr.porta_dd';
    const gF = C.part(idF, root, [0.04, 0, side * 0.55], 'externo');
    doorShell(C, gF, [[0.79, 0.25], [-0.052, 0.25]], side, 40);
    windowParts(C, gF, side, 0.772, -0.04, frontWinTop, fOut);
    C.mesh(gF, sidePanel(sampleX(-0.058, -0.034, 3, belt), frontWinTop, 4, 10, side, 0.003), 'blackPlastic', { name: 'aplique da coluna B' });
    const hF = rbox(0.11, 0.024, 0.02, 0.008);
    const yF = belt(0.03) - 0.075;
    hF.translate(0.03, yF, side * (hw(0.03, yF) + 0.008));
    C.mesh(gF, hF, 'blackPlastic', { name: 'maçaneta' });
    const lk = cyl(0.008, 0.012, 16);
    lk.rotateX(Math.PI / 2);
    lk.translate(0.11, yF, side * (hw(0.11, yF) + 0.004));
    C.mesh(gF, lk, 'chrome', { name: 'cilindro da fechadura' });
    buildMirror(C, gF, side);
    // ---- traseira
    const idR = side < 0 ? 'carr.porta_te' : 'carr.porta_td';
    const gR = C.part(idR, root, [-0.06, 0, side * 0.55], 'externo');
    doorShell(C, gR, rearDoorBottom(), side, 44);
    windowParts(C, gR, side, -0.07, -0.848, rearWinTop, rOut);
    C.mesh(gR, tube(onSide(dens([[-0.71, belt(-0.71)], [-0.71, rearWinTop(-0.71)]], 0.04), side, -0.008), 0.008, 16, 6), 'blackPlastic', { name: 'divisor do vidro fixo' });
    const hR = rbox(0.11, 0.024, 0.02, 0.008);
    const yR = belt(-0.76) - 0.075;
    hR.translate(-0.76, yR, side * (hw(-0.76, yR) + 0.008));
    C.mesh(gR, hR, 'blackPlastic', { name: 'maçaneta' });
  }
}

function lateralBottom(): P2[] {
  const pts: P2[] = [];
  for (let x = -0.78; x > -0.852; x -= 0.012) pts.push([x, rearWinTop(x) + 0.004]);
  pts.push([-0.858, rearWinTop(-0.852) + 0.004]);
  pts.push([-0.865, 0.455]);
  for (let x = -0.872; x >= -1.7; x -= 0.01) pts.push([x, Math.max(archY(x, AXR, ARCH), 0.26 + 0.24 * sstep(-1.44, -1.52, x), 0.24)]);
  pts.push([-1.7, 0.5]);
  return pts;
}

function buildLaterals(C: BuildCtx, root: THREE.Group) {
  for (const side of SIDES) {
    const g = C.part(side < 0 ? 'carr.lateral_e' : 'carr.lateral_d', root, [-0.05, 0, side * 0.35], 'externo');
    const b = resample(lateralBottom(), 90);
    C.mesh(g, gridGeo(rowsFor(b, latTop, 30, side, 0), () => V(0, 0, side)), 'paint', { name: 'lateral traseira e coluna C' });
    archFlange(C, g, b, AXR, side);
  }
}

function buildRoof(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.teto', root, [0, 0.45, 0], 'externo');
  const roof = paramSurface((u, v) => {
    const zn = u * 2 - 1, a = Math.abs(zn);
    const x = lerp(0.108 + 0.015 * zn * zn, -1.3 + 0.012 * zn * zn, v);
    const rw = hw(x, roofEY(x)) - 0.006;
    let y = roofCY(x) - 0.025 * zn * zn;
    if (a > 0.95) y -= 0.015 * ((a - 0.95) / 0.05) ** 2;
    return V(x, y, zn * rw);
  }, 40, 44);
  C.mesh(g, orientGeo(roof, () => V(0, 1, 0)), 'paint', { name: 'teto' });
}

// ---------------------------------------------------------------- vidros dianteiro/traseiro
const wsBase = (s: number) => V(0.8 - 0.025 * s * s, 0.965 - 0.03 * s * s, s * (hw(0.775, 0.935) - 0.03));
const wsTop = (s: number) => V(0.105 + 0.02 * s * s, 1.4 - 0.025 * s * s, s * (hw(0.125, 1.375) - 0.03));
const WS_N = V(0.435, 0.695, 0).normalize();
function wsPt(s: number, v: number) {
  const p = wsBase(s).lerp(wsTop(s), v);
  return p.addScaledVector(WS_N, 0.012 * Math.sin(Math.PI * v) * (1 - 0.5 * s * s));
}

function buildWindshield(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.parabrisa', root, [0.25, 0.3, 0], 'vidros');
  C.mesh(g, orientGeo(paramSurface((u, v) => wsPt(u * 2 - 1, v), 30, 20), () => WS_N), 'glass', { name: 'para-brisa' });
  const loop: THREE.Vector3[] = [];
  for (let k = 0; k <= 16; k++) loop.push(wsPt(lerp(-1, 1, k / 16), 0));
  for (let k = 1; k <= 10; k++) loop.push(wsPt(1, k / 10));
  for (let k = 1; k <= 16; k++) loop.push(wsPt(lerp(1, -1, k / 16), 1));
  for (let k = 1; k < 10; k++) loop.push(wsPt(-1, 1 - k / 10));
  C.mesh(g, tube(loop, 0.008, 140, 6, true), 'rubber', { name: 'borracha de vedação' });
}

function buildCowl(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.grelha_auvent', root, [0.05, 0.22, 0], 'externo');
  const pt = (u: number, v: number) => {
    const s = u * 2 - 1;
    const w = lerp(hw(0.79, 0.94) - 0.04, hw(0.868, hoodEY(0.868)) - 0.03, v);
    const xr = 0.803 - 0.025 * s * s, yr = 0.956 - 0.03 * s * s;
    const xf = 0.866 + 0.008 * s * s, yf = hoodCY(0.866) - 0.035 * s * s - 0.014;
    return V(lerp(xr, xf, v), lerp(yr, yf, v) + 0.006 * Math.sin(Math.PI * v), s * w);
  };
  C.mesh(g, orientGeo(paramSurface(pt, 36, 4), () => V(0, 1, 0)), 'blackPlastic', { name: 'grelha' });
  const slots: THREE.BufferGeometry[] = [];
  for (let k = -9; k <= 9; k++) {
    if (Math.abs(k) < 2) continue;
    const u = 0.5 + k * 0.047;
    const p = pt(u, 0.5);
    const b = rbox(0.04, 0.006, 0.012, 0.002);
    b.rotateZ(-0.35);
    b.translate(p.x, p.y + 0.003, p.z);
    slots.push(b);
  }
  C.mesh(g, merge(slots), 'greyPlastic', { name: 'aletas de entrada de ar' });
}

function buildWipers(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.limpadores', root, [0.12, 0.28, 0], 'externo');
  const geos: THREE.BufferGeometry[] = [];
  const blades: THREE.BufferGeometry[] = [];
  for (const [pz, len] of [[-0.5, 0.52], [0.04, 0.5]] as [number, number][]) {
    const piv = V(0.835, 0.958, pz);
    const s0 = pz / (hw(0.775, 0.935) - 0.03), s1 = (pz + len) / (hw(0.775, 0.935) - 0.03);
    const tip = wsPt(Math.min(0.96, s1), 0.07).addScaledVector(WS_N, 0.02);
    const mid = wsPt(lerp(s0, s1, 0.5), 0.05).addScaledVector(WS_N, 0.03);
    geos.push(tube([piv, mid, tip], 0.006, 16, 6));
    geos.push(lathe([[0.016, -0.01], [0.016, 0.012], [0.008, 0.02], [0.001, 0.02]], 16).translate(piv.x, piv.y, piv.z));
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) pts.push(wsPt(lerp(Math.max(-0.97, s1 - 0.62), Math.min(0.97, s1), k / 10), 0.06).addScaledVector(WS_N, 0.012));
    blades.push(tube(pts, 0.005, 20, 4));
  }
  C.mesh(g, merge(geos), 'blackMetal', { name: 'braços e eixos' });
  C.mesh(g, merge(blades), 'rubber', { name: 'palhetas' });
}

const RG_WB = hw(-1.7, 0.972) - 0.035;
const RG_WT = hw(-1.318, 1.392) - 0.035;
const RG_N = V(-0.42, 0.404, 0).normalize();
function rgPt(s: number, v: number, ez = 0, back = 0) {
  const x = lerp(-1.722 + 0.042 * s * s, -1.318 + 0.02 * s * s, v);
  const y = lerp(0.972 - 0.008 * s * s, 1.392 - 0.006 * s * s, v);
  const w = lerp(RG_WB, RG_WT, v) + ez;
  const bulge = 0.01 * Math.sin(Math.PI * clamp01(v)) * (1 - 0.5 * s * s) + back;
  return V(x + RG_N.x * bulge, y + RG_N.y * bulge, s * w);
}

function buildTailgate(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.tampa_traseira', root, [-0.45, 0.15, 0], 'externo');
  const lower = paramSurface((u, v) => {
    const zn = u * 2 - 1, z = zn * 0.545;
    const y = lerp(0.552, 0.975, v);
    const plate_ = (1 - sstep(0.24, 0.27, Math.abs(z))) * sstep(0.6, 0.62, y) * (1 - sstep(0.74, 0.76, y));
    return V(tailX(y, zn) + 0.012 * plate_, y, z);
  }, 40, 28);
  C.mesh(g, orientGeo(lower, () => V(-1, 0, 0)), 'paint', { name: 'painel inferior da tampa' });
  // moldura do vidro (anel entre a borda do vidro e o contorno externo)
  const K = 14;
  const loopIn: THREE.Vector3[] = [], loopOut: THREE.Vector3[] = [];
  const add = (s: number, v: number, so: number, vo: number) => { loopIn.push(rgPt(s, v, 0.004, 0.002)); loopOut.push(rgPt(so, vo, 0.03, 0.004)); };
  for (let k = 0; k <= K; k++) { const s = lerp(-1, 1, k / K); add(s, 0, s, -0.03); }
  for (let k = 1; k <= K; k++) { const v = k / K; add(1, v, 1, lerp(-0.03, 1.06, v)); }
  for (let k = 1; k <= K; k++) { const s = lerp(1, -1, k / K); add(s, 1, s, 1.06); }
  for (let k = 1; k <= K; k++) { const v = 1 - k / K; add(-1, v, -1, lerp(-0.03, 1.06, v)); }
  C.mesh(g, ruled(loopIn, loopOut, 2), 'blackPlastic', { name: 'moldura do vidro (borracha de vedação)' });
  const hdl = rbox(0.022, 0.035, 0.16, 0.006);
  hdl.translate(tailX(0.83, 0) - 0.008, 0.83, 0);
  C.mesh(g, hdl, 'blackPlastic', { name: 'puxador' });
  const lock = cylX(0.009, 0.014, 16);
  lock.translate(tailX(0.86, 0) - 0.01, 0.86, 0);
  C.mesh(g, lock, 'chrome', { name: 'fechadura' });
  const hinges: THREE.BufferGeometry[] = [];
  for (const z of [-0.42, 0.42]) { const b = rbox(0.06, 0.02, 0.05, 0.004); b.translate(-1.3, roofCY(-1.3) - 0.03, z); hinges.push(b); }
  C.mesh(g, merge(hinges), 'steelDark', { name: 'dobradiças' });
  // vidro traseiro aninhado na tampa (colado à moldura)
  const gv = C.part('carr.vidro_traseiro', g, [-0.18, 0.12, 0], 'vidros');
  C.mesh(gv, orientGeo(paramSurface((u, v) => rgPt(u * 2 - 1, v), 28, 18), () => RG_N), 'glass', { name: 'vidro traseiro' });
  tagPart(gv, 'carr.vidro_traseiro');
}

// ---------------------------------------------------------------- para-choques, grade, luzes
const FB_PLAN: P2[] = [[1.5, -0.79], [1.66, -0.772], [1.79, -0.725], [1.875, -0.62], [1.925, -0.42], [1.943, -0.2], [1.947, 0], [1.943, 0.2], [1.925, 0.42], [1.875, 0.62], [1.79, 0.725], [1.66, 0.772], [1.5, 0.79]];
const RB_PLAN: P2[] = [[-1.47, -0.79], [-1.6, -0.778], [-1.7, -0.738], [-1.752, -0.64], [-1.771, -0.45], [-1.777, -0.2], [-1.778, 0], [-1.777, 0.2], [-1.771, 0.45], [-1.752, 0.64], [-1.7, 0.738], [-1.6, 0.778], [-1.47, 0.79]];

function buildBumpers(C: BuildCtx, root: THREE.Group) {
  const gF = C.part('carr.parachoque_dianteiro', root, [0.45, 0, 0], 'externo');
  const profF = (P: THREE.Vector3): P2[] => {
    const top = lerp(0.5, 0.574, sstep(1.78, 1.86, P.x));
    return [[-0.045, top - 0.006], [-0.012, top], [0, top - 0.014], [0.004, top - 0.06], [0.005, 0.43], [0, 0.39], [0.005, 0.35], [0.005, 0.3], [-0.004, 0.255], [-0.03, 0.228], [-0.075, 0.222]];
  };
  C.mesh(gF, bumperSweep(FB_PLAN, [1.4, 0], profF, 90), 'greyPlastic', { name: 'capa do para-choque' });
  C.mesh(gF, bumperSweep(FB_PLAN, [1.4, 0], () => [[0.003, 0.415], [0.011, 0.405], [0.011, 0.385], [0.003, 0.375]], 90), 'blackPlastic', { name: 'friso de proteção' });
  C.mesh(gF, bumperSweep(FB_PLAN, [1.4, 0], () => [[0.0075, 0.346], [0.0085, 0.323], [0.0075, 0.3]], 90, P => Math.abs(P.z) < 0.42), 'blackPlastic', { name: 'entrada de ar inferior' });
  const gR = C.part('carr.parachoque_traseiro', root, [-0.45, 0, 0], 'externo');
  const profR = (P: THREE.Vector3): P2[] => {
    const top = lerp(0.5, 0.535, sstep(-1.7, -1.76, P.x));
    return [[-0.05, top - 0.006], [-0.012, top], [0, top - 0.012], [0.005, top - 0.05], [0.005, 0.4], [0, 0.37], [0.005, 0.34], [0.004, 0.27], [-0.01, 0.24], [-0.04, 0.226], [-0.08, 0.222]];
  };
  C.mesh(gR, bumperSweep(RB_PLAN, [-1.4, 0], profR, 90), 'greyPlastic', { name: 'capa do para-choque' });
  C.mesh(gR, bumperSweep(RB_PLAN, [-1.4, 0], () => [[0.003, 0.385], [0.011, 0.377], [0.011, 0.36], [0.003, 0.352]], 90), 'blackPlastic', { name: 'friso de proteção' });
}

function rectLoop(z0: number, z1: number, y0: number, y1: (z: number) => number, k = 10): P2[] {
  const o: P2[] = [];
  for (let i = 0; i <= k; i++) o.push([lerp(z0, z1, i / k), y0]);
  for (let i = 1; i <= 4; i++) o.push([z1, lerp(y0, y1(z1), i / 4)]);
  for (let i = 1; i <= k; i++) { const z = lerp(z1, z0, i / k); o.push([z, y1(z)]); }
  for (let i = 1; i <= 4; i++) o.push([z0, lerp(y1(z0), y0, i / 4)]);
  return o;
}

function buildGrille(C: BuildCtx, root: THREE.Group) {
  const g = C.part('carr.grade', root, [0.3, 0.05, 0], 'externo');
  const at = (z: number, y: number, off: number) => V(xFace(z, y) + off, y, z);
  const outer = rectLoop(-0.165, 0.165, 0.594, () => 0.74).map(([z, y]) => at(z, y, 0.003));
  const inner = rectLoop(-0.145, 0.145, 0.608, () => 0.726).map(([z, y]) => at(z, y, -0.006));
  C.mesh(g, ruled(outer, inner, 1), 'blackPlastic', { name: 'moldura' });
  const slats: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const y = 0.624 + k * 0.03;
    const b = rbox(0.016, 0.009, 0.29, 0.002);
    b.rotateZ(0.5);
    b.translate(xFace(0, y) - 0.012, y, 0);
    slats.push(b);
  }
  C.mesh(g, merge(slats), 'blackPlastic', { name: 'aletas' });
  const emb: THREE.BufferGeometry[] = [];
  for (let k = -2; k <= 2; k++) { const b = rbox(0.005, 0.036, 0.006, 0.001); b.rotateX(0.35); b.translate(xFace(0, 0.667) + 0.004, 0.667, k * 0.012); emb.push(b); }
  C.mesh(g, merge(emb), 'chrome', { name: 'emblema' });
}

function buildHeadlights(C: BuildCtx, root: THREE.Group) {
  const z0 = 0.178, zs = 0.586, z1 = 0.668, y0 = 0.588;
  const y1 = (z: number) => 0.745 - 0.03 * (z / z1) ** 4;
  for (const side of SIDES) {
    const id = side < 0 ? 'carr.farol_e' : 'carr.farol_d';
    const g = C.part(id, root, [0.32, 0.04, side * 0.12], 'iluminacao');
    const at = (z: number, y: number, off: number) => V(xFace(z, y) + off, y, side * z);
    const patch = (za: number, zb: number, off: number, inset = 0) => orientGeo(paramSurface((u, v) => { const z = lerp(za + inset, zb - inset, u); return at(z, lerp(y0 + inset, y1(z) - inset, v), off); }, 18, 6), () => V(1, 0, 0));
    C.mesh(g, patch(z0, zs, 0.004), 'lensClear', { name: 'lente do farol' });
    C.mesh(g, patch(zs + 0.004, z1, 0.004), 'lensAmber', { name: 'lente da seta' });
    C.mesh(g, patch(z0, z1, -0.034, 0.008), 'chrome', { name: 'refletor' });
    const loopA = rectLoop(z0, z1, y0, y1, 12).map(([z, y]) => at(z, y, 0.004));
    const loopB = rectLoop(z0, z1, y0, y1, 12).map(([z, y]) => at(z, y, -0.05));
    C.mesh(g, ruled(loopA, loopB, 1), 'blackPlastic', { name: 'carcaça' });
    const zc = 0.37, yc = 0.665;
    const bulb = lathe([[0.001, 0], [0.008, 0.004], [0.009, 0.016], [0.006, 0.024], [0.001, 0.026]], 16);
    bulb.rotateZ(-Math.PI / 2);
    bulb.translate(xFace(zc, yc) - 0.03, yc, side * zc);
    C.mesh(g, bulb, 'lensClear', { name: 'lâmpada' });
    const div = rbox(0.006, y1(zs) - y0, 0.004, 0.001);
    div.translate(xFace(zs, 0.66) + 0.002, (y0 + y1(zs)) / 2, side * (zs + 0.002));
    C.mesh(g, div, 'blackPlastic', { name: 'divisória' });
  }
}

function lampPt(side: Side, u: number, y: number, off: number) {
  const lean = 0.05 * clamp01((y - 0.552) / 0.423);
  const p0x = -1.742 + lean, p0z = 0.548;
  const zs = hw(-1.7, y) - 0.003;
  const p1x = -1.748 + lean * 0.6, p1z = zs - 0.004;
  const p2x = -1.7, p2z = zs;
  const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
  const x = a * p0x + b * p1x + c * p2x, z = a * p0z + b * p1z + c * p2z;
  const dx = 2 * (1 - u) * (p1x - p0x) + 2 * u * (p2x - p1x), dz = 2 * (1 - u) * (p1z - p0z) + 2 * u * (p2z - p1z);
  const len = Math.hypot(dx, dz) || 1;
  return V(x - (dz / len) * off, y, side * (z + (dx / len) * off));
}

function buildTailLamps(C: BuildCtx, root: THREE.Group) {
  const Y0 = 0.565, Y1 = 0.975;
  const bands: [number, number, 'lensRed' | 'lensAmber' | 'lensClear', string][] = [
    [0.0, 0.18, 'lensRed', 'lente inferior'], [0.18, 0.31, 'lensClear', 'lente de ré'], [0.31, 0.52, 'lensAmber', 'lente da seta'], [0.52, 1.0, 'lensRed', 'lente de lanterna e freio'],
  ];
  for (const side of SIDES) {
    const id = side < 0 ? 'carr.lanterna_e' : 'carr.lanterna_d';
    const g = C.part(id, root, [-0.3, 0, side * 0.12], 'iluminacao');
    const out = () => V(-1, 0, side * 0.6);
    for (const [v0, v1, m, name] of bands) {
      const geo = paramSurface((u, v) => lampPt(side, u, lerp(Y0, Y1, lerp(v0, v1, v)), 0.004), 10, 4);
      C.mesh(g, orientGeo(geo, out), m, { name });
    }
    const per = (off: number) => {
      const o: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) o.push(lampPt(side, k / 8, Y0, off));
      for (let k = 1; k <= 8; k++) o.push(lampPt(side, 1, lerp(Y0, Y1, k / 8), off));
      for (let k = 1; k <= 8; k++) o.push(lampPt(side, 1 - k / 8, Y1, off));
      for (let k = 1; k <= 8; k++) o.push(lampPt(side, 0, lerp(Y1, Y0, k / 8), off));
      return o;
    };
    C.mesh(g, ruled(per(0.004), per(-0.05), 1), 'blackPlastic', { name: 'carcaça' });
    C.mesh(g, paramSurface((u, v) => lampPt(side, u, lerp(Y0, Y1, v), -0.05), 8, 4), 'blackPlastic', { name: 'fundo da carcaça' });
  }
}

// ---------------------------------------------------------------- interior
function buildInterior(C: BuildCtx, root: THREE.Group) {
  // ---- painel (tablier)
  const gp = C.part('carr.painel', root, [-0.12, 0.32, 0], 'interior');
  const dashProf: P2[] = [[0.79, 0.925], [0.66, 0.945], [0.53, 0.935], [0.475, 0.905], [0.462, 0.84], [0.47, 0.76], [0.5, 0.67], [0.56, 0.6], [0.7, 0.575], [0.79, 0.6]];
  C.mesh(gp, extrudeZ(dashProf, -0.69, 0.69, 0.008, true), 'interior', { name: 'corpo do painel' });
  const arc: P2[] = [];
  for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI; arc.push([-0.36 - 0.18 * Math.cos(a), 0.925 + 0.075 * Math.sin(a)]); }
  for (let k = 16; k >= 0; k--) { const a = (k / 16) * Math.PI; arc.push([-0.36 - 0.166 * Math.cos(a), 0.925 + 0.062 * Math.sin(a)]); }
  C.mesh(gp, extrudeX(arc, 0.47, 0.6, 0.002), 'interior', { name: 'capuz do quadro' });
  C.mesh(gp, extrudeZ([[0.468, 0.86], [0.462, 0.7], [0.49, 0.55], [0.53, 0.44], [0.68, 0.44], [0.7, 0.86]], -0.11, 0.11, 0.006), 'interior', { name: 'console central' });
  C.mesh(gp, extrudeZ([[0.47, 0.44], [0.47, 0.37], [0.2, 0.37], [0.18, 0.41], [0.3, 0.415]], -0.09, 0.09, 0.006), 'interior', { name: 'console inferior' });
  const radio = rbox(0.02, 0.052, 0.18, 0.003);
  radio.translate(0.456, 0.75, 0);
  C.mesh(gp, radio, 'blackPlastic', { name: 'espaço do rádio' });
  const knobs: THREE.BufferGeometry[] = [];
  for (const z of [-0.06, 0, 0.06]) { const k = lathe([[0.016, 0], [0.016, 0.012], [0.012, 0.018], [0.001, 0.018]], 20); k.rotateZ(Math.PI / 2); k.translate(0.466, 0.635, z); knobs.push(k); }
  C.mesh(gp, merge(knobs), 'blackPlastic', { name: 'comandos de ventilação' });
  const vents: THREE.BufferGeometry[] = [];
  for (const z of [-0.055, 0.055]) {
    const f = rbox(0.02, 0.05, 0.085, 0.004); f.translate(0.468, 0.875, z); vents.push(f);
    for (let k = 0; k < 4; k++) { const s = rbox(0.004, 0.003, 0.075, 0.001); s.translate(0.456, 0.858 + k * 0.011, z); vents.push(s); }
  }
  for (const z of [-0.6, 0.6]) { const r = lathe([[0.035, 0], [0.04, 0.004], [0.04, 0.016], [0.03, 0.02], [0.03, 0.006]], 24); r.rotateZ(Math.PI / 2); r.translate(0.49, 0.85, z); vents.push(r); }
  C.mesh(gp, merge(vents), 'blackPlastic', { name: 'saídas de ar' });
  const glove = rbox(0.014, 0.12, 0.32, 0.006);
  glove.rotateZ(-0.12);
  glove.translate(0.462, 0.745, 0.42);
  C.mesh(gp, glove, 'interior', { name: 'tampa do porta-luvas', color: 0x323438 });
  const gh = rbox(0.012, 0.016, 0.07, 0.003);
  gh.translate(0.454, 0.79, 0.42);
  C.mesh(gp, gh, 'blackPlastic', { name: 'puxador do porta-luvas' });

  // ---- quadro de instrumentos (EDX sem conta-giros — MAN fig. 4)
  const gq = C.part('carr.quadro_instrumentos', gp, [-0.14, 0.08, 0], 'interior');
  const cl = new THREE.Group();
  cl.position.set(0.53, 0.905, -0.36);
  cl.rotation.z = -0.25;
  gq.add(cl);
  const face = rbox(0.012, 0.115, 0.34, 0.01);
  C.mesh(cl, face, 'blackPlastic', { name: 'moldura do quadro' });
  const dial = (zc: number, r: number, a0: number, a1: number, nt: number, name: string) => {
    const ring = lathe([[r, 0], [r + 0.005, 0.001], [r + 0.006, 0.008], [r + 0.001, 0.01]], 40);
    ring.rotateZ(Math.PI / 2);
    ring.translate(-0.005, 0, zc);
    C.mesh(cl, ring, 'chrome', { name: name + ' — aro' });
    const disk = cylX(r, 0.003, 40);
    disk.translate(-0.007, 0, zc);
    C.mesh(cl, disk, 'interior', { name: name + ' — mostrador', color: 0x121316 });
    const ticks: THREE.BufferGeometry[] = [];
    for (let k = 0; k <= nt; k++) {
      const phi = lerp(a0, a1, k / nt);
      const t = rbox(0.002, k % 2 ? 0.006 : 0.01, 0.0025, 0.0005);
      t.rotateX(phi);
      t.translate(-0.01, (r - 0.009) * Math.cos(phi), zc + (r - 0.009) * Math.sin(phi));
      ticks.push(t);
    }
    C.mesh(cl, merge(ticks), 'chrome', { name: name + ' — graduação', color: 0xe8e8e8 });
    const piv = new THREE.Group();
    piv.position.set(-0.012, 0, zc);
    cl.add(piv);
    const nd = rbox(0.0015, r * 0.92, 0.0035, 0.0005);
    nd.translate(0, r * 0.46 - 0.006, 0);
    C.mesh(piv, nd, 'redPaint', { name: name + ' — ponteiro' });
    const hub = cylX(0.006, 0.006, 16);
    hub.translate(-0.002, 0, 0);
    C.mesh(piv, hub, 'blackPlastic', { name: name + ' — cubo' });
    piv.rotation.x = a0;
    return piv;
  };
  R.speedo = dial(0, 0.05, -2.356, 2.356, 18, 'velocímetro');
  R.fuel = dial(-0.118, 0.03, -0.785, 0.785, 4, 'indicador de combustível');
  R.temp = dial(0.118, 0.03, -0.785, 0.785, 4, 'indicador de temperatura');
  R.fuel.rotation.x = 0;
  const lampAt = (z: number, k: 'lensRed' | 'lensAmber', name: string) => {
    const base = rbox(0.003, 0.012, 0.016, 0.001);
    base.translate(-0.006, -0.045, z);
    C.mesh(cl, base, 'blackPlastic', { name: name + ' (apagada)' });
    const lit = rbox(0.003, 0.012, 0.016, 0.001);
    lit.translate(-0.008, -0.045, z);
    const m = C.mesh(cl, lit, k, { name });
    m.visible = false;
    return m;
  };
  R.lampCharge = lampAt(-0.03, 'lensRed', 'luz-espia de carga da bateria');
  R.lampOil = lampAt(0.03, 'lensRed', 'luz-espia de pressão do óleo');
  glow(R.lampCharge, 0xff2a10);
  glow(R.lampOil, 0xff2a10);
  tagPart(gq, 'carr.quadro_instrumentos');

  // ---- bancos
  const gb = C.part('carr.bancos', root, [-0.05, 0.3, 0], 'interior');
  const seatG: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  for (const zc of [L.steeringWheel.z, -L.steeringWheel.z]) {
    seatG.push(extrudeZ([[0.2, 0.505], [0.06, 0.525], [-0.12, 0.515], [-0.22, 0.49], [-0.25, 0.43], [-0.2, 0.38], [0.18, 0.38], [0.235, 0.44]], zc - 0.24, zc + 0.24, 0.015, true));
    seatG.push(extrudeZ([[-0.205, 0.5], [-0.19, 0.62], [-0.215, 0.78], [-0.27, 0.98], [-0.3, 1.07], [-0.37, 1.09], [-0.38, 1.0], [-0.34, 0.8], [-0.31, 0.62], [-0.3, 0.48]], zc - 0.25, zc + 0.25, 0.015, true));
    for (const dz of [-0.22, 0.22]) seatG.push(extrudeZ([[-0.19, 0.6], [-0.17, 0.66], [-0.22, 0.95], [-0.25, 0.95], [-0.24, 0.66]], zc + dz - 0.03, zc + dz + 0.03, 0.01, true));
    const hr = rbox(0.08, 0.16, 0.25, 0.03);
    hr.rotateZ(0.18);
    hr.translate(-0.36, 1.2, zc);
    seatG.push(hr);
    for (const dz of [-0.07, 0.07]) posts.push(rod(V(-0.335, 1.06, zc + dz), V(-0.35, 1.13, zc + dz), 0.006, 10));
    const base = rbox(0.4, 0.07, 0.44, 0.01);
    base.translate(-0.01, 0.345, zc);
    frame.push(base);
    for (const dz of [-0.17, 0.17]) {
      frame.push(rod(V(0.25, 0.275, zc + dz), V(-0.3, 0.275, zc + dz), 0.012, 10));
      for (const x of [0.2, -0.27]) { const f = rbox(0.04, 0.04, 0.03, 0.004); f.translate(x, 0.27, zc + dz); frame.push(f); }
    }
    const knob = lathe([[0.025, 0], [0.025, 0.012], [0.015, 0.02], [0.001, 0.02]], 20);
    knob.rotateX(Math.sign(zc) * Math.PI / 2);
    knob.translate(-0.25, 0.47, zc + Math.sign(zc) * 0.255);
    frame.push(knob);
  }
  seatG.push(extrudeZ([[-0.56, 0.54], [-0.7, 0.56], [-0.95, 0.555], [-1.02, 0.52], [-1.02, 0.42], [-0.6, 0.34], [-0.55, 0.47]], -0.56, 0.56, 0.015, true));
  seatG.push(extrudeZ([[-1.0, 0.55], [-1.02, 0.75], [-1.07, 0.95], [-1.16, 0.97], [-1.12, 0.75], [-1.09, 0.55]], -0.56, 0.56, 0.015, true));
  C.mesh(gb, merge(seatG), 'seat', { name: 'estofamento' });
  C.mesh(gb, merge(frame), 'steelDark', { name: 'trilhos e estrutura' });
  C.mesh(gb, merge(posts), 'chrome', { name: 'hastes dos encostos de cabeça' });
}

// ================================================================== construção: estrutura (monobloco)
function floorHalfW(x: number) {
  const inWheel = sstep(-0.76, -0.86, x) * (1 - sstep(-1.5, -1.6, x));
  return lerp(0.745, 0.575, inWheel);
}
function floorY(x: number, z: number) {
  let y = L.floorY + 0.16 * sstep(-0.5, -0.72, x);
  const tH = 0.12 * sstep(0.74, 0.62, x) * (1 - sstep(-0.35, -0.52, x));
  y += tH * (1 - sstep(0.09, 0.16, Math.abs(z)));
  const r = Math.hypot((x + 1.5) / 0.25, (z + 0.12) / 0.3);
  y -= 0.1 * (1 - sstep(0.75, 1.0, r));
  return y;
}

function buildStructure(E: BuildCtx, root: THREE.Group) {
  // ---- assoalho
  const ga = E.part('est.assoalho', root, [0, -0.32, 0], 'monobloco');
  const floor = paramSurface((u, v) => {
    const x = lerp(0.7, -1.76, v);
    const z = (u * 2 - 1) * floorHalfW(x);
    return V(x, floorY(x, z), z);
  }, 64, 80);
  E.mesh(ga, orientGeo(floor, () => V(0, 1, 0)), 'paintDark', { name: 'piso com túnel central' });
  const cross: THREE.BufferGeometry[] = [];
  for (const x of [0.2, -0.27]) {
    const path: THREE.Vector3[] = [];
    for (let k = 0; k <= 30; k++) { const z = lerp(-0.72, 0.72, k / 30); path.push(V(x, floorY(x, z) + 0.02, z)); }
    cross.push(sweep(path, rrect(0.06, 0.035, 0.008, 2)));
  }
  E.mesh(ga, merge(cross), 'paintDark', { name: 'travessas dos bancos' });
  E.mesh(ga, orientGeo(paramSurface((u, v) => V(-1.765 - 0.008 * Math.sin(Math.PI * u), lerp(0.38, 0.55, v), (u * 2 - 1) * 0.7), 20, 4), () => V(-1, 0, 0)), 'paintDark', { name: 'painel traseiro' });

  // ---- longarinas
  const gl = E.part('est.longarinas', root, [0, -0.45, 0], 'monobloco');
  const rails: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    const z = s * 0.53;
    rails.push(sweep([V(1.86, 0.4, z), V(1.4, 0.41, z), V(1.0, 0.4, z), V(0.8, 0.34, z), V(0.62, 0.22, z), V(0.3, 0.18, z), V(-0.1, 0.18, z), V(-0.45, 0.185, z)], rrect(0.065, 0.1, 0.012), true, V(0, 1, 0), 60));
    rails.push(sweep([V(-0.45, 0.185, z), V(-0.62, 0.25, z), V(-0.78, 0.35, z), V(-1.2, 0.36, z), V(-1.76, 0.36, z)], rrect(0.06, 0.08, 0.01), true, V(0, 1, 0), 40));
    const cb = rbox(0.06, 0.08, 0.07, 0.008);
    cb.translate(1.89, 0.4, z);
    rails.push(cb);
  }
  E.mesh(gl, merge(rails), 'paintDark', { name: 'longarinas' });

  // ---- caixas de roda (dianteiras com torres McPherson, traseiras)
  const gc = E.part('est.caixas_roda', root, [0, 0.22, 0], 'monobloco');
  const shells: THREE.BufferGeometry[] = [];
  const towers: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    const rF = 0.372;
    shells.push(orientGeo(paramSurface((u, v) => { const ph = lerp(-0.1, Math.PI + 0.12, u); return V(AXF + rF * Math.cos(ph), WY + rF * Math.sin(ph), s * lerp(0.545, 0.775, v)); }, 36, 4), p => V(p.x - AXF, p.y - WY, 0)));
    const aF: THREE.Vector3[] = [], bF: THREE.Vector3[] = [];
    for (let k = 0; k <= 24; k++) { const ph = lerp(0.448, Math.PI - 0.448, k / 24); const x = AXF + rF * Math.cos(ph); aF.push(V(x, WY + rF * Math.sin(ph), s * 0.545)); bF.push(V(x, 0.45, s * 0.545)); }
    shells.push(ruled(aF, bF, 3));
    const tw = lathe([[0.088, 0.62], [0.088, 0.76], [0.08, 0.785], [0.05, 0.795], [0.032, 0.795], [0.032, 0.78]], 32);
    tw.translate(1.17, 0, s * 0.6);
    towers.push(tw);
    towers.push(sweep([V(0.84, 0.88, s * 0.71), V(1.17, 0.81, s * 0.71), V(1.55, 0.765, s * 0.7), V(1.76, 0.73, s * 0.64)], rrect(0.04, 0.05, 0.008), true, V(0, 1, 0), 30));
    const rR = 0.355;
    shells.push(orientGeo(paramSurface((u, v) => { const ph = lerp(0, Math.PI, u); return V(AXR + rR * Math.cos(ph), WY + rR * Math.sin(ph), s * lerp(0.58, 0.765, v)); }, 32, 4), p => V(p.x - AXR, p.y - WY, 0)));
    const aR: THREE.Vector3[] = [], bR: THREE.Vector3[] = [];
    for (let k = 0; k <= 22; k++) { const ph = lerp(0.318, Math.PI - 0.318, k / 22); const x = AXR + rR * Math.cos(ph); aR.push(V(x, WY + rR * Math.sin(ph), s * 0.58)); bR.push(V(x, 0.4, s * 0.58)); }
    shells.push(ruled(aR, bR, 3));
  }
  E.mesh(gc, merge(shells), 'paint', { name: 'caixas de roda' });
  E.mesh(gc, merge(towers), 'paint', { name: 'torres dos amortecedores e longarinas superiores' });

  // ---- painel corta-fogo (com plenum/auvent e travessa do painel)
  const gf = E.part('est.corta_fogo', root, [-0.22, 0.06, 0], 'monobloco');
  const prof = new THREE.SplineCurve([[0.66, 0.24], [0.75, 0.31], [0.805, 0.43], [L.firewallX, 0.55], [L.firewallX, 0.82], [0.835, 0.89], [0.875, 0.925], [0.84, 0.948], [0.795, 0.952]].map(([x, y]) => new THREE.Vector2(x, y)));
  const fw = paramSurface((u, v) => {
    const z = (u * 2 - 1) * 0.7;
    const p = prof.getPoint(v);
    const tf = (1 - sstep(0.09, 0.16, Math.abs(z))) * (1 - sstep(0.36, 0.48, p.y));
    return V(p.x, lerp(p.y, Math.max(p.y, 0.36), tf), z);
  }, 48, 40);
  E.mesh(gf, orientGeo(fw, () => V(1, 0.2, 0)), 'paint', { name: 'parede corta-fogo e plenum' });
  const beam: THREE.BufferGeometry[] = [rod(V(0.64, 0.8, -0.72), V(0.64, 0.8, 0.72), 0.022, 20)];
  const br = rbox(0.08, 0.06, 0.08, 0.006);
  br.translate(0.6, 0.77, L.steeringWheel.z);
  beam.push(br);
  E.mesh(gf, merge(beam), 'steelDark', { name: 'travessa do painel' });

  // ---- travessa do radiador (quadro frontal)
  const gt = E.part('est.travessa_radiador', root, [0.38, 0, 0], 'monobloco');
  const fr: THREE.BufferGeometry[] = [];
  const up: THREE.Vector3[] = [];
  for (let k = 0; k <= 24; k++) { const z = lerp(-0.64, 0.64, k / 24); up.push(V(1.8 - 0.04 * (z / 0.64) ** 2, 0.705, z)); }
  fr.push(sweep(up, rrect(0.05, 0.05, 0.008)));
  fr.push(sweep([V(1.82, 0.27, -0.56), V(1.82, 0.27, 0.56)], rrect(0.05, 0.045, 0.008), true, V(0, 1, 0), 2));
  for (const s of SIDES) {
    fr.push(sweep([V(1.815, 0.27, s * 0.34), V(1.8, 0.705, s * 0.34)], rrect(0.04, 0.04, 0.006), true, V(1, 0, 0), 2));
    fr.push(sweep([V(1.84, 0.36, s * 0.56), V(1.78, 0.705, s * 0.6)], rrect(0.04, 0.04, 0.006), true, V(1, 0, 0), 2));
  }
  E.mesh(gt, merge(fr), 'paint', { name: 'quadro do radiador' });
  const latch = [rbox(0.04, 0.05, 0.06, 0.006).translate(1.8, 0.745, 0), lathe([[0.012, 0], [0.012, 0.02], [0.006, 0.03], [0.001, 0.03]], 16).translate(1.8, 0.77, 0)];
  E.mesh(gt, merge(latch), 'steel', { name: 'fecho do capô' });

  // ---- soleiras (com pontos de macaco ▼ — MAN PDF 165–166)
  const gs = E.part('est.soleiras', root, [0, -0.22, 0], 'monobloco');
  const sec: P2[] = [[0.7, 0.28], [0.748, 0.282], [0.764, 0.262], [0.766, 0.19], [0.754, 0.172], [0.738, 0.168], [0.738, 0.148], [0.728, 0.148], [0.728, 0.168], [0.7, 0.172]];
  const sills: THREE.BufferGeometry[] = [];
  const jacks: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    sills.push(extrudeX(sec.map(([z, y]) => [s * z, y] as P2), -0.845, 0.82, 0.002));
    for (const x of [0.66, -0.7]) {
      const j = rbox(0.05, 0.016, 0.022, 0.003);
      j.translate(x, 0.142, s * 0.733);
      jacks.push(j);
      const tri = cyl(0.012, 0.004, 3);
      tri.rotateX(Math.PI / 2);
      tri.translate(x, 0.215, s * 0.768);
      jacks.push(tri);
    }
  }
  E.mesh(gs, merge(sills), 'paint', { name: 'soleiras' });
  E.mesh(gs, merge(jacks), 'steelDark', { name: 'pontos de apoio do macaco' });

  // ---- colunas A/B/C/D, longarinas e travessas do teto
  const gk = E.part('est.colunas', root, [0, 0.32, 0], 'monobloco');
  const cols: THREE.BufferGeometry[] = [];
  for (const s of SIDES) {
    const pa: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; const x = lerp(0.79, A1[0], t), y = lerp(0.9, A1[1] + 0.012, t); pa.push(V(x, y, s * (hw(x, y) - 0.02))); }
    cols.push(sweep(pa, rrect(0.032, 0.05, 0.008)));
    const pb: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++) { const y = lerp(0.27, doorTopY(-0.06) + 0.012, k / 16); pb.push(V(-0.06, y, s * (hw(-0.06, y) - 0.024))); }
    cols.push(sweep(pb, rrect(0.03, 0.07, 0.008)));
    const pc: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++) { const t = k / 16; const x = lerp(-0.88, -0.98, t * t), y = lerp(0.46, latTop(-0.98) - 0.01, t); pc.push(V(x, y, s * (hw(x, y) - 0.024))); }
    cols.push(sweep(pc, rrect(0.03, 0.08, 0.008)));
    const pd: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; const x = lerp(-1.29, -1.7, t), y = lerp(latTop(-1.29) - 0.01, 0.975, t); pd.push(V(x, y, s * (hw(x, y) - 0.045))); }
    for (let k = 1; k <= 6; k++) { const t = k / 6; pd.push(V(lerp(-1.71, -1.735, t), lerp(0.96, 0.57, t), s * lerp(0.62, 0.565, t))); }
    cols.push(sweep(pd, rrect(0.03, 0.05, 0.008), true, V(0, 1, 0), 30));
    const pr: THREE.Vector3[] = [];
    for (let k = 0; k <= 30; k++) { const x = lerp(A1[0], -1.295, k / 30); const y = roofEY(x) - 0.018; pr.push(V(x, y, s * (hw(x, y) - 0.016))); }
    cols.push(sweep(pr, rrect(0.035, 0.04, 0.008)));
  }
  const header = (fx: (s: number) => number, fy: (s: number) => number, w: number) => {
    const p: THREE.Vector3[] = [];
    for (let k = 0; k <= 20; k++) { const s = lerp(-1, 1, k / 20); p.push(V(fx(s), fy(s), s * w)); }
    return sweep(p, rrect(0.05, 0.03, 0.008));
  };
  cols.push(header(s => 0.118 + 0.02 * s * s, s => 1.386 - 0.02 * s * s, hw(0.12, 1.37) - 0.02));
  cols.push(header(s => -1.3 + 0.012 * s * s, s => 1.4 - 0.012 * s * s, hw(-1.3, 1.39) - 0.02));
  for (const x of [-0.4, -0.92]) cols.push(header(() => x, s => roofCY(x) - 0.025 * s * s - 0.018, hw(x, 1.4) - 0.02));
  E.mesh(gk, merge(cols), 'paint', { name: 'colunas e estrutura do teto' });
}

// ================================================================== build / update
function buildAll(ctxFor: (s: 'carroceria' | 'estrutura') => BuildCtx, root: THREE.Group) {
  const C = ctxFor('carroceria');
  const E = ctxFor('estrutura');
  buildStructure(E, root);
  buildHood(C, root);
  buildFenders(C, root);
  buildDoors(C, root);
  buildLaterals(C, root);
  buildRoof(C, root);
  buildWindshield(C, root);
  buildCowl(C, root);
  buildWipers(C, root);
  buildTailgate(C, root);
  buildBumpers(C, root);
  buildGrille(C, root);
  buildHeadlights(C, root);
  buildTailLamps(C, root);
  buildInterior(C, root);
}

function update(f: SimFrame) {
  // capô: na vista explodida sobe (vetor de explosão) e gira em torno das dobradiças — efeito visual
  const h = R.hoodHandle;
  if (h && R.hoodPivot) {
    let e = 0;
    if (!h.benchTarget && h.benchT <= 0) e = clamp01((h.outer.matrix.elements[13] - h.user.elements[13]) / HOOD_LIFT);
    R.hoodPivot.rotation.z = e * 0.85;
  }
  // quadro de instrumentos: ponteiros e luzes-espia a partir do SimFrame (escala visual APROXIMADA)
  if (R.speedo) R.speedo.rotation.x = -2.356 + clamp01((Math.abs(f.drive.speed) * 3.6) / 180) * 4.712;
  if (R.temp) R.temp.rotation.x = -0.785 + clamp01((f.fluids.coolantTemp - 40) / 90) * 1.571;
  if (R.lampCharge) R.lampCharge.visible = f.fluids.ignitionOn && !f.fluids.chargeOn;
  if (R.lampOil) R.lampOil.visible = f.fluids.ignitionOn && f.fluids.oilPressure < 0.12;
}

// ================================================================== fichas técnicas
const MAN = (page: string, note?: string): SourceRef => ({ doc: 'MAN', page, note });
const ENG: SourceRef = { doc: 'ENG', page: 'reconstrução paramétrica deste gêmeo digital' };
const R_DIM = MAN('PDF 251 (F-21)', 'comprimento 3735, largura 1614, altura 1445, entre-eixos 2360 mm, bitolas 1388/1378 mm');
const R_COD = MAN('PDF 236 (F-6)', 'hatch 4 portas, código de carroceria 178226');
const R_ID = MAN('PDF 232 (F-2)', 'locais de identificação do chassi');
const R_TINTA = MAN('PDF 235 (F-5)', 'etiqueta de tinta na lateral interna da porta dianteira direita');
const R_MACACO = MAN('PDF 165–166', 'macaco na longarina, no ponto ▼ mais próximo da roda');
const R_COFRE = MAN('PDF 201 (E-9)', 'disposição do cofre ED/EDX');
const R_QUADRO = MAN('fig. 4 (quadro de instrumentos ED/EDX)', 'sem conta-giros; página do PDF não registrada na base');
const R_ELET = MAN('PDF 247 (F-17)', '12 V, negativo à massa');
const R_FUS = MAN('PDF 181', 'central de fusíveis do cofre');
const R_PNEU = MAN('PDF 246 (F-16)', 'pneus 155/80 R13, rodas 5,0 x 13');
const R_SUSP = MAN('PDF 244 (F-14)', 'McPherson na frente, eixo de torção atrás');
const R_ALIN = MAN('PDF 245 (F-15)', 'alinhamento e direção');
const R_PESO = MAN('PDF 252 (F-22)', '925 kg em ordem de marcha; carga útil 400 kg');
const R_TANQUE = MAN('PDF 253 (F-23)', 'tanque de 48 L');
const R_ARREF = MAN('PDF 240 (F-10)', 'circuito de arrefecimento');
const R_FREIO = MAN('PDF 243 (F-13)', 'servofreio a vácuo de 8"');
const R_ALT = MAN('PDF 248 (F-18)', 'alternador 65 A');

const GEO_NOTE = 'Reconstrução paramétrica a partir das cotas do MAN e de pontos-guia APROXIMADOS; não é CAD de fábrica.';
const sideM = (s: Side) => (s < 0 ? 'esquerdo' : 'direito');
const sideF = (s: Side) => (s < 0 ? 'esquerda' : 'direita');
const sideLoc = (s: Side) => (s < 0 ? 'Lado esquerdo (motorista, Z−)' : 'Lado direito (passageiro, Z+)');

const P_CAPO: PartInfo = {
  id: 'carr.capo', name: 'Capô', popular: 'Capô / tampa do motor', technical: 'Capô dianteiro articulado (chapa externa e reforço interno)',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Painéis externos', 'Capô'],
  location: 'Sobre o cofre do motor, da base do para-brisa (X≈0,87 m) até a frente (X≈1,89 m, Y≈0,80 m).',
  geometry: 'APROXIMADA', geometryNote: 'Superfície paramétrica com abaulamento transversal entre Y≈0,97 (traseira) e Y≈0,80 (frente), conforme L.hoodRearY/L.hoodFrontY; reforço, dobradiças e batedor ilustrativos. ' + GEO_NOTE,
  motion: 'Fixo com o carro em uso; articula nas dobradiças para abrir. Na vista explodida sobe 0,6 m e gira em torno da linha das dobradiças (efeito visual, sem simulação).',
  receives: 'Peso próprio e pressão aerodinâmica sobre a chapa; apoio nos batentes e no fecho.',
  transmits: 'Esforços para as dobradiças (região do auvent) e para o fecho na travessa do radiador.',
  levels: {
    oque: 'Painel articulado de aço estampado que fecha o compartimento do motor por cima. Tem uma chapa externa pintada e um reforço interno com nervuras, que dão rigidez sem acrescentar muito peso.',
    paraque: 'Protege motor, bateria e demais componentes do cofre contra chuva e sujeira, guia o ar sobre a carroceria e dá acesso aos pontos de manutenção (óleo, arrefecimento, fluido de freio, bateria).',
    como: 'Gira em duas dobradiças junto à base do para-brisa e fecha num fecho com trava de segurança na travessa superior do radiador. A curvatura funciona como uma casca: a forma aumenta a rigidez à flexão da chapa fina e evita que ela vibre com o vento.',
    conecta: 'Dobradiças na região do auvent/corta-fogo, fecho e batentes de borracha na travessa do radiador e cabo de abertura até a alavanca interna. Com ele aberto vê-se a disposição do cofre do ED/EDX (MAN PDF 201) e a plaqueta de identificação sob o capô (MAN PDF 232).',
    defeito: 'Batentes gastos ou desregulados deixam folga irregular e vibração em velocidade; fecho mal regulado pode impedir o travamento ou deixar o capô levantar em movimento. A corrosão costuma começar na bainha (borda dobrada) da frente.',
    diagnostico: 'Confira folgas iguais com para-lamas e grade, o funcionamento do cabo e da trava de segurança (segundo estágio) e a presença de bolhas de ferrugem na borda. Capô que vibra em alta velocidade indica batentes ou fecho desregulados.',
    manutencao: 'Lubrifique dobradiças e fecho periodicamente, regule os batentes e mantenha o cabo livre. Para fechar, solte de pequena altura em vez de empurrar no centro da chapa, que amassa com facilidade.',
  },
  symptoms: ['Capô vibrando em velocidade', 'Folga desigual com para-lamas ou grade', 'Dificuldade para abrir ou travar', 'Ferrugem na borda dianteira'],
  causes: ['Batentes de borracha gastos ou desregulados', 'Cabo de abertura esticado ou sem lubrificação', 'Dobradiças empenadas após colisão', 'Água retida na bainha da chapa'],
  care: ['Lubrificar dobradiças e fecho', 'Não apoiar peso sobre o capô', 'Conferir a trava de segurança após fechar'],
  specs: ['carr.cofre', 'dim.balanco_dianteiro', 'veic.cor'],
  refs: [R_COFRE, R_ID, ENG],
  tags: ['capo', 'capô', 'tampa do motor', 'tampa do cofre', 'hood', 'bonnet'],
  removable: true,
};

function fenderInfo(s: Side): PartInfo {
  return {
    id: s < 0 ? 'carr.paralama_e' : 'carr.paralama_d',
    name: `Para-lama dianteiro ${sideM(s)}`, popular: 'Paralama', technical: 'Para-lama dianteiro aparafusado (painel não estrutural)',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Painéis externos', `Para-lama dianteiro ${sideM(s)}`],
    location: `${sideLoc(s)}, de X≈0,80 m (porta) a X≈1,86 m (farol); arco centrado no eixo dianteiro (X=1,18 m, raio ≈0,335 m).`,
    geometry: 'APROXIMADA', geometryNote: 'Contorno lateral (arco de roda, linha do capô, recorte do para-choque) projetado na meia-largura da carroceria; abas internas ilustrativas. ' + GEO_NOTE,
    motion: 'Fixo. Na vista explodida afasta-se para o lado.',
    receives: 'Respingos e pedriscos lançados pelo pneu e pequenos impactos.',
    transmits: 'Esforços de fixação para a caixa de roda, a longarina superior e a coluna A.',
    levels: {
      oque: 'Painel de aço que cobre a roda dianteira, do para-choque até a porta, formando o arco da roda e a lateral do cofre.',
      paraque: 'Contém água, barro e pedras lançados pelo pneu, fecha o cofre lateralmente e dá a forma da frente do carro.',
      como: 'É aparafusado — não soldado — à borda da caixa de roda/longarina superior, à coluna A e ao suporte do farol, por isso pode ser trocado após pequenas batidas. O arco deixa folga para o pneu esterçar e para o curso da suspensão McPherson.',
      conecta: s > 0
        ? 'Caixa de roda dianteira, longarina superior, farol, para-choque dianteiro (abas laterais) e porta dianteira. O para-lama dianteiro direito é um dos locais de identificação do chassi (MAN PDF 232).'
        : 'Caixa de roda dianteira, longarina superior, farol, para-choque dianteiro (abas laterais) e porta dianteira. Do lado esquerdo, por dentro do cofre, ficam a bateria e a central de fusíveis (MAN PDF 201).',
      defeito: 'Amassados e ferrugem no arco (barro acumulado na aba interna), pneu raspando no arco quando a suspensão ou o alinhamento estão fora, e desalinhamento com capô e porta depois de colisões.',
      diagnostico: 'Inspecione a aba interna do arco e a junção com a coluna A, onde a sujeira se acumula. Folga irregular com capô ou porta indica fixação solta ou estrutura deformada; marcas de raspagem no arco apontam para suspensão ou pneus fora da medida (EDX: 155/80 R13, MAN PDF 246).',
      manutencao: 'Lave o interior do arco, retoque lascas de pintura logo e, ao substituir a peça, aplique proteção anticorrosiva na face interna e nas fixações.',
    },
    symptoms: ['Ferrugem na borda do arco', 'Pneu raspando ao esterçar', 'Folga irregular com capô ou porta'],
    causes: ['Barro acumulado na aba interna', 'Pneu fora da medida ou suspensão baixa', 'Fixações soltas após colisão'],
    care: ['Lavar o arco por dentro', 'Retocar lascas de pintura', 'Conferir a medida dos pneus'],
    specs: ['dim.entre_eixos', 'dim.bitola_dianteira', 'rodas.raio_pneu', 'veic.cor'],
    refs: s > 0 ? [R_DIM, R_ID, R_PNEU, ENG] : [R_DIM, R_COFRE, R_PNEU, ENG],
    tags: ['paralama', 'para lama', 'para-lama', `paralama ${sideM(s)}`, 'fender', 'arco da roda dianteira'],
    removable: true,
  };
}

function doorInfo(s: Side, front: boolean): PartInfo {
  const id = front ? (s < 0 ? 'carr.porta_de' : 'carr.porta_dd') : (s < 0 ? 'carr.porta_te' : 'carr.porta_td');
  const pos = front ? 'dianteira' : 'traseira';
  const name = `Porta ${pos} ${sideF(s)}`;
  const popular = front ? (s < 0 ? 'Porta do motorista' : 'Porta do carona') : `Porta de trás ${sideF(s)}`;
  const hingeCol = front ? 'A' : 'B', lockCol = front ? 'B' : 'C';
  return {
    id, name, popular, technical: `Porta lateral ${pos} de aço estampado, com vidro móvel, fechadura e forro`,
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Portas', name],
    location: `${sideLoc(s)}, ${front ? 'de X≈0,79 a −0,05 m, entre as colunas A e B' : 'de X≈−0,07 a −0,86 m, entre as colunas B e C, contornando o arco traseiro'}.`,
    geometry: 'APROXIMADA',
    geometryNote: (front ? 'Painel externo, forro e batente gerados do contorno lateral; janela segue a coluna A e a borda do teto; retrovisor aninhado. ' : 'Recorte inferior traseiro acompanha o arco da roda (raio ≈0,355 m); divisor do vidro fixo APROXIMADO. ') + GEO_NOTE,
    motion: 'Articula nas dobradiças (abertura não simulada). Na vista explodida afasta-se lateralmente.',
    receives: 'Esforços de abertura e fechamento e, numa colisão lateral, a carga do impacto.',
    transmits: `Cargas para as dobradiças na coluna ${hingeCol} e para o fecho na coluna ${lockCol}.`,
    levels: {
      oque: `Porta ${pos} formada por painel externo, estrutura interna, vidro móvel, fechadura, maçaneta e forro. O Palio EDX 4 portas (código 178226, MAN PDF 236) tem quatro portas laterais e a tampa traseira.`,
      paraque: 'Dá acesso à cabine, fecha o habitáculo contra vento, chuva e ruído e participa da proteção dos ocupantes numa colisão lateral.',
      como: `Gira em duas dobradiças presas na coluna ${hingeCol} e trava no batente (lingueta) da coluna ${lockCol}. Ao fechar, a borracha de vedação é comprimida e veda o vão. O vidro corre em canaletas acionado por uma máquina de vidro (tipo de acionamento não documentado na base).`,
      conecta: front
        ? `Dobradiças e limitador na coluna A, fechadura na coluna B, retrovisor externo no canto do vidro e forro com puxador. ${s > 0 ? 'A etiqueta de tinta fica na lateral interna desta porta (MAN PDF 235) e a coluna dela é um local de identificação do chassi (MAN PDF 232).' : 'É a porta do motorista: volante e pedais ficam à esquerda.'}`
        : 'Dobradiças e limitador na coluna B, fechadura na coluna C e forro com puxador. Por causa do recorte do arco traseiro o vidro não desce inteiro; no modelo há uma seção fixa atrás (APROXIMADA).',
      defeito: 'Porta "caída" por pinos e buchas de dobradiça gastos, fechadura que não trava ou não abre, infiltração por borracha ressecada, drenos entupidos que enferrujam a borda inferior e vidro que trava na canaleta.',
      diagnostico: 'Com a porta aberta, levante-a pela ponta: folga vertical indica dobradiças gastas. Feche sobre uma tira de papel em vários pontos — ela deve ficar presa. Verifique os furos de dreno na borda inferior e o alinhamento com a carroceria.',
      manutencao: 'Lubrifique dobradiças, limitador e fechadura, trate as borrachas com produto próprio, mantenha os drenos limpos e não force a máquina de vidro quando ele estiver travando.',
    },
    symptoms: ['Porta arrastando ou difícil de fechar', 'Água no assoalho após chuva', 'Ruído de vento', 'Vidro travando'],
    causes: ['Dobradiças gastas ou desreguladas', 'Borracha de vedação ressecada', 'Drenos da porta entupidos', 'Canaleta do vidro suja ou deformada'],
    care: ['Lubrificar dobradiças e fechadura', 'Tratar as borrachas', 'Limpar os drenos da borda inferior'],
    specs: front && s > 0 ? ['veic.codigo_carroceria', 'veic.cor', 'dim.entre_eixos'] : ['veic.codigo_carroceria', 'dim.entre_eixos'],
    refs: front && s > 0 ? [R_COD, R_TINTA, R_ID, ENG] : [R_COD, ENG],
    tags: ['porta', `porta ${pos}`, `porta ${pos} ${sideF(s)}`, popular.toLowerCase(), 'door'],
    removable: true,
  };
}

const P_TETO: PartInfo = {
  id: 'carr.teto', name: 'Teto', popular: 'Teto', technical: 'Painel do teto soldado às longarinas e travessas do teto',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Painéis externos', 'Teto'],
  location: 'Topo da cabine, do topo do para-brisa (X≈0,11 m) ao topo do vidro traseiro (X≈−1,30 m); ponto mais alto Y=1,445 m.',
  geometry: 'APROXIMADA', geometryNote: 'Contorno em planta com altura y(x,z) abaulada; altura máxima igual à altura total do MAN (1445 mm). ' + GEO_NOTE,
  motion: 'Fixo (soldado). Na vista explodida sobe para mostrar a estrutura.',
  receives: 'Pressão aerodinâmica, chuva e, em capotamento, cargas de esmagamento.',
  transmits: 'Esforços para longarinas, travessas e colunas do teto.',
  levels: {
    oque: 'Chapa de aço estampada que forma a cobertura da cabine, apoiada nas longarinas laterais do teto e em travessas (arcos).',
    paraque: 'Fecha a cabine por cima, contribui para a rigidez torcional do monobloco e para a resistência em capotamento; a forma suave ajuda a reduzir o arrasto aerodinâmico.',
    como: 'É soldado por pontos às longarinas do teto e às travessas dianteira (topo do para-brisa) e traseira (dobradiças da tampa). O abaulamento transversal enrijece a chapa e evita o "efeito tambor" (vibração da chapa em ressonância). O ponto mais alto define a altura de 1445 mm (MAN PDF 251).',
    conecta: 'Longarinas e travessas do teto e colunas A/B/C (est.colunas), para-brisa na frente, tampa traseira e vidro traseiro atrás.',
    defeito: 'Amassados por granizo, ferrugem nas junções com os vidros e infiltração para o forro quando a vedação resseca.',
    diagnostico: 'Mancha no forro indica vazamento pela vedação do para-brisa ou da tampa, ou corrosão. Ondulações vistas com luz rasante indicam amassado ou reparo.',
    manutencao: 'Evite bagageiros mal fixados, que concentram carga nas bordas, e mantenha a pintura protegida (lavagem e cera).',
  },
  symptoms: ['Mancha de água no forro', 'Ondulações na chapa', 'Ruído de vibração no teto'],
  causes: ['Vedação do para-brisa ou da tampa ressecada', 'Granizo ou carga excessiva', 'Ponto de solda solto'],
  care: ['Não exceder carga em bagageiro', 'Verificar vedações dos vidros', 'Lavar e encerar'],
  specs: ['dim.altura', 'sim.resistencias', 'veic.codigo_carroceria'],
  refs: [R_DIM, ENG],
  tags: ['teto', 'capota', 'roof', 'cobertura'],
  removable: false,
};

const P_TAMPA: PartInfo = {
  id: 'carr.tampa_traseira', name: 'Tampa traseira', popular: 'Porta-malas / tampa do hatch', technical: 'Tampa traseira basculante com moldura do vidro',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Painéis externos', 'Tampa traseira'],
  location: 'Traseira, entre as lanternas, de Y≈0,55 m até o teto (dobradiças em X≈−1,30 m).',
  geometry: 'APROXIMADA', geometryNote: 'Painel inferior (z,y)→x com rebaixo da placa e moldura do vidro gerada pelo contorno do vidro traseiro. ' + GEO_NOTE,
  motion: 'Articula nas dobradiças do teto (abertura não simulada). Na vista explodida recua e sobe, levando o vidro traseiro.',
  receives: 'Peso próprio, vidro traseiro e esforços de abertura.',
  transmits: 'Cargas para as dobradiças no teto e para a fechadura no painel traseiro.',
  levels: {
    oque: 'Porta traseira basculante do hatch, de aço, que inclui a moldura do vidro traseiro, o rebaixo da placa, o puxador e a fechadura.',
    paraque: 'Dá acesso ao porta-malas, fecha a traseira da carroceria e sustenta o vidro traseiro.',
    como: 'Gira em dobradiças na travessa traseira do teto e fica aberta por amortecedores a gás ou haste (tipo não documentado na base). A fechadura central engata num batedor do painel traseiro e a borracha do vão evita a entrada de água e de gases do escapamento.',
    conecta: 'Dobradiças no teto, fechadura no painel traseiro, vidro traseiro na moldura, lanternas nas laterais e para-choque traseiro abaixo.',
    defeito: 'Infiltração de água no porta-malas, fechadura emperrada, tampa que não para aberta (amortecedores fracos) e ferrugem na borda inferior.',
    diagnostico: 'Água no assoalho do porta-malas: verifique a borracha da tampa, as vedações das lanternas e do vidro. Cheiro de escapamento na cabine é sinal sério de vedação ruim — corrija antes de rodar.',
    manutencao: 'Lubrifique fechadura e dobradiças, mantenha a borracha íntegra e troque os amortecedores fracos sempre em par.',
  },
  symptoms: ['Água no porta-malas', 'Tampa não fica aberta', 'Fechadura emperrada', 'Cheiro de escapamento na cabine'],
  causes: ['Borracha de vedação danificada', 'Amortecedores da tampa sem gás', 'Fechadura sem lubrificação', 'Vedação das lanternas ressecada'],
  care: ['Lubrificar a fechadura', 'Conferir a borracha do vão', 'Não bater a tampa com força'],
  specs: ['veic.codigo_carroceria', 'dim.balanco_traseiro'],
  refs: [R_COD, ENG],
  tags: ['tampa traseira', 'porta-malas', 'tampa do porta-malas', 'quinta porta', 'hatch', 'tailgate'],
  removable: true,
};

function bumperInfo(front: boolean): PartInfo {
  const pos = front ? 'dianteiro' : 'traseiro';
  return {
    id: front ? 'carr.parachoque_dianteiro' : 'carr.parachoque_traseiro',
    name: `Para-choque ${pos}`, popular: 'Parachoque', technical: `Para-choque ${pos} envolvente de plástico com suportes de fixação`,
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Para-choques e grade', `Para-choque ${pos}`],
    location: front ? 'Extremo dianteiro, X até 1,952 m (balanço dianteiro 772 mm), envolvendo até os arcos dianteiros.' : 'Extremo traseiro, X até −1,783 m (balanço traseiro 603 mm), envolvendo até os arcos traseiros.',
    geometry: 'APROXIMADA', geometryNote: 'Perfil de seção (com friso e ranhura) varrido ao longo do contorno em planta; extremos nas cotas de balanço do MAN; cor cinza-escuro APROXIMADA. ' + GEO_NOTE,
    motion: 'Fixo. Na vista explodida afasta-se no sentido longitudinal.',
    receives: 'Pequenos impactos em manobras e, em colisões maiores, a primeira parcela da energia.',
    transmits: front ? 'Esforços para os suportes nas pontas das longarinas e para as bordas dos para-lamas.' : 'Esforços para o painel traseiro e para as laterais traseiras.',
    levels: {
      oque: `Capa plástica envolvente do para-choque ${pos}, com friso de proteção${front ? ' e entrada de ar inferior' : ''}, presa por suportes e presilhas.`,
      paraque: `Absorve toques de baixa velocidade sem danificar ${front ? 'faróis, grade e radiador' : 'tampa, lanternas e painel traseiro'}, define o balanço ${pos} (${front ? '772' : '603'} mm, MAN PDF 251) e dá o acabamento da ${front ? 'frente' : 'traseira'}.`,
      como: 'O plástico se deforma elasticamente em toques leves e volta à forma. Em impactos maiores a energia passa aos suportes e à estrutura, que se deformam de forma programada: aumentar o tempo de parada reduz a força média do impacto (F = Δp/Δt).',
      conecta: front ? 'Suportes nas pontas das longarinas e na travessa do radiador, abas laterais nos para-lamas; a entrada inferior alimenta de ar o radiador.' : 'Painel traseiro (assoalho do porta-malas) e laterais traseiras; abaixo da tampa e das lanternas.',
      defeito: 'Trincas, presilhas e abas quebradas, desalinhamento nas pontas e, no dianteiro, entrada de ar obstruída prejudicando o arrefecimento.',
      diagnostico: 'Folga irregular nas pontas indica abas quebradas; pressione levemente para achar fixações soltas. Após batida, verifique também suportes e longarinas, que podem ter absorvido parte do impacto.',
      manutencao: 'Trincas pequenas podem ser recuperadas com solda plástica; limpe as entradas de ar e evite solventes agressivos no plástico.',
    },
    symptoms: ['Para-choque solto nas pontas', 'Trincas ou riscos profundos', 'Ruído de batida em piso irregular'],
    causes: ['Presilhas ou abas quebradas', 'Toques em manobras', 'Suportes deformados após colisão'],
    care: ['Verificar presilhas após toques', 'Limpar as entradas de ar', 'Recuperar trincas cedo'],
    specs: front ? ['dim.balanco_dianteiro', 'dim.comprimento'] : ['dim.balanco_traseiro', 'dim.comprimento'],
    refs: [R_DIM, ENG],
    tags: ['parachoque', 'para-choque', `parachoque ${pos}`, 'bumper', 'pára-choque'],
    removable: true,
  };
}

const P_GRADE: PartInfo = {
  id: 'carr.grade', name: 'Grade dianteira', popular: 'Grade / grelha', technical: 'Grade plástica do radiador com emblema',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Para-choques e grade', 'Grade dianteira'],
  location: 'Frente, entre os faróis (|Z| < 0,17 m), Y≈0,59 a 0,74 m.',
  geometry: 'APROXIMADA', geometryNote: 'Moldura e aletas sobre a face dianteira x(z,y); emblema ilustrativo. ' + GEO_NOTE,
  motion: 'Fixa.',
  receives: 'Fluxo de ar de impacto e pequenos objetos.',
  transmits: 'Ar para o radiador; esforços de fixação para a travessa superior.',
  levels: {
    oque: 'Grade plástica estreita entre os faróis, com moldura, aletas e emblema.',
    paraque: 'Deixa passar o ar que atravessa o radiador e protege a colmeia contra objetos maiores; complementa a entrada de ar do para-choque.',
    como: 'Com o carro em movimento a pressão dinâmica (½·ρ·v²) empurra o ar pela abertura até o radiador. Em baixa velocidade ou parado, quem garante o fluxo é o eletroventilador (MAN PDF 240).',
    conecta: 'Presilhas na travessa superior do radiador, entre os faróis, à frente do radiador e do eletroventilador.',
    defeito: 'Aletas quebradas, presilhas soltas (ruído) e obstrução por insetos, folhas ou adesivos, que reduz o fluxo de ar.',
    diagnostico: 'Temperatura subindo em estrada com o eletroventilador funcionando indica falta de fluxo: verifique obstrução da grade e da colmeia do radiador.',
    manutencao: 'Limpe com água em baixa pressão (sem amassar a colmeia do radiador atrás) e troque presilhas quebradas.',
  },
  symptoms: ['Ruído de peça solta na frente', 'Aletas quebradas', 'Aquecimento em estrada'],
  causes: ['Presilhas quebradas', 'Impacto de pedras', 'Obstrução por sujeira'],
  care: ['Manter a grade desobstruída', 'Lavar sem jato forte', 'Trocar presilhas danificadas'],
  specs: ['arref.sistema'],
  refs: [R_ARREF, ENG],
  tags: ['grade', 'grelha', 'grade do radiador', 'grille', 'emblema'],
  removable: true,
};

function headInfo(s: Side): PartInfo {
  return {
    id: s < 0 ? 'carr.farol_e' : 'carr.farol_d',
    name: `Farol ${sideM(s)}`, popular: 'Farol', technical: 'Conjunto óptico dianteiro retangular (farol baixo/alto e seta)',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Iluminação', `Farol ${sideM(s)}`],
    location: `${sideLoc(s)}, na face dianteira entre a grade e o para-lama, Y≈0,59 a 0,745 m.`,
    geometry: 'APROXIMADA', geometryNote: 'Lente, refletor e carcaça gerados sobre a face x(z,y); divisão lente incolor/seta âmbar APROXIMADA. ' + GEO_NOTE,
    motion: 'Fixo.',
    receives: 'Alimentação 12 V do circuito de iluminação.',
    transmits: 'Luz para a pista; esforços de fixação para o suporte na travessa do radiador.',
    levels: {
      oque: 'Conjunto óptico retangular e largo com refletor, lente, lâmpada de dois filamentos (farol baixo e alto; tipo de lâmpada não documentado na base) e seta âmbar (divisão APROXIMADA no modelo).',
      paraque: 'Iluminar a pista à frente sem ofuscar quem vem em sentido contrário, mostrar a presença do carro e sinalizar mudanças de direção.',
      como: 'O refletor parabólico reúne a luz do filamento num feixe; o filamento do baixo fica deslocado e parcialmente blindado para criar o corte do facho. Alimentado em 12 V, negativo à massa (MAN PDF 247), pelo comutador de luzes através de fusíveis.',
      conecta: 'Suporte na travessa do radiador, alinhado com para-lama, capô, grade e para-choque; conector do chicote dianteiro.',
      defeito: 'Lâmpada queimada, refletor oxidado (luz fraca e amarelada), lente trincada, umidade interna e facho desregulado após impacto ou troca de lâmpada.',
      diagnostico: 'Com o carro nivelado diante de uma parede, compare altura e corte dos dois fachos. Luz fraca com lâmpada boa: meça a tensão no conector (queda grande indica mau contato ou aterramento ruim).',
      manutencao: 'Troque a lâmpada sem tocar o bulbo com os dedos (gordura cria pontos quentes no vidro de lâmpadas halógenas), regule o facho após a troca e verifique a vedação traseira do conjunto.',
    },
    symptoms: ['Luz fraca ou amarelada', 'Farol apagado', 'Facho alto demais ou baixo demais', 'Umidade dentro da lente'],
    causes: ['Lâmpada queimada', 'Mau contato ou aterramento oxidado', 'Refletor desgastado', 'Vedação traseira danificada'],
    care: ['Testar as luzes regularmente', 'Regular o facho após trocar a lâmpada', 'Manter as lentes limpas'],
    specs: ['elet.sistema', 'elet.fusiveis'],
    refs: [R_ELET, R_FUS, ENG],
    tags: ['farol', `farol ${sideM(s)}`, 'farol dianteiro', 'luz alta', 'luz baixa', 'headlight', 'seta dianteira'],
    removable: true,
  };
}

function tailInfo(s: Side): PartInfo {
  return {
    id: s < 0 ? 'carr.lanterna_e' : 'carr.lanterna_d',
    name: `Lanterna traseira ${sideF(s)}`, popular: 'Lanterna', technical: 'Lanterna traseira vertical (lanterna/freio, seta e ré)',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Iluminação', `Lanterna traseira ${sideF(s)}`],
    location: `${sideLoc(s)}, canto traseiro entre a lateral e a tampa, Y≈0,57 a 0,98 m.`,
    geometry: 'APROXIMADA', geometryNote: 'Lente contornando o canto traseiro; faixas vermelho/âmbar/incolor com divisão APROXIMADA. ' + GEO_NOTE,
    motion: 'Fixa.',
    receives: 'Alimentação 12 V dos circuitos de lanterna, freio, seta e ré.',
    transmits: 'Sinais luminosos para quem vem atrás.',
    levels: {
      oque: 'Lanterna traseira vertical e alta que reúne lanterna e luz de freio (vermelho), seta (âmbar) e luz de ré (incolor); a divisão exata das faixas é APROXIMADA no modelo.',
      paraque: 'Mostrar a presença do carro à noite, avisar frenagens, indicar mudança de direção e iluminar a ré.',
      como: 'Lâmpadas de filamento em 12 V atrás de lentes coloridas que filtram a luz. A luz de freio é comandada pelo interruptor do pedal de freio; a de ré, pelo interruptor no câmbio; a seta, pelo relé de pisca.',
      conecta: 'Encaixada no vão da lateral traseira, presa por porcas acessíveis pelo porta-malas; chicote traseiro e aterramento na carroceria.',
      defeito: 'Lâmpada queimada, soquete oxidado, infiltração de água, lente quebrada e mau aterramento (luzes fracas ou que acendem juntas).',
      diagnostico: 'Teste todas as funções com ajudante. Seta piscando rápido indica lâmpada queimada; funções que interferem entre si apontam para aterramento ruim.',
      manutencao: 'Substitua as lâmpadas pela mesma potência, limpe os contatos e mantenha a junta de vedação íntegra.',
    },
    symptoms: ['Luz de freio apagada', 'Seta piscando rápido', 'Água dentro da lanterna'],
    causes: ['Lâmpada queimada', 'Soquete oxidado', 'Junta de vedação danificada', 'Aterramento ruim'],
    care: ['Testar luzes com ajudante', 'Substituir lâmpada pela mesma potência', 'Conferir a vedação'],
    specs: ['elet.sistema', 'elet.fusiveis'],
    refs: [R_ELET, R_FUS, ENG],
    tags: ['lanterna', 'lanterna traseira', `lanterna ${sideF(s)}`, 'luz de freio', 'luz de ré', 'pisca traseiro', 'taillight'],
    removable: true,
  };
}

function glassInfo(front: boolean): PartInfo {
  return {
    id: front ? 'carr.parabrisa' : 'carr.vidro_traseiro',
    name: front ? 'Para-brisa' : 'Vidro traseiro', popular: front ? 'Parabrisa' : 'Vidro de trás',
    technical: front ? 'Vidro dianteiro curvo fixo na moldura da carroceria' : 'Vidro traseiro fixo na moldura da tampa traseira',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Vidros', front ? 'Para-brisa' : 'Vidro traseiro'],
    location: front ? 'Entre as colunas A, da base (X≈0,80 m, Y≈0,97 m) ao topo (X≈0,10 m, Y≈1,40 m).' : 'Na tampa traseira, de (X≈−1,32 m; Y≈1,39 m) a (X≈−1,72 m; Y≈0,97 m).',
    geometry: 'APROXIMADA', geometryNote: 'Superfície entre as bordas inferior e superior com curvatura em planta e leve abaulamento; inclinação pelos pontos-guia. ' + GEO_NOTE,
    motion: front ? 'Fixo.' : 'Fixo na tampa; acompanha a tampa traseira na vista explodida e na remoção.',
    receives: 'Vento, chuva, pedriscos e, quando colado, parte dos esforços de torção da cabine.',
    transmits: front ? 'Esforços para a moldura (colunas A, travessa do teto e auvent).' : 'Esforços para a moldura da tampa traseira.',
    levels: {
      oque: front ? 'Vidro dianteiro curvo e inclinado, assentado na moldura formada pelas colunas A, pela travessa dianteira do teto e pelo auvent.' : 'Vidro traseiro do hatch, assentado na moldura da tampa traseira.',
      paraque: front ? 'Proteger os ocupantes do vento e de objetos e garantir visibilidade; colado à carroceria, também ajuda na rigidez da cabine.' : 'Dar visibilidade para trás pelo retrovisor interno e fechar a traseira da cabine.',
      como: front ? 'Para-brisas usam normalmente vidro laminado (duas lâminas com película plástica no meio), que trinca sem se soltar em estilhaços; o tipo exato deste carro não está documentado na base. A inclinação reduz o arrasto e desvia a chuva para os limpadores.' : 'Vidro de segurança fixo na moldura; se houver desembaçador elétrico, ele aquece filetes condutores impressos no vidro (equipamento não documentado para o EDX).',
      conecta: front ? 'Colunas A e travessa do teto (est.colunas), auvent e grelha, limpadores e retrovisor interno.' : 'Moldura da tampa traseira; teto acima e lanternas ao lado.',
      defeito: 'Trincas por pedradas, infiltração pela vedação, riscos causados por palhetas gastas e, no laminado, manchas de delaminação nas bordas.',
      diagnostico: front ? 'Trinca no campo de visão do motorista exige troca; água no assoalho dianteiro pode vir da vedação do para-brisa ou dos drenos do auvent.' : 'Água no porta-malas pode vir da vedação do vidro ou da borracha da tampa; teste com água e observe por dentro.',
      manutencao: 'Mantenha palhetas em bom estado, limpe com produto próprio para vidros e repare pequenas trincas cedo, antes que avancem com a vibração e a variação de temperatura.',
    },
    symptoms: ['Trinca ou lascado', 'Infiltração na borda', 'Riscos na área de varredura'],
    causes: ['Pedras lançadas por outros veículos', 'Vedação ressecada', 'Palhetas gastas ou sujeira abrasiva'],
    care: ['Trocar palhetas periodicamente', 'Reparar lascas pequenas logo', 'Não usar o limpador a seco'],
    specs: ['sim.resistencias', 'veic.codigo_carroceria'],
    refs: [R_COD, ENG],
    tags: front ? ['parabrisa', 'para-brisa', 'vidro dianteiro', 'windshield'] : ['vidro traseiro', 'vigia', 'vidro do porta-malas', 'rear window'],
    removable: true,
  };
}

function mirrorInfo(s: Side): PartInfo {
  return {
    id: s < 0 ? 'carr.retrovisor_e' : 'carr.retrovisor_d',
    name: `Retrovisor externo ${sideM(s)}`, popular: 'Retrovisor / espelho', technical: 'Espelho retrovisor externo com carcaça e base triangular',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Acessórios externos', `Retrovisor externo ${sideM(s)}`],
    location: `${sideLoc(s)}, no canto dianteiro do vidro da porta dianteira (X≈0,71 m, Y≈0,99 m).`,
    geometry: 'APROXIMADA', geometryNote: 'Carcaça extrudada de contorno arredondado, espelho e base; preto e regulagem manual APROXIMADOS. ' + GEO_NOTE,
    motion: 'Fixo; a carcaça articula ao receber um toque (não simulado). Acompanha a porta na vista explodida.',
    receives: 'Pressão do vento e toques acidentais.',
    transmits: 'Esforços para a porta dianteira.',
    levels: {
      oque: 'Espelho externo em carcaça plástica, montado numa base triangular no canto do vidro dianteiro; o tipo de regulagem do EDX não está documentado na base.',
      paraque: 'Mostrar a faixa lateral e a traseira, complementando o retrovisor interno nas mudanças de faixa e manobras.',
      como: 'Pela lei da reflexão o ângulo de incidência é igual ao de reflexão, então inclinar o espelho desloca o campo de visão. A carcaça articulada cede num toque e reduz danos e ferimentos.',
      conecta: 'Parafusado na porta dianteira, sob a base triangular; acompanha a porta quando ela é removida.',
      defeito: 'Espelho solto ou vibrando, carcaça quebrada e articulação frouxa que não mantém a regulagem.',
      diagnostico: 'Imagem tremendo em velocidade indica fixação ou articulação frouxa; verifique os parafusos internos da porta e o encaixe do espelho.',
      manutencao: 'Regule antes de dirigir (pouco da própria lateral visível), limpe sem riscar e reaperte a fixação se houver folga.',
    },
    symptoms: ['Imagem tremendo', 'Espelho não fica na posição', 'Carcaça trincada'],
    causes: ['Articulação gasta', 'Fixação frouxa', 'Toque em manobra'],
    care: ['Regular antes de dirigir', 'Limpar com pano macio', 'Conferir a fixação'],
    specs: ['dim.largura'],
    refs: [R_DIM, ENG],
    tags: ['retrovisor', 'espelho', `retrovisor ${sideM(s)}`, 'espelho lateral', 'mirror'],
    removable: true,
  };
}

function lateralInfo(s: Side): PartInfo {
  return {
    id: s < 0 ? 'carr.lateral_e' : 'carr.lateral_d',
    name: `Lateral traseira ${sideF(s)}`, popular: 'Lateral / caixa de ar traseira', technical: 'Painel lateral traseiro (para-lama traseiro e coluna C) soldado ao monobloco',
    system: 'carroceria', path: ['Veículo', 'Carroceria', 'Painéis externos', `Lateral traseira ${sideF(s)}`],
    location: `${sideLoc(s)}, da porta traseira (X≈−0,86 m) até a lanterna (X≈−1,70 m), do arco traseiro até a borda do teto.`,
    geometry: 'APROXIMADA', geometryNote: 'Contorno lateral com arco traseiro (raio ≈0,335 m) e coluna C até a borda do vidro traseiro, projetado na meia-largura com tumblehome. ' + GEO_NOTE,
    motion: 'Fixa (soldada). Na vista explodida afasta-se para o lado.',
    receives: 'Respingos do pneu traseiro, cargas da tampa e das lanternas e esforços de torção da carroceria.',
    transmits: 'Esforços para colunas, caixa de roda traseira, soleira e painel traseiro.',
    levels: {
      oque: 'Painel externo traseiro da carroceria que forma o para-lama traseiro (arco da roda) e a coluna C até o vidro traseiro.',
      paraque: 'Fecha a lateral do porta-malas e da cabine traseira, contém respingos do pneu traseiro, suporta lanterna e batente da tampa e soma rigidez ao monobloco.',
      como: 'Diferente do para-lama dianteiro, é soldado por pontos às colunas, à caixa de roda traseira, à soleira e ao painel traseiro; por isso trabalha como parte da estrutura e o reparo exige corte e solda.',
      conecta: 'Colunas C/D e longarina do teto, caixa de roda traseira, soleira, painel traseiro, lanterna, para-choque traseiro e batente da porta traseira.',
      defeito: 'Ferrugem na borda do arco traseiro e na junção com o para-choque, amassados em manobras e trincas de solda após colisões traseiras.',
      diagnostico: 'Bolhas de tinta na borda do arco indicam corrosão por dentro; folga irregular da tampa ou da porta traseira pode indicar lateral deformada.',
      manutencao: 'Lave o interior do arco traseiro, aplique cera de cavidade e repare lascas de pintura cedo.',
    },
    symptoms: ['Bolhas de ferrugem no arco traseiro', 'Folga irregular da tampa', 'Água no porta-malas'],
    causes: ['Barro acumulado no arco', 'Pintura lascada', 'Deformação após colisão'],
    care: ['Lavar o arco traseiro', 'Proteger cavidades com cera', 'Retocar pintura'],
    specs: ['dim.entre_eixos', 'dim.bitola_traseira', 'dim.balanco_traseiro', 'rodas.raio_pneu'],
    refs: [R_DIM, ENG],
    tags: ['lateral', 'lateral traseira', 'para-lama traseiro', 'paralama traseiro', 'coluna c', 'quarter panel'],
    removable: false,
  };
}

const P_PAINEL: PartInfo = {
  id: 'carr.painel', name: 'Painel de instrumentos', popular: 'Painel / tablier', technical: 'Painel interno moldado com console central, saídas de ar e porta-luvas',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Interior', 'Painel'],
  location: 'Frente da cabine, de X≈0,46 a 0,79 m, sob o para-brisa, de lado a lado (|Z| ≤ 0,69 m).',
  geometry: 'APROXIMADA', geometryNote: 'Perfil lateral extrudado na largura, capuz do quadro, console, saídas de ar e porta-luvas ilustrativos. ' + GEO_NOTE,
  motion: 'Fixo.',
  receives: 'Peso dos componentes internos; ar da caixa de ventilação.',
  transmits: 'Esforços para a travessa do painel e o corta-fogo; ar para as saídas.',
  levels: {
    oque: 'Painel interno de plástico moldado sobre uma travessa metálica, com o quadro de instrumentos, saídas de ar, comandos de ventilação, espaço para rádio, console central e porta-luvas.',
    paraque: 'Reúne instrumentos e comandos ao alcance do motorista, distribui o ar de ventilação e esconde chicotes, dutos e a caixa de ventilação.',
    como: 'A travessa sob o painel liga as colunas A e sustenta o painel e a coluna de direção. Dutos levam o ar da caixa de ventilação às saídas centrais e laterais. No ED/EDX o quadro não tem conta-giros (MAN fig. 4).',
    conecta: 'Travessa do painel e corta-fogo, coluna de direção, quadro de instrumentos, console central e chicote principal.',
    defeito: 'Rangidos por presilhas soltas, trincas por exposição ao sol, saídas de ar quebradas e iluminação dos comandos apagada.',
    diagnostico: 'Rangido em piso irregular: pressione regiões do painel para localizar a fixação solta. Ar fraco nas saídas: verifique ventilador, dutos e entrada do auvent.',
    manutencao: 'Proteja do sol, limpe com produtos sem solvente e reaperte fixações quando surgirem ruídos.',
  },
  symptoms: ['Rangidos no painel', 'Ar fraco nas saídas', 'Trincas na superfície'],
  causes: ['Presilhas soltas', 'Duto desconectado ou entrada obstruída', 'Ressecamento pelo sol'],
  care: ['Usar protetor solar de para-brisa', 'Limpar sem solventes', 'Reapertar fixações'],
  specs: ['elet.sistema', 'dir.sistema'],
  refs: [R_QUADRO, ENG],
  tags: ['painel', 'tablier', 'painel de instrumentos', 'console', 'porta-luvas', 'dashboard'],
  removable: true,
};

const P_QUADRO: PartInfo = {
  id: 'carr.quadro_instrumentos', name: 'Quadro de instrumentos', popular: 'Painel do velocímetro', technical: 'Quadro com velocímetro/hodômetro, indicadores de combustível e temperatura e luzes-espia (sem conta-giros)',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Interior', 'Painel', 'Quadro de instrumentos'],
  location: 'No painel, à frente do motorista (X≈0,53 m, Y≈0,90 m, Z≈−0,36 m), atrás do volante.',
  geometry: 'APROXIMADA', geometryNote: 'Mostradores circulares com aros, graduação e ponteiros; disposição APROXIMADA. Escala visual do velocímetro 0–180 km/h e da temperatura 40–130 °C adotadas só para a animação (não documentadas). ' + GEO_NOTE,
  motion: 'Ponteiros seguem o SimFrame: velocímetro pela velocidade simulada, temperatura pela temperatura didática do arrefecimento; luz de carga acende com ignição ligada e motor sem carregar; luz de óleo com pressão relativa baixa. O ponteiro de combustível fica fixo (nível não simulado).',
  receives: 'Sinais de velocidade, nível de combustível, temperatura, carga e pressão de óleo; alimentação 12 V.',
  transmits: 'Informação visual ao motorista.',
  levels: {
    oque: 'Quadro com velocímetro e hodômetro, indicador de combustível, indicador de temperatura do líquido de arrefecimento e luzes-espia. No ED/EDX não há conta-giros (MAN fig. 4).',
    paraque: 'Informar velocidade, distância percorrida, nível de combustível, temperatura do motor e alertas como falta de carga da bateria e baixa pressão de óleo.',
    como: 'Os ponteiros de combustível e temperatura recebem sinais de sensores resistivos (boia no tanque e sensor térmico) — tipos não documentados na base; o acionamento do velocímetro (cabo ou sensor) também não está documentado. A luz de carga acende quando o alternador não gera e a de óleo quando a pressão cai abaixo do limite do interruptor.',
    conecta: 'Chicote do painel e fusíveis, alternador (luz de carga), interruptor de pressão de óleo, sensor de temperatura do instrumento e boia do tanque.',
    defeito: 'Ponteiro parado ou oscilando, hodômetro que não conta, iluminação queimada e leitura de temperatura incoerente.',
    diagnostico: 'Compare a temperatura indicada com um termômetro ou scanner. Luz de óleo acesa com o motor funcionando: desligue imediatamente e verifique nível e pressão. Luz de carga acesa rodando: verifique correia e alternador (65 A, MAN PDF 248).',
    manutencao: 'Nunca ignore as luzes de óleo e de carga; troque lâmpadas de iluminação queimadas e verifique conectores quando um indicador falhar.',
  },
  symptoms: ['Velocímetro parado', 'Luz de óleo acesa com motor ligado', 'Luz de bateria acesa rodando', 'Temperatura indicada incoerente'],
  causes: ['Cabo ou sensor de velocidade com defeito', 'Pressão de óleo baixa ou interruptor defeituoso', 'Alternador não carregando', 'Sensor ou conector do indicador com mau contato'],
  care: ['Observar as luzes-espia ao dar a partida', 'Agir na hora diante da luz de óleo', 'Conferir o nível de óleo regularmente'],
  specs: ['desemp.vmax', 'elet.alternador', 'lub.pressao', 'arref.termostato', 'alim.tanque'],
  refs: [R_QUADRO, R_ALT, ENG],
  tags: ['quadro de instrumentos', 'velocimetro', 'velocímetro', 'hodometro', 'marcador de combustível', 'marcador de temperatura', 'luz espia', 'painel do motorista'],
  removable: true,
};

const P_BANCOS: PartInfo = {
  id: 'carr.bancos', name: 'Bancos', popular: 'Bancos', technical: 'Bancos dianteiros individuais reclináveis em trilhos e banco traseiro inteiriço',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Interior', 'Bancos'],
  location: 'Cabine: dianteiros em Z≈±0,36 m (X≈+0,24 a −0,38 m); traseiro de X≈−0,56 a −1,16 m.',
  geometry: 'APROXIMADA', geometryNote: 'Assentos e encostos por perfis laterais extrudados, apoios de cabeça, trilhos e base ilustrativos; revestimento APROXIMADO. ' + GEO_NOTE,
  motion: 'Fixos (ajustes não simulados).',
  receives: 'Peso dos ocupantes (carga útil 400 kg com motorista, MAN PDF 252) e cargas de desaceleração.',
  transmits: 'Esforços para os trilhos e travessas do assoalho.',
  levels: {
    oque: 'Dois bancos dianteiros individuais, reclináveis e corrediços em trilhos, e um banco traseiro inteiriço com assento e encosto. Revestimento de tecido (APROXIMADO no modelo).',
    paraque: 'Posicionar e reter os ocupantes, distribuir o peso do corpo e, com os apoios de cabeça, limitar o movimento do pescoço em colisões traseiras.',
    como: 'Estrutura metálica com molas e espuma distribui a pressão do corpo; a trava dos trilhos permite ajustar a distância aos pedais e a articulação dentada inclina o encosto. O apoio de cabeça reduz a hiperextensão do pescoço ("efeito chicote").',
    conecta: 'Trilhos aparafusados às travessas do assoalho — a travessa do banco dianteiro direito é um local de identificação do chassi (MAN PDF 232); banco traseiro apoiado no assoalho traseiro, acima da região do tanque de 48 L (MAN PDF 253).',
    defeito: 'Trilho que não trava, encosto com folga, espuma cedida e revestimento rasgado.',
    diagnostico: 'Folga ao balançar o banco indica fixação ou trilho gasto; trava que não engata em todas as posições indica mola ou dente da trava danificado.',
    manutencao: 'Lubrifique os trilhos, não deixe objetos sob os bancos impedindo o travamento e reaperte as fixações quando houver folga.',
  },
  symptoms: ['Banco correndo sozinho', 'Encosto com folga', 'Ruído ao frear'],
  causes: ['Trava do trilho gasta', 'Fixações soltas', 'Objeto preso no trilho'],
  care: ['Conferir o travamento do banco antes de sair', 'Lubrificar os trilhos', 'Regular o apoio de cabeça na altura da cabeça'],
  specs: ['peso.carga', 'peso.ordem_marcha', 'alim.tanque'],
  refs: [R_ID, R_PESO, R_TANQUE, ENG],
  tags: ['bancos', 'banco', 'assento', 'encosto', 'banco traseiro', 'apoio de cabeça', 'seats'],
  removable: true,
};

const P_AUVENT: PartInfo = {
  id: 'carr.grelha_auvent', name: 'Grelha do auvent', popular: 'Churrasqueira / grade do para-brisa', technical: 'Grelha plástica da caixa de entrada de ar (plenum)',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Acessórios externos', 'Grelha do auvent'],
  location: 'Entre a base do para-brisa (X≈0,80 m) e a traseira do capô (X≈0,87 m), de lado a lado.',
  geometry: 'APROXIMADA', geometryNote: 'Faixa paramétrica entre a borda do para-brisa e a traseira do capô, com aletas ilustrativas. ' + GEO_NOTE,
  motion: 'Fixa.',
  receives: 'Água que escorre do para-brisa e ar externo.',
  transmits: 'Ar para a caixa de ventilação; água para os drenos do plenum.',
  levels: {
    oque: 'Grelha plástica que cobre a caixa de ar (plenum) entre o para-brisa e o capô.',
    paraque: 'Captar ar para a ventilação da cabine, impedir a entrada de folhas e escoar a água do para-brisa para os drenos.',
    como: 'Com o carro em movimento, a base do para-brisa é uma região de pressão relativamente alta, o que favorece a entrada de ar. No plenum a água separa-se do ar por gravidade e escoa pelos drenos laterais.',
    conecta: 'Borda inferior do para-brisa, plenum sobre o corta-fogo e eixos dos limpadores, que a atravessam.',
    defeito: 'Folhas acumuladas entopem os drenos e a água transborda para a caixa de ventilação ou para o assoalho; aletas quebradas deixam detritos entrarem.',
    diagnostico: 'Água no tapete dianteiro após chuva e cheiro de mofo na ventilação indicam drenos do plenum entupidos.',
    manutencao: 'Retire folhas da grelha e limpe os drenos do plenum periodicamente, sobretudo se o carro fica sob árvores.',
  },
  symptoms: ['Água no tapete dianteiro', 'Cheiro de mofo na ventilação', 'Folhas na saída de ar'],
  causes: ['Drenos do plenum entupidos', 'Grelha quebrada', 'Vedação com o para-brisa danificada'],
  care: ['Limpar folhas da grelha', 'Desobstruir os drenos', 'Verificar a vedação da borda do para-brisa'],
  specs: ['carr.cofre'],
  refs: [ENG],
  tags: ['auvent', 'grelha do auvent', 'churrasqueira', 'grade do para-brisa', 'plenum', 'cowl'],
  removable: true,
};

const P_LIMP: PartInfo = {
  id: 'carr.limpadores', name: 'Limpadores do para-brisa', popular: 'Limpador / palhetas', technical: 'Braços e palhetas do limpador (motor e articulações não modelados)',
  system: 'carroceria', path: ['Veículo', 'Carroceria', 'Acessórios externos', 'Limpadores'],
  location: 'Base do para-brisa, eixos no auvent (X≈0,84 m).',
  geometry: 'APROXIMADA', geometryNote: 'Dois braços com palhetas em posição de repouso; posição dos eixos e sentido de repouso APROXIMADOS. ' + GEO_NOTE,
  motion: 'Em repouso (acionamento não simulado).',
  receives: 'Movimento oscilante do mecanismo do limpador.',
  transmits: 'Pressão da palheta sobre o vidro.',
  levels: {
    oque: 'Dois braços metálicos com palhetas de borracha que varrem o para-brisa; o motor elétrico e as articulações ficam sob o auvent (não modelados).',
    paraque: 'Remover água e sujeira do para-brisa e manter a visibilidade na chuva.',
    como: 'O motor com redutor gira uma manivela; bielas convertem essa rotação em oscilação dos eixos dos braços. Uma mola no braço pressiona a palheta contra o vidro e o lábio de borracha raspa a película de água.',
    conecta: 'Eixos no auvent/corta-fogo, motor alimentado pelo circuito protegido por fusível, esguicho e para-brisa.',
    defeito: 'Palheta ressecada que risca ou faz barulho, braço com pouca pressão, articulações gastas e motor sem força.',
    diagnostico: 'Listras na varredura indicam palheta gasta; área sem limpar indica braço torto ou mola fraca; batida no fim do curso indica articulação com folga.',
    manutencao: 'Troque as palhetas periodicamente, não acione o limpador com o vidro seco e limpe o lábio de borracha.',
  },
  symptoms: ['Listras no vidro', 'Ruído de vibração da palheta', 'Limpador lento'],
  causes: ['Borracha ressecada', 'Mola do braço fraca', 'Articulações gastas'],
  care: ['Trocar palhetas', 'Não usar a seco', 'Limpar o vidro e a borracha'],
  specs: ['elet.sistema'],
  refs: [R_ELET, ENG],
  tags: ['limpador', 'palheta', 'limpador de para-brisa', 'wiper'],
  removable: true,
};

// ---------------- estrutura
const P_ASSOALHO: PartInfo = {
  id: 'est.assoalho', name: 'Assoalho', popular: 'Assoalho / piso', technical: 'Assoalho do monobloco com túnel central, travessas e assoalho do porta-malas',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Assoalho'],
  location: 'Base da cabine e do porta-malas, de X≈0,70 a −1,77 m; piso dianteiro em Y≈0,24 m, degrau para Y≈0,40 m atrás.',
  geometry: 'APROXIMADA', geometryNote: 'Superfície y(x,z) com túnel central, degrau sobre o eixo traseiro, cavidade do estepe e recorte das caixas de roda; travessas e painel traseiro ilustrativos. ' + GEO_NOTE,
  motion: 'Fixo (soldado). Na vista explodida desce.',
  receives: 'Peso dos ocupantes e da carga (via bancos), cargas da suspensão traseira e do tanque.',
  transmits: 'Esforços para longarinas, soleiras e corta-fogo, formando a base da "caixa" do monobloco.',
  levels: {
    oque: 'Conjunto de chapas soldadas que formam o piso da cabine e do porta-malas: piso dianteiro com túnel central, travessas dos bancos, degrau sobre o eixo traseiro, cavidade do estepe e painel traseiro.',
    paraque: 'É a base do monobloco: une longarinas e soleiras, sustenta bancos e ocupantes, abriga por baixo o tanque (48 L, MAN PDF 253) e o escapamento e recebe os suportes do eixo de torção (MAN PDF 244).',
    como: 'Chapas finas ganham rigidez com nervuras estampadas e com o túnel, que funciona como uma viga de seção aberta. O degrau traseiro abre espaço para o tanque e o eixo de torção sob o banco traseiro.',
    conecta: 'Longarinas, soleiras, corta-fogo, caixas de roda traseiras e painel traseiro; tanque, escapamento, suportes do eixo de torção e trilhos dos bancos. O número do chassi é gravado no assoalho sob o banco dianteiro direito (MAN PDF 232).',
    defeito: 'Corrosão por água retida (vedações e tampões faltando), pontos de solda trincados e amassados por pancadas na parte de baixo.',
    diagnostico: 'Carpete úmido indica infiltração. Inspecione por baixo com o carro elevado: ferrugem perto das soleiras, dos suportes do eixo e da cavidade do estepe é comum. Verifique a legibilidade da gravação do chassi.',
    manutencao: 'Mantenha os tampões de borracha no lugar, seque o carpete quando molhar e renove a proteção anticorrosiva da parte de baixo.',
  },
  symptoms: ['Carpete úmido', 'Ferrugem visível por baixo', 'Ruído de batida sob o carro'],
  causes: ['Infiltração por vedações', 'Tampões de borracha faltando', 'Pancadas em obstáculos'],
  care: ['Secar o carpete molhado', 'Inspecionar por baixo periodicamente', 'Renovar a proteção anticorrosiva'],
  specs: ['alim.tanque', 'peso.ordem_marcha', 'dim.entre_eixos', 'susp.traseira'],
  refs: [R_ID, R_TANQUE, R_SUSP, ENG],
  tags: ['assoalho', 'piso', 'tunel central', 'túnel', 'floor', 'porta-malas', 'estepe'],
  removable: false,
};

const P_LONG: PartInfo = {
  id: 'est.longarinas', name: 'Longarinas', popular: 'Longarinas', technical: 'Longarinas dianteiras e traseiras de seção fechada (caixão)',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Longarinas'],
  location: 'Dianteiras em Z≈±0,53 m, da travessa do radiador (X≈1,86 m) até sob o piso; traseiras sob o porta-malas.',
  geometry: 'APROXIMADA', geometryNote: 'Seções retangulares arredondadas varridas por caminhos APROXIMADOS (afastadas do câmbio e da bateria). ' + GEO_NOTE,
  motion: 'Fixas. Na vista explodida descem.',
  receives: 'Peso e reação de torque do conjunto motor-câmbio (coxins), cargas da travessa da suspensão e impactos frontais.',
  transmits: 'Esforços para corta-fogo, assoalho e soleiras.',
  levels: {
    oque: 'Vigas longitudinais de seção fechada que vão da travessa do radiador até sob o assoalho, mais reforços sob o porta-malas.',
    paraque: 'Sustentar o conjunto motor-câmbio e a travessa da suspensão dianteira e absorver energia em colisões frontais, protegendo a cabine.',
    como: 'A seção fechada resiste bem a flexão e torção. Numa colisão frontal a parte dianteira dobra em sanfona, convertendo energia cinética em deformação plástica antes que a carga chegue ao habitáculo.',
    conecta: 'Travessa do radiador, caixas de roda, corta-fogo e assoalho; coxins do motor, travessa dos braços oscilantes da suspensão e suportes do para-choque.',
    defeito: 'Deformação após batida (rodas impossíveis de alinhar, desgaste irregular de pneus) e corrosão interna por drenos entupidos.',
    diagnostico: 'Após colisão, meça pontos de referência numa bancada de carroceria; cáster e câmber fora sem peça da suspensão danificada sugerem longarina ou torre deslocada.',
    manutencao: 'Use apenas os pontos de macaco indicados (MAN PDF 165–166) e aplique cera de cavidade nas seções fechadas.',
  },
  symptoms: ['Carro puxando após batida', 'Desgaste irregular dos pneus', 'Folgas desiguais na frente'],
  causes: ['Longarina deformada', 'Corrosão interna', 'Apoio de macaco fora do ponto'],
  care: ['Inspecionar após colisões', 'Usar os pontos corretos de macaco', 'Proteger cavidades'],
  specs: ['susp.dianteira', 'motor.montagem', 'carr.cofre'],
  refs: [R_SUSP, R_MACACO, R_COFRE, ENG],
  tags: ['longarina', 'longarinas', 'chassi', 'viga longitudinal', 'frame rail'],
  removable: false,
};

const P_CAIXAS: PartInfo = {
  id: 'est.caixas_roda', name: 'Caixas de roda', popular: 'Caixas de roda / torres', technical: 'Caixas de roda internas com torres McPherson e longarinas superiores',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Caixas de roda'],
  location: 'Envolvendo as quatro rodas; torres dianteiras em X≈1,17 m, Z≈±0,60 m. O cofre fica aberto por cima e por baixo.',
  geometry: 'APROXIMADA', geometryNote: 'Conchas cilíndricas em volta das rodas, paredes internas, torres e longarinas superiores em posições APROXIMADAS. ' + GEO_NOTE,
  motion: 'Fixas.',
  receives: 'Cargas verticais das molas e amortecedores (coxim superior na frente, apoios traseiros) e respingos dos pneus.',
  transmits: 'Esforços da suspensão para longarinas, corta-fogo e assoalho.',
  levels: {
    oque: 'Chapas internas que envolvem as rodas. Na frente formam as torres dos amortecedores McPherson e as longarinas superiores; atrás recebem os apoios da suspensão de eixo de torção.',
    paraque: 'Separar a roda do cofre e da cabine e receber as cargas da suspensão, distribuindo-as pelo monobloco.',
    como: 'A carga vertical da roda sobe pela mola e pelo amortecedor até o coxim superior e entra na torre; a forma em cúpula e os reforços espalham essa força concentrada pela chapa. A posição da torre define parte do cáster e do câmber (MAN PDF 245).',
    conecta: 'Amortecedores e molas dianteiros (torres), longarinas, corta-fogo e para-lamas; atrás, assoalho, laterais e amortecedores/molas traseiros. A bateria fica do lado esquerdo do cofre (MAN PDF 201).',
    defeito: 'Corrosão na torre e na concha por água e barro acumulados, trincas na torre após impactos fortes em buracos e deformação após colisão.',
    diagnostico: 'Batida seca na suspensão com coxim e amortecedor bons pede inspeção de trincas na torre; cotas de alinhamento fora sem peça danificada sugerem torre deslocada.',
    manutencao: 'Lave as caixas de roda, mantenha a proteção anticorrosiva e inspecione as torres a cada troca de amortecedor.',
  },
  symptoms: ['Batida seca na suspensão', 'Ferrugem na torre', 'Alinhamento que não acerta'],
  causes: ['Trinca na torre', 'Água e barro acumulados', 'Impacto forte em buraco'],
  care: ['Lavar as caixas de roda', 'Inspecionar torres na troca de amortecedores', 'Proteger contra corrosão'],
  specs: ['susp.dianteira', 'susp.traseira', 'susp.alinhamento', 'rodas.raio_pneu', 'dim.bitola_dianteira', 'dim.bitola_traseira'],
  refs: [R_SUSP, R_ALIN, R_PNEU, R_COFRE, ENG],
  tags: ['caixa de roda', 'torre do amortecedor', 'torre mcpherson', 'avental', 'wheelhouse', 'longarina superior'],
  removable: false,
};

const P_CORTA: PartInfo = {
  id: 'est.corta_fogo', name: 'Painel corta-fogo', popular: 'Parede de fogo / corta-fogo', technical: 'Painel corta-fogo com plenum (auvent) e travessa do painel',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Painel corta-fogo'],
  location: `Entre o cofre e a cabine, em X≈${L.firewallX.toFixed(2).replace('.', ',')} m, do piso (Y≈0,24 m) até o auvent (Y≈0,95 m).`,
  geometry: 'APROXIMADA', geometryNote: 'Perfil lateral (rodapé inclinado, parede vertical, plenum) estendido na largura, com entrada do túnel; travessa do painel ilustrativa. ' + GEO_NOTE,
  motion: 'Fixo. Na vista explodida recua.',
  receives: 'Esforços do servofreio e da pedaleira, da coluna de direção (pela travessa) e calor do cofre.',
  transmits: 'Esforços para colunas A, assoalho e caixas de roda.',
  levels: {
    oque: 'Parede de chapa que separa o cofre do motor da cabine, com o plenum (auvent) na parte de cima e a travessa do painel atrás.',
    paraque: 'Barrar calor, ruído, gases e fogo vindos do cofre e servir de apoio para servofreio e cilindro-mestre, pedaleira e coluna de direção.',
    como: 'Chapa estampada com nervuras; passagens de cabos, chicotes e da coluna têm coxins de borracha que vedam e isolam vibrações. A manta isolante da cabine (não modelada) reduz a transmissão de calor e ruído.',
    conecta: 'Servofreio a vácuo de 8" (MAN PDF 243) no lado do cofre, pedaleira e coluna de direção no lado da cabine, central da injeção próxima (posição APROXIMADA), grelha do auvent, assoalho e caixas de roda. O reservatório de freio fica junto ao corta-fogo do lado esquerdo (MAN PDF 201).',
    defeito: 'Passagens sem vedação deixam entrar ruído, água ou gases; drenos do plenum entupidos corroem a parte de cima.',
    diagnostico: 'Cheiro de combustível ou de escapamento na cabine: verifique passa-fios e vedações do corta-fogo. Água no assoalho dianteiro: verifique o plenum e seus drenos.',
    manutencao: 'Recoloque sempre os passa-fios e a vedação após serviços e mantenha o plenum limpo.',
  },
  symptoms: ['Cheiro de gasolina ou escape na cabine', 'Ruído do motor alto na cabine', 'Água no assoalho dianteiro'],
  causes: ['Passa-fios ausente ou ressecado', 'Manta isolante danificada', 'Drenos do plenum entupidos'],
  care: ['Recolocar vedações após serviços', 'Limpar o plenum', 'Investigar logo cheiro de combustível'],
  specs: ['carr.cofre', 'frei.sistema', 'dir.sistema'],
  refs: [R_COFRE, R_FREIO, ENG],
  tags: ['corta-fogo', 'corta fogo', 'parede de fogo', 'auvent', 'plenum', 'firewall', 'travessa do painel'],
  removable: false,
};

const P_TRAV: PartInfo = {
  id: 'est.travessa_radiador', name: 'Travessa do radiador', popular: 'Painel frontal / quadro do radiador', technical: 'Quadro frontal (travessas superior e inferior e montantes) com fecho do capô',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Travessa do radiador'],
  location: 'Frente do cofre, em X≈1,78 a 1,84 m, em volta do radiador (Y≈0,27 a 0,73 m).',
  geometry: 'APROXIMADA', geometryNote: 'Quadro de seções arredondadas em volta da posição do radiador do layout (X=1,79 m, 0,56 × 0,34 m). ' + GEO_NOTE,
  motion: 'Fixa. Na vista explodida avança.',
  receives: 'Peso do radiador e do eletroventilador, esforços do fecho do capô e dos faróis.',
  transmits: 'Esforços para as pontas das longarinas e longarinas superiores.',
  levels: {
    oque: 'Quadro frontal com travessa superior, travessa inferior e montantes, que sustenta radiador, eletroventilador, faróis, grade e o fecho do capô.',
    paraque: 'Posicionar o radiador atrás da entrada de ar e fechar a frente do monobloco, unindo as longarinas num anel rígido.',
    como: 'Funciona como uma moldura: liga as pontas das longarinas e as longarinas superiores, impedindo que a frente "abra". O radiador apoia em coxins de borracha, que isolam vibrações; a construção exata (soldada ou aparafusada) não está documentada.',
    conecta: 'Longarinas, longarinas superiores, radiador e eletroventilador (MAN PDF 240), faróis, grade, fecho do capô e para-choque dianteiro.',
    defeito: 'Empenamento em batidas frontais leves (capô e faróis desalinhados), coxins do radiador rompidos e corrosão nas soldas.',
    diagnostico: 'Folgas irregulares do capô e dos faróis após um toque frontal indicam quadro deslocado; radiador balançando indica coxins rompidos.',
    manutencao: 'Troque os coxins do radiador quando ressecados e confira o alinhamento do quadro após qualquer colisão frontal.',
  },
  symptoms: ['Capô desalinhado', 'Radiador com folga', 'Faróis fora de posição'],
  causes: ['Colisão frontal leve', 'Coxins do radiador gastos', 'Corrosão nas soldas'],
  care: ['Inspecionar após toques frontais', 'Trocar coxins do radiador', 'Conferir o fecho do capô'],
  specs: ['arref.sistema', 'arref.radiador'],
  refs: [R_ARREF, { doc: 'DIS', page: 'PDF 125', note: 'radiador de alumínio 14,4 dm² (ficha MY98, INFERIDA)' }, ENG],
  tags: ['travessa do radiador', 'painel frontal', 'quadro do radiador', 'frente', 'radiator support'],
  removable: true,
};

const P_SOLEIRA: PartInfo = {
  id: 'est.soleiras', name: 'Soleiras', popular: 'Soleira / caixa de ar', technical: 'Soleiras laterais de seção fechada com aba de solda e pontos de macaco',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Soleiras'],
  location: 'Sob as portas, dos dois lados, de X≈0,82 a −0,85 m, Y≈0,15 a 0,28 m.',
  geometry: 'APROXIMADA', geometryNote: 'Seção (caixa com aba inferior) extrudada ao longo de X; pontos de macaco nas posições APROXIMADAS junto às rodas. ' + GEO_NOTE,
  motion: 'Fixas. Na vista explodida descem.',
  receives: 'Flexão do monobloco entre os eixos, cargas de impacto lateral e o carro apoiado no macaco.',
  transmits: 'Esforços para colunas, assoalho e caixas de roda.',
  levels: {
    oque: 'Vigas de seção fechada sob as portas (a caixa da soleira), com uma aba de solda na parte de baixo.',
    paraque: 'Unir colunas e assoalho, resistir à flexão do monobloco — que se comporta como uma viga apoiada nos dois eixos — e proteger os ocupantes em impactos laterais. Servem de apoio do macaco nos pontos marcados ▼ mais próximos das rodas (MAN PDF 165–166).',
    como: 'A seção fechada tem alto momento de inércia, o que dá rigidez com pouca chapa. Nos pontos de macaco a aba é reforçada para receber a carga concentrada.',
    conecta: 'Colunas A, B e C, assoalho, caixas de roda, para-lamas e laterais traseiras; as portas fecham sobre ela.',
    defeito: 'Corrosão de dentro para fora por água retida e drenos entupidos, e aba amassada por macaco ou elevador mal posicionados.',
    diagnostico: 'Bolhas na parte de baixo e som oco ao bater com o cabo de uma ferramenta indicam corrosão interna; aba amassada fora dos pontos ▼ indica apoio errado.',
    manutencao: 'Use sempre os pontos de apoio marcados, aplique cera de cavidade e mantenha os drenos limpos.',
  },
  symptoms: ['Bolhas de ferrugem sob as portas', 'Aba amassada', 'Som oco na soleira'],
  causes: ['Água retida dentro da soleira', 'Macaco fora do ponto marcado', 'Drenos entupidos'],
  care: ['Usar os pontos ▼ de macaco', 'Aplicar cera de cavidade', 'Lavar a parte de baixo'],
  specs: ['dim.entre_eixos', 'peso.ordem_marcha'],
  refs: [R_MACACO, R_DIM, ENG],
  tags: ['soleira', 'soleiras', 'caixa de ar', 'ponto de macaco', 'rocker', 'longarina lateral'],
  removable: false,
};

const P_COLUNAS: PartInfo = {
  id: 'est.colunas', name: 'Colunas e estrutura do teto', popular: 'Colunas A, B, C', technical: 'Colunas A/B/C/D, longarinas e travessas do teto (gaiola da cabine)',
  system: 'estrutura', path: ['Veículo', 'Estrutura', 'Monobloco', 'Colunas e estrutura do teto'],
  location: 'Coluna A ao lado do para-brisa, B entre as portas (X≈−0,06 m), C atrás da porta traseira, D ao lado do vidro traseiro; longarinas na borda do teto.',
  geometry: 'APROXIMADA', geometryNote: 'Seções finas varridas junto à pele externa, na cor da carroceria; traçados pelos pontos-guia. ' + GEO_NOTE,
  motion: 'Fixas. Na vista explodida sobem.',
  receives: 'Peso do teto, cargas das dobradiças e fechaduras das portas e, em capotamento ou impacto lateral, grandes esforços.',
  transmits: 'Esforços para soleiras, assoalho e laterais.',
  levels: {
    oque: 'Colunas A, B, C e D, longarinas laterais e travessas do teto, que formam a "gaiola" da cabine.',
    paraque: 'Sustentar teto, vidros e portas (dobradiças e fechaduras), resistir a capotamento e impactos laterais e dar rigidez torcional à carroceria.',
    como: 'São perfis fechados de chapa soldados por pontos; a rigidez cresce muito com o tamanho da seção, por isso a coluna B, que recebe as dobradiças da porta traseira e o fecho da dianteira, é larga. Juntas, colunas e travessas formam anéis fechados em volta da cabine.',
    conecta: 'Soleiras, teto, para-brisa, tampa traseira, portas e laterais. A coluna da porta dianteira direita é um local de identificação do chassi (MAN PDF 232).',
    defeito: 'Deformação após colisão (portas que não fecham alinhadas), ferrugem na base das colunas e infiltração pelas junções com os vidros.',
    diagnostico: 'Folgas de porta diferentes de um lado para o outro e borrachas marcadas de forma irregular indicam coluna deformada ou dobradiça desajustada.',
    manutencao: 'Inspecione as colunas depois de colisões e mantenha as vedações de vidros e portas em bom estado para evitar corrosão.',
  },
  symptoms: ['Portas desalinhadas', 'Infiltração na junção do teto', 'Ruído de vento nas colunas'],
  causes: ['Coluna deformada em colisão', 'Vedação ressecada', 'Corrosão na base da coluna'],
  care: ['Inspecionar após colisões', 'Manter vedações em bom estado', 'Proteger contra corrosão'],
  specs: ['dim.altura', 'veic.codigo_carroceria'],
  refs: [R_ID, R_DIM, ENG],
  tags: ['coluna a', 'coluna b', 'coluna c', 'coluna d', 'colunas', 'pilar', 'gaiola', 'estrutura do teto', 'pillar'],
  removable: false,
};

const PARTS: PartInfo[] = [
  P_CAPO, fenderInfo(-1), fenderInfo(1),
  doorInfo(-1, true), doorInfo(1, true), doorInfo(-1, false), doorInfo(1, false),
  P_TETO, P_TAMPA, bumperInfo(true), bumperInfo(false), P_GRADE,
  headInfo(-1), headInfo(1), tailInfo(-1), tailInfo(1),
  glassInfo(true), glassInfo(false), mirrorInfo(-1), mirrorInfo(1), lateralInfo(-1), lateralInfo(1),
  P_PAINEL, P_QUADRO, P_BANCOS, P_AUVENT, P_LIMP,
  P_ASSOALHO, P_LONG, P_CAIXAS, P_CORTA, P_TRAV, P_SOLEIRA, P_COLUNAS,
];

// ---------------- relações e dependências
const rel = (from: string, to: string, kind: Relation['kind'], label: string, status: Status = 'INFERIDA'): Relation => ({ from, to, kind, label, status });
const both = (fn: (s: Side, e: string) => Relation) => SIDES.map(s => fn(s, s < 0 ? 'e' : 'd'));

const RELATIONS: Relation[] = [
  // portas, retrovisores
  rel('carr.porta_de', 'est.colunas', 'fisica', 'dobradiças na coluna A, fechadura na coluna B'),
  rel('carr.porta_dd', 'est.colunas', 'fisica', 'dobradiças na coluna A, fechadura na coluna B'),
  rel('carr.porta_te', 'est.colunas', 'fisica', 'dobradiças na coluna B, fechadura na coluna C'),
  rel('carr.porta_td', 'est.colunas', 'fisica', 'dobradiças na coluna B, fechadura na coluna C'),
  ...['carr.porta_de', 'carr.porta_dd', 'carr.porta_te', 'carr.porta_td'].map(id => rel(id, 'est.soleiras', 'fisica', 'porta fecha sobre a soleira (vedação inferior)')),
  rel('carr.retrovisor_e', 'carr.porta_de', 'fisica', 'parafusado no canto do vidro da porta'),
  rel('carr.retrovisor_d', 'carr.porta_dd', 'fisica', 'parafusado no canto do vidro da porta'),
  // capô e frente
  rel('carr.capo', 'est.travessa_radiador', 'fisica', 'fecho e batentes na travessa superior do radiador'),
  rel('carr.capo', 'est.corta_fogo', 'fisica', 'dobradiças junto ao auvent'),
  ...both((s, e) => rel(`carr.paralama_${e}`, 'est.longarinas', 'fisica', 'parafusado na longarina superior / borda da caixa de roda')),
  ...both((s, e) => rel(`carr.paralama_${e}`, 'est.caixas_roda', 'fisica', 'aba superior aparafusada na caixa de roda')),
  ...both((s, e) => rel(`carr.paralama_${e}`, 'est.colunas', 'fisica', 'fixação traseira na coluna A')),
  rel('carr.parachoque_dianteiro', 'est.longarinas', 'fisica', 'suportes nas pontas das longarinas'),
  ...both((s, e) => rel('carr.parachoque_dianteiro', `carr.paralama_${e}`, 'fisica', 'aba lateral presa na borda do para-lama')),
  rel('carr.grade', 'est.travessa_radiador', 'fisica', 'presilhas na travessa superior'),
  ...both((s, e) => rel(`carr.farol_${e}`, 'est.travessa_radiador', 'fisica', 'parafusado no suporte de farol do quadro frontal')),
  rel('carr.grade', 'arr.radiador', 'fluido', 'ar de impacto atravessa a grade até a colmeia do radiador'),
  rel('carr.parachoque_dianteiro', 'arr.radiador', 'fluido', 'entrada de ar inferior alimenta o radiador'),
  // traseira
  rel('carr.parachoque_traseiro', 'est.assoalho', 'fisica', 'fixado ao painel traseiro'),
  ...both((s, e) => rel('carr.parachoque_traseiro', `carr.lateral_${e}`, 'fisica', 'aba lateral presa no arco traseiro')),
  ...both((s, e) => rel(`carr.lanterna_${e}`, `carr.lateral_${e}`, 'fisica', 'encaixada no vão da lateral, porcas pelo porta-malas')),
  rel('carr.tampa_traseira', 'carr.teto', 'fisica', 'dobradiças na travessa traseira do teto'),
  rel('carr.tampa_traseira', 'est.assoalho', 'fisica', 'fechadura engata no painel traseiro'),
  rel('carr.vidro_traseiro', 'carr.tampa_traseira', 'fisica', 'fixado na moldura da tampa'),
  // vidros, teto, laterais
  rel('carr.parabrisa', 'est.colunas', 'fisica', 'assentado na moldura das colunas A e da travessa dianteira do teto'),
  rel('carr.parabrisa', 'est.corta_fogo', 'fisica', 'borda inferior apoiada no auvent'),
  rel('carr.grelha_auvent', 'carr.parabrisa', 'fisica', 'encaixada na borda inferior do para-brisa'),
  rel('carr.grelha_auvent', 'est.corta_fogo', 'fisica', 'cobre o plenum sobre o corta-fogo'),
  rel('carr.limpadores', 'est.corta_fogo', 'fisica', 'eixos dos braços atravessam o auvent'),
  rel('carr.limpadores', 'carr.parabrisa', 'funcional', 'palhetas varrem a água do para-brisa'),
  rel('carr.teto', 'est.colunas', 'fisica', 'soldado às longarinas e travessas do teto'),
  ...both((s, e) => rel(`carr.lateral_${e}`, 'est.colunas', 'fisica', 'soldada às colunas C/D e à longarina do teto')),
  ...both((s, e) => rel(`carr.lateral_${e}`, 'est.caixas_roda', 'fisica', 'arco soldado à caixa de roda traseira')),
  ...both((s, e) => rel(`carr.lateral_${e}`, 'est.soleiras', 'fisica', 'emenda na ponta traseira da soleira')),
  // interior
  rel('carr.painel', 'est.corta_fogo', 'fisica', 'apoiado na travessa do painel entre as colunas A'),
  rel('carr.quadro_instrumentos', 'carr.painel', 'fisica', 'encaixado sob o capuz do painel'),
  rel('carr.bancos', 'est.assoalho', 'fisica', 'trilhos aparafusados nas travessas do assoalho'),
  // estrutura interna
  rel('est.longarinas', 'est.travessa_radiador', 'fisica', 'quadro frontal fixado nas pontas das longarinas'),
  rel('est.longarinas', 'est.assoalho', 'fisica', 'longarinas continuam sob o piso'),
  rel('est.caixas_roda', 'est.longarinas', 'fisica', 'caixas de roda soldadas às longarinas'),
  rel('est.caixas_roda', 'est.corta_fogo', 'fisica', 'longarinas superiores ligam as torres ao auvent'),
  rel('est.corta_fogo', 'est.assoalho', 'fisica', 'rodapé do corta-fogo soldado ao piso'),
  rel('est.soleiras', 'est.assoalho', 'fisica', 'piso soldado às soleiras'),
  rel('est.colunas', 'est.soleiras', 'fisica', 'colunas A, B e C nascem nas soleiras'),
  // outros módulos: suspensão, motor, freios, direção, fluidos
  rel('est.caixas_roda', 'susp.amortecedor_de', 'fisica', 'torre recebe o coxim superior do amortecedor McPherson'),
  rel('est.caixas_roda', 'susp.amortecedor_dd', 'fisica', 'torre recebe o coxim superior do amortecedor McPherson'),
  rel('susp.mola_de', 'est.caixas_roda', 'forca', 'carga vertical da roda chega à torre pelo coxim superior'),
  rel('susp.mola_dd', 'est.caixas_roda', 'forca', 'carga vertical da roda chega à torre pelo coxim superior'),
  rel('susp.amortecedor_te', 'est.caixas_roda', 'fisica', 'fixação superior do amortecedor traseiro na carroceria'),
  rel('susp.amortecedor_td', 'est.caixas_roda', 'fisica', 'fixação superior do amortecedor traseiro na carroceria'),
  rel('susp.mola_te', 'est.caixas_roda', 'forca', 'mola traseira apoia a carroceria'),
  rel('susp.mola_td', 'est.caixas_roda', 'forca', 'mola traseira apoia a carroceria'),
  rel('susp.eixo_torcao', 'est.assoalho', 'fisica', 'suportes do eixo de torção fixados à carroceria (MAN PDF 244)', 'CORROBORADA'),
  rel('susp.travessa', 'est.longarinas', 'fisica', 'travessa dos braços oscilantes aparafusada sob as longarinas'),
  rel('motor.coxins', 'est.longarinas', 'fisica', 'coxins do conjunto motor-câmbio apoiados na estrutura'),
  rel('motor.coxins', 'est.longarinas', 'forca', 'reação ao torque do motor e do câmbio chega à carroceria pelos coxins'),
  rel('est.travessa_radiador', 'arr.radiador', 'fisica', 'radiador apoiado em coxins de borracha no quadro frontal'),
  rel('est.corta_fogo', 'frei.servo', 'fisica', 'servofreio de 8" aparafusado na face do cofre do corta-fogo'),
  rel('est.corta_fogo', 'frei.pedal', 'fisica', 'pedaleira fixada no lado da cabine'),
  rel('est.corta_fogo', 'dir.coluna', 'fisica', 'suporte da coluna de direção na travessa do painel'),
  rel('est.corta_fogo', 'ele.ecu', 'fisica', 'central IAW-1G7 no cofre junto à parede (posição APROXIMADA)'),
  rel('est.assoalho', 'comb.tanque', 'fisica', 'tanque de 48 L preso sob o assoalho traseiro'),
  rel('est.caixas_roda', 'ele.bateria', 'fisica', 'bateria no lado esquerdo do cofre, sobre a caixa de roda/longarina (MAN PDF 201)'),
  rel('ele.aterramentos', 'est.corta_fogo', 'eletrica', 'carroceria serve de retorno negativo (12 V negativo à massa, MAN PDF 247)'),
  // elétrica das luzes e do quadro
  ...both((s, e) => rel('ele.central_fusiveis', `carr.farol_${e}`, 'eletrica', 'alimentação 12 V protegida por fusível')),
  ...both((s, e) => rel('ele.central_fusiveis', `carr.lanterna_${e}`, 'eletrica', 'alimentação 12 V protegida por fusível')),
  rel('ele.central_fusiveis', 'carr.quadro_instrumentos', 'eletrica', 'alimentação e iluminação do quadro'),
  rel('ele.central_fusiveis', 'carr.limpadores', 'eletrica', 'motor do limpador'),
  rel('motor.alternador', 'carr.quadro_instrumentos', 'eletrica', 'luz-espia de carga apaga quando o alternador gera'),
  rel('comb.tanque', 'carr.quadro_instrumentos', 'eletrica', 'boia do tanque informa o nível ao indicador de combustível'),
];

const dep = (blocker: string, blocked: string, why: string, status: Status = 'INFERIDA'): Dependency => ({ blocker, blocked, why, status });
const DEPS: Dependency[] = [
  dep('carr.parachoque_dianteiro', 'carr.farol_e', 'fixações inferiores do farol ficam atrás do para-choque'),
  dep('carr.parachoque_dianteiro', 'carr.farol_d', 'fixações inferiores do farol ficam atrás do para-choque'),
  dep('carr.grade', 'carr.farol_e', 'a grade cobre a fixação interna do farol'),
  dep('carr.grade', 'carr.farol_d', 'a grade cobre a fixação interna do farol'),
  dep('carr.parachoque_dianteiro', 'carr.paralama_e', 'aba lateral do para-choque presa na borda do para-lama'),
  dep('carr.parachoque_dianteiro', 'carr.paralama_d', 'aba lateral do para-choque presa na borda do para-lama'),
  dep('carr.farol_e', 'carr.paralama_e', 'parafuso dianteiro do para-lama fica atrás do farol'),
  dep('carr.farol_d', 'carr.paralama_d', 'parafuso dianteiro do para-lama fica atrás do farol'),
  dep('carr.parachoque_dianteiro', 'est.travessa_radiador', 'para-choque cobre o quadro frontal'),
  dep('carr.farol_e', 'est.travessa_radiador', 'farol preso no quadro frontal'),
  dep('carr.farol_d', 'est.travessa_radiador', 'farol preso no quadro frontal'),
  dep('carr.grade', 'est.travessa_radiador', 'grade presa na travessa superior'),
  dep('carr.limpadores', 'carr.grelha_auvent', 'braços dos limpadores passam sobre a grelha'),
  dep('carr.grelha_auvent', 'carr.parabrisa', 'grelha encaixada na borda inferior do para-brisa'),
  dep('carr.parachoque_traseiro', 'carr.lateral_e', 'aba do para-choque presa na lateral'),
  dep('carr.parachoque_traseiro', 'carr.lateral_d', 'aba do para-choque presa na lateral'),
  dep('carr.lanterna_e', 'carr.lateral_e', 'lanterna encaixada no vão da lateral'),
  dep('carr.lanterna_d', 'carr.lateral_d', 'lanterna encaixada no vão da lateral'),
  dep('carr.quadro_instrumentos', 'carr.painel', 'o quadro sai antes do painel'),
  dep('carr.bancos', 'est.assoalho', 'bancos aparafusados nas travessas do piso'),
  dep('carr.painel', 'est.corta_fogo', 'painel cobre o lado da cabine do corta-fogo e a travessa'),
];

export const bodyModule: SystemModule = {
  id: 'body',
  label: 'Carroceria e estrutura',
  systems: ['carroceria', 'estrutura'],
  parts: PARTS,
  relations: RELATIONS,
  deps: DEPS,
  build: (ctxFor, root) => buildAll(ctxFor, root),
  update,
};
