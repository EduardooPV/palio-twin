// Grafo de componentes: metadados + relações + dependências de montagem.
// Camada pura (sem Three.js). A camada de render mapeia id -> Object3D separadamente.
import type { Dependency, PartInfo, Procedure, Relation, RelKind, LearningRoute } from './types';

export class Registry {
  parts = new Map<string, PartInfo>();
  relations: Relation[] = [];
  deps: Dependency[] = [];
  procedures: Procedure[] = [];
  routes: LearningRoute[] = [];

  addParts(list: PartInfo[]) {
    for (const p of list) {
      if (this.parts.has(p.id)) console.warn('peça duplicada', p.id);
      this.parts.set(p.id, p);
    }
  }
  addRelations(list: Relation[]) { this.relations.push(...list); }
  addDeps(list: Dependency[]) { this.deps.push(...list); }

  get(id: string) { return this.parts.get(id); }

  /** Relações em que a peça participa. */
  links(id: string) {
    return this.relations.filter(r => r.from === id || r.to === id);
  }

  neighbors(id: string, kinds?: RelKind[]) {
    const out = new Set<string>();
    for (const r of this.relations) {
      if (kinds && !kinds.includes(r.kind)) continue;
      if (r.from === id) out.add(r.to);
      if (r.to === id) out.add(r.from);
    }
    return [...out];
  }

  /** Segue relações dirigidas de um tipo a partir de `id` (ex.: caminho da força). */
  downstream(id: string, kinds: RelKind[]) {
    const order: string[] = [id];
    const seen = new Set(order);
    const edges: Relation[] = [];
    for (let i = 0; i < order.length; i++) {
      for (const r of this.relations) {
        if (r.from !== order[i] || !kinds.includes(r.kind)) continue;
        edges.push(r);
        if (!seen.has(r.to)) { seen.add(r.to); order.push(r.to); }
      }
    }
    return { nodes: order, edges };
  }

  /** Peças que precisam sair antes de `id` (recursivo), já ordenadas para remoção. */
  blockersOf(id: string, removed: Set<string>) {
    const out: string[] = [];
    const visit = (x: string, stack: Set<string>) => {
      for (const d of this.deps) {
        if (d.blocked !== x || removed.has(d.blocker) || stack.has(d.blocker)) continue;
        stack.add(d.blocker);
        visit(d.blocker, stack);
        if (!out.includes(d.blocker)) out.push(d.blocker);
      }
    };
    visit(id, new Set([id]));
    return out;
  }

  directBlockers(id: string, removed: Set<string>) {
    return this.deps.filter(d => d.blocked === id && !removed.has(d.blocker));
  }

  bySystem(sys: string) {
    return [...this.parts.values()].filter(p => p.system === sys);
  }
}

export const registry = new Registry();
