// Painel de contexto (esquerda), barra de ferramentas e console de simulação por modo.
import { registry } from '../core/registry';
import { store, type Gear } from '../core/store';
import type { ModeId, SystemId } from '../core/types';
import { spec } from '../data/spec';
import { PROCEDURES, ROUTES } from '../data/content';
import { VIEWS } from '../render/scene';
import { PHASE_LABEL } from '../sim/engine';
import { speedAt } from '../sim/driveline';
import { DRIVE } from '../sim/model';
import type { SimFrame } from '../systems/contract';
import { App, MODES, SYSTEM_LABEL, gearApi } from '../app';
import { $, esc, ICON, toast } from './dom';
import { chip } from './sheet';

const MODE_VIEWS: Record<ModeId, string[]> = {
  veiculo: ['iso', 'frente', 'traseira', 'esquerda', 'direita', 'superior', 'inferior', 'interior', 'cofre', 'chassi'],
  motor: ['motor', 'cofre', 'frente', 'superior', 'embreagem'],
  transmissao: ['embreagem', 'cambio', 'chassi', 'inferior'],
  suspensao: ['suspensao', 'chassi', 'inferior', 'frente'],
  freios: ['freios', 'chassi', 'inferior'],
  fluidos: ['cofre', 'motor', 'chassi', 'inferior'],
  funcionamento: ['chassi', 'iso', 'motor', 'cambio', 'inferior'],
  oficina: ['cofre', 'iso', 'embreagem', 'cambio', 'freios'],
  componentes: ['iso', 'cofre', 'chassi', 'inferior'],
  aprendizado: ['iso', 'motor', 'embreagem', 'cambio', 'suspensao'],
};

const ALL_SYS = Object.keys(SYSTEM_LABEL) as SystemId[];
const FLOW_LABEL: Record<string, string> = { arrefecimento: 'Arrefecimento', lubrificacao: 'Lubrificação', combustivel: 'Combustível', admissao: 'Ar de admissão', escape: 'Gases de escape', eletrica: 'Energia e sinais' };

let libFilter = '';
let guided = true;

// ------------------------------------------------------------------ modos
export function renderModes(app: App) {
  const nav = $('#modes');
  nav.innerHTML = MODES.map(m => `<button data-m="${m.id}" aria-pressed="${store.s.mode === m.id}">${esc(m.label)}</button>`).join('');
  nav.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => app.setMode(b.dataset.m as ModeId));
  $('#fid').textContent = MODES.find(m => m.id === store.s.mode)!.fidelity;
}

// ------------------------------------------------------------------ ferramentas
export function renderTools(app: App) {
  const t = $('#tools');
  const sel = store.s.selected;
  const b = (a: string, tip: string, on = false, dis = false) => `<button data-t="${a}" data-tip="${esc(tip)}" aria-label="${esc(tip)}" aria-pressed="${on}" ${dis ? 'disabled' : ''}>${ICON[a]}</button>`;
  t.innerHTML = [
    b('select', 'Selecionar', store.s.tool === 'select'), b('move', 'Arrastar peça', store.s.tool === 'move', !sel), b('rotate', 'Rotacionar peça', store.s.tool === 'rotate', !sel),
    '<hr>', b('links', 'Destacar conexões', app.related.size > 0, !sel), b('isolate', 'Isolar', !!store.s.isolated, !sel && !store.s.isolated),
    b('ghost', 'Transparente', !!sel && store.s.ghost.has(sel), !sel), b('hide', 'Ocultar', false, !sel), b('frame', 'Enquadrar seleção', false, !sel),
    '<hr>', b('cut', 'Corte técnico', store.s.section.on), b('restore', 'Restaurar montagem'), b('home', 'Câmera inicial'),
  ].join('');
  t.querySelectorAll<HTMLButtonElement>('button').forEach(x => x.onclick = () => {
    const a = x.dataset.t!;
    const id = store.s.selected;
    if (a === 'select' || a === 'move' || a === 'rotate') app.setTool(a);
    if (a === 'links' && id) { app.related.size ? app.related.clear() : app.showLinks(id); }
    if (a === 'isolate') app.toggleIsolate(id);
    if (a === 'ghost' && id) app.toggleGhost(id);
    if (a === 'hide' && id) app.toggleHidden(id);
    if (a === 'frame' && id) app.frameParts([id]);
    if (a === 'cut') { app.setSection(!store.s.section.on); renderLeft(app); }
    if (a === 'restore') { app.restoreAll(); toast('Montagem original restaurada.'); }
    if (a === 'home') app.view('iso');
    renderTools(app);
  });
}

// ------------------------------------------------------------------ painel esquerdo
export function renderLeft(app: App) {
  const el = $('#left');
  const m = store.s.mode;
  const views = MODE_VIEWS[m].map(v => `<button class="btn" data-v="${v}">${esc(VIEWS[v].label)}</button>`).join('');
  let html = `<h3>Vistas</h3><div class="grid2">${views}</div>`;
  if (m === 'veiculo') html += vehicleBlock();
  if (m === 'motor') html += `<h3>Motor 178A3011 · 1.0 mpi 8V</h3>
    <div class="grid2"><button class="btn" data-q="ghostEngine">Bloco e cabeçote transparentes</button><button class="btn" data-q="isoEngine">Isolar o motor</button></div>
    <p class="note">Diagrama de distribuição (MAN PDF 237): admissão abre 9° antes do PMS e fecha 29,5° após o PMI; escape abre 38,5° antes do PMI e fecha no PMS. Folga a frio 0,30 / 0,40 mm. ${chip('CONFIRMADA')}</p>
    <p class="note">Comprimento de biela e passo entre cilindros não documentados: geometria ${chip('APROXIMADA')}; a curva de posição do pistão usa a biela-manivela exata com esses valores.</p>`;
  if (m === 'transmissao') html += `<h3>Conjunto</h3><div class="grid2"><button class="btn" data-q="ghostCase">Carcaça transparente</button><button class="btn" data-q="isoTrans">Isolar transmissão</button><button class="btn" data-q="pathTorque">Caminho do torque</button><button class="btn" data-q="pathPedal">O que o pedal aciona</button></div>
    <p class="note">Acionamento por cabo e monodisco a seco: ${chip('INFERIDA')} (catálogo de outro mercado). Auto-regulável sem curso morto: ${chip('CONFIRMADA')}.</p>`;
  if (m === 'fluidos') html += `<h3>Circuitos animados</h3><div class="grid2">${Object.keys(FLOW_LABEL).map(k => `<button class="btn" data-flow="${k}" aria-pressed="${app.activeFlows.has(k)}">${esc(FLOW_LABEL[k])}</button>`).join('')}</div>`;
  if (m === 'oficina') html += workshopBlock(app);
  if (m === 'componentes') html += libraryBlock();
  if (m === 'aprendizado') html += routesBlock(app);
  if (m !== 'componentes' && m !== 'aprendizado') html += systemsBlock() + explodeBlock(app) + sectionBlock(app);
  el.innerHTML = html;
  bindLeft(app, el);
}

function vehicleBlock() {
  const bm = store.s.hiddenSystems.has('carroceria') ? 'oculta' : store.s.ghostSystems.has('carroceria') ? 'transparente' : 'solida';
  const removed = store.s.removed.has('carr.capo');
  return `<h3>Carroceria</h3>
  <div class="seg">${(['solida', 'transparente', 'oculta'] as const).map(x => `<button data-body="${x}" aria-pressed="${bm === x}">${{ solida: 'Sólida', transparente: 'Transparente', oculta: 'Oculta' }[x]}</button>`).join('')}</div>
  <div class="grid2" style="margin-top:6px">
    <button class="btn ${removed ? '' : 'pri'}" data-q="hood">${removed ? 'Recolocar capô' : 'Remover capô'}</button>
    <button class="btn" data-q="structure">Modo estrutural</button>
    <button class="btn" data-q="isoEngine">Motor como conjunto</button>
    <button class="btn" data-q="doors">Portas e para-choques</button>
  </div>
  <p class="note">Cotas do MAN (PDF 251): 3735 × 1614 × 1445 mm, entre-eixos 2360 mm, bitolas 1388 / 1378 mm, pneus 155/80 R13. ${chip('CONFIRMADA')} Superfícies da carroceria: ${chip('APROXIMADA')}.</p>`;
}

function systemsBlock() {
  return `<h3>Sistemas</h3>${ALL_SYS.map(s => `<div class="sys"><span>${esc(SYSTEM_LABEL[s])}</span>
    <button data-sys-hide="${s}" aria-pressed="${!store.s.hiddenSystems.has(s)}" title="Visível">${store.s.hiddenSystems.has(s) ? '—' : 'ver'}</button>
    <button data-sys-ghost="${s}" aria-pressed="${store.s.ghostSystems.has(s)}" title="Transparente">vidro</button></div>`).join('')}`;
}

function explodeBlock(app: App) {
  return `<h3>Vista explodida</h3>
  <label class="rng">Separação <output>${Math.round(store.s.explode * 100)}%</output><input type="range" id="explode" min="0" max="1" step="0.01" value="${store.s.explode}"></label>
  <div class="seg"><button data-xs="modo" aria-pressed="${app.explodeScope === 'modo'}">Conjunto do modo</button><button data-xs="tudo" aria-pressed="${app.explodeScope === 'tudo'}">Tudo</button></div>`;
}

function sectionBlock(app: App) {
  const s = store.s.section;
  const rng = s.axis === 'x' ? [-2, 2] : s.axis === 'y' ? [0, 1.5] : [-0.9, 0.9];
  return `<h3>Corte técnico</h3>
  <div class="seg"><button data-sec="on" aria-pressed="${s.on}">${s.on ? 'Ligado' : 'Desligado'}</button>${(['x', 'y', 'z'] as const).map(a => `<button data-ax="${a}" aria-pressed="${s.axis === a}">${{ x: 'Transversal', y: 'Horizontal', z: 'Longitudinal' }[a]}</button>`).join('')}</div>
  <label class="rng">Posição do plano <output>${s.offset.toFixed(2)} m</output><input type="range" id="secoff" min="${rng[0]}" max="${rng[1]}" step="0.005" value="${s.offset}"></label>
  <div class="seg"><button data-st="tudo" aria-pressed="${app.sectionTarget === 'tudo'}">Tudo</button><button data-st="sistema" aria-pressed="${app.sectionTarget === 'sistema'}">Sistema da peça</button><button data-st="peca" aria-pressed="${app.sectionTarget === 'peca'}">Só a peça</button></div>
  <div class="row" style="margin-top:6px"><button class="btn" data-sec="flip">Inverter lado</button></div>
  <p class="note">Faces internas expostas pelo corte aparecem em laranja.</p>`;
}

function workshopBlock(app: App) {
  const removed = [...store.s.removed];
  const pr = app.procedure ? PROCEDURES.find(p => p.id === app.procedure!.id) : null;
  let html = `<h3>Modo</h3><div class="seg"><button data-g="1" aria-pressed="${guided}">Guiada</button><button data-g="0" aria-pressed="${!guided}">Livre</button></div>`;
  if (guided) {
    if (pr && app.procedure) {
      const st = pr.steps[app.procedure.step];
      html += `<h3>${esc(pr.title)} · passo ${app.procedure.step + 1}/${pr.steps.length}</h3>
      <div class="spec"><b>${esc(st.title)}</b> ${chip(st.status)}<p class="p" style="margin:6px 0 0;font-size:13px">${esc(st.text)}</p>${st.src ? `<small>${st.src.map(s => esc(s.doc + ' ' + (s.page ?? ''))).join(' · ')}</small>` : ''}</div>
      <div class="grid2"><button class="btn" data-pr="prev" ${app.procedure.step === 0 ? 'disabled' : ''}>Anterior</button><button class="btn pri" data-pr="next">${app.procedure.step === pr.steps.length - 1 ? 'Concluir' : 'Próximo passo'}</button></div>
      <p class="note">${esc(pr.intro)}</p>`;
    } else {
      html += `<h3>Sequências guiadas</h3><div class="list">${PROCEDURES.map(p => `<button data-proc="${p.id}">${esc(p.title)}<small>${p.steps.length} passos · ${p.steps.some(s => s.status === 'CONFIRMADA') ? 'contém passos do MAN' : 'ordem física inferida'}</small></button>`).join('')}</div>`;
    }
  } else {
    html += `<p class="note">Clique numa peça e use "Remover para a bancada" na ficha. Se outra peça impede a retirada, a ficha mostra quais saem antes.</p>`;
    const sel = store.s.selected;
    if (sel && !store.s.removed.has(sel)) {
      const chain = registry.blockersOf(sel, store.s.removed);
      if (chain.length) html += `<div class="dep">Para retirar <b>${esc(registry.get(sel)?.name ?? sel)}</b>, antes: ${chain.map(c => esc(registry.get(c)?.name ?? c)).join(' → ')}<div class="row" style="margin-top:6px"><button class="btn pri" data-cascade="${esc(sel)}">Remover dependências na ordem</button></div></div>`;
    }
  }
  html += `<h3>Bancada (${removed.length})</h3>${removed.length ? `<div class="list">${removed.map(id => `<button data-back="${esc(id)}">${esc(registry.get(id)?.name ?? id)}<small>clique para devolver à montagem</small></button>`).join('')}</div>` : '<p class="note">Nenhuma peça removida.</p>'}`;
  return html;
}

function libraryBlock() {
  const f = libFilter.toLowerCase();
  const bySys = new Map<string, { id: string; name: string }[]>();
  for (const p of registry.parts.values()) {
    if (f && !(`${p.name} ${p.popular ?? ''} ${p.technical ?? ''} ${(p.tags ?? []).join(' ')}`.toLowerCase().includes(f))) continue;
    const a = bySys.get(p.system) ?? [];
    a.push({ id: p.id, name: p.name });
    bySys.set(p.system, a);
  }
  return `<h3>Biblioteca (${registry.parts.size} peças)</h3>
  <input id="libf" type="search" placeholder="Filtrar" value="${esc(libFilter)}" style="width:100%;height:36px;border-radius:8px;border:1px solid var(--line2);background:#121316;padding:0 10px;font-size:16px">
  ${[...bySys].map(([s, list]) => `<details class="tree" ${f ? 'open' : ''}><summary>${esc(SYSTEM_LABEL[s as SystemId] ?? s)} <small style="color:var(--mut)">${list.length}</small></summary><div class="list">${list.sort((a, b) => a.name.localeCompare(b.name)).map(x => `<button data-sel="${esc(x.id)}" class="${store.s.selected === x.id ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div></details>`).join('')}`;
}

function routesBlock(app: App) {
  const r = app.route ? ROUTES.find(x => x.id === app.route!.id) : null;
  if (r && app.route) {
    const st = r.steps[app.route.step];
    return `<h3>${esc(r.title)} · ${app.route.step + 1}/${r.steps.length}</h3>
    <div class="spec"><b>${esc(st.title)}</b><p class="p" style="margin:6px 0 0;font-size:13.5px">${esc(st.text)}</p></div>
    <div class="grid2"><button class="btn" data-rt="prev" ${app.route.step === 0 ? 'disabled' : ''}>Anterior</button><button class="btn pri" data-rt="next">${app.route.step === r.steps.length - 1 ? 'Concluir' : 'Próximo'}</button></div>
    <div class="row" style="margin-top:6px"><button class="btn" data-rt="exit">Voltar aos roteiros</button></div>`;
  }
  return `<h3>Roteiros de aprendizado</h3><div class="list">${ROUTES.map(x => `<button data-route="${x.id}">${esc(x.title)}<small>${x.steps.length} passos</small></button>`).join('')}</div>
  <p class="note">Cada passo move a câmera, destaca as peças e comanda a simulação. Para estudar uma peça em 7 níveis, selecione-a e abra a aba Aprender da ficha.</p>`;
}

function bindLeft(app: App, el: HTMLElement) {
  const on = (sel: string, fn: (b: HTMLElement) => void) => el.querySelectorAll<HTMLElement>(sel).forEach(b => b.addEventListener('click', () => fn(b)));
  on('[data-v]', b => app.view(b.dataset.v!));
  on('[data-body]', b => {
    const v = b.dataset.body!;
    store.s.hiddenSystems.delete('carroceria'); store.s.ghostSystems.delete('carroceria');
    if (v === 'oculta') store.s.hiddenSystems.add('carroceria');
    if (v === 'transparente') store.s.ghostSystems.add('carroceria');
    renderLeft(app);
  });
  on('[data-q]', b => quick(app, b.dataset.q!));
  on('[data-sys-hide]', b => { const s = b.dataset.sysHide as SystemId; const h = store.s.hiddenSystems; h.has(s) ? h.delete(s) : h.add(s); renderLeft(app); });
  on('[data-sys-ghost]', b => { const s = b.dataset.sysGhost as SystemId; const h = store.s.ghostSystems; h.has(s) ? h.delete(s) : h.add(s); renderLeft(app); });
  on('[data-xs]', b => { app.explodeScope = b.dataset.xs as any; renderLeft(app); });
  on('[data-ax]', b => { app.setSection(true, b.dataset.ax as any, 0); renderLeft(app); });
  on('[data-sec]', b => { if (b.dataset.sec === 'on') app.setSection(!store.s.section.on); else app.setSection(store.s.section.on, undefined, undefined, !store.s.section.flip); renderLeft(app); renderTools(app); });
  on('[data-st]', b => { app.sectionTarget = b.dataset.st as any; app.applySectionTarget(); renderLeft(app); });
  on('[data-flow]', b => { app.toggleFlow(b.dataset.flow!); renderLeft(app); });
  on('[data-g]', b => { guided = b.dataset.g === '1'; app.procedure = null; renderLeft(app); });
  on('[data-proc]', b => { app.restoreAll(); app.procedure = { id: b.dataset.proc!, step: 0 }; applyStep(app); renderLeft(app); });
  on('[data-pr]', b => {
    const pr = PROCEDURES.find(p => p.id === app.procedure!.id)!;
    if (b.dataset.pr === 'next') { if (app.procedure!.step >= pr.steps.length - 1) { app.procedure = null; toast('Sequência concluída. Use "Restaurar montagem" para remontar.'); } else { app.procedure!.step++; applyStep(app); } }
    else { app.procedure!.step = Math.max(0, app.procedure!.step - 1); applyStep(app, true); }
    renderLeft(app);
  });
  on('[data-cascade]', b => { app.removePart(b.dataset.cascade!, true); renderLeft(app); });
  on('[data-back]', b => { app.restorePart(b.dataset.back!); renderLeft(app); });
  on('[data-sel]', b => app.select(b.dataset.sel!, { frame: true }));
  on('[data-route]', b => { app.route = { id: b.dataset.route!, step: 0 }; applyRoute(app); renderLeft(app); });
  on('[data-rt]', b => {
    const r = ROUTES.find(x => x.id === app.route?.id);
    if (!r || !app.route) return;
    if (b.dataset.rt === 'exit') { app.route = null; app.routeGhost.clear(); store.s.flowPath = []; }
    else if (b.dataset.rt === 'next') { if (app.route.step >= r.steps.length - 1) { app.route = null; app.routeGhost.clear(); toast('Roteiro concluído.'); } else { app.route.step++; applyRoute(app); } }
    else { app.route.step--; applyRoute(app); }
    renderLeft(app);
  });
  const ex = el.querySelector<HTMLInputElement>('#explode');
  if (ex) ex.oninput = () => { store.s.explode = +ex.value; ex.previousElementSibling!.textContent = Math.round(+ex.value * 100) + '%'; };
  const so = el.querySelector<HTMLInputElement>('#secoff');
  if (so) so.oninput = () => { app.setSection(true, undefined, +so.value); so.previousElementSibling!.textContent = (+so.value).toFixed(2) + ' m'; };
  const lf = el.querySelector<HTMLInputElement>('#libf');
  if (lf) lf.oninput = () => { libFilter = lf.value; renderLeft(app); const n = $('#libf') as HTMLInputElement; n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
}

const ENGINE_SHELL = ['motor.bloco', 'motor.cabecote', 'motor.tampa_valvulas', 'motor.carter', 'motor.tampa_correia', 'motor.coletor_admissao', 'motor.coletor_escape', 'motor.junta_cabecote', 'motor.filtro_ar', 'motor.duto_ar'];

function quick(app: App, q: string) {
  const s = store.s;
  switch (q) {
    case 'hood': s.removed.has('carr.capo') ? app.restorePart('carr.capo') : app.removePart('carr.capo', true); break;
    case 'structure': s.hiddenSystems = new Set(['carroceria']); s.ghostSystems = new Set(); app.view('chassi'); break;
    case 'doors': for (const id of ['carr.porta_de', 'carr.porta_dd', 'carr.porta_te', 'carr.porta_td', 'carr.parachoque_dianteiro', 'carr.parachoque_traseiro']) s.removed.has(id) ? app.restorePart(id) : app.removePart(id, true); break;
    case 'ghostEngine': for (const id of ENGINE_SHELL) s.ghost.has(id) ? s.ghost.delete(id) : s.ghost.add(id); break;
    case 'isoEngine': {
      const ids = [...registry.parts.values()].filter(p => ['motor', 'distribuicao', 'admissao', 'alimentacao', 'ignicao'].includes(p.system) && p.id.startsWith('motor.')).map(p => p.id);
      s.isolated = s.isolated ? null : ids; if (s.isolated) app.frameParts(ids); break;
    }
    case 'isoTrans': {
      const ids = [...registry.parts.values()].filter(p => ['embreagem', 'cambio', 'diferencial', 'semieixos'].includes(p.system)).map(p => p.id).concat(['motor.volante']);
      s.isolated = s.isolated ? null : ids; if (s.isolated) app.frameParts(ids); break;
    }
    case 'ghostCase': s.ghost.has('cam.carcaca') ? s.ghost.delete('cam.carcaca') : s.ghost.add('cam.carcaca'); break;
    case 'pathTorque': { const p = app.torquePath('motor.pistao_1'); toast(p.nodes.map(n => registry.get(n)?.name ?? n).join(' → '), 6500); break; }
    case 'pathPedal': {
      const p = registry.downstream('emb.pedal', ['funcional', 'forca', 'fisica']);
      store.set('flowPath', p.nodes); toast(p.nodes.map(n => registry.get(n)?.name ?? n).join(' → '), 6500); break;
    }
  }
  renderLeft(app);
}

function applyStep(app: App, back = false) {
  const pr = PROCEDURES.find(p => p.id === app.procedure!.id)!;
  // recompõe o estado removido até o passo atual (permite voltar)
  if (back) { for (const id of [...store.s.removed]) app.restorePart(id); }
  for (let i = 0; i <= app.procedure!.step; i++) for (const id of pr.steps[i].remove ?? []) app.removePart(id, true);
  const st = pr.steps[app.procedure!.step];
  store.set('flowPath', st.focus ?? []);
  if (st.view) app.view(st.view);
  if (st.focus?.length) app.select(st.focus[0]);
}

function applyRoute(app: App) {
  const r = ROUTES.find(x => x.id === app.route!.id)!;
  const st = r.steps[app.route!.step];
  if (app.route!.step === 0 && store.s.mode !== 'aprendizado') { /* mantém */ }
  // o roteiro usa a visibilidade do modo correspondente, mas permanece no painel de aprendizado
  const def = MODES.find(m => m.id === r.mode)!;
  store.s.hiddenSystems = new Set(def.hide);
  store.s.ghostSystems = new Set(def.ghost);
  if (r.mode === 'motor') { store.s.mode = 'aprendizado'; }
  store.set('flowPath', st.focus ?? []);
  app.runActions(st.action);
  if (st.view) app.view(st.view);
  if (st.focus?.length) app.select(st.focus[0]);
}

export function startRoute(app: App, id: string) {
  if (store.s.mode !== 'aprendizado') app.setMode('aprendizado');
  app.route = { id, step: 0 };
  applyRoute(app);
  renderLeft(app);
  renderConsole(app);
}

export function startProcedure(app: App, id: string) {
  if (store.s.mode !== 'oficina') app.setMode('oficina');
  guided = true;
  app.restoreAll();
  app.procedure = { id, step: 0 };
  applyStep(app);
  renderLeft(app);
}

// ------------------------------------------------------------------ console
let conMode = '';
export function renderConsole(app: App) {
  const el = $('#console');
  const m = store.s.mode;
  conMode = m;
  const sim = store.s.sim;
  // padrão da alavanca: MAN PDF 144 (C-6, fig. 2) — 1-3-5 em cima, 2-4-R embaixo
  const gearBtns = () => `<div class="hpat" role="group" aria-label="Seletor de marchas (padrão do MAN PDF 144)">
    ${['1', '3', '5'].map(g => `<button data-gear="${g}" aria-pressed="${sim.gear === g}">${g}</button>`).join('')}
    <div class="n"><button data-gear="N" aria-pressed="${sim.gear === 'N'}">N</button></div>
    ${['2', '4', 'R'].map(g => `<button data-gear="${g}" aria-pressed="${sim.gear === g}">${g}</button>`).join('')}</div>`;
  const rng = (id: string, label: string, min: number, max: number, step: number, v: number, out: string) => `<label class="rng">${label} <output id="${id}-o">${out}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
  const speeds = `<div class="seg">${[[1, '1×'], [0.25, '¼×'], [0.05, '1/20×'], [0, 'Pausa']].map(([v, l]) => `<button data-ts="${v}" aria-pressed="${(v === 0 ? !sim.running : sim.running && sim.timeScale === v)}">${l}</button>`).join('')}</div>`;
  const states = `<div class="states">${[['desligado', 'Desligado'], ['ignicao', 'Ignição'], ['partida', 'Partida'], ['lenta', 'Marcha lenta'], ['acelerando', 'Acelerar'], ['movimento', 'Em movimento']].map(([s, l]) => `<button class="btn" data-state="${s}" aria-pressed="${sim.state === s}">${l}</button>`).join('')}</div>`;
  let html = '';
  if (m === 'veiculo') {
    const ids = ['veic.codigo_carroceria', 'veic.codigo_motor', 'motor.cilindrada', 'motor.potencia', 'motor.torque', 'peso.ordem_marcha', 'desemp.vmax', 'veic.ano'];
    html = `<div class="read">${ids.map(i => { const s = spec(i)!; return `<div><small>${esc(s.label)} ${chip(s.status)}</small><b style="font-size:13.5px;white-space:normal">${esc(s.value)}${s.unit ? ' ' + esc(s.unit) : ''}</b></div>`; }).join('')}</div>`;
  } else if (m === 'motor' || (m === 'aprendizado' && app.route && ROUTES.find(r => r.id === app.route!.id)?.mode === 'motor')) {
    html = `<div class="con"><div class="con-c">
      ${rng('rpm', 'Rotação simulada (bancada)', 0, 6500, 10, sim.targetRpm, sim.targetRpm + ' rpm')}
      ${speeds}
      ${rng('crank', 'Ângulo manual do virabrequim', 0, 720, 1, sim.manualCrank ?? 0, sim.manualCrank === null ? 'livre' : sim.manualCrank + '°')}
      <div class="row"><button class="btn" data-a="free">Liberar ângulo</button><button class="btn" data-a="tdc">PMS cil. 1 (combustão)</button></div>
    </div><div><div class="read" id="r-eng"></div><div id="cyls" style="margin-top:8px"></div></div></div>`;
  } else if (m === 'transmissao' || m === 'funcionamento' || m === 'aprendizado') {
    html = `<div class="con"><div class="con-c">
      ${m !== 'transmissao' ? states : `<div class="states">${[['lenta', 'Motor em lenta'], ['acelerando', 'Acelerar'], ['desligado', 'Desligar']].map(([s, l]) => `<button class="btn" data-state="${s}" aria-pressed="${sim.state === s}">${l}</button>`).join('')}</div>`}
      ${rng('clutch', 'Pedal da embreagem', 0, 1, 0.01, sim.clutchPedal, pedalTxt(sim.clutchPedal))}
      <div class="seg"><button data-cl="0">Solto</button><button data-cl="0.55">Parcial</button><button data-cl="1">No fundo</button></div>
      ${m === 'transmissao' ? rng('rpm', 'Rotação alvo (acelerador automático)', 800, 6000, 10, sim.targetRpm, sim.targetRpm + ' rpm') : rng('thr', 'Acelerador', 0, 1, 0.01, sim.throttle, Math.round(sim.throttle * 100) + '%')}
      <div class="row" style="align-items:flex-start;gap:14px">${gearBtns()}<div style="flex:1;min-width:120px">${rng('brake', 'Freio', 0, 1, 0.01, sim.brakePedal, Math.round(sim.brakePedal * 100) + '%')}${rng('steer', 'Volante', -1, 1, 0.01, sim.steer, Math.round(sim.steer * 100) + '%')}</div></div>
    </div><div><div class="read" id="r-drv"></div><div class="path" id="tpath"></div><div class="note" id="drvnote"></div></div></div>`;
  } else if (m === 'suspensao') {
    html = `<div class="con"><div class="con-c">${rng('bump', 'Curso da suspensão (compressão / extensão)', -1, 1, 0.01, sim.bump, Math.round(sim.bump * 100) + '%')}${rng('steer', 'Esterçamento', -1, 1, 0.01, sim.steer, Math.round(sim.steer * 100) + '%')}<div class="row"><button class="btn" data-a="bumpdemo">Passar numa lombada</button></div></div><div><div class="read" id="r-sus"></div><p class="note">McPherson na frente e eixo de torção atrás (MAN PDF 244) ${chip('CONFIRMADA')}. Rigidez, comprimento das molas e curso real ${chip('DESCONHECIDA')}: o movimento é cinemático e ilustrativo.</p></div></div>`;
  } else if (m === 'freios') {
    html = `<div class="con"><div class="con-c">${rng('brake', 'Pedal do freio', 0, 1, 0.01, sim.brakePedal, Math.round(sim.brakePedal * 100) + '%')}<div class="row"><button class="btn" data-a="roll">Rodar a ~40 km/h</button><button class="btn" data-a="stop">Parar</button></div></div><div><div class="read" id="r-brk"></div><p class="note">Pedal → servofreio a vácuo de 8" → cilindro mestre → dois circuitos em X: dianteira esquerda + traseira direita e dianteira direita + traseira esquerda (MAN PDF 243) ${chip('CONFIRMADA')}. Pressões não documentadas: a intensidade é relativa.</p></div></div>`;
  } else if (m === 'fluidos') {
    html = `<div class="con"><div class="con-c"><div class="states">${[['desligado', 'Desligado'], ['ignicao', 'Ignição'], ['lenta', 'Marcha lenta'], ['acelerando', 'Acelerar']].map(([s, l]) => `<button class="btn" data-state="${s}" aria-pressed="${sim.state === s}">${l}</button>`).join('')}</div>${rng('rpm', 'Rotação alvo', 800, 6000, 10, sim.targetRpm, sim.targetRpm + ' rpm')}${speeds}</div><div><div class="read" id="r-flu"></div><p class="note">Temperatura de abertura do termostato e acionamento da ventoinha não documentados ${chip('DESCONHECIDA')}: a simulação usa ~87 °C e 97/92 °C apenas para ilustrar os estados frio, aquecimento, operação e ventoinha.</p></div></div>`;
  }
  el.innerHTML = html;
  el.hidden = !html;
  bindConsole(app, el);
}

function pedalTxt(v: number) { return v < 0.05 ? 'solto' : v > 0.92 ? 'no fundo' : Math.round(v * 100) + '%'; }

function bindConsole(app: App, el: HTMLElement) {
  const sim = store.s.sim;
  const inp = (id: string, fn: (v: number) => string) => { const i = el.querySelector<HTMLInputElement>('#' + id); if (i) i.oninput = () => { const o = el.querySelector('#' + id + '-o'); const t = fn(+i.value); if (o) o.textContent = t; }; };
  inp('rpm', v => { sim.targetRpm = v; if (store.s.mode !== 'motor' && store.s.mode !== 'aprendizado' && (sim.state === 'lenta' || sim.state === 'movimento')) sim.state = 'acelerando'; return v + ' rpm'; });
  inp('crank', v => { sim.manualCrank = v; return v + '°'; });
  inp('clutch', v => { sim.clutchPedal = v; return pedalTxt(v); });
  inp('thr', v => { sim.throttle = v; return Math.round(v * 100) + '%'; });
  inp('brake', v => { sim.brakePedal = v; return Math.round(v * 100) + '%'; });
  inp('steer', v => { sim.steer = v; return Math.round(v * 100) + '%'; });
  inp('bump', v => { sim.bump = v; return Math.round(v * 100) + '%'; });
  el.querySelectorAll<HTMLButtonElement>('[data-ts]').forEach(b => b.onclick = () => { const v = +b.dataset.ts!; if (v === 0) sim.running = !sim.running; else { sim.running = true; sim.timeScale = v; } renderConsole(app); });
  el.querySelectorAll<HTMLButtonElement>('[data-state]').forEach(b => b.onclick = () => { app.setVehicleState(b.dataset.state as any); renderConsole(app); });
  el.querySelectorAll<HTMLButtonElement>('[data-cl]').forEach(b => b.onclick = () => { sim.clutchPedal = +b.dataset.cl!; renderConsole(app); });
  el.querySelectorAll<HTMLButtonElement>('[data-gear]').forEach(b => b.onclick = () => {
    const g = b.dataset.gear as Gear;
    const d = app.sim.drive;
    if (g !== 'N' && sim.clutchPedal < 0.8 && d.rpm > 200 && g !== sim.gear) toast('Pise a embreagem antes de engatar: com o disco acoplado o sincronizador não consegue igualar as rotações (o câmbio "arranharia").', 4200);
    else if (g === 'R' && Math.abs(d.speed) > 0.5) toast('O manual (PDF 144) manda engatar a ré só com o veículo parado e em ponto morto.', 4200);
    else sim.gear = g;
    renderConsole(app);
  });
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a!;
    if (a === 'free') { sim.manualCrank = null; }
    if (a === 'tdc') { sim.manualCrank = 360; }
    if (a === 'bumpdemo') { let t = 0; const iv = setInterval(() => { t += 0.05; sim.bump = Math.sin(t * 3) * Math.exp(-t * 0.8); if (t > 4) { clearInterval(iv); sim.bump = 0; } }, 30); }
    if (a === 'roll') { sim.gear = '3'; sim.clutchPedal = 0; sim.brakePedal = 0; app.setVehicleState('movimento'); app.sim.drive.speed = 11; app.sim.drive.rpm = (11 / DRIVE.tireRadius) * DRIVE.ratios['3'] * DRIVE.final * 60 / (2 * Math.PI); sim.throttle = 0.25; }
    if (a === 'stop') { sim.throttle = 0; sim.brakePedal = 0.6; }
    renderConsole(app);
  });
}

// atualização em tempo real (≈15 Hz)
const PH_COL: Record<string, string> = { admissao: '#6fc3ff', compressao: '#c9b8ff', expansao: '#ff8a3c', escape: '#b9b2a7' };
let last = 0;
export function updateConsole(app: App, f: SimFrame) {
  const now = performance.now();
  if (now - last < 66) return;
  last = now;
  const m = conMode;
  const d = f.drive;
  const set = (id: string, html: string) => { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const r = (l: string, v: string, hot = false) => `<div><small>${l}</small><b class="${hot ? 'hot' : ''}">${v}</b></div>`;
  if (document.getElementById('r-eng')) {
    const e = f.engine;
    set('r-eng', r('Rotação', Math.round(store.s.mode === 'motor' ? app.sim.bench.rpm : d.rpm) + ' rpm') + r('Virabrequim', e.crankDeg.toFixed(0) + '°') + r('Comando', e.camDeg.toFixed(0) + '°') + r('Em combustão', e.firingCyl ? 'cil. ' + e.firingCyl : '—', !!e.firingCyl));
    set('cyls', e.cyl.map(c => {
      const segs = [['admissao', 0], ['compressao', 180], ['expansao', 360], ['escape', 540]] as const;
      return `<div class="cyl"><span class="mono">Cil. ${c.n}</span><div class="bar">${segs.map(([p, a]) => `<i style="left:${a / 7.2}%;width:25%;background:${PH_COL[p]};opacity:${p === c.phase ? 0.9 : 0.16}"></i>`).join('')}<span class="pin" style="left:${c.cycleDeg / 7.2}%"></span></div><span class="ph ph-${c.phase}">${PHASE_LABEL[c.phase].split(' ')[0]}${c.spark ? ' ⚡' : ''}</span><span class="mono" style="font-size:11px">A ${(c.intakeLift * 1000).toFixed(1)} E ${(c.exhaustLift * 1000).toFixed(1)}</span></div>`;
    }).join('') + `<p class="note">Barras = ciclo de 720° de cada cilindro (admissão, compressão, expansão, escape); cursor = posição atual. A/E = levantamento das válvulas em mm (perfil de came APROXIMADO; fases do MAN PDF 237).</p>`);
  }
  if (document.getElementById('r-drv')) {
    const g = f.inputs.gear;
    const ratio = g === 'N' ? 0 : DRIVE.ratios[g];
    const state = d.clutchCapacity < 0.5 ? 'desacoplada' : d.slipping ? 'patinando' : 'acoplada';
    set('r-drv', r('Motor', Math.round(d.rpm) + ' rpm', true) + r('Primário', Math.round(d.inputRpm) + ' rpm') + r('Secundário', Math.round(Math.abs(d.outputRpm)) + ' rpm') + r('Coroa', Math.round(Math.abs(d.ringRpm)) + ' rpm')
      + r('Marcha', g === 'N' ? 'N' : `${g} · ${ratio.toFixed(3).replace('.', ',')}`) + r('Relação total', ratio ? (ratio * DRIVE.final).toFixed(2).replace('.', ',') : '—')
      + r('Embreagem', state, state !== 'acoplada') + r('Capacidade', Math.round(d.clutchCapacity) + ' N·m') + r('Transmitido', Math.round(d.clutchTransmit) + ' N·m')
      + r('Rolamento', d.bearingTravel.toFixed(1) + ' mm') + r('Velocidade', (d.speed * 3.6).toFixed(0) + ' km/h', true) + r('Torque na roda', Math.round(d.wheelTorque) + ' N·m'));
    const chain = [['motor.virabrequim', 'Motor'], ['motor.volante', 'Volante'], ['emb.disco', 'Embreagem'], ['cam.eixo_primario', 'Câmbio'], ['dif.coroa', 'Diferencial'], ['semi.esquerdo', 'Semieixos'], ['roda.de', 'Rodas']];
    const brokenAt = !d.combustion && d.rpm < 50 ? 0 : d.clutchCapacity < 0.5 ? 2 : g === 'N' ? 3 : 99;
    set('tpath', chain.map(([, l], i) => `<span class="${i < brokenAt ? 'on' : ''}">${l}</span>`).join('<i>→</i>'));
    set('drvnote', d.stalled ? 'O motor apagou: rotação caiu abaixo da lenta com a embreagem acoplada. Pise a embreagem e dê nova partida.' : brokenAt === 2 ? 'Pedal pressionado: o disco está separado do volante; o torque para na embreagem.' : brokenAt === 3 ? 'Ponto morto: o primário gira, mas nenhuma engrenagem está presa ao secundário.' : ratio ? `Velocidade teórica a 6000 rpm nesta marcha: ${speedAt(6000, ratio, DRIVE).toFixed(0)} km/h (calculada, INFERIDA; MAN PDF 249 dá máximas por marcha 36/69/102/134/152).` : '');
    const active = gearApi.active(g);
    if (store.s.mode === 'transmissao' && active.length && store.s.flowPath.join() !== active.join()) store.s.flowPath = active;
  }
  if (document.getElementById('r-sus')) {
    const st = f.inputs.steer * DRIVE.maxSteerDeg;
    set('r-sus', r('Esterçamento roda externa', Math.abs(st).toFixed(1) + '°') + r('Diâmetro de curva', '10,4 m (MAN)') + r('Curso', Math.round(f.inputs.bump * 100) + '%'));
  }
  if (document.getElementById('r-brk')) set('r-brk', r('Pressão relativa', Math.round(f.inputs.brakePedal * 100) + '%', f.inputs.brakePedal > 0.05) + r('Velocidade', (d.speed * 3.6).toFixed(0) + ' km/h') + r('Circuitos', 'em X'));
  if (document.getElementById('r-flu')) {
    const fl = f.fluids;
    const stage = fl.coolantTemp < 60 ? 'motor frio' : fl.thermostatOpen < 0.05 ? 'aquecendo (termostato fechado)' : fl.fanOn ? 'ventoinha ligada' : 'temperatura de operação';
    set('r-flu', r('Líquido', fl.coolantTemp.toFixed(0) + ' °C', true) + r('Estado', stage) + r('Termostato', Math.round(fl.thermostatOpen * 100) + '% aberto') + r('Ventoinha', fl.fanOn ? 'ligada' : 'desligada') + r('Pressão de óleo (rel.)', Math.round(fl.oilPressure * 100) + '%') + r('Bomba de combustível', fl.fuelPumpOn ? 'ligada' : 'desligada'));
  }
}
