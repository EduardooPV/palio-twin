/// <reference types="vite/client" />
// Registro dos módulos de sistema, na ordem de montagem. O glob tolera um módulo ausente:
// o aplicativo sobe com o que existir e avisa no console o que faltou.
import type { SystemModule } from './contract';

type Mod = Record<string, unknown>;
const files = import.meta.glob<Mod>(['./body.ts', './engine.ts', './transmission.ts', './chassis.ts', './fluids.ts', './details.ts'], { eager: true });

const ORDER: [string, string][] = [
  ['./body.ts', 'bodyModule'],
  ['./engine.ts', 'engineModule'],
  ['./transmission.ts', 'transmissionModule'],
  ['./chassis.ts', 'chassisModule'],
  ['./fluids.ts', 'fluidsModule'],
  ['./details.ts', 'detailsModule'],
];

export const MODULES: SystemModule[] = [];
export const MISSING: string[] = [];
for (const [f, name] of ORDER) {
  const m = files[f]?.[name] as SystemModule | undefined;
  if (m) MODULES.push(m); else MISSING.push(name);
}
if (MISSING.length) console.warn('módulos ausentes:', MISSING);

type FlowSetter = (k: any, on: boolean) => void;
const fl = (files['./fluids.ts'] ?? {}) as { setFlowVisibility?: FlowSetter; flowKinds?: readonly string[] };
export const flowApi = fl.setFlowVisibility
  ? { set: (k: string, on: boolean) => fl.setFlowVisibility!(k, on), kinds: [...(fl.flowKinds ?? ['arrefecimento', 'lubrificacao', 'combustivel', 'escape', 'eletrica', 'admissao'])] }
  : null;

const tr = (files['./transmission.ts'] ?? {}) as { activeGearParts?: (g: string) => string[] };
export const gearApi = { active: (g: string) => (tr.activeGearParts ? tr.activeGearParts(g) : []) };
