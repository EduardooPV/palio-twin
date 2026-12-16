// Busca global: peças, especificações, roteiros e perguntas em linguagem natural.
// As perguntas são reconhecidas por intenção (onde fica, como funciona, o que movimenta…)
// e sempre respondem com algo visível no modelo 3D.
import { registry } from '../core/registry';
import { store } from '../core/store';
import type { PartInfo } from '../core/types';
import { SPECS } from '../data/spec';
import { PROCEDURES, ROUTES } from '../data/content';
import { App, SYSTEM_LABEL } from '../app';
import { $, esc, norm, toast } from './dom';
import { chip } from './sheet';
import { setSheetTab } from './sheet';
import { startProcedure } from './panels';
import { startRoute } from './learn';

type Intent = 'onde' | 'mostrar' | 'como' | 'conexoes' | 'movimenta' | 'move' | 'forca' | 'embreagem' | 'cambio' | 'quatro' | 'remover' | null;

const INTENTS: { re: RegExp; k: Exclude<Intent, null> }[] = [
  { re: /(como (a )?forca (do motor )?chega|caminho da forca|forca (chega )?(as|nas) rodas|torque (ate|nas|as) rodas)/, k: 'forca' },
  { re: /(piso|pisar|pisa|aperto|apertar).*(embreagem)|(embreagem).*(pis|apert)/, k: 'embreagem' },
  { re: /(troca(r)? de marcha|como (o )?cambio|como funciona o cambio|engatar)/, k: 'cambio' },
  { re: /(quatro tempos|4 tempos|ciclo otto|ciclo do motor)/, k: 'quatro' },
  { re: /^(onde (fica|esta|ficam|estao)|localiza(r|cao)|cade)\b/, k: 'onde' },
  { re: /^(mostr(e|ar|a)|ver|exib(a|ir)|destaq(ue|uar))\b/, k: 'mostrar' },
  { re: /^(como funciona|como (o|a)|para que serve|pra que serve|o que e|o que faz|explique|explica)\b/, k: 'como' },
  { re: /(conectad|ligad|conexo|liga(m)? (a|ao|na|no))/, k: 'conexoes' },
  { re: /^(o que (movimenta|aciona|move|gira|faz girar|empurra))\b/, k: 'movimenta' },
  { re: /^(o que (o|a) .* (movimenta|aciona|move|gira))\b/, k: 'move' },
  { re: /^(como (tirar|remover|desmontar|retirar)|remov(er|a)|desmont(ar|e)|tirar)\b/, k: 'remover' },
];

const STOP = new Set('o a os as de do da dos das no na nos nas em um uma e que qual quais como onde fica ficam esta estao para pra serve funciona mostre mostrar mostra ver me ao aos com se ser sao peca pecas conectadas conectada ligadas ligada movimenta aciona move gira faz girar explique explica remover tirar desmontar retirar the cade localizacao localizar exiba exibir destaque destacar'.split(' '));

function partText(p: PartInfo) {
  return norm([p.name, p.popular, p.technical, p.id.replace(/[._]/g, ' '), ...(p.tags ?? []), SYSTEM_LABEL[p.system], ...(p.path ?? [])].filter(Boolean).join(' '));
}
let cache: { p: PartInfo; t: string; n: string }[] | null = null;
function index() {
  if (!cache) cache = [...registry.parts.values()].map(p => ({ p, t: partText(p), n: norm(p.name) }));
  return cache;
}

function scoreParts(q: string) {
  const words = q.split(' ').filter(w => w.length > 1 && !STOP.has(w));
  if (!words.length) return [];
  const out: { p: PartInfo; s: number }[] = [];
  for (const { p, t, n } of index()) {
    let s = 0;
    for (const w of words) {
      const stem = w.length > 4 ? w.slice(0, w.length - 1) : w;
      if (n === w) s += 12;
      if (n.startsWith(w)) s += 6;
      if ((' ' + n + ' ').includes(' ' + w + ' ')) s += 5;
      else if (n.includes(stem)) s += 3;
      if (t.includes(' ' + stem) || t.startsWith(stem)) s += 2;
    }
    const all = words.every(w => t.includes(w.length > 4 ? w.slice(0, w.length - 1) : w));
    if (all) s += 4;
    // preferir peças genéricas a numeradas (pistão 1 x pistão)
    if (/_\d$/.test(p.id) && !/\d/.test(q)) s -= 1;
    if (s > 2) out.push({ p, s });
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 8);
}

function scoreSpecs(q: string) {
  const words = q.split(' ').filter(w => w.length > 2 && !STOP.has(w));
  if (!words.length) return [];
  return SPECS.map(s => {
    const t = norm(`${s.label} ${s.id} ${s.value}`);
    const sc = words.reduce((a, w) => a + (t.includes(w.length > 4 ? w.slice(0, -1) : w) ? 1 : 0), 0);
    return { s, sc };
  }).filter(x => x.sc > 0 && x.sc >= Math.ceil(words.length / 2)).sort((a, b) => b.sc - a.sc).slice(0, 4).map(x => x.s);
}

function detect(q: string): Intent {
  for (const i of INTENTS) if (i.re.test(q)) return i.k;
  return null;
}

interface Hit { html: string; run: () => void }

export function mountSearch(app: App) {
  const input = $<HTMLInputElement>('#q');
  const box = $('#qres');
  let hits: Hit[] = [];
  let cur = 0;

  const close = () => { box.hidden = true; hits = []; };
  const exec = (h: Hit) => { h.run(); close(); input.blur(); };

  const answer = (intent: Intent, p: PartInfo) => {
    const id = p.id;
    // peça interna: deixa a lataria transparente para que o enquadramento mostre a peça
    if (p.system !== 'carroceria' && p.system !== 'estrutura' && !store.s.hiddenSystems.has('carroceria')) store.s.ghostSystems.add('carroceria');
    store.s.hiddenSystems.delete(p.system);
    switch (intent) {
      case 'onde': {
        app.select(id, { frame: true });
        store.s.flowPath = [id];
        toast(`${p.name}: ${p.location ?? 'posição indicada no modelo'}`, 6000);
        break;
      }
      case 'como': app.select(id); setSheetTab('aprender'); store.emit('selected'); app.selectListeners.forEach(f => f()); break;
      case 'conexoes': app.select(id, { frame: true }); app.showLinks(id); toast(`${registry.neighbors(id).length} peças ligadas a ${p.name} destacadas em laranja.`); break;
      case 'movimenta': {
        const src = registry.relations.filter(r => r.to === id && (r.kind === 'forca' || r.kind === 'funcional')).map(r => r.from);
        app.select(id, { frame: true });
        store.set('flowPath', [id, ...src]);
        toast(src.length ? `${p.name} é movimentado(a) por: ${src.map(s => registry.get(s)?.name ?? s).join(', ')}.` : `Nenhuma relação de força registrada chegando a ${p.name}.`, 6500);
        break;
      }
      case 'move': {
        const d = registry.downstream(id, ['forca', 'funcional']);
        app.select(id, { frame: true });
        store.set('flowPath', d.nodes);
        toast(d.nodes.length > 1 ? `${p.name} → ${d.nodes.slice(1).map(s => registry.get(s)?.name ?? s).join(' → ')}` : `${p.name} não aciona outra peça registrada.`, 6500);
        break;
      }
      case 'remover': {
        if (store.s.mode !== 'oficina') app.setMode('oficina');
        app.select(id, { frame: true });
        const chain = registry.blockersOf(id, store.s.removed);
        store.set('flowPath', [...chain, id]);
        toast(chain.length ? `Para retirar ${p.name}: ${chain.map(c => registry.get(c)?.name ?? c).join(' → ')} → ${p.name}. Use "Remover dependências na ordem" no painel.` : `${p.name} sai direto: nenhuma peça montada a bloqueia.`, 7000);
        break;
      }
      default: app.select(id, { frame: true });
    }
  };

  const runRoute = (rid: string) => { if (ROUTES.some(x => x.id === rid)) startRoute(app, rid); };

  const build = () => {
    const raw = input.value.trim();
    const q = norm(raw);
    hits = [];
    if (q.length < 2) { close(); return; }
    const intent = detect(q);
    const parts = scoreParts(q);
    const out: Hit[] = [];

    // perguntas de sistema
    if (intent === 'forca') out.push({ html: `<b>Caminho da força até as rodas</b><small>pistão → biela → virabrequim → volante → embreagem → câmbio → diferencial → semieixos → rodas</small>`, run: () => { app.setMode('funcionamento'); app.setVehicleState('movimento'); store.s.sim.gear = '1'; store.s.sim.clutchPedal = 0; store.s.sim.throttle = 0.35; const p = app.torquePath('motor.pistao_1'); toast(p.nodes.map(n => registry.get(n)?.name ?? n).join(' → '), 8000); } });
    if (intent === 'embreagem') out.push({ html: `<b>O que acontece ao pisar na embreagem</b><small>roteiro guiado: pedal → cabo → garfo → rolamento → diafragma → platô → disco</small>`, run: () => runRoute('embreagem') });
    if (intent === 'cambio') out.push({ html: `<b>Como o câmbio troca de marcha</b><small>roteiro guiado com sincronizadores e relações do MAN</small>`, run: () => runRoute('cambio') });
    if (intent === 'quatro') out.push({ html: `<b>Ciclo de quatro tempos do 178A3011</b><small>roteiro guiado com o diagrama de distribuição do MAN</small>`, run: () => runRoute('quatro-tempos') });

    const verb: Record<string, string> = { onde: 'Onde fica', como: 'Como funciona', conexoes: 'Conexões de', movimenta: 'O que movimenta', move: 'O que é acionado por', remover: 'Como remover', mostrar: 'Mostrar' };
    for (const { p } of parts) {
      const v = intent && verb[intent] ? verb[intent] + ': ' : '';
      out.push({ html: `<b>${esc(v)}${esc(p.name)}</b><small>${esc(SYSTEM_LABEL[p.system])}${p.location ? ' · ' + esc(p.location) : ''}</small>`, run: () => answer(intent, p) });
    }
    if (!intent || intent === 'como' || intent === 'mostrar') {
      for (const s of scoreSpecs(q)) out.push({ html: `<b>${esc(s.label)}: ${esc(s.value)}${s.unit ? ' ' + esc(s.unit) : ''}</b><small>${chip(s.status)} ${s.src.map(x => esc(x.doc + (x.page ? ' ' + x.page : ''))).join(' · ')}</small>`, run: () => { toast(`${s.label}: ${s.value}${s.unit ? ' ' + s.unit : ''} (${s.status})`, 6000); } });
    }
    const words = q.split(' ').filter(w => w.length > 3 && !STOP.has(w));
    if (words.length) {
      for (const r of ROUTES) if (words.some(w => norm(r.title).includes(w))) out.push({ html: `<b>Roteiro: ${esc(r.title)}</b><small>${r.steps.length} passos guiados</small>`, run: () => runRoute(r.id) });
      for (const pr of PROCEDURES) if (words.some(w => norm(pr.title).includes(w))) out.push({ html: `<b>Oficina: ${esc(pr.title)}</b><small>${pr.steps.length} passos com dependências</small>`, run: () => startProcedure(app, pr.id) });
    }
    hits = out.slice(0, 12);
    cur = 0;
    if (!hits.length) {
      box.innerHTML = `<div class="qnone">Nada encontrado para “${esc(raw)}”. Experimente: “onde fica a bobina”, “como funciona o diferencial”, “o que movimenta o comando”, “como a força chega às rodas”.</div>`;
      box.hidden = false;
      return;
    }
    box.innerHTML = hits.map((h, i) => `<button data-i="${i}" class="${i === cur ? 'cur' : ''}">${h.html}</button>`).join('');
    box.hidden = false;
    box.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => exec(hits[+b.dataset.i!]));
  };

  input.addEventListener('input', build);
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2) build(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); input.blur(); return; }
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      box.querySelectorAll('button').forEach((b, i) => b.classList.toggle('cur', i === cur));
    }
    if (e.key === 'Enter') { e.preventDefault(); exec(hits[cur]); }
  });
  document.addEventListener('pointerdown', e => { if (!(e.target as HTMLElement).closest('.search')) close(); });
  // atalho: "/" foca a busca
  window.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== input && !(e.target as HTMLElement).matches('input,textarea')) { e.preventDefault(); input.focus(); } });
}

export function invalidateSearch() { cache = null; }
