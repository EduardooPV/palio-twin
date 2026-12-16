// Cenários: rua de asfalto (rolando com a velocidade), garagem/oficina, bancada técnica e fundo liso.
// Tudo é gerado por código (texturas em canvas), sem arquivos externos: o build continua em um arquivo só.
import * as THREE from 'three';
import type { Engine3D } from './scene';

export type SceneId = 'rua' | 'garagem' | 'bancada' | 'nenhum';
export const SCENES: { id: SceneId; label: string; hint: string }[] = [
  { id: 'rua', label: 'Rua', hint: 'Asfalto, calçada e céu; a pista anda com a velocidade' },
  { id: 'garagem', label: 'Garagem', hint: 'Oficina com piso de concreto e luz de teto' },
  { id: 'bancada', label: 'Bancada', hint: 'Grafite com grade técnica' },
  { id: 'nenhum', label: 'Sem cenário', hint: 'Fundo liso' },
];

// ---------------------------------------------------------------- utilidades
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function tex(c: HTMLCanvasElement, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Asfalto: grão, remendos, trincas e faixa central tracejada, ladrilhável no sentido do comprimento (x). */
function asphaltTexture() {
  const W = 1024, H = 896;
  const [c, g] = canvas(W, H);
  const r = rng(7);
  g.fillStyle = '#383a3d'; g.fillRect(0, 0, W, H);
  // manchas de tom
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * H, rad = 30 + r() * 120, v = 50 + r() * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${v},${v + 1},${v + 3},0.35)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // grão
  for (let i = 0; i < 90000; i++) {
    const v = 40 + Math.floor(r() * 70);
    g.fillStyle = `rgba(${v},${v},${v + 2},${0.25 + r() * 0.5})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  // remendos e trincas
  g.strokeStyle = 'rgba(15,15,16,0.55)'; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    let x = 60 + r() * (W - 120), y = 40 + r() * (H - 80);
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.35) * 50; y += (r() - 0.5) * 40; g.lineTo(Math.min(W - 4, Math.max(4, x)), Math.min(H - 4, Math.max(4, y))); }
    g.stroke();
  }
  g.fillStyle = 'rgba(28,29,31,0.5)'; g.fillRect(560, 560, 210, 150);
  g.fillStyle = 'rgba(22,22,24,0.45)'; g.beginPath(); g.ellipse(300, 330, 46, 22, 0.3, 0, 6.3); g.fill();
  // marcas de pneu
  for (const y of [H * 0.3, H * 0.7]) { const gr = g.createLinearGradient(0, y - 40, 0, y + 40); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(10,10,12,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, y - 40, W, 80); }
  // faixa central amarela tracejada e linhas de borda brancas (contínuas)
  g.fillStyle = '#d9b436'; g.fillRect(40, H / 2 - 9, 380, 18);
  g.fillStyle = 'rgba(40,40,40,0.18)'; for (let i = 0; i < 140; i++) g.fillRect(40 + r() * 380, H / 2 - 9 + r() * 18, 3, 2);
  g.fillStyle = '#d8d8d2'; g.fillRect(0, 30, W, 14); g.fillRect(0, H - 44, W, 14);
  g.fillStyle = 'rgba(40,40,40,0.25)'; for (let i = 0; i < 360; i++) { g.fillRect(r() * W, 30 + r() * 14, 3, 2); g.fillRect(r() * W, H - 44 + r() * 14, 3, 2); }
  return c;
}

function concreteTexture(joints: boolean, tone = 150) {
  const [c, g] = canvas(512, 512);
  const r = rng(11);
  g.fillStyle = `rgb(${tone},${tone},${tone - 4})`; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 90, v = tone - 14 + r() * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${v},${v},${v - 3},0.4)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 26000; i++) { const v = tone - 40 + Math.floor(r() * 70); g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.fillRect(r() * 512, r() * 512, 1.4, 1.4); }
  if (joints) { g.strokeStyle = 'rgba(60,60,60,0.7)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512); g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke(); }
  return c;
}

function facadeTexture(seed: number) {
  const [c, g] = canvas(256, 256);
  const r = rng(seed);
  g.fillStyle = '#e9e4da'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { const v = 200 + Math.floor(r() * 40); g.fillStyle = `rgba(${v},${v - 4},${v - 12},0.25)`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 232, 256, 24); // barra suja
  for (let ix = 0; ix < 3; ix++) for (let iy = 0; iy < 2; iy++) {
    const x = 18 + ix * 82, y = 24 + iy * 100;
    g.fillStyle = '#3a4650'; g.fillRect(x, y, 52, 62);
    const gr = g.createLinearGradient(x, y, x + 52, y + 62); gr.addColorStop(0, 'rgba(160,190,210,0.55)'); gr.addColorStop(1, 'rgba(20,30,40,0.1)');
    g.fillStyle = gr; g.fillRect(x, y, 52, 62);
    g.fillStyle = '#c9c4b8'; g.fillRect(x - 4, y + 62, 60, 6); g.fillRect(x + 25, y, 2, 62);
  }
  return c;
}

function wallTexture(base: string, dark: string) {
  const [c, g] = canvas(512, 512);
  const r = rng(23);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) { const v = 150 + Math.floor(r() * 80); g.fillStyle = `rgba(${v},${v},${v - 6},0.12)`; g.fillRect(r() * 512, r() * 512, 2, 2); }
  g.fillStyle = dark; g.fillRect(0, 330, 512, 182);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 326, 512, 5);
  for (let i = 0; i < 14; i++) { const x = r() * 512; const gr = g.createLinearGradient(x, 0, x + 6, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, 0, 6, 330); }
  return c;
}

function garageFloorTexture() {
  const c = concreteTexture(false, 128);
  const g = c.getContext('2d')!;
  g.strokeStyle = 'rgba(30,30,30,0.55)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
  const r = rng(5);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(20,18,16,0.35)'; g.beginPath(); g.ellipse(r() * 512, r() * 512, 18 + r() * 30, 10 + r() * 16, r() * 3, 0, 6.3); g.fill(); }
  return c;
}

// ---------------------------------------------------------------- cenário
const SPAN = 160; // período do mundo que rola (m)

interface Mover { o: THREE.Object3D; x: number }

export class Scenery {
  id: SceneId = 'bancada';
  follow = true;
  travel = 0;
  private groups = new Map<SceneId, THREE.Group>();
  private movers: Mover[] = [];
  private roadTex!: THREE.CanvasTexture;
  private sky!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private floorBench: THREE.Object3D;

  constructor(private e3: Engine3D) {
    this.floorBench = e3.floor.getObjectByName('grid') ?? e3.floor;
    this.buildSky();
    this.groups.set('rua', this.buildStreet());
    this.groups.set('garagem', this.buildGarage());
    for (const g of this.groups.values()) { g.visible = false; e3.scene.add(g); }
  }

  private buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x4f86c6) }, mid: { value: new THREE.Color(0xa9c9e6) }, hor: { value: new THREE.Color(0xe6eef3) }, sun: { value: new THREE.Vector3(0.5, 0.45, 0.4).normalize() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sun; varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); vec3 c = mix(hor, mid, smoothstep(0.0,0.18,h)); c = mix(c, top, smoothstep(0.15,0.75,h)); float s = max(dot(normalize(vP), sun),0.0); c += vec3(1.0,0.93,0.78) * (pow(s,900.0)*1.6 + pow(s,12.0)*0.12); if (vP.y < 0.0) c = hor * 0.9; gl_FragColor = vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.visible = false;
    this.e3.scene.add(this.sky);
  }

  private mover(o: THREE.Object3D, x: number) { this.movers.push({ o, x }); o.position.x = x; return o; }

  private buildStreet() {
    const g = new THREE.Group();
    g.name = 'cenario:rua';
    // pista
    this.roadTex = tex(asphaltTexture(), SPAN / 8, 1);
    this.roadTex.anisotropy = 16;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, 7), new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.93, metalness: 0, envMapIntensity: 0.35 }));
    road.rotation.x = -Math.PI / 2; road.position.y = -0.002;
    g.add(road);
    // calçadas e meio-fio
    const walkTex = tex(concreteTexture(true, 172), SPAN / 1.2, 3 / 1.2);
    const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.9, envMapIntensity: 0.4 });
    const curbMat = new THREE.MeshStandardMaterial({ map: tex(concreteTexture(false, 190), 24, 1), roughness: 0.85, envMapIntensity: 0.4 });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(SPAN, 0.15, 3), walkMat);
      w.position.set(0, 0.075 - 0.002, s * 5);
      g.add(w);
      const cu = new THREE.Mesh(new THREE.BoxGeometry(SPAN, 0.15, 0.18), curbMat);
      cu.position.set(0, 0.075, s * 3.59);
      g.add(cu);
      // terreno atrás da calçada
      const gnd = new THREE.Mesh(new THREE.PlaneGeometry(SPAN * 2, 60), new THREE.MeshStandardMaterial({ color: 0x4a5340, roughness: 1 }));
      gnd.rotation.x = -Math.PI / 2; gnd.position.set(0, -0.004, s * (6.5 + 30));
      g.add(gnd);
    }
    // prédios (casas e sobrados) dos dois lados
    const r = rng(41);
    const palette = [0xe9e2d0, 0xd9c7a6, 0xc7d3d9, 0xe3c6b8, 0xcfd6c4, 0xf0ece4, 0xb9c4d0];
    for (const s of [-1, 1]) {
      let x = -SPAN / 2 + 3;
      let k = 0;
      while (x < SPAN / 2 - 6) {
        const w = 6 + r() * 6, h = 3 + Math.floor(r() * 3) * 2.6, d = 7 + r() * 3;
        const ft = tex(facadeTexture(100 + k), w / 4.2, h / 4.2);
        const mat = new THREE.MeshStandardMaterial({ map: ft, color: palette[k % palette.length], roughness: 0.9, envMapIntensity: 0.3 });
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        b.position.set(0, h / 2, s * (6.6 + 1.4 + d / 2 + r() * 1.2));
        // muro baixo na frente
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.5, 0.25), new THREE.MeshStandardMaterial({ color: palette[(k + 3) % palette.length], roughness: 0.95 }));
        wall.position.set(0, 0.75, s * 6.7);
        const grp = new THREE.Group(); grp.add(b); grp.add(wall);
        g.add(this.mover(grp, x + w / 2));
        x += w + 0.6 + r() * 1.6; k++;
      }
    }
    // árvores
    const trunk = new THREE.MeshStandardMaterial({ color: 0x4b3a2c, roughness: 1 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f6b36, roughness: 0.95, flatShading: true });
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) {
      const t = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 8), trunk); tr.position.y = 1.3; t.add(tr);
      for (let k = 0; k < 4; k++) {
        const cn = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0 + r() * 0.5, 1), leaf);
        cn.position.set((r() - 0.5) * 1.1, 3.2 + r() * 1.1, (r() - 0.5) * 1.1);
        cn.scale.y = 0.85;
        t.add(cn);
      }
      t.position.z = s * 4.6;
      t.position.y = 0.15;
      g.add(this.mover(t, -SPAN / 2 + 6 + i * (SPAN / 16) + (s > 0 ? 5 : 0) + r() * 3));
    }
    // postes de luz
    const pole = new THREE.MeshStandardMaterial({ color: 0x70767c, metalness: 0.6, roughness: 0.5 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffe2a0, emissiveIntensity: 0.6 });
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const p = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.8, 8), pole); m.position.y = 3.4; p.add(m);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.7), pole); arm.position.set(0, 6.7, -s * 0.8); p.add(arm);
      const hd = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.28), lamp); hd.position.set(0, 6.62, -s * 1.6); p.add(hd);
      p.position.z = s * 3.95; p.position.y = 0.15;
      g.add(this.mover(p, -SPAN / 2 + 8 + i * (SPAN / 8) + (s > 0 ? SPAN / 16 : 0)));
    }
    // lixeiras e placas simples para dar escala
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.8, 12), new THREE.MeshStandardMaterial({ color: 0x2c5b86, roughness: 0.7 }));
    bin.position.set(0, 0.55, 3.8); g.add(this.mover(bin, 14));
    return g;
  }

  private buildGarage() {
    const g = new THREE.Group();
    g.name = 'cenario:garagem';
    const W = 15, D = 11, H = 4;
    const floorTex = tex(garageFloorTexture(), W / 3, D / 3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002;
    g.add(floor);
    // faixas de segurança no piso
    const yel = new THREE.MeshStandardMaterial({ color: 0xd8b02a, roughness: 0.7 });
    for (const z of [-2.9, 2.9]) { const b = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.004, 0.1), yel); b.position.set(0, 0.001, z); g.add(b); }
    for (const x of [-3.1, 3.1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 5.9), yel); b.position.set(x, 0.001, 0); g.add(b); }
    // paredes
    const wallTex = wallTexture('#cfd0cb', '#6d7a82');
    const mkWall = (w: number, h: number, rep: number) => new THREE.MeshStandardMaterial({ map: tex(wallTex, rep, 1), roughness: 0.92, envMapIntensity: 0.3 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mkWall(W, H, W / 4)); back.position.set(0, H / 2, -D / 2); g.add(back);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mkWall(W, H, W / 4)); front.position.set(0, H / 2, D / 2); front.rotation.y = Math.PI; g.add(front);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(D, H), mkWall(D, H, D / 4)); left.position.set(-W / 2, H / 2, 0); left.rotation.y = Math.PI / 2; g.add(left);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(D, H), mkWall(D, H, D / 4)); right.position.set(W / 2, H / 2, 0); right.rotation.y = -Math.PI / 2; g.add(right);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xb8bab8, roughness: 1 })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    // portão de enrolar (atrás do carro, lado -x)
    const [gc, gg] = canvas(256, 256);
    gg.fillStyle = '#8a8f94'; gg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 32; i++) { gg.fillStyle = i % 2 ? '#7d8287' : '#92979c'; gg.fillRect(0, i * 8, 256, 8); gg.fillStyle = 'rgba(0,0,0,0.25)'; gg.fillRect(0, i * 8, 256, 1.5); }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.2), new THREE.MeshStandardMaterial({ map: tex(gc, 1, 1), roughness: 0.6, metalness: 0.4 }));
    door.position.set(-W / 2 + 0.02, 1.6, 0); door.rotation.y = Math.PI / 2; g.add(door);
    // luminárias fluorescentes
    const tube = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.6 });
    for (const x of [-4.5, 0, 4.5]) for (const z of [-2.4, 2.4]) {
      const hous = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 2.4), new THREE.MeshStandardMaterial({ color: 0x777b80 }));
      hous.position.set(x, H - 0.04, z); g.add(hous);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 2.25), tube); t.position.set(x, H - 0.08, z); g.add(t);
    }
    // bancada de trabalho com ferramentas (parede +z)
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.8 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x4d5258, metalness: 0.7, roughness: 0.5 });
    const bench = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 0.75), wood); top.position.y = 0.92; bench.add(top);
    for (const x of [-1.5, 1.5]) for (const z of [-0.32, 0.32]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), steel); l.position.set(x, 0.45, z); bench.add(l); }
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.04, 0.7), steel); shelf.position.y = 0.25; bench.add(shelf);
    const vise = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.16), new THREE.MeshStandardMaterial({ color: 0x2f5a7a, metalness: 0.4, roughness: 0.5 })); vise.position.set(1.2, 1.02, 0.2); bench.add(vise);
    bench.position.set(1.5, 0, D / 2 - 0.5);
    g.add(bench);
    const peg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 0.03), new THREE.MeshStandardMaterial({ color: 0x9b8f7a, roughness: 0.9 })); peg.position.set(1.5, 1.9, D / 2 - 0.02); g.add(peg);
    // caixa de ferramentas vermelha
    const box = new THREE.Group();
    const bx = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.0, 0.48), new THREE.MeshStandardMaterial({ color: 0xa4231d, roughness: 0.45, metalness: 0.35 })); bx.position.y = 0.58; box.add(bx);
    for (let i = 0; i < 4; i++) { const dr = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.002, 0.01), new THREE.MeshStandardMaterial({ color: 0x1a1a1a })); dr.position.set(0, 0.28 + i * 0.22, 0.245); box.add(dr); const hd = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.03), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1, roughness: 0.3 })); hd.position.set(0, 0.36 + i * 0.22, 0.26); box.add(hd); }
    for (const x of [-0.3, 0.3]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x111111 })); w.rotation.x = Math.PI / 2; w.position.set(x, 0.06, 0); box.add(w); }
    box.position.set(-1.6, 0, D / 2 - 0.5);
    g.add(box);
    // pilha de pneus e tambores
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
    for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.1, 10, 24), tireMat); t.rotation.x = Math.PI / 2; t.position.set(-5.8, 0.1 + i * 0.2, 3.9); g.add(t); }
    const drum = new THREE.MeshStandardMaterial({ color: 0x1f4e7a, roughness: 0.55, metalness: 0.5 });
    for (const [x, z] of [[-6.5, -4.4], [-5.7, -4.5], [-6.1, -3.7]]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.88, 20), drum); d.position.set(x, 0.44, z); g.add(d); }
    // prateleira com latas
    const sh = new THREE.Group();
    for (const y of [0.5, 1.1, 1.7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 0.4), steel); b.position.y = y; sh.add(b); for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12), new THREE.MeshStandardMaterial({ color: [0xb8322a, 0xd8b02a, 0x2f6aa5, 0xe9e6dc][(i + Math.round(y * 3)) % 4], roughness: 0.5, metalness: 0.4 })); c.position.set(-1 + i * 0.28, y + 0.12, 0); sh.add(c); } }
    for (const x of [-1.2, 1.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2, 0.4), steel); p.position.set(x, 1, 0); sh.add(p); }
    sh.position.set(-6, 0, -D / 2 + 0.3); sh.rotation.y = 0; g.add(sh);
    return g;
  }

  set(id: SceneId) {
    this.id = id;
    const e = this.e3;
    for (const [k, grp] of this.groups) grp.visible = k === id;
    this.sky.visible = id === 'rua';
    this.floorBench.visible = id === 'bancada';
    const L = e.lights;
    if (id === 'rua') {
      e.scene.background = new THREE.Color(0xcfdde8);
      e.scene.fog = new THREE.Fog(0xdbe6ee, 30, 95);
      L.key.color.setHex(0xfff0d8); L.key.intensity = 2.6; L.key.position.set(-6, 9, 5);
      L.rim.intensity = 0.5; L.hemi.color.setHex(0xbcd4ea); L.hemi.groundColor.setHex(0x55564f); L.hemi.intensity = 0.7;
      e.renderer.toneMappingExposure = 1.0;
      e.envIntensity(0.9);
    } else if (id === 'garagem') {
      e.scene.background = new THREE.Color(0x2a2c2e);
      e.scene.fog = new THREE.Fog(0x2a2c2e, 14, 40);
      L.key.color.setHex(0xf2f6ff); L.key.intensity = 1.5; L.key.position.set(2, 6.5, 2);
      L.rim.intensity = 0.4; L.hemi.color.setHex(0xc8d0d8); L.hemi.groundColor.setHex(0x3a3a3a); L.hemi.intensity = 0.55;
      e.renderer.toneMappingExposure = 1.1;
      e.envIntensity(0.9);
    } else {
      e.scene.background = new THREE.Color(id === 'nenhum' ? 0x16181b : 0x0b0c0e);
      e.scene.fog = new THREE.Fog(id === 'nenhum' ? 0x16181b : 0x0b0c0e, 14, 40);
      L.key.color.setHex(0xfff1e0); L.key.intensity = 1.6; L.key.position.set(4, 7, 3);
      L.rim.intensity = 0.35; L.hemi.color.setHex(0x9aa4ad); L.hemi.groundColor.setHex(0x141210); L.hemi.intensity = 0.35;
      e.renderer.toneMappingExposure = 1.05;
      e.envIntensity(1);
    }
  }

  update(dt: number, speed: number) {
    if (this.id === 'rua') {
      this.sky.position.copy(this.e3.camera.position);
      if (this.follow) {
        this.travel += speed * dt;
        this.roadTex.offset.x = (this.travel / 8) % 1;
        for (const m of this.movers) {
          let x = (m.x - this.travel) % SPAN;
          if (x < -SPAN / 2) x += SPAN;
          if (x > SPAN / 2) x -= SPAN;
          m.o.position.x = x;
        }
      }
    }
  }
}
