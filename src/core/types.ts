// Tipos centrais do gêmeo digital. Nenhuma dependência de renderização aqui.

/** Nível de confiança de cada informação (briefing §1.3). */
export type Status = 'CONFIRMADA' | 'CORROBORADA' | 'INFERIDA' | 'APROXIMADA' | 'DESCONHECIDA';

/** Natureza do que a tela mostra (briefing §15). */
export type Fidelity = 'animacao' | 'cinematica' | 'fisica' | 'documentado';

export type DocId = 'MAN' | 'INJ' | 'CAT' | 'DIS' | 'ENG';

export type SystemId =
  | 'carroceria' | 'estrutura' | 'motor' | 'distribuicao' | 'alimentacao' | 'admissao' | 'escape'
  | 'ignicao' | 'embreagem' | 'cambio' | 'diferencial' | 'semieixos' | 'suspensao' | 'direcao'
  | 'freios' | 'rodas' | 'arrefecimento' | 'lubrificacao' | 'eletrica';

export interface SourceRef {
  doc: DocId;
  /** Página do PDF (arquivo) e/ou impressa, ou linha/tabela do catálogo. */
  page?: string;
  note?: string;
}

export interface Spec {
  id: string;
  system: SystemId | 'veiculo' | 'dimensoes' | 'capacidades' | 'desempenho' | 'manutencao';
  label: string;
  value: string;
  unit?: string;
  /** valor numérico quando a simulação usa o dado */
  num?: number;
  status: Status;
  src: SourceRef[];
  compat?: string;
}

export interface PartCode {
  code: string;
  desc: string;
  status: Status;
  src: SourceRef;
  note?: string;
}

/** Sete níveis de explicação (briefing §19). */
export interface Levels {
  oque?: string;
  paraque?: string;
  como?: string;
  conecta?: string;
  defeito?: string;
  diagnostico?: string;
  manutencao?: string;
}

export interface PartInfo {
  id: string;
  name: string;
  popular?: string;
  technical?: string;
  system: SystemId;
  /** Caminho hierárquico, ex.: ['Veículo','Motor','Conjunto móvel','Virabrequim'] */
  path: string[];
  location?: string;
  /** Fidelidade da geometria 3D desta peça. */
  geometry: Status;
  geometryNote?: string;
  motion?: string;
  receives?: string;
  transmits?: string;
  levels?: Levels;
  symptoms?: string[];
  causes?: string[];
  care?: string[];
  codes?: PartCode[];
  specs?: string[]; // ids de Spec
  refs?: SourceRef[];
  /** Termos extras para a busca. */
  tags?: string[];
  /** Peça pode ser removida na oficina. */
  removable?: boolean;
}

export type RelKind = 'fisica' | 'funcional' | 'forca' | 'fluido' | 'eletrica' | 'montagem';

export interface Relation {
  from: string;
  to: string;
  kind: RelKind;
  label: string;
  status: Status;
}

/** Para remover `to`, `from` precisa estar removido antes. */
export interface Dependency {
  blocker: string;
  blocked: string;
  why: string;
  status: Status;
}

export interface ProcedureStep {
  title: string;
  text: string;
  focus?: string[];        // peças a destacar
  remove?: string[];       // peças retiradas neste passo
  view?: string;           // vista de câmera
  status: Status;
  src?: SourceRef[];
}

export interface Procedure {
  id: string;
  title: string;
  system: SystemId;
  intro: string;
  steps: ProcedureStep[];
}

export interface LearningRoute {
  id: string;
  title: string;
  mode: ModeId;
  steps: { title: string; text: string; focus?: string[]; view?: string; action?: string }[];
}

export type ModeId =
  | 'veiculo' | 'motor' | 'transmissao' | 'suspensao' | 'freios' | 'fluidos'
  | 'funcionamento' | 'oficina' | 'componentes' | 'aprendizado';

export interface DocInfo {
  id: DocId;
  title: string;
  maker: string;
  year: string;
  applies: string;
  pages: string;
  level: number;
  kind: string;
  notes: string;
}
