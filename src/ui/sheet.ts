// Ficha técnica contextual da peça selecionada (painel direito).
import { registry } from '../core/registry';
import { store } from '../core/store';
import type { PartInfo, RelKind, SourceRef } from '../core/types';
import { spec, DOCS } from '../data/spec';
import type { App } from '../app';
import { SYSTEM_LABEL } from '../app';
import { $, esc, toast } from './dom';

const LEVELS: [keyof NonNullable<PartInfo['levels']>, string][] = [
  ['oque', 'O que é?'], ['paraque', 'Para que serve?'], ['como', 'Como funciona?'], ['conecta', 'Como se conecta?'],
  ['defeito', 'O que acontece quando apresenta defeito?'], ['diagnostico', 'Como diagnosticar?'], ['manutencao', 'Como realizar manutenção?'],
];
const KIND_LABEL: Record<RelKind, string> = { fisica: 'Conexão física', funcional: 'Função', forca: 'Força / torque', fluido: 'Fluido', eletrica: 'Elétrica', montagem: 'Montagem' };

export const chip = (s: string) => `<i class="st st-${esc(s)}">${esc(s.toLowerCase())}</i>`;
export const src = (r: SourceRef[]) => r.length ? r.map(x => `${esc(x.doc)}${x.page ? ' ' + esc(x.page) : ''}${x.note ? ' — ' + esc(x.note) : ''}`).join(' · ') : 'sem documento';

let tab: 'ficha' | 'aprender' | 'conexoes' | 'fontes' = 'ficha';
let level = 0;

export function renderSheet(app: App) {
  const el = $('#right');
  const id = store.s.selected;
  const p = id ? registry.get(id) : undefined;
  if (!id || !p) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const removed = store.s.removed.has(id);
  const blockers = registry.directBlockers(id, store.s.removed);
  el.innerHTML = `
  <div class="sheet-head">
    <div class="crumb">${p.path.map(esc).join(' › ')}</div>
    <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap">
      <h2>${esc(p.name)}</h2><div class="row" style="flex-wrap:nowrap;gap:4px"><button class="pbtn" data-col="right" aria-label="Recolher ficha" title="Recolher">–</button><button class="x" data-a="close" aria-label="Fechar ficha">×</button></div>
    </div>
    <div class="sub">${[p.technical, p.popular && p.popular !== p.name ? 'popular: ' + p.popular : ''].filter(Boolean).map(esc).join(' · ')}</div>
    <div class="tabs" role="tablist">${(['ficha', 'aprender', 'conexoes', 'fontes'] as const).map(t => `<button data-tab="${t}" aria-pressed="${tab === t}">${{ ficha: 'Ficha', aprender: 'Aprender', conexoes: 'Conexões', fontes: 'Fontes' }[t]}</button>`).join('')}</div>
  </div>
  <div class="sheet-body">
    <div class="sheet-actions">
      <button class="btn" data-a="frame">Enquadrar</button>
      <button class="btn" data-a="links">Conexões</button>
      <button class="btn" data-a="path">Caminho da força</button>
      <button class="btn" data-a="iso">Isolar</button>
      <button class="btn" data-a="ghost">Transparente</button>
      <button class="btn" data-a="hide">Ocultar</button>
      ${p.removable !== false ? `<button class="btn ${removed ? '' : 'pri'}" data-a="${removed ? 'restore' : 'remove'}">${removed ? 'Devolver à montagem' : 'Remover para a bancada'}</button>` : ''}
    </div>
    ${!removed && blockers.length && p.removable !== false ? `<div class="dep">Para remover, antes retire: ${blockers.map(b => `<button class="link" data-sel="${esc(b.blocker)}">${esc(registry.get(b.blocker)?.name ?? b.blocker)}</button>`).join(', ')}<br><small>${esc(blockers[0].why)} · ${chip(blockers[0].status)}</small></div>` : ''}
    ${body(p)}
  </div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab as any; renderSheet(app); });
  el.querySelectorAll<HTMLButtonElement>('[data-lvl]').forEach(b => b.onclick = () => { level = +b.dataset.lvl!; renderSheet(app); });
  el.querySelectorAll<HTMLButtonElement>('[data-sel]').forEach(b => b.onclick = () => app.select(b.dataset.sel!, { frame: true }));
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b => b.onclick = () => act(app, id, b.dataset.a!));
}

function act(app: App, id: string, a: string) {
  switch (a) {
    case 'close': app.select(null); break;
    case 'frame': app.frameParts([id]); break;
    case 'links': app.showLinks(id); tab = 'conexoes'; renderSheet(app); break;
    case 'path': {
      const p = app.torquePath(id);
      if (p.nodes.length < 2) toast('Esta peça não entrega torque a outras (sem relações de força a jusante).');
      else toast('Caminho da força: ' + p.nodes.map(n => registry.get(n)?.name ?? n).join(' → '), 6000);
      break;
    }
    case 'iso': app.toggleIsolate(id); break;
    case 'ghost': app.toggleGhost(id); break;
    case 'hide': app.toggleHidden(id); break;
    case 'remove': {
      if (!app.removePart(id)) {
        const list = registry.blockersOf(id, store.s.removed).map(b => registry.get(b)?.name ?? b);
        toast(`Remoção impossível agora: antes saem ${list.join(', ')}. Use "remover dependências" na Oficina.`, 5200);
      }
      renderSheet(app);
      break;
    }
    case 'restore': app.restorePart(id); renderSheet(app); break;
  }
}

function body(p: PartInfo) {
  if (tab === 'aprender') {
    const lv = p.levels ?? {};
    const [k, t] = LEVELS[level];
    return `<div class="lvl" role="tablist">${LEVELS.map((_, i) => `<button data-lvl="${i}" aria-pressed="${i === level}" title="${esc(LEVELS[i][1])}">${i + 1}</button>`).join('')}</div>
    <div class="lvl-t">Nível ${level + 1} — ${esc(t)}</div>
    <p class="p">${esc(lv[k] ?? 'Conteúdo ainda não escrito para este nível.')}</p>
    ${level === 4 && p.symptoms?.length ? `<h3>Sintomas</h3><ul class="b">${p.symptoms.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${level === 4 && p.causes?.length ? `<h3>Possíveis causas</h3><ul class="b">${p.causes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${level === 6 && p.care?.length ? `<h3>Cuidados</h3><ul class="b">${p.care.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    <p class="note">Textos didáticos de mecânica geral; números citados vêm das especificações da aba Ficha.</p>`;
  }
  if (tab === 'conexoes') {
    const links = registry.links(p.id);
    const deps = registry.deps.filter(d => d.blocked === p.id || d.blocker === p.id);
    const groups = new Map<RelKind, string[]>();
    for (const r of links) {
      const other = r.from === p.id ? r.to : r.from;
      const dir = r.from === p.id ? '→' : '←';
      const name = registry.get(other)?.name ?? other;
      const arr = groups.get(r.kind) ?? [];
      arr.push(`<button data-sel="${esc(other)}"><em>${dir} ${esc(KIND_LABEL[r.kind])} · ${esc(r.status.toLowerCase())}</em>${esc(name)} — ${esc(r.label)}</button>`);
      groups.set(r.kind, arr);
    }
    return (links.length ? [...groups].map(([k, a]) => `<h3>${esc(KIND_LABEL[k])}</h3><div class="rel">${a.join('')}</div>`).join('') : '<p class="note">Sem relações registradas.</p>')
      + (deps.length ? `<h3>Dependências de montagem</h3><div class="rel">${deps.map(d => d.blocked === p.id
        ? `<button data-sel="${esc(d.blocker)}"><em>precisa sair antes · ${esc(d.status.toLowerCase())}</em>${esc(registry.get(d.blocker)?.name ?? d.blocker)} — ${esc(d.why)}</button>`
        : `<button data-sel="${esc(d.blocked)}"><em>impede a remoção de · ${esc(d.status.toLowerCase())}</em>${esc(registry.get(d.blocked)?.name ?? d.blocked)}</button>`).join('')}</div>` : '');
  }
  if (tab === 'fontes') {
    const refs = [...(p.refs ?? [])];
    for (const sid of p.specs ?? []) { const s = spec(sid); if (s) refs.push(...s.src); }
    const docs = [...new Set(refs.map(r => r.doc))];
    return `<h3>Referências desta peça</h3>${refs.length ? `<ul class="b">${refs.map(r => `<li>${src([r])}</li>`).join('')}</ul>` : '<p class="note">Nenhum documento específico — informação didática geral.</p>'}
    <h3>Documentos</h3>${docs.map(d => { const di = DOCS.find(x => x.id === d); return di ? `<div class="spec"><b>${esc(di.id)} — ${esc(di.title)}</b><small>${esc(di.maker)} · nível ${di.level} · ${esc(di.notes)}</small></div>` : ''; }).join('')}
    <h3>Geometria 3D</h3><div class="spec">${chip(p.geometry)}<small>${esc(p.geometryNote ?? 'Reconstrução paramétrica sem CAD original.')}</small></div>`;
  }
  const specs = (p.specs ?? []).map(id => spec(id)).filter(Boolean);
  return `<dl class="kv">
    <dt>Sistema</dt><dd>${esc(SYSTEM_LABEL[p.system] ?? p.system)}</dd>
    <dt>Conjunto</dt><dd>${esc(p.path.slice(1, -1).join(' › ') || '—')}</dd>
    ${p.location ? `<dt>Localização</dt><dd>${esc(p.location)}</dd>` : ''}
    ${p.motion ? `<dt>Movimento</dt><dd>${esc(p.motion)}</dd>` : ''}
    ${p.receives ? `<dt>Recebe</dt><dd>${esc(p.receives)}</dd>` : ''}
    ${p.transmits ? `<dt>Transmite</dt><dd>${esc(p.transmits)}</dd>` : ''}
    <dt>Geometria</dt><dd>${chip(p.geometry)}</dd>
  </dl>
  ${p.levels?.paraque ? `<p class="p">${esc(p.levels.paraque)}</p>` : ''}
  ${specs.length ? `<h3>Especificações</h3>${specs.map(s => `<div class="spec"><b>${esc(s!.label)}</b> ${chip(s!.status)}<span class="v">${esc(s!.value)}${s!.unit ? ' ' + esc(s!.unit) : ''}</span><small>${src(s!.src)}${s!.compat ? ' · ' + esc(s!.compat) : ''}</small></div>`).join('')}` : ''}
  ${p.codes?.length ? `<h3>Códigos de peça</h3>${p.codes.map(c => `<div class="spec"><span class="v">${esc(c.code)}</span> ${chip(c.status)}<small>${esc(c.desc)} · ${src([c.src])}${c.note ? ' · ' + esc(c.note) : ''}</small></div>`).join('')}` : '<p class="note">Código de peça: não disponível nos documentos para o EDX brasileiro (o catálogo fornecido é de outro mercado).</p>'}
  ${p.symptoms?.length ? `<h3>Sintomas de defeito</h3><ul class="b">${p.symptoms.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
  ${p.causes?.length ? `<h3>Possíveis causas</h3><ul class="b">${p.causes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
  ${p.care?.length ? `<h3>Cuidados</h3><ul class="b">${p.care.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}`;
}

export function resetSheetTab() { tab = 'ficha'; level = 0; }
export function setSheetTab(t: typeof tab) { tab = t; level = 0; }
