// Estado da aplicação (UI + montagem + entradas da simulação). Sem Three.js.
import type { ModeId } from './types';

export type VehicleState = 'desligado' | 'ignicao' | 'partida' | 'lenta' | 'acelerando' | 'movimento';
export type Gear = 'N' | 'R' | '1' | '2' | '3' | '4' | '5';
export type ToolId = 'select' | 'move' | 'rotate';

export interface AppState {
  mode: ModeId;
  selected: string | null;
  hover: string | null;
  hidden: Set<string>;        // peças ocultas
  ghost: Set<string>;         // peças transparentes
  removed: Set<string>;       // peças retiradas na oficina
  isolated: string[] | null;  // ids isolados
  hiddenSystems: Set<string>;
  ghostSystems: Set<string>;
  bodyMode: 'solida' | 'transparente' | 'oculta';
  explode: number;            // 0..1
  section: { on: boolean; axis: 'x' | 'y' | 'z'; offset: number; flip: boolean };
  tool: ToolId;
  flowPath: string[];         // ids destacados como caminho de força/fluido
  // entradas da simulação
  sim: {
    running: boolean;
    state: VehicleState;
    targetRpm: number;
    throttle: number;         // 0..1
    clutchPedal: number;      // 0 solto .. 1 no fundo
    brakePedal: number;       // 0..1
    gear: Gear;
    steer: number;            // -1..1
    timeScale: number;        // câmera lenta
    manualCrank: number | null; // grau do virabrequim fixado manualmente (null = livre)
    coolantTemp: number;      // °C, didático
    bump: number;             // -1..1 curso da suspensão (didático)
  };
}

type Listener = (s: AppState, key: string) => void;

class Store {
  s: AppState = {
    mode: 'veiculo',
    selected: null,
    hover: null,
    hidden: new Set(),
    ghost: new Set(),
    removed: new Set(),
    isolated: null,
    hiddenSystems: new Set(),
    ghostSystems: new Set(),
    bodyMode: 'solida',
    explode: 0,
    section: { on: false, axis: 'z', offset: 0, flip: false },
    tool: 'select',
    flowPath: [],
    sim: {
      running: true,
      state: 'desligado',
      targetRpm: 850,
      throttle: 0,
      clutchPedal: 0,
      brakePedal: 0,
      gear: 'N',
      steer: 0,
      timeScale: 1,
      manualCrank: null,
      coolantTemp: 25,
      bump: 0,
    },
  };
  private ls: Listener[] = [];
  on(fn: Listener) { this.ls.push(fn); return () => { this.ls = this.ls.filter(f => f !== fn); }; }
  emit(key: string) { for (const f of this.ls) f(this.s, key); }
  set<K extends keyof AppState>(k: K, v: AppState[K]) { this.s[k] = v; this.emit(k as string); }
  sim<K extends keyof AppState['sim']>(k: K, v: AppState['sim'][K]) { this.s.sim[k] = v; this.emit('sim.' + (k as string)); }
}

export const store = new Store();
