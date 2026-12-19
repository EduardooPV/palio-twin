// Motor gráfico: renderer, câmera orbital, ambiente, piso técnico e vistas predefinidas.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface ViewDef { label: string; pos: [number, number, number]; target: [number, number, number]; fov?: number }

// Sistema de coordenadas do veículo: X para frente, Y para cima, Z para a direita; origem no solo, no meio do entre-eixos.
export const VIEWS: Record<string, ViewDef> = {
  iso: { label: 'Perspectiva', pos: [3.6, 1.9, 4.2], target: [0.1, 0.6, 0] },
  frente: { label: 'Frente', pos: [6.2, 1.0, 0], target: [0, 0.65, 0] },
  traseira: { label: 'Traseira', pos: [-6.2, 1.1, 0], target: [0, 0.65, 0] },
  esquerda: { label: 'Lateral esquerda', pos: [0, 1.0, -6.4], target: [0, 0.65, 0] },
  direita: { label: 'Lateral direita', pos: [0, 1.0, 6.4], target: [0, 0.65, 0] },
  superior: { label: 'Superior', pos: [0.01, 7.2, 0], target: [0, 0.5, 0] },
  inferior: { label: 'Inferior', pos: [0.6, -3.2, 1.2], target: [0, 0.3, 0] },
  interior: { label: 'Interior', pos: [-0.55, 1.12, -0.36], target: [1.6, 0.9, -0.36], fov: 70 },
  cofre: { label: 'Compartimento do motor', pos: [2.9, 2.0, 1.1], target: [1.25, 0.65, 0] },
  chassi: { label: 'Chassi', pos: [2.6, 2.8, 3.6], target: [0, 0.35, 0] },
  motor: { label: 'Motor', pos: [2.35, 1.15, 1.05], target: [1.32, 0.62, 0.05] },
  embreagem: { label: 'Embreagem', pos: [1.9, 0.85, -1.25], target: [1.25, 0.5, -0.33] },
  cambio: { label: 'Câmbio', pos: [2.0, 1.1, -1.35], target: [1.15, 0.45, -0.45] },
  suspensao: { label: 'Suspensão', pos: [2.4, 0.55, 2.2], target: [1.18, 0.35, 0.55] },
  freios: { label: 'Freios', pos: [1.9, 0.55, 1.9], target: [1.18, 0.3, 0.62] },
};

export class Engine3D {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  private tween: { from: THREE.Vector3; to: THREE.Vector3; tf: THREE.Vector3; tt: THREE.Vector3; t: number; dur: number; fov0: number; fov1: number } | null = null;
  sectionHelper: THREE.Mesh;
  floor: THREE.Group;
  lights!: { key: THREE.DirectionalLight; rim: THREE.DirectionalLight; hemi: THREE.HemisphereLight };

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.localClippingEnabled = true;
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.02, 200);
    this.camera.position.set(...VIEWS.iso.pos);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...VIEWS.iso.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 24;
    this.controls.zoomSpeed = 0.9;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.background = new THREE.Color(0x0b0c0e);
    this.scene.fog = new THREE.Fog(0x0b0c0e, 14, 40);

    const key = new THREE.DirectionalLight(0xfff1e0, 1.6);
    key.position.set(4, 7, 3);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffcf9e, 0.35);
    rim.position.set(-5, 3, -4);
    this.scene.add(rim);
    const hemi = new THREE.HemisphereLight(0x9aa4ad, 0x141210, 0.35);
    this.scene.add(hemi);
    this.lights = { key, rim, hemi };

    this.floor = this.makeFloor();
    this.scene.add(this.floor);

    this.sectionHelper = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }),
    );
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), new THREE.LineBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.7 }));
    this.sectionHelper.add(edge);
    this.sectionHelper.visible = false;
    this.scene.add(this.sectionHelper);

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.resize();
  }

  private makeFloor() {
    const g = new THREE.Group();
    // piso grafite com grade técnica
    const bench = new THREE.Group();
    bench.name = 'grid';
    g.add(bench);
    const grid = new THREE.GridHelper(40, 80, 0x3a2f22, 0x1c1d20);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.75;
    grid.position.y = 0.0005;
    bench.add(grid);
    const fine = new THREE.GridHelper(8, 80, 0x24262a, 0x18191c);
    fine.position.y = 0.0008;
    bench.add(fine);
    // sombra de contato radial (barata, sem shadow map)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const x = cv.getContext('2d')!;
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.001;
    sh.name = 'contactShadow';
    g.add(sh);
    // linhas de cota do entre-eixos no piso
    return g;
  }

  envIntensity(v: number) { (this.scene as any).environmentIntensity = v; }

  insets = { l: 0, r: 0, t: 0, b: 0 };
  setInsets(l: number, r: number, t: number, b: number) {
    const i = this.insets;
    if (Math.abs(i.l - l) + Math.abs(i.r - r) + Math.abs(i.t - t) + Math.abs(i.b - b) < 6) return;
    i.l = l; i.r = r; i.t = t; i.b = b;
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // tela estreita: o painel inferior cobre a parte de baixo, então a imagem sobe
    if (w <= 820) this.camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    else {
      // centraliza o carro na área livre entre os painéis
      const { l, r, t, b } = this.insets;
      const dx = (l - r) / 2, dy = (t - b) / 2;
      if (Math.abs(dx) + Math.abs(dy) < 2) this.camera.clearViewOffset(); else this.camera.setViewOffset(w, h, -dx, -dy, w, h);
    }
    this.camera.updateProjectionMatrix();
  }

  goTo(pos: THREE.Vector3, target: THREE.Vector3, dur = 0.9, fov?: number) {
    this.tween = { from: this.camera.position.clone(), to: pos.clone(), tf: this.controls.target.clone(), tt: target.clone(), t: 0, dur, fov0: this.camera.fov, fov1: fov ?? 38 };
  }

  view(name: string) {
    const v = VIEWS[name];
    if (!v) return;
    const target = new THREE.Vector3(...v.target);
    const pos = new THREE.Vector3(...v.pos);
    // tela em retrato: afasta a câmera para o carro caber na largura (exceto vista interna)
    const k = name === 'interior' ? 1 : Math.min(2.4, Math.max(1, 1.45 / this.camera.aspect));
    pos.sub(target).multiplyScalar(k).add(target);
    this.goTo(pos, target, 1.0, v.fov);
  }

  /** Enquadra uma caixa mantendo a direção atual da câmera. */
  frame(box: THREE.Box3, pad = 1.35) {
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const vf = (38 * Math.PI) / 360;
    const hf = Math.atan(Math.tan(vf) * this.camera.aspect);
    const dist = Math.max(0.25, (r * pad) / Math.sin(Math.min(vf, hf)));
    this.goTo(c.clone().add(dir.multiplyScalar(dist)), c, 0.8, 38);
  }

  update(dt: number) {
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - Math.pow(-2 * tw.t + 2, 3) / 2;
      this.camera.position.lerpVectors(tw.from, tw.to, k);
      this.controls.target.lerpVectors(tw.tf, tw.tt, k);
      this.camera.fov = tw.fov0 + (tw.fov1 - tw.fov0) * k;
      this.camera.updateProjectionMatrix();
      if (tw.t >= 1) this.tween = null;
    }
    this.controls.update();
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
