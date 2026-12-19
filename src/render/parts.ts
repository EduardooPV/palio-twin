// Índice de peças na cena: id → objetos 3D, posição original, vista explodida,
// remoção para a bancada e estados visuais (destaque, transparência, ocultação).
import * as THREE from 'three';
import { ACCENT } from './materials';

export interface PartHandle {
  id: string;
  system: string;
  outer: THREE.Group;   // recebe explosão, arraste do usuário e remoção
  inner: THREE.Group;   // recebe a pose da simulação (módulo do sistema)
  meshes: THREE.Mesh[];
  explode: THREE.Vector3;       // deslocamento no espaço do pai com explosão = 1
  user: THREE.Matrix4;          // arraste/rotação livre do usuário
  benchTarget: THREE.Vector3 | null; // posição mundial na bancada (oficina)
  benchT: number;               // 0..1 animação até a bancada
  group?: string;               // conjunto (para explodir só um conjunto)
  center?: THREE.Vector3;       // centro local da peça (para posicionar na bancada)
}

const tmpBox = new THREE.Box3();

export class PartIndex {
  map = new Map<string, PartHandle>();
  root = new THREE.Group();

  /** Cria (ou devolve) o par outer/inner de uma peça sob `parent`. */
  part(id: string, system: string, parent: THREE.Object3D, explode?: THREE.Vector3, group?: string) {
    let h = this.map.get(id);
    if (h) return h.inner;
    const outer = new THREE.Group();
    outer.name = 'part:' + id;
    const inner = new THREE.Group();
    outer.add(inner);
    parent.add(outer);
    h = { id, system, outer, inner, meshes: [], explode: explode ?? new THREE.Vector3(), user: new THREE.Matrix4(), benchTarget: null, benchT: 0, group };
    this.map.set(id, h);
    return inner;
  }

  /** Após construir a geometria: marca as malhas com o id para seleção. */
  finalize() {
    for (const h of this.map.values()) {
      h.meshes = [];
      h.inner.traverse(o => {
        if ((o as THREE.Mesh).isMesh) {
          const m = o as THREE.Mesh;
          if (!m.userData.partId) m.userData.partId = h.id;
          if (m.userData.partId === h.id) h.meshes.push(m);
        }
      });
    }
  }

  get(id: string) { return this.map.get(id); }

  worldBox(ids: string[]) {
    const box = new THREE.Box3();
    for (const id of ids) {
      const h = this.map.get(id);
      if (!h) continue;
      for (const m of h.meshes) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        tmpBox.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);
        box.union(tmpBox);
      }
    }
    return box;
  }

  pickables() {
    const out: THREE.Mesh[] = [];
    for (const h of this.map.values()) for (const m of h.meshes) if (m.userData.pickable !== false && isVisible(m) && !m.userData.ghost) out.push(m);
    return out;
  }
}

function isVisible(o: THREE.Object3D) {
  let x: THREE.Object3D | null = o;
  while (x) { if (!x.visible) return false; x = x.parent; }
  return true;
}

export interface VisualState {
  selected: string | null;
  hover: string | null;
  related: Set<string>;
  flow: Set<string>;
  hidden: Set<string>;
  ghost: Set<string>;
  hiddenSystems: Set<string>;
  ghostSystems: Set<string>;
  isolated: Set<string> | null;
  /** peças que ficam sólidas e visíveis mesmo que o sistema esteja oculto ou em vidro (aulas) */
  solid: Set<string>;
  /** peças em ação agora (verde) */
  live: Set<string>;
  pulse: number;
}

const ACC = new THREE.Color(ACCENT);
const REL = new THREE.Color(0xff6a1a);
const FLOW = new THREE.Color(0xffd27a);
const HOV = new THREE.Color(0xffffff);
const LIVE = new THREE.Color(0x3ddc84);

export function applyVisuals(idx: PartIndex, v: VisualState) {
  for (const h of idx.map.values()) {
    const solid = v.solid.has(h.id);
    const hidden = v.hidden.has(h.id) || (v.hiddenSystems.has(h.system) && !solid) || (v.isolated !== null && !v.isolated.has(h.id));
    h.outer.visible = !hidden;
    const ghost = !hidden && !solid && (v.ghost.has(h.id) || v.ghostSystems.has(h.system));
    for (const m of h.meshes) {
      m.userData.ghost = ghost;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mm of mats as THREE.MeshPhysicalMaterial[]) {
        if (!mm.userData) continue;
        // `transparent` entra na chave do programa (define OPAQUE): ao trocar é preciso recompilar
        if (!!mm.userData.wasGhost !== ghost) { mm.userData.wasGhost = ghost; mm.needsUpdate = true; }
        if (ghost) {
          // uma passada só: dupla face transparente custaria o dobro de desenho
          mm.transparent = true; mm.opacity = 0.1; mm.depthWrite = false; mm.forceSinglePass = true;
        } else {
          mm.transparent = !!mm.userData.baseTransparent; mm.opacity = mm.userData.baseOpacity ?? 1; mm.depthWrite = !mm.userData.baseTransparent; mm.forceSinglePass = false;
        }
        if (!mm.emissive) continue;
        mm.emissive.setHex(mm.userData.baseEmissive ?? 0);
        mm.emissiveIntensity = 1;
        if (h.id === v.selected) { mm.emissive.copy(ACC); mm.emissiveIntensity = 0.42 + 0.12 * Math.sin(v.pulse * 4); if (ghost) { mm.opacity = 0.5; } }
        else if (v.flow.has(h.id)) { mm.emissive.copy(FLOW); mm.emissiveIntensity = 0.25 + 0.2 * Math.sin(v.pulse * 5); if (ghost) mm.opacity = 0.35; }
        else if (v.live.has(h.id)) { mm.emissive.copy(LIVE); mm.emissiveIntensity = 0.3 + 0.15 * Math.sin(v.pulse * 6); if (ghost) mm.opacity = 0.4; }
        else if (v.related.has(h.id)) { mm.emissive.copy(REL); mm.emissiveIntensity = 0.3; if (ghost) mm.opacity = 0.35; }
        else if (h.id === v.hover) { mm.emissive.copy(HOV); mm.emissiveIntensity = 0.1; }
      }
    }
  }
}

/** Compõe explosão + arraste do usuário + bancada na matriz `outer`. */
export function applyTransforms(idx: PartIndex, explode: number, explodeFilter: ((h: PartHandle) => boolean) | null, dt: number) {
  const m = new THREE.Matrix4();
  const tv = new THREE.Vector3();
  for (const h of idx.map.values()) {
    const e = explodeFilter && !explodeFilter(h) ? 0 : explode;
    tv.copy(h.explode).multiplyScalar(e);
    // animação para a bancada
    const want = h.benchTarget ? 1 : 0;
    h.benchT += Math.sign(want - h.benchT) * Math.min(Math.abs(want - h.benchT), dt * 1.6);
    m.copy(h.user);
    m.setPosition(new THREE.Vector3().setFromMatrixPosition(h.user).add(tv));
    if (h.benchT > 0 && h.benchTarget && h.outer.parent) {
      // posição de bancada no espaço do pai, com arco para cima
      const parentInv = new THREE.Matrix4().copy(h.outer.parent.matrixWorld).invert();
      const local = h.benchTarget.clone().applyMatrix4(parentInv);
      const t = easeInOut(h.benchT);
      const start = new THREE.Vector3().setFromMatrixPosition(m);
      const centerLocal = h.center ?? new THREE.Vector3();
      const p = start.clone().lerp(local.sub(centerLocal), t);
      p.y += Math.sin(t * Math.PI) * 0.35;
      m.setPosition(p);
    }
    h.outer.matrix.copy(m);
    h.outer.matrixAutoUpdate = false;
    h.outer.matrixWorldNeedsUpdate = true;
  }
}

function easeInOut(t: number) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
