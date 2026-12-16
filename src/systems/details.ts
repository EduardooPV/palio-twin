// Detalhes de acabamento colados sobre a superfície de peças já existentes: placas, emblemas, letreiros e
// etiquetas. Cada adesivo é posicionado por raio contra a geometria real da peça, então acompanha a curvatura
// (APROXIMADO: tipografia, posição e cores são reconstruídas a partir de fotos de referência, sem desenho de fábrica).
import * as THREE from 'three';
import type { BuildCtx, SystemModule } from './contract';
import { clipPlanes } from '../render/materials';

const V3 = THREE.Vector3;

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const FONT = '"IBM Plex Sans Condensed","Arial Narrow",Arial,sans-serif';

function plateTex(top: string, text: string) {
  return canvasTex(512, 166, (g, w, h) => {
    g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9c7c0'; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 12); g.fill();
    g.strokeStyle = '#8a8880'; g.lineWidth = 3; g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 8); g.stroke();
    g.fillStyle = '#222'; g.textAlign = 'center';
    g.font = `600 26px ${FONT}`; g.fillText(top, w / 2, 44);
    g.font = `700 98px ${FONT}`; g.fillText(text, w / 2, 134);
  });
}
function textTex(text: string, color: string, italic = false, wpx = 512, hpx = 128, weight = 700) {
  return canvasTex(wpx, hpx, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = h * 0.78;
    g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`;
    while (g.measureText(text).width > w * 0.94 && size > 10) { size -= 2; g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; }
    g.fillText(text, w / 2, h / 2 + size * 0.04);
  });
}
function labelTex(bg: string, fg: string, text: string, stripe: string) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = stripe; g.fillRect(0, h * 0.78, w, h * 0.12);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic 800 ${h * 0.5}px ${FONT}`; g.fillText(text, w / 2, h * 0.4);
  });
}

interface DecalOpts { name: string; against?: string[]; up?: THREE.Vector3; rough?: number; metal?: number; gap?: number }

/** Lança um raio, acha a superfície e cola um plano texturizado à peça `partId`. Devolve false se errou. */
function decal(C: BuildCtx, partId: string, from: THREE.Vector3, dir: THREE.Vector3, w: number, h: number, map: THREE.Texture, o: DecalOpts) {
  const idx = C.idx;
  const host = idx.get(partId);
  if (!host) return false;
  const targets: THREE.Mesh[] = [];
  for (const id of o.against ?? [partId]) { const p = idx.get(id); if (p) p.inner.traverse(x => { if ((x as THREE.Mesh).isMesh && !x.userData.decal) targets.push(x as THREE.Mesh); }); }
  const root = host.inner; root.updateWorldMatrix(true, false);
  for (const t of targets) t.updateWorldMatrix(true, false);
  const rc = new THREE.Raycaster(from, dir.clone().normalize(), 0, 6);
  const hit = rc.intersectObjects(targets, false)[0];
  if (!hit || !hit.face) return false;
  const nW = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  if (nW.dot(dir) > 0) nW.negate();
  const inv = root.matrixWorld.clone().invert();
  const pos = root.worldToLocal(hit.point.clone()).addScaledVector(nW.clone().transformDirection(inv), o.gap ?? 0.0012);
  const nL = nW.clone().transformDirection(inv);
  const up = (o.up ?? new V3(0, 1, 0)).clone().transformDirection(inv);
  const m4 = new THREE.Matrix4().lookAt(nL, new V3(0, 0, 0), up);
  const mat = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: o.rough ?? 0.45, metalness: o.metal ?? 0.1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  mat.userData.baseOpacity = 1; mat.userData.baseTransparent = true; mat.userData.baseEmissive = 0;
  mat.clippingPlanes = clipPlanes;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.name = o.name; mesh.userData.pickable = false; mesh.userData.decal = true;
  mesh.position.copy(pos);
  mesh.quaternion.setFromRotationMatrix(m4);
  root.add(mesh);
  return true;
}

function bbox(C: BuildCtx, id: string) {
  const h = C.idx.get(id);
  const b = new THREE.Box3();
  if (!h) return b;
  h.inner.updateWorldMatrix(true, true);
  b.setFromObject(h.inner);
  return b;
}

const NEG_X = new V3(-1, 0, 0), POS_X = new V3(1, 0, 0), DOWN = new V3(0, -1, 0);

function build(ctxFor: (s: any) => BuildCtx, root: THREE.Group) {
  root.updateWorldMatrix(true, true);
  const C = ctxFor('carroceria');
  const miss: string[] = [];
  const tryD = (ok: boolean, what: string) => { if (!ok) miss.push(what); };

  // ---- traseira: placa e letreiros (tampa + para-choque)
  const rear = ['carr.tampa_traseira', 'carr.parachoque_traseiro'];
  tryD(decal(C, 'carr.tampa_traseira', new V3(-3, 0.68, 0), POS_X, 0.4, 0.13, plateTex('PALIO · BRASIL', 'ABC·1234'), { name: 'placa traseira (400 × 130 mm)', against: rear, rough: 0.5, metal: 0.2 }), 'placa traseira');
  tryD(decal(C, 'carr.tampa_traseira', new V3(-3, 0.84, -0.4), POS_X, 0.17, 0.05, textTex('Palio', '#16171a', true), { name: 'letreiro Palio', against: rear, rough: 0.35, metal: 0.4 }), 'letreiro Palio');
  tryD(decal(C, 'carr.tampa_traseira', new V3(-3, 0.84, 0.42), POS_X, 0.1, 0.045, textTex('EDX', '#16171a', false, 384, 128), { name: 'letreiro EDX', against: rear, rough: 0.35, metal: 0.4 }), 'letreiro EDX');
  tryD(decal(C, 'carr.tampa_traseira', new V3(-3, 0.88, 0.05), POS_X, 0.07, 0.07, textTex('F', '#d11b1b', false, 128, 128, 900), { name: 'emblema Fiat traseiro', against: rear, rough: 0.3, metal: 0.5 }), 'emblema Fiat');

  // ---- frente: placa no para-choque
  tryD(decal(C, 'carr.parachoque_dianteiro', new V3(3.2, 0.43, 0), NEG_X, 0.4, 0.13, plateTex('PALIO · BRASIL', 'ABC·1234'), { name: 'placa dianteira (400 × 130 mm)', against: ['carr.parachoque_dianteiro', 'carr.grade'], rough: 0.5, metal: 0.2 }), 'placa dianteira');

  // ---- cofre: "FIAT m.p.i." no coletor e etiqueta da bateria
  const im = bbox(C, 'motor.coletor_admissao');
  if (!im.isEmpty()) {
    const c = im.getCenter(new V3());
    const tex = textTex('FIAT m.p.i.', '#1b1c1e', false, 640, 140, 800);
    let ok = false;
    for (const [fx, fz] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.3, 0.15], [-0.3, -0.15], [0.15, -0.3]]) {
      ok = decal(ctxFor('admissao'), 'motor.coletor_admissao', new V3(c.x + fx * (im.max.x - im.min.x), im.max.y + 0.3, c.z + fz * (im.max.z - im.min.z)), DOWN, 0.15, 0.034, tex, { name: 'inscrição "FIAT m.p.i."', rough: 0.5, metal: 0.3, up: new V3(1, 0, 0) });
      if (ok) break;
    }
    tryD(ok, 'FIAT m.p.i.');
  }
  const bt = bbox(C, 'ele.bateria');
  if (!bt.isEmpty()) {
    const c = bt.getCenter(new V3());
    tryD(decal(ctxFor('eletrica'), 'ele.bateria', new V3(c.x, bt.max.y + 0.3, c.z), DOWN, 0.13, 0.065, labelTex('#e9edf2', '#12356b', 'Heliar', '#d8281f'), { name: 'etiqueta Heliar', rough: 0.6, metal: 0, up: new V3(1, 0, 0) }), 'etiqueta Heliar');
  }
  if (miss.length) console.warn('detalhes não aplicados (superfície não encontrada):', miss.join(', '));
}

export const detailsModule: SystemModule = {
  id: 'details', label: 'Detalhes de acabamento', systems: ['carroceria'], parts: [], relations: [], build,
};
