// Materiais PBR. Cada peça recebe instâncias próprias (clone) para poder ser
// destacada, ficar transparente ou ser cortada sem afetar as demais.
import * as THREE from 'three';

export type MatKey =
  | 'paint' | 'paintDark' | 'glass' | 'chrome' | 'blackPlastic' | 'greyPlastic' | 'rubber' | 'tire'
  | 'steel' | 'steelDark' | 'castIron' | 'aluminium' | 'aluminiumCast' | 'brass' | 'copper' | 'bronze'
  | 'friction' | 'lensClear' | 'lensRed' | 'lensAmber' | 'interior' | 'seat'
  | 'redPaint' | 'blueHose' | 'hose' | 'wireRed' | 'wireBlack' | 'wireYellow' | 'coolant' | 'oil' | 'fuel'
  | 'gasket' | 'battery' | 'pcb' | 'belt' | 'zinc' | 'blackMetal';

const defs: Record<MatKey, THREE.MeshPhysicalMaterialParameters> = {
  // cinza metálico da carroceria (tom aproximado; código de cor de fábrica não documentado)
  paint: { color: 0x8a8f95, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 },
  paintDark: { color: 0x5c6168, metalness: 0.5, roughness: 0.38, clearcoat: 0.8 },
  glass: { color: 0x1d2a33, metalness: 0, roughness: 0.04, transmission: 0, transparent: true, opacity: 0.35 },
  chrome: { color: 0xdde2e6, metalness: 1, roughness: 0.12 },
  blackPlastic: { color: 0x141516, metalness: 0, roughness: 0.62 },
  greyPlastic: { color: 0x3a3d40, metalness: 0, roughness: 0.55 },
  rubber: { color: 0x101010, metalness: 0, roughness: 0.9 },
  tire: { color: 0x151515, metalness: 0, roughness: 0.88 },
  steel: { color: 0xa9adb2, metalness: 0.9, roughness: 0.34 },
  steelDark: { color: 0x55595e, metalness: 0.85, roughness: 0.45 },
  castIron: { color: 0x4a4c4f, metalness: 0.7, roughness: 0.68 },
  aluminium: { color: 0xc4c8cc, metalness: 0.85, roughness: 0.3 },
  aluminiumCast: { color: 0x9da2a6, metalness: 0.75, roughness: 0.55 },
  brass: { color: 0xb58a3c, metalness: 0.9, roughness: 0.3 },
  copper: { color: 0xb8733e, metalness: 0.95, roughness: 0.3 },
  bronze: { color: 0x8c6a3a, metalness: 0.85, roughness: 0.4 },
  friction: { color: 0x4b3a2c, metalness: 0.1, roughness: 0.95 },
  lensClear: { color: 0xe8eef2, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55 },
  lensRed: { color: 0x9b0f12, metalness: 0, roughness: 0.15, transparent: true, opacity: 0.85, emissive: 0x2a0000 },
  lensAmber: { color: 0xd47a12, metalness: 0, roughness: 0.15, transparent: true, opacity: 0.85 },
  interior: { color: 0x2a2b2e, metalness: 0, roughness: 0.8 },
  seat: { color: 0x3b3d42, metalness: 0, roughness: 0.92 },
  redPaint: { color: 0x8e1b16, metalness: 0.3, roughness: 0.45 },
  blueHose: { color: 0x1f3550, metalness: 0, roughness: 0.7 },
  hose: { color: 0x1a1a1a, metalness: 0, roughness: 0.75 },
  wireRed: { color: 0xb3261e, metalness: 0, roughness: 0.5 },
  wireBlack: { color: 0x1b1b1b, metalness: 0, roughness: 0.5 },
  wireYellow: { color: 0xd1a320, metalness: 0, roughness: 0.5 },
  coolant: { color: 0x2f9e8f, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.8 },
  oil: { color: 0x8a5a12, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.85 },
  fuel: { color: 0xc9b13a, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.8 },
  gasket: { color: 0x6b6f58, metalness: 0.4, roughness: 0.6 },
  battery: { color: 0x22252a, metalness: 0, roughness: 0.6 },
  pcb: { color: 0x2b3a2b, metalness: 0.2, roughness: 0.6 },
  belt: { color: 0x1c1c1c, metalness: 0, roughness: 0.85 },
  zinc: { color: 0xb9b6a8, metalness: 0.8, roughness: 0.4 },
  blackMetal: { color: 0x1e2023, metalness: 0.6, roughness: 0.5 },
};

const base = new Map<MatKey, THREE.MeshPhysicalMaterial>();

/** Cores de pintura oferecidas (tons aproximados dos anos 90). */
export const PAINTS: { id: string; label: string; hex: number }[] = [
  { id: 'grafite', label: 'Cinza grafite', hex: 0x8a8f95 },
  { id: 'prata', label: 'Prata metálico', hex: 0xb9bdc2 },
  { id: 'vermelho', label: 'Vermelho', hex: 0xb3201c },
  { id: 'azul', label: 'Azul', hex: 0x243f86 },
  { id: 'branco', label: 'Branco', hex: 0xe8e8e4 },
  { id: 'preto', label: 'Preto', hex: 0x15161a },
  { id: 'verde', label: 'Verde', hex: 0x2d5a3f },
];
let paintHex = (() => { try { const v = localStorage.getItem('palio.paint.v1'); const p = PAINTS.find(x => x.id === v); if (p) return p.hex; } catch { /* sem armazenamento */ } return PAINTS[0].hex; })();
const paintMats: THREE.MeshPhysicalMaterial[] = [];
const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k);
export const currentPaint = () => paintHex;
/** Troca a cor de toda a carroceria (todos os materiais 'paint'/'paintDark' já criados). */
export function setPaint(hex: number) {
  paintHex = hex;
  try { localStorage.setItem('palio.paint.v1', PAINTS.find(p => p.hex === hex)?.id ?? ''); } catch { /* sem armazenamento */ }
  for (const m of paintMats) m.color.copy(m.userData.key === 'paintDark' ? shade(hex, 0.66) : new THREE.Color(hex));
}

/** Plano de corte global (compartilhado por todos os materiais). */
export const clipPlanes: THREE.Plane[] = [];
export const CAP_COLOR = new THREE.Color(0xff8a1e);
/** 1 quando o corte está ativo: as faces internas expostas recebem a cor de corte. */
export const CAP_ON = { value: 0 };

/** Injeta cor de "face de corte" nas faces internas quando há corte ativo. */
function addCap(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.capColor = { value: CAP_COLOR };
    sh.uniforms.capOn = CAP_ON;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 capColor;\nuniform float capOn;\nvoid main() {')
      .replace(/#include <dithering_fragment>/, '#include <dithering_fragment>\n  if (!gl_FrontFacing && capOn > 0.5) gl_FragColor = vec4(capColor * 0.85, 1.0);');
  };
  m.customProgramCacheKey = () => 'cap';
}

export function mat(k: MatKey, opts: { cap?: boolean; color?: number } = {}): THREE.MeshPhysicalMaterial {
  let m = base.get(k);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial(defs[k]);
    base.set(k, m);
  }
  const c = m.clone();
  if (opts.color !== undefined) c.color.setHex(opts.color);
  c.userData.key = k;
  if (k === 'paint' || k === 'paintDark') {
    if (!opts.color) c.color.copy(k === 'paintDark' ? shade(paintHex, 0.66) : new THREE.Color(paintHex));
    if (!opts.color) paintMats.push(c);
  }
  c.userData.baseOpacity = c.opacity;
  c.userData.baseTransparent = c.transparent;
  c.userData.baseEmissive = (c.emissive as THREE.Color).getHex();
  c.clippingPlanes = clipPlanes;
  c.clipShadows = true;
  c.side = THREE.DoubleSide;
  if (!c.transparent && opts.cap !== false) addCap(c);
  return c;
}

export const ACCENT = 0xffa630;
export const ACCENT2 = 0xff6a1a;
