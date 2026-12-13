// Contrato entre a camada de cálculo (sim) e os módulos de representação (render).
// Cada módulo de sistema: (1) constrói suas peças sob `root` registrando ids únicos,
// (2) recebe a cada quadro um SimFrame já calculado e só aplica poses/efeitos visuais.
import * as THREE from 'three';
import type { Dependency, PartInfo, Relation, SystemId } from '../core/types';
import type { PartIndex } from '../render/parts';
import { mat, type MatKey } from '../render/materials';
import type { EngineSnapshot } from '../sim/engine';
import type { DrivelineState } from '../sim/driveline';
import type { AppState } from '../core/store';

export interface FluidState {
  coolantTemp: number;       // °C (didático)
  thermostatOpen: number;    // 0..1
  fanOn: boolean;
  pumpRpm: number;
  oilPressure: number;       // 0..1 relativo
  fuelPumpOn: boolean;
  ignitionOn: boolean;
  starterOn: boolean;
  chargeOn: boolean;         // alternador carregando
}

export interface SimFrame {
  t: number;
  dt: number;
  engine: EngineSnapshot;
  drive: DrivelineState;
  fluids: FluidState;
  inputs: AppState['sim'];
  mode: string;
  /** 0 = parado, 1 = tempo real (câmera lenta reduz) */
  timeScale: number;
}

export class BuildCtx {
  constructor(public idx: PartIndex, public system: SystemId) {}

  /** Cria grupo de peça registrado. `explode` = deslocamento (m) na vista explodida. */
  part(id: string, parent: THREE.Object3D, explode?: [number, number, number], group?: string, system?: SystemId) {
    return this.idx.part(id, system ?? this.system, parent, explode ? new THREE.Vector3(...explode) : undefined, group);
  }

  /** Adiciona malha com material PBR próprio. */
  mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, k: MatKey, opts: { cap?: boolean; color?: number; name?: string; pickable?: boolean } = {}) {
    const m = new THREE.Mesh(geo, mat(k, opts));
    if (opts.name) m.name = opts.name;
    if (opts.pickable === false) m.userData.pickable = false;
    parent.add(m);
    return m;
  }
}

export interface SystemModule {
  id: string;
  label: string;
  systems: SystemId[];
  parts: PartInfo[];
  relations: Relation[];
  deps?: Dependency[];
  build(ctx: (s: SystemId) => BuildCtx, root: THREE.Group): void;
  update?(f: SimFrame): void;
}
