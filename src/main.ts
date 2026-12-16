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
import { mountChrome, syncLayout } from './ui/chrome';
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
  const all = () => { renderModes(app); renderTools(app); renderLeft(app); renderConsole(app); renderSheet(app); syncLayout(); };
  let lastSel: string | null = null;
  store.on((s, key) => {
    switch (key) {
      case 'mode': all(); break;
      case 'selected':
        if (s.selected !== lastSel) { resetSheetTab(); lastSel = s.selected; }
        renderSheet(app); renderTools(app); syncLayout();
        if (s.mode === 'oficina' || s.mode === 'componentes') renderLeft(app);
        break;
      case 'removed': case 'restore':
        renderSheet(app); renderTools(app); syncLayout();
        if (key === 'removed') app.audio.event('peca');
        if (s.mode === 'oficina' || s.mode === 'veiculo') renderLeft(app);
        break;
      case 'related': case 'ghost': case 'hidden': case 'isolated': case 'tool':
        renderTools(app); renderSheet(app); syncLayout(); break;
      case 'section': renderTools(app); break;
      case 'flows': if (s.mode === 'fluidos') renderLeft(app); break;
      case 'sim.state': case 'sim.cmd': renderConsole(app); break;
    }
  });
  app.selectListeners.push(() => { /* a ficha já reage ao evento 'selected' */ });
  app.onStall = () => toast('O motor apagou: a rotação caiu abaixo da lenta com a embreagem acoplada. Pise a embreagem e dê a partida de novo.', 5200);

  mountSearch(app);
  mountDocs();
  mountChrome(app);
  if (/[?&]debug\b/.test(location.search)) document.body.classList.add('dbg');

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
    if ((e.target as HTMLElement).matches?.('input,textarea')) return;
    if (e.key === 'Escape' && store.s.selected) app.select(null);
    if ((e.key === 'f' || e.key === 'F') && store.s.selected) app.frameParts([store.s.selected]);
    if ((e.key === 'h' || e.key === 'H') && store.s.selected) app.toggleHidden(store.s.selected);
    if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); store.s.sim.running = !store.s.sim.running; renderConsole(app); }
  });

  // dirigir pelo teclado: ↑/W acelera, ↓/S freia, ←→/AD esterçam, Shift embreagem, 0–5 e R marchas, E liga/desliga
  const held = { up: false, down: false, left: false, right: false, clutch: false };
  const owned = { thr: false, brk: false, str: false, clu: false };
  const driveOk = () => !['oficina', 'componentes', 'veiculo'].includes(store.s.mode) && !document.querySelector('#docs:not([hidden])');
  const keyMap: Record<string, keyof typeof held> = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', Shift: 'clutch' };
  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).matches?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey || !driveOk()) return;
    const k = keyMap[e.key];
    if (k) {
      if (k !== 'clutch') e.preventDefault();
      held[k] = true;
      if (k === 'up') owned.thr = true; if (k === 'down') owned.brk = true; if (k === 'left' || k === 'right') owned.str = true; if (k === 'clutch') owned.clu = true;
      return;
    }
    const sim = store.s.sim;
    if (e.key === 'e' || e.key === 'E') { app.setVehicleState(sim.state === 'desligado' ? 'partida' : 'desligado'); renderConsole(app); return; }
    const g = e.key === 'r' || e.key === 'R' ? 'R' : e.key === '0' ? 'N' : /^[1-5]$/.test(e.key) ? e.key : null;
    if (g) {
      const d = app.sim.drive;
      if (g !== 'N' && sim.clutchPedal < 0.8 && d.rpm > 200 && g !== sim.gear) toast('Segure Shift (embreagem) antes de engatar a marcha.', 3200);
      else if (g === 'R' && Math.abs(d.speed) > 0.5) toast('Engate a ré só com o carro parado.', 3200);
      else { sim.gear = g as any; renderConsole(app); }
    }
  });
  window.addEventListener('keyup', e => { const k = keyMap[e.key]; if (k) held[k] = false; });
  window.addEventListener('blur', () => { held.up = held.down = held.left = held.right = held.clutch = false; });
  const driveKeys = (dt: number) => {
    const sim = store.s.sim;
    const go = (v: number, to: number, rate: number) => (to > v ? Math.min(to, v + rate * dt) : Math.max(to, v - rate * dt));
    if (owned.thr) { sim.throttle = go(sim.throttle, held.up ? 1 : 0, held.up ? 2.2 : 4); if (!held.up && sim.throttle === 0) owned.thr = false; }
    if (owned.brk) { sim.brakePedal = go(sim.brakePedal, held.down ? 1 : 0, held.down ? 3 : 4); if (!held.down && sim.brakePedal === 0) owned.brk = false; }
    if (owned.str) { const t = (held.right ? 1 : 0) - (held.left ? 1 : 0); sim.steer = go(sim.steer, t, t ? 1.8 : 2.6); if (!t && sim.steer === 0) owned.str = false; }
    if (owned.clu) { sim.clutchPedal = go(sim.clutchPedal, held.clutch ? 1 : 0, held.clutch ? 6 : 1.1); if (!held.clutch && sim.clutchPedal === 0) owned.clu = false; }
  };

  // modo inicial pelo endereço (#motor, #transmissao…)
  app.setMode(modeFromHash() ?? 'veiculo');
  window.addEventListener('hashchange', () => { const m = modeFromHash(); if (m && m !== store.s.mode) app.setMode(m); });

  // ---------------------------------------------------------------- laço
  let insetN = 0;
  const updateInsets = () => {
    const host = $('#view').getBoundingClientRect();
    const vis = (id: string) => { const el = document.getElementById(id); if (!el || el.hidden || !el.offsetParent) return null; const r = el.getBoundingClientRect(); return r.width > 40 ? r : null; };
    const L = vis('left'), R = vis('right'), C = vis('console');
    const w = host.width, k = 0.85;
    app.e3.setInsets(L ? Math.min(w * 0.35, L.right - host.left) * k : 0, R ? Math.min(w * 0.35, host.right - R.left) * k : 0, 50, C ? Math.min(host.height * 0.5, host.bottom - C.top) * k : 0);
  };
  let last = performance.now();
  let first = true;
  const loop = (t: number) => {
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    driveKeys(dt);
    app.tick(dt);
    if (++insetN % 20 === 0) updateInsets();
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
