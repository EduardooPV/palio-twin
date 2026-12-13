// Ponto de entrada: monta a cena, registra os módulos de sistema e liga a interface.
import './styles.css';
import { App, MODES } from './app';
import { store } from './core/store';
import type { ModeId } from './core/types';
import { $, toast } from './ui/dom';
import { renderConsole, renderLeft, renderModes, renderTools, updateConsole } from './ui/panels';
import { renderSheet, resetSheetTab } from './ui/sheet';
import { mountSearch } from './ui/search';
import { mountDocs } from './ui/docs';
import { registry } from './core/registry';
import { SPECS } from './data/spec';

const bootMsg = $('#boot-msg');

function modeFromHash(): ModeId | null {
  const h = location.hash.replace('#', '');
  return MODES.some(m => m.id === h) ? (h as ModeId) : null;
}

function start() {
  let app: App;
  try {
    app = new App($('#view'));
  } catch (err) {
    bootMsg.textContent = 'Este navegador não conseguiu iniciar o WebGL, necessário para o modelo 3D.';
    console.error(err);
    return;
  }
  app.build(msg => (bootMsg.textContent = msg));

  // ---------------------------------------------------------------- interface
  const all = () => { renderModes(app); renderTools(app); renderLeft(app); renderConsole(app); renderSheet(app); };
  let lastSel: string | null = null;
  store.on((s, key) => {
    switch (key) {
      case 'mode': all(); break;
      case 'selected':
        if (s.selected !== lastSel) { resetSheetTab(); lastSel = s.selected; }
        renderSheet(app); renderTools(app);
        if (s.mode === 'oficina' || s.mode === 'componentes') renderLeft(app);
        break;
      case 'removed': case 'restore':
        renderSheet(app); renderTools(app);
        if (s.mode === 'oficina' || s.mode === 'veiculo') renderLeft(app);
        break;
      case 'related': case 'ghost': case 'hidden': case 'isolated': case 'tool':
        renderTools(app); renderSheet(app); break;
      case 'section': renderTools(app); break;
      case 'flows': if (s.mode === 'fluidos') renderLeft(app); break;
      case 'sim.state': case 'sim.cmd': renderConsole(app); break;
    }
  });
  app.selectListeners.push(() => { /* a ficha já reage ao evento 'selected' */ });
  app.onStall = () => toast('O motor apagou: a rotação caiu abaixo da lenta com a embreagem acoplada. Pise a embreagem e dê a partida de novo.', 5200);

  mountSearch(app);
  mountDocs();

  // telas estreitas: alterna entre painel de controles, console e 3D livre
  document.body.dataset.mp = 'left';
  const mt = $('#mtabs');
  mt.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => {
    document.body.dataset.mp = b.dataset.p!;
    mt.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });

  // fps e console em tempo real
  const fpsEl = $('#fps');
  let frames = 0, acc = 0;
  app.listeners.push(f => {
    updateConsole(app, f);
    frames++; acc += f.dt / Math.max(f.timeScale || 1, 1e-6);
  });
  setInterval(() => { fpsEl.textContent = frames + ' fps'; frames = 0; acc = 0; }, 1000);

  // atalhos de teclado
  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).matches('input,textarea')) return;
    if (e.key === 'Escape' && store.s.selected) app.select(null);
    if ((e.key === 'f' || e.key === 'F') && store.s.selected) app.frameParts([store.s.selected]);
    if ((e.key === 'h' || e.key === 'H') && store.s.selected) app.toggleHidden(store.s.selected);
    if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); store.s.sim.running = !store.s.sim.running; renderConsole(app); }
  });

  // modo inicial pelo endereço (#motor, #transmissao…)
  app.setMode(modeFromHash() ?? 'veiculo');
  window.addEventListener('hashchange', () => { const m = modeFromHash(); if (m && m !== store.s.mode) app.setMode(m); });

  // ---------------------------------------------------------------- laço
  let last = performance.now();
  let first = true;
  const loop = (t: number) => {
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    app.tick(dt);
    if (first) {
      first = false;
      const boot = $('#boot');
      boot.classList.add('done');
      setTimeout(() => boot.remove(), 700);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // depuração no console do navegador
  (window as any).palio = { app, store, registry, specIds: SPECS.map(s => s.id) };
}

// deixa o texto de abertura aparecer antes do trabalho pesado de montagem
requestAnimationFrame(() => setTimeout(start, 30));
