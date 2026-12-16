// Controlador da aplicação: liga cálculo (sim), representação (render) e interface.
import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { Engine3D } from './render/scene';
import { Scenery } from './render/scenery';
import { AudioEngine } from './audio/audio';
import { PartIndex, applyTransforms, applyVisuals, type PartHandle } from './render/parts';
import { clipPlanes, CAP_ON } from './render/materials';
import { registry } from './core/registry';
import { store } from './core/store';
import type { ModeId, SystemId } from './core/types';
import { BuildCtx, type SimFrame, type SystemModule } from './systems/contract';
import { SimModel, DRIVE } from './sim/model';
import { MODULES, flowApi, gearApi } from './systems';
import { PROCEDURES, ROUTES } from './data/content';

export interface ModeDef {
  id: ModeId; label: string; view: string;
  hide: SystemId[]; ghost: SystemId[];
  explode: SystemId[] | null;
  fidelity: string;
  flows?: string[];
}

const ENGINE_SYS: SystemId[] = ['motor', 'distribuicao', 'admissao', 'alimentacao', 'ignicao', 'escape'];
const CHASSIS_SYS: SystemId[] = ['suspensao', 'direcao', 'freios', 'rodas'];
const TRANS_SYS: SystemId[] = ['embreagem', 'cambio', 'diferencial', 'semieixos'];
const FLUID_SYS: SystemId[] = ['arrefecimento', 'lubrificacao', 'eletrica'];

export const MODES: ModeDef[] = [
  { id: 'veiculo', label: 'Veículo', view: 'iso', hide: [], ghost: [], explode: null, fidelity: 'Geometria: reconstrução paramétrica APROXIMADA · cotas externas, bitolas e pneus CONFIRMADOS (MAN PDF 246, 251)' },
  { id: 'motor', label: 'Motor', view: 'motor', hide: ['carroceria', ...CHASSIS_SYS, 'semieixos'], ghost: ['estrutura'], explode: [...ENGINE_SYS, 'lubrificacao', 'arrefecimento'], fidelity: 'Simulação cinemática: biela-manivela exata, diagrama de distribuição e ordem 1-3-4-2 do MAN (PDF 237–238) · combustão = animação visual' },
  { id: 'transmissao', label: 'Transmissão', view: 'embreagem', hide: ['carroceria', 'suspensao', 'direcao', 'freios', 'rodas'], ghost: ['estrutura', ...ENGINE_SYS, 'arrefecimento', 'lubrificacao', 'eletrica'], explode: TRANS_SYS, fidelity: 'Relações 4,091/2,238/1,520/1,156/0,971/R 3,909 e 14/61 CONFIRMADAS (MAN PDF 241–242) · embreagem e veículo: modelo físico simplificado, não validado' },
  { id: 'suspensao', label: 'Suspensão', view: 'suspensao', hide: ['carroceria'], ghost: ['estrutura', ...ENGINE_SYS, ...TRANS_SYS, ...FLUID_SYS], explode: ['suspensao', 'direcao'], fidelity: 'Tipos CONFIRMADOS (MAN PDF 244–245) · movimento = animação cinemática aproximada (molas e curso não documentados)' },
  { id: 'freios', label: 'Freios', view: 'freios', hide: ['carroceria'], ghost: ['estrutura', ...ENGINE_SYS, ...TRANS_SYS, ...FLUID_SYS, 'suspensao', 'direcao'], explode: ['freios', 'rodas'], fidelity: 'Configuração disco/tambor, X e servo 8" CONFIRMADOS (MAN PDF 243) · pressão hidráulica = animação visual · diâmetros DESCONHECIDOS' },
  { id: 'fluidos', label: 'Fluidos', view: 'cofre', hide: ['carroceria'], ghost: ['estrutura', ...ENGINE_SYS, ...TRANS_SYS, ...CHASSIS_SYS], explode: null, fidelity: 'Circuitos CONFIRMADOS (MAN PDF 240) · fluxos = animação visual com velocidades não físicas · termostato não documentado', flows: ['arrefecimento', 'lubrificacao', 'combustivel'] },
  { id: 'funcionamento', label: 'Funcionamento', view: 'chassi', hide: [], ghost: ['carroceria'], explode: null, fidelity: 'Modelo físico longitudinal simplificado (parâmetros APROXIMADOS, não validado) + cinemática documentada · combustão = animação' },
  { id: 'oficina', label: 'Oficina', view: 'cofre', hide: [], ghost: [], explode: null, fidelity: 'Desmontagem com dependências: ordem física INFERIDA; procedimentos do proprietário CONFIRMADOS (MAN)' },
  { id: 'componentes', label: 'Componentes', view: 'iso', hide: [], ghost: ['carroceria'], explode: null, fidelity: 'Biblioteca técnica: cada dado com documento, página e nível de confiança' },
  { id: 'aprendizado', label: 'Aprendizado', view: 'iso', hide: [], ghost: [], explode: null, fidelity: 'Roteiros guiados: texto técnico + destaques 3D + simulação' },
];

export const SYSTEM_LABEL: Record<SystemId, string> = {
  carroceria: 'Carroceria', estrutura: 'Estrutura', motor: 'Motor', distribuicao: 'Distribuição', admissao: 'Admissão',
  alimentacao: 'Alimentação', escape: 'Escape', ignicao: 'Ignição', embreagem: 'Embreagem', cambio: 'Câmbio',
  diferencial: 'Diferencial', semieixos: 'Semieixos', suspensao: 'Suspensão', direcao: 'Direção', freios: 'Freios',
  rodas: 'Rodas', arrefecimento: 'Arrefecimento', lubrificacao: 'Lubrificação', eletrica: 'Elétrica',
};

export class App {
  e3: Engine3D;
  scenery: Scenery;
  audio = new AudioEngine();
  idx = new PartIndex();
  sim = new SimModel();
  frame!: SimFrame;
  modules: SystemModule[] = MODULES;
  root = new THREE.Group();
  related = new Set<string>();
  routeGhost = new Set<string>();
  lessonSolid = new Set<string>();
  live = new Set<string>();
  tc: TransformControls;
  proxy = new THREE.Object3D();
  private drag: { proxyStart: THREE.Matrix4; userStart: THREE.Matrix4; h: PartHandle } | null = null;
  private ray = new THREE.Raycaster();
  private ptr = new THREE.Vector2();
  private ptrDirty = false;
  private down: { x: number; y: number } | null = null;
  listeners: ((f: SimFrame) => void)[] = [];
  selectListeners: (() => void)[] = [];
  benchSlots = 0;
  sectionTarget: 'tudo' | 'sistema' | 'peca' = 'tudo';
  explodeScope: 'modo' | 'tudo' = 'modo';
  activeFlows = new Set<string>();
  procedure: { id: string; step: number } | null = null;
  route: { id: string; step: number } | null = null;
  private cmdTimers: number[] = [];
  private clutchRamp = 0;

  constructor(host: HTMLElement) {
    this.e3 = new Engine3D(host);
    this.scenery = new Scenery(this.e3);
    this.e3.scene.add(this.root);
    this.root.name = 'veiculo';
    this.tc = new TransformControls(this.e3.camera, this.e3.renderer.domElement);
    this.tc.setSize(0.8);
    this.e3.scene.add(this.tc.getHelper());
    this.e3.scene.add(this.proxy);
    this.tc.addEventListener('dragging-changed', (ev: any) => {
      this.e3.controls.enabled = !ev.value;
      const id = store.s.selected;
      const h = id ? this.idx.get(id) : undefined;
      if (ev.value && h) {
        this.proxy.updateMatrixWorld();
        this.drag = { proxyStart: this.proxy.matrixWorld.clone(), userStart: h.user.clone(), h };
      } else this.drag = null;
    });
    this.tc.addEventListener('objectChange', () => this.onDrag());
  }

  build(progress: (msg: string) => void) {
    for (const m of this.modules) {
      progress(`Construindo ${m.label}…`);
      registry.addParts(m.parts);
      registry.addRelations(m.relations);
      if (m.deps) registry.addDeps(m.deps);
      const group = new THREE.Group();
      group.name = 'mod:' + m.id;
      this.root.add(group);
      const ctxs = new Map<SystemId, BuildCtx>();
      const ctxFor = (s: SystemId) => { let c = ctxs.get(s); if (!c) { c = new BuildCtx(this.idx, s); ctxs.set(s, c); } return c; };
      try { m.build(ctxFor, group); } catch (err) { console.error('falha ao construir', m.id, err); }
    }
    registry.procedures = PROCEDURES;
    registry.routes = ROUTES;
    this.root.updateMatrixWorld(true);
    this.idx.finalize();
    // peças registradas sem geometria ou geometria sem ficha
    const missing = [...this.idx.map.keys()].filter(id => !registry.get(id));
    if (missing.length) console.warn('peças sem ficha:', missing);
    this.bindPointer();
  }

  // ---------------------------------------------------------------- seleção
  private bindPointer() {
    const el = this.e3.renderer.domElement;
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      this.ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ptrDirty = true;
    });
    el.addEventListener('pointerdown', e => { this.down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', e => {
      if (!this.down || (this.tc as any).dragging) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      this.down = null;
      if (moved > 5 || e.button !== 0) return;
      const id = this.pick();
      this.select(id);
    });
    el.addEventListener('dblclick', () => { const id = this.pick(); if (id) this.frameParts([id]); });
    el.addEventListener('pointerleave', () => { if (store.s.hover) { store.s.hover = null; } });
  }

  pick(): string | null {
    this.ray.setFromCamera(this.ptr, this.e3.camera);
    const hits = this.ray.intersectObjects(this.idx.pickables(), false);
    for (const h of hits) {
      // respeita o plano de corte
      if (store.s.section.on && clipPlanes[0] && clipPlanes[0].distanceToPoint(h.point) < 0) {
        const mm = (h.object as THREE.Mesh).material as THREE.Material;
        if (mm.clippingPlanes && mm.clippingPlanes.length) continue;
      }
      return (h.object.userData.partId as string) ?? null;
    }
    return null;
  }

  select(id: string | null, opts: { frame?: boolean } = {}) {
    store.s.selected = id;
    this.related.clear();
    if (id && store.s.tool !== 'select') this.attachGizmo();
    else this.tc.detach();
    if (id && opts.frame) this.frameParts([id]);
    store.emit('selected');
    this.selectListeners.forEach(f => f());
  }

  showLinks(id: string) {
    this.related = new Set(registry.neighbors(id));
    store.emit('related');
  }

  torquePath(from: string) {
    const p = registry.downstream(from, ['forca']);
    store.set('flowPath', p.nodes);
    return p;
  }

  frameParts(ids: string[]) {
    this.root.updateMatrixWorld(true);
    const box = this.idx.worldBox(ids);
    if (!box.isEmpty()) this.e3.frame(box);
  }

  view(name: string) { this.e3.view(name); }

  // ---------------------------------------------------------------- ferramentas
  setTool(t: 'select' | 'move' | 'rotate') {
    store.set('tool', t);
    if (t === 'select') this.tc.detach();
    else { this.tc.setMode(t === 'move' ? 'translate' : 'rotate'); this.attachGizmo(); }
  }

  private attachGizmo() {
    const id = store.s.selected;
    if (!id || store.s.tool === 'select') return;
    this.root.updateMatrixWorld(true);
    const box = this.idx.worldBox([id]);
    if (box.isEmpty()) return;
    box.getCenter(this.proxy.position);
    this.proxy.quaternion.identity();
    this.proxy.scale.set(1, 1, 1);
    this.proxy.updateMatrixWorld();
    this.tc.attach(this.proxy);
  }

  private onDrag() {
    if (!this.drag) return;
    const { h, proxyStart, userStart } = this.drag;
    const parent = h.outer.parent!;
    parent.updateMatrixWorld();
    this.proxy.updateMatrixWorld();
    const delta = this.proxy.matrixWorld.clone().multiply(proxyStart.clone().invert());
    const pw = parent.matrixWorld.clone();
    const local = pw.clone().invert().multiply(delta).multiply(pw).multiply(userStart);
    h.user.copy(local);
  }

  toggleHidden(id: string) { const s = store.s.hidden; s.has(id) ? s.delete(id) : s.add(id); if (s.has(id) && store.s.selected === id) this.select(null); store.emit('hidden'); }
  toggleGhost(id: string) { const s = store.s.ghost; s.has(id) ? s.delete(id) : s.add(id); store.emit('ghost'); }
  toggleIsolate(id: string | null) {
    store.set('isolated', store.s.isolated || !id ? null : [id, ...registry.neighbors(id, ['fisica', 'forca'])].filter(x => this.idx.get(x)));
  }

  restoreAll() {
    for (const h of this.idx.map.values()) { h.user.identity(); h.benchTarget = null; }
    store.s.hidden.clear(); store.s.ghost.clear(); store.s.removed.clear();
    this.routeGhost.clear();
    this.lessonSolid.clear();
    this.benchSlots = 0;
    store.s.isolated = null;
    store.s.explode = 0;
    store.s.flowPath = [];
    this.related.clear();
    this.setSection(false);
    this.tc.detach();
    store.emit('restore');
  }

  // ---------------------------------------------------------------- modos
  setMode(m: ModeId) {
    const def = MODES.find(x => x.id === m)!;
    store.s.mode = m;
    store.s.hiddenSystems = new Set(def.hide);
    store.s.ghostSystems = new Set(def.ghost);
    store.s.isolated = null;
    store.s.flowPath = [];
    this.routeGhost.clear();
    this.lessonSolid.clear();
    this.related.clear();
    this.procedure = null;
    this.route = null;
    this.cancelCmds();
    const sim = store.s.sim;
    sim.manualCrank = null;
    sim.timeScale = 1;
    if (m === 'motor') { sim.targetRpm = Math.min(sim.targetRpm, 900); }
    if (m === 'transmissao' && (sim.state === 'desligado' || sim.state === 'ignicao')) { this.setVehicleState('lenta'); }
    if (m === 'suspensao' || m === 'freios') { /* mantém estado */ }
    this.setFlows(def.flows ?? []);
    this.e3.view(def.view);
    if (location.hash !== '#' + m) history.replaceState(null, '', '#' + m);
    store.emit('mode');
  }

  setFlows(kinds: string[]) {
    this.activeFlows = new Set(kinds);
    if (flowApi) for (const k of flowApi.kinds) flowApi.set(k, this.activeFlows.has(k));
    store.emit('flows');
  }
  toggleFlow(k: string) { const on = !this.activeFlows.has(k); on ? this.activeFlows.add(k) : this.activeFlows.delete(k); flowApi?.set(k, on); store.emit('flows'); }

  setVehicleState(s: typeof store.s.sim.state) {
    const sim = store.s.sim;
    if (s === 'partida') { sim.clutchPedal = 1; }
    // atalho para estados com motor em funcionamento: considera a partida já dada
    if ((s === 'lenta' || s === 'acelerando' || s === 'movimento') && this.sim.drive.rpm < 400) this.sim.drive.rpm = DRIVE.idleRpm;
    this.sim.drive.stateTime = 0;
    this.sim.drive.stalled = false;
    sim.state = s;
    if (s === 'desligado') { sim.throttle = 0; }
    // arrancada: 1ª marcha, acelerador parcial e embreagem soltada aos poucos (ver tick)
    if (s === 'movimento' && this.sim.drive.speed < 1) {
      if (sim.gear === 'N' || sim.gear === 'R') sim.gear = '1';
      sim.throttle = Math.max(sim.throttle, 0.35);
      sim.brakePedal = 0;
      sim.clutchPedal = 1;
      this.clutchRamp = 1;
    }
    store.emit('sim.state');
  }

  // ---------------------------------------------------------------- corte
  setSection(on: boolean, axis?: 'x' | 'y' | 'z', offset?: number, flip?: boolean) {
    const sec = store.s.section;
    sec.on = on;
    if (axis) sec.axis = axis;
    if (offset !== undefined) sec.offset = offset;
    if (flip !== undefined) sec.flip = flip;
    clipPlanes.length = 0;
    CAP_ON.value = on ? 1 : 0;
    if (on) {
      const n = new THREE.Vector3(sec.axis === 'x' ? 1 : 0, sec.axis === 'y' ? 1 : 0, sec.axis === 'z' ? 1 : 0).multiplyScalar(sec.flip ? 1 : -1);
      const p = new THREE.Plane(n, 0);
      p.constant = sec.flip ? -sec.offset : sec.offset;
      clipPlanes.push(p);
    }
    this.applySectionTarget();
    // auxiliar visual do plano
    const hp = this.e3.sectionHelper;
    hp.visible = on;
    if (on) {
      hp.position.set(0, 0.7, 0);
      hp.rotation.set(0, 0, 0);
      if (sec.axis === 'x') { hp.position.x = sec.offset; hp.rotation.y = Math.PI / 2; hp.scale.set(1.9, 1.6, 1); }
      if (sec.axis === 'y') { hp.position.y = sec.offset; hp.rotation.x = Math.PI / 2; hp.scale.set(4, 1.9, 1); }
      if (sec.axis === 'z') { hp.position.z = sec.offset; hp.scale.set(4, 1.6, 1); }
    }
    store.emit('section');
  }

  applySectionTarget() {
    const sel = store.s.selected;
    const selSys = sel ? registry.get(sel)?.system : undefined;
    for (const h of this.idx.map.values()) {
      const on = this.sectionTarget === 'tudo' || (this.sectionTarget === 'sistema' && h.system === selSys) || (this.sectionTarget === 'peca' && h.id === sel);
      for (const m of h.meshes) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mm of mats) { mm.clippingPlanes = on ? clipPlanes : null; mm.needsUpdate = true; }
      }
    }
  }

  // ---------------------------------------------------------------- oficina
  canRemove(id: string) { return registry.directBlockers(id, store.s.removed); }

  removePart(id: string, cascade = false): boolean {
    const removed = store.s.removed;
    if (removed.has(id)) return true;
    const blockers = registry.directBlockers(id, removed);
    if (blockers.length && !cascade) return false;
    if (cascade) for (const b of registry.blockersOf(id, removed)) this.sendToBench(b);
    this.sendToBench(id);
    store.emit('removed');
    return true;
  }

  private sendToBench(id: string) {
    const h = this.idx.get(id);
    if (!h || store.s.removed.has(id)) return;
    this.root.updateMatrixWorld(true);
    const box = this.idx.worldBox([id]);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    // centro no espaço do pai sem a transformação atual de outer
    const parentInv = h.outer.parent!.matrixWorld.clone().invert();
    const curT = new THREE.Vector3().setFromMatrixPosition(h.outer.matrix);
    h.center = c.clone().applyMatrix4(parentInv).sub(curT);
    const slot = this.benchSlots++;
    const col = slot % 9, row = Math.floor(slot / 9);
    h.benchTarget = new THREE.Vector3(-2.0 + col * 0.5, 0.04 + size.y / 2, 1.55 + row * 0.6);
    store.s.removed.add(id);
  }

  restorePart(id: string) {
    const h = this.idx.get(id);
    if (!h) return;
    // devolve também o que depende desta peça? não: só a peça; avisa se algo montado depende dela
    h.benchTarget = null;
    store.s.removed.delete(id);
    store.emit('removed');
  }

  // ---------------------------------------------------------------- roteiros / procedimentos
  cancelCmds() { this.cmdTimers.forEach(t => clearTimeout(t)); this.cmdTimers = []; this.clutchRamp = 0; }

  runActions(action: string | undefined) {
    if (!action) return;
    this.cancelCmds();
    const parts = action.split(';').map(s => s.trim()).filter(Boolean);
    let delay = 0;
    const seen = new Set<string>();
    for (const p of parts) {
      const [k, v = ''] = p.split(':');
      if (seen.has(k)) delay += 700;
      seen.add(k);
      const run = () => this.runCmd(k, v);
      if (delay === 0) run(); else this.cmdTimers.push(window.setTimeout(run, delay));
    }
  }

  private runCmd(k: string, v: string) {
    const sim = store.s.sim;
    switch (k) {
      case 'ghost': this.routeGhost = new Set(v.split(',')); break;
      case 'hide': store.s.hiddenSystems.add(v as SystemId); break;
      case 'rpm': sim.targetRpm = +v; if (store.s.mode !== 'motor' && sim.state === 'desligado') this.setVehicleState('acelerando'); else if (store.s.mode !== 'motor') sim.state = 'acelerando'; break;
      case 'slow': sim.timeScale = +v; break;
      case 'crank': sim.manualCrank = +v; break;
      case 'free': sim.manualCrank = null; break;
      case 'clutch': sim.clutchPedal = +v; break;
      case 'clutchRamp': sim.clutchPedal = 1; this.clutchRamp = 1; break;
      case 'gear': sim.gear = v as any; break;
      case 'steer': sim.steer = +v; break;
      case 'bump': sim.bump = +v; break;
      case 'state': this.setVehicleState(v as any); break;
      case 'flow': this.activeFlows.add(v); flowApi?.set(v, true); break;
      case 'path': this.torquePath(v); break;
      case 'brakeOn': sim.brakePedal = 0.6; break;
    }
    store.emit('sim.cmd');
  }

  // ---------------------------------------------------------------- laço
  tick(dt: number) {
    const st = store.s;
    if (this.clutchRamp > 0) {
      // solta a embreagem devagar e segura (ou volta um pouco) se a rotação cair perto de apagar
      const rpm = this.sim.drive.rpm;
      const rate = rpm > 1400 ? 0.45 : rpm > 1100 ? 0.12 : -0.25;
      const ts = st.sim.running ? st.sim.timeScale : 0;
      st.sim.clutchPedal = Math.min(1, Math.max(0, st.sim.clutchPedal - dt * ts * rate));
      if (st.sim.clutchPedal <= 0 || (!this.sim.drive.slipping && st.sim.clutchPedal < 0.45)) { st.sim.clutchPedal = 0; this.clutchRamp = 0; }
    }
    this.frame = this.sim.step(st, dt);
    if (this.sim.drive.stalled && st.sim.state !== 'desligado' && !this.stallWarned) { this.stallWarned = true; this.onStall?.(); }
    if (!this.sim.drive.stalled) this.stallWarned = false;
    this.scenery.update(this.frame.dt, this.frame.drive.speed);
    this.audio.update(this.frame);
    for (const m of this.modules) { try { m.update?.(this.frame); } catch (err) { console.error(m.id, err); m.update = undefined; } }
    // explosão: só conjuntos do modo atual, ou tudo
    const def = MODES.find(x => x.id === st.mode)!;
    const scope = this.explodeScope === 'tudo' || !def.explode ? null : new Set<string>(def.explode);
    applyTransforms(this.idx, st.explode, scope ? (h => scope.has(h.system)) : null, dt);
    const ghost = new Set([...st.ghost, ...this.routeGhost]);
    const flow = new Set(st.flowPath);
    applyVisuals(this.idx, {
      selected: st.selected, hover: st.hover, related: this.related, flow,
      hidden: st.hidden, ghost, hiddenSystems: st.hiddenSystems, ghostSystems: st.ghostSystems,
      isolated: st.isolated ? new Set(st.isolated) : null, solid: this.lessonSolid, live: this.live, pulse: performance.now() / 1000,
    });
    if (this.ptrDirty && !this.down) {
      this.ptrDirty = false;
      const h = this.pick();
      if (h !== st.hover) { st.hover = h; this.e3.renderer.domElement.style.cursor = h ? 'pointer' : 'default'; }
    }
    this.e3.update(dt);
    this.e3.render();
    for (const f of this.listeners) f(this.frame);
  }
  stallWarned = false;
  onStall?: () => void;
}

export { gearApi };
