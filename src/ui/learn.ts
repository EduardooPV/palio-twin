// Aba Aprendizado: lista de lições por nível, passo a passo com foco no 3D e painel "Em ação agora".
import type { SystemId } from '../core/types';
import { registry } from '../core/registry';
import { store } from '../core/store';
import type { App } from '../app';
import type { SimFrame } from '../systems/contract';
import { ALL_SYSTEMS, LESSONS, LEVELS, SCOPES, lessonById, type Lesson, type Step } from '../data/course';
import { esc, toast } from './dom';
import { renderConsole, renderLeft } from './panels';

// ------------------------------------------------------------------ progresso (localStorage)
const KEY = 'palio.learn.v1';
function loadDone(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')); } catch { return new Set(); } }
const done = loadDone();
function markDone(id: string) { done.add(id); try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* sem armazenamento */ } }

let quizPick: number | null = null;

// ------------------------------------------------------------------ texto
/** **negrito**, parágrafos separados por linha em branco e listas com "- ". */
function fmt(t: string) {
  return t.split('\n\n').map(p => {
    const lines = p.split('\n');
    const inl = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    if (lines.every(l => l.startsWith('- '))) return `<ul>${lines.map(l => `<li>${inl(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inl).join('<br>')}</p>`;
  }).join('');
}

const partName = (id: string) => registry.get(id)?.name ?? id;

// ------------------------------------------------------------------ painel da lição
export function learnPanel(app: App) {
  const L = app.route ? lessonById(app.route.id) : undefined;
  if (L && app.route) return stepView(app, L, app.route.step);
  return lessonList();
}

function lessonList() {
  const next = LESSONS.find(l => !done.has(l.id)) ?? LESSONS[0];
  let h = `<div class="learn-hero"><b>Do zero ao avançado</b><p>Cada passo reorganiza o carro para mostrar só o que importa: esconde a carroceria, destaca as peças e comanda a simulação. Você não precisa saber nada antes.</p>
  <button class="btn pri" data-route="${next.id}">${done.size ? 'Continuar' : 'Começar'}: ${esc(next.title)}</button></div>`;
  for (const lv of [1, 2, 3] as const) {
    const ls = LESSONS.filter(l => l.level === lv);
    h += `<h3 class="lvh">${esc(LEVELS[lv].title)}<small>${esc(LEVELS[lv].sub)}</small></h3><div class="list lessons">${ls.map(l => `<button data-route="${l.id}" class="${done.has(l.id) ? 'done' : ''}"><span class="tick" aria-hidden="true">${done.has(l.id) ? '✓' : ''}</span><span class="lt">${esc(l.title)}<small>${esc(l.blurb)} · ${l.steps.length} passos · ~${l.mins} min</small></span></button>`).join('')}</div>`;
  }
  return h + `<p class="note">Dica: clique em qualquer peça do carro para abrir a ficha completa, com 7 níveis de profundidade.</p>`;
}

function stepView(app: App, L: Lesson, i: number) {
  const st = L.steps[i];
  const last = i === L.steps.length - 1;
  const dots = L.steps.map((s, k) => `<button class="dot ${k === i ? 'on' : k < i ? 'past' : ''}" data-rt-go="${k}" title="${esc(s.title)}" aria-label="Passo ${k + 1}: ${esc(s.title)}"></button>`).join('');
  const chips = st.focus.slice(0, 10).map(id => `<button class="chip-part" data-sel="${esc(id)}">${esc(partName(id))}</button>`).join('');
  const terms = st.terms?.length ? `<details class="terms"><summary>Termos deste passo</summary>${st.terms.map(([a, b]) => `<p><b>${esc(a)}</b>: ${esc(b)}</p>`).join('')}</details>` : '';
  let quiz = '';
  if (st.quiz) {
    const q = st.quiz;
    quiz = `<div class="qz"><b>Teste rápido</b><p>${esc(q.q)}</p>${q.o.map((o, k) => `<button class="btn ${quizPick === null ? '' : k === q.a ? 'right' : k === quizPick ? 'wrong' : ''}" data-quiz="${k}" ${quizPick !== null ? 'disabled' : ''}>${esc(o)}</button>`).join('')}${quizPick !== null ? `<p class="why">${quizPick === q.a ? 'Certo! ' : 'Quase. '}${esc(q.why)}</p>` : ''}</div>`;
  }
  return `<div class="lh"><button class="btn back" data-rt="exit">← Lições</button><span class="lvl">${esc(LEVELS[L.level].title.split(' · ')[0])}</span></div>
  <h3 class="lt2">${esc(L.title)}</h3>
  <div class="dots" role="group" aria-label="Passos da lição">${dots}</div>
  <div class="stepbox"><small class="sn">Passo ${i + 1} de ${L.steps.length}</small><h4>${esc(st.title)}</h4>${fmt(st.text)}
  ${st.look ? `<div class="look"><b>O que olhar</b>${esc(st.look)}</div>` : ''}
  ${st.tryIt ? `<div class="tryit"><b>Experimente</b>${esc(st.tryIt)}</div>` : ''}
  ${chips ? `<div class="chips" aria-label="Peças em foco">${chips}</div>` : ''}${terms}${quiz}</div>
  <div class="grid2"><button class="btn" data-rt="prev" ${i === 0 ? 'disabled' : ''}>← Anterior</button><button class="btn pri" data-rt="next">${last ? 'Concluir lição ✓' : 'Próximo →'}</button></div>`;
}

// ------------------------------------------------------------------ aplicação de um passo
export function applyLessonStep(app: App) {
  const L = lessonById(app.route!.id)!;
  const st: Step = L.steps[app.route!.step];
  const sc = SCOPES[st.scope];
  const hide = new Set<SystemId>(), ghost = new Set<SystemId>();
  for (const s of ALL_SYSTEMS) {
    if (s === 'carroceria') { if (sc.body === 'hidden') hide.add(s); else if (sc.body === 'ghost') ghost.add(s); }
    else if (sc.sys.includes(s)) continue;
    else if (sc.ghost.includes(s)) ghost.add(s);
    else hide.add(s);
  }
  const s = store.s;
  s.hiddenSystems = hide; s.ghostSystems = ghost; s.isolated = null; s.hidden.clear(); s.ghost.clear();
  app.lessonSolid = new Set([...st.focus, ...(st.also ?? [])].filter(id => app.idx.get(id)));
  app.routeGhost.clear();
  app.setFlows([]);
  const sim = s.sim;
  sim.manualCrank = null; sim.timeScale = 1; sim.steer = 0; sim.bump = 0; sim.brakePedal = 0;
  s.flowPath = st.focus.filter(id => app.idx.get(id));
  quizPick = null;
  app.select(null);
  app.runActions(st.action);
  if (st.view) app.view(st.view);
}

export function startRoute(app: App, id: string) {
  if (store.s.mode !== 'aprendizado') app.setMode('aprendizado');
  app.route = { id, step: 0 };
  applyLessonStep(app);
  renderLeft(app);
  renderConsole(app);
}

/** Liga os botões do painel de lições (chamado por bindLeft). */
export function bindLearn(app: App, el: HTMLElement) {
  const on = (sel: string, fn: (b: HTMLElement) => void) => el.querySelectorAll<HTMLElement>(sel).forEach(b => b.addEventListener('click', () => fn(b)));
  on('[data-route]', b => startRoute(app, b.dataset.route!));
  on('[data-rt-go]', b => { app.route!.step = +b.dataset.rtGo!; applyLessonStep(app); renderLeft(app); renderConsole(app); });
  on('[data-quiz]', b => { quizPick = +b.dataset.quiz!; renderLeft(app); });
  on('[data-rt]', b => {
    const L = app.route ? lessonById(app.route.id) : undefined;
    if (!L || !app.route) return;
    const k = b.dataset.rt;
    if (k === 'exit') leave(app);
    else if (k === 'next') {
      if (app.route.step >= L.steps.length - 1) { markDone(L.id); toast(`Lição concluída: ${L.title}`); leave(app); return; }
      app.route.step++; applyLessonStep(app);
    } else app.route.step = Math.max(0, app.route.step - 1), applyLessonStep(app);
    renderLeft(app); renderConsole(app);
    document.getElementById('leftBody')?.scrollTo({ top: 0 });
  });
}

function leave(app: App) {
  app.route = null; app.lessonSolid.clear(); app.routeGhost.clear(); app.live.clear();
  app.setMode('aprendizado');
}

/** A lição atual quer o painel com os 4 cilindros? */
export function lessonWantsEngine(app: App) {
  return !!app.route && ['quatro-tempos', 'distribuicao'].includes(app.route.id);
}

// ------------------------------------------------------------------ "Em ação agora"
interface Act { label: string; ids: string[] }
const RODAS = ['roda.de', 'roda.dd', 'roda.te', 'roda.td'];

export function activeNow(f: SimFrame): Act[] {
  const d = f.drive, i = f.inputs, fl = f.fluids;
  const out: Act[] = [];
  const state = i.state;
  if (state === 'partida') out.push({ label: 'Motor de partida girando o volante', ids: ['ele.bateria', 'ele.cabos_bateria', 'motor.motor_partida', 'motor.volante'] });
  if (fl.fuelPumpOn) out.push({ label: 'Bomba de combustível pressurizando', ids: ['comb.bomba', 'comb.filtro', 'comb.linhas', 'motor.flauta'] });
  if (state !== 'desligado' && d.rpm > 150) out.push({ label: 'Central comandando injeção e faísca', ids: ['ele.ecu', 'ele.rele_duplo'] });
  if (d.combustion) {
    out.push({ label: 'Combustão empurrando os pistões', ids: ['motor.vela_1', 'motor.vela_2', 'motor.vela_3', 'motor.vela_4', 'motor.pistao_1', 'motor.pistao_2', 'motor.pistao_3', 'motor.pistao_4', 'motor.virabrequim'] });
    out.push({ label: 'Distribuição sincronizando as válvulas', ids: ['motor.correia_dentada', 'motor.comando', 'motor.valvulas_admissao', 'motor.valvulas_escape'] });
    if (fl.oilPressure > 0.1) out.push({ label: 'Óleo sendo bombeado', ids: ['motor.bomba_oleo', 'motor.filtro_oleo', 'lub.galerias'] });
    out.push({ label: 'Alternador recarregando a bateria', ids: ['motor.alternador', 'motor.correia_alternador'] });
    out.push({ label: 'Líquido de arrefecimento circulando', ids: ['motor.bomba_agua', 'arr.radiador'] });
  }
  if (fl.fanOn) out.push({ label: 'Eletroventilador ligado', ids: ['arr.ventoinha', 'arr.interruptor_termico'] });
  if (i.throttle > 0.05 && state !== 'desligado') out.push({ label: 'Acelerador abrindo a borboleta', ids: ['motor.pedal_acelerador', 'motor.corpo_borboleta', 'motor.tps'] });
  if (i.clutchPedal > 0.1) out.push({ label: 'Pedal da embreagem acionado', ids: ['emb.pedal', 'emb.cabo', 'emb.garfo', 'emb.rolamento', 'emb.mola_diafragma'] });
  if (d.slipping && d.clutchTransmit > 1) out.push({ label: 'Embreagem patinando', ids: ['emb.disco', 'emb.plato', 'motor.volante'] });
  if (i.gear !== 'N' && (Math.abs(d.speed) > 0.3 || d.wheelTorque > 5)) out.push({ label: `Marcha ${i.gear} levando a força às rodas`, ids: ['cam.eixo_primario', 'cam.eixo_secundario', 'dif.coroa', 'semi.esquerdo', 'semi.direito', ...RODAS] });
  if (i.brakePedal > 0.05) out.push({ label: 'Freio comprimindo pastilhas e sapatas', ids: ['frei.pedal', 'frei.servo', 'frei.cilindro_mestre', 'frei.pinca_e', 'frei.pinca_d', 'frei.disco_e', 'frei.disco_d', 'frei.pastilhas', 'frei.sapatas'] });
  if (Math.abs(i.steer) > 0.05) out.push({ label: 'Direção virando as rodas', ids: ['dir.volante', 'dir.coluna', 'dir.pinhao', 'dir.cremalheira', 'dir.terminal_e', 'dir.terminal_d'] });
  if (Math.abs(i.bump) > 0.05 || Math.abs(d.speed) > 2) out.push({ label: 'Suspensão absorvendo o piso', ids: ['susp.amortecedor_de', 'susp.amortecedor_dd', 'susp.amortecedor_te', 'susp.amortecedor_td', 'susp.mola_de', 'susp.mola_dd', 'susp.mola_te', 'susp.mola_td'] });
  return out;
}

let sig = '';
/** Chamado a ≈15 Hz: atualiza a lista e o destaque verde no 3D. */
export function updateLive(app: App, f: SimFrame) {
  const box = document.getElementById('livebox');
  if (!box) { if (app.live.size) app.live.clear(); sig = ''; return; }
  const acts = activeNow(f).map(a => ({ label: a.label, ids: a.ids.filter(id => app.idx.get(id)) })).filter(a => a.ids.length);
  app.live = new Set(acts.flatMap(a => a.ids));
  const s = acts.map(a => a.label).join('|');
  if (s === sig) return;
  sig = s;
  box.innerHTML = `<b>Em ação agora</b>` + (acts.length
    ? acts.map(a => `<div class="act"><span>${esc(a.label)}</span><div class="chips">${a.ids.slice(0, 4).map(id => `<button class="chip-part live" data-live="${esc(id)}">${esc(partName(id))}</button>`).join('')}</div></div>`).join('')
    : '<p class="note">Tudo parado. Aperte <kbd>E</kbd> para ligar o motor.</p>');
  box.querySelectorAll<HTMLElement>('[data-live]').forEach(b => b.onclick = () => app.select(b.dataset.live!, { frame: true }));
}
