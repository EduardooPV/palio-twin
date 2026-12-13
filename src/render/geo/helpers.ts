// Biblioteca de geometria paramétrica (reconstruções aproximadas, não CAD original).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { V };

/** Sólido de revolução em torno de Y a partir de pares [raio, y]. */
export function lathe(profile: [number, number][], seg = 48, phiStart = 0, phiLen = Math.PI * 2) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.00001, r), y));
  const g = new THREE.LatheGeometry(pts, seg, phiStart, phiLen);
  g.computeVertexNormals();
  return g;
}

/** Igual a lathe, mas com eixo ao longo de Z (útil para eixos transversais). */
export function latheZ(profile: [number, number][], seg = 48) {
  const g = lathe(profile, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

export function rbox(w: number, h: number, d: number, r = 0.005, seg = 2) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
}

export function cyl(r: number, h: number, seg = 32, rTop?: number) {
  return new THREE.CylinderGeometry(rTop ?? r, r, h, seg);
}

/** Cilindro com eixo em Z. */
export function cylZ(r: number, h: number, seg = 32) {
  const g = cyl(r, h, seg);
  g.rotateX(Math.PI / 2);
  return g;
}
export function cylX(r: number, h: number, seg = 32) {
  const g = cyl(r, h, seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

/** Tubo/mangueira por pontos de controle. */
export function tube(points: THREE.Vector3[], r: number, seg = 64, radial = 10, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, r, radial, closed);
}

/** Haste cilíndrica entre dois pontos. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 16) {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  g.applyQuaternion(q);
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

/**
 * Engrenagem extrudada com dentes de perfil trapezoidal (aproximação da evolvente).
 * Eixo em Z, centrada na origem. `helix` torce os dentes (graus ao longo da largura).
 */
export function gear(opts: { teeth: number; module: number; width: number; bore?: number; helix?: number; hub?: number; hubLen?: number; inner?: boolean }) {
  const { teeth, module: m, width } = opts;
  const rp = (teeth * m) / 2;
  const ra = rp + m;
  const rf = Math.max(rp - 1.25 * m, m * 0.5);
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts: [number, number][] = [
      [rf, a - step * 0.27], [ra, a - step * 0.12], [ra, a + step * 0.12], [rf, a + step * 0.27],
    ];
    pts.forEach(([r, ang], k) => {
      const x = r * Math.cos(ang), y = r * Math.sin(ang);
      if (i === 0 && k === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    });
    // arco de pé
    const a2 = a + step * 0.73;
    shape.lineTo(rf * Math.cos(a2), rf * Math.sin(a2));
  }
  shape.closePath();
  if (opts.bore) {
    const h = new THREE.Path();
    h.absarc(0, 0, opts.bore, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: m * 0.15, bevelThickness: m * 0.15, bevelSegments: 1, curveSegments: 4, steps: opts.helix ? 6 : 1 });
  g.translate(0, 0, -width / 2);
  if (opts.helix) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const tw = (opts.helix * Math.PI) / 180;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const ang = (z / width) * tw;
      const x = pos.getX(i), y = pos.getY(i);
      pos.setXY(i, x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang));
    }
    g.computeVertexNormals();
  }
  if (opts.hub && opts.hubLen) {
    const hub = cylZ(opts.hub, opts.hubLen, 32);
    return mergeGeometries([g.toNonIndexed(), hub.toNonIndexed()]) ?? g;
  }
  return g;
}

export function pitchRadius(teeth: number, module: number) { return (teeth * module) / 2; }

/** Mola helicoidal ao longo de Y (base em y=0). */
export function spring(R: number, wire: number, turns: number, len: number, seg = 220) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const a = t * turns * Math.PI * 2;
    // espiras de extremidade assentadas
    const yy = t < 0.04 ? t * 0.4 : t > 0.96 ? 1 - (1 - t) * 0.4 : 0.016 + (t - 0.04) / 0.92 * 0.968;
    pts.push(V(R * Math.cos(a), yy * len, R * Math.sin(a)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, wire, 8, false);
}

/**
 * Converte um contorno 2D em superfície curva: subdivide o triângulo plano e aplica `map(x,y)`.
 * Usado para painéis da carroceria (porta, para-lama…) a partir do contorno lateral.
 */
export function warpShape(shape: THREE.Shape, map: (x: number, y: number) => THREE.Vector3, maxEdge = 0.04, curveSeg = 12) {
  let g: THREE.BufferGeometry = new THREE.ShapeGeometry(shape, curveSeg);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = g.toNonIndexed();
  const tm = new TessellateModifier(maxEdge, 8);
  g = tm.modify(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const p = map(pos.getX(i), pos.getY(i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g = mergeVertices(g, 1e-5);
  g.computeVertexNormals();
  return g;
}

/** Contorno poligonal suave (Catmull-Rom 2D fechado). */
export function smoothShape(pts: [number, number][], div = 6, closed = true) {
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const s = new THREE.Shape(c.getPoints(pts.length * div));
  if (closed) s.closePath();
  return s;
}

export function polyShape(pts: [number, number][]) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

/** Placa extrudada a partir de contorno (espessura em Z, centrada). */
export function plate(shape: THREE.Shape, depth: number, bevel = 0.002) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 16 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Correia dentada/poli-V em torno de polias (círculos no plano XY), extrudada em Z. */
export function beltAround(pulleys: { x: number; y: number; r: number }[], width: number, thick = 0.004, samples = 260) {
  const pts = beltPath(pulleys, samples);
  const outer = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x + p.nx * thick, p.y + p.ny * thick)));
  const hole = new THREE.Path(pts.map(p => new THREE.Vector2(p.x, p.y)).reverse());
  outer.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(outer, { depth: width, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -width / 2);
  return { geo: g, length: pathLength(pts) };
}

function pathLength(p: { x: number; y: number }[]) {
  let L = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; L += Math.hypot(b.x - a.x, b.y - a.y); }
  return L;
}

/** Caminho fechado envolvendo polias (todas por fora), ordem anti-horária. */
export function beltPath(pulleys: { x: number; y: number; r: number }[], samples = 260) {
  // amostra a envoltória convexa de discos por varredura angular (suficiente para 2–5 polias)
  const out: { x: number; y: number; nx: number; ny: number }[] = [];
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    const nx = Math.cos(a), ny = Math.sin(a);
    // função suporte: max(c·n + r)
    let best = -Infinity, bp = pulleys[0];
    for (const p of pulleys) { const h = p.x * nx + p.y * ny + p.r; if (h > best) { best = h; bp = p; } }
    out.push({ x: bp.x + nx * bp.r, y: bp.y + ny * bp.r, nx, ny });
  }
  // remove pontos duplicados consecutivos (tramos retos ficam como corda entre extremos)
  return out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y) > 1e-5);
}

/** Textura listrada para indicar movimento em correias/fluxos (offset animado). */
export function stripeTexture(c1 = '#1c1c1c', c2 = '#3a3a3a', n = 8) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 8;
  const x = cv.getContext('2d')!;
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? c2 : c1; x.fillRect((i * 64) / n, 0, 64 / n, 8); }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Superfície regrada entre duas curvas amostradas (vidros, painel corta-fogo…). */
export function ruled(a: THREE.Vector3[], b: THREE.Vector3[], rows = 8) {
  const cols = a.length;
  const g = new THREE.BufferGeometry();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let c = 0; c < cols; c++) {
      const p = a[c].clone().lerp(b[c], t);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols - 1; c++) {
    const i = r * cols + c;
    idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Grade paramétrica genérica f(u,v) → ponto. */
export function paramSurface(f: (u: number, v: number) => THREE.Vector3, nu: number, nv: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = f(i / nu, j / nv);
    pos.push(p.x, p.y, p.z);
  }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i;
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function merge(geos: THREE.BufferGeometry[]) {
  const list = geos.map(g => {
    let x = g.index ? g.toNonIndexed() : g;
    if (!x.attributes.normal) x.computeVertexNormals();
    for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k);
    return x;
  });
  return mergeGeometries(list) ?? list[0];
}

/** Matriz utilitária: aplica translação/rotação a uma geometria e devolve-a. */
export function place(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}
