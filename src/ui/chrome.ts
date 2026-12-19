// Moldura da interface: painéis recolhíveis, modo "só o 3D", menus de cenário, som e painéis.
// As preferências ficam no navegador (localStorage) e a tela nunca perde acesso aos controles.
import { store } from '../core/store';
import type { App } from '../app';
import { SCENES, type SceneId } from '../render/scenery';
import { LAYERS, type Layer } from '../audio/audio';
import { $, esc, toast } from './dom';

const KEY = 'palio.prefs.v1';

interface Prefs {
  leftCollapsed: boolean;
  consoleCollapsed: boolean;
  rightCollapsed: boolean;
  focus: boolean;
  scene: SceneId;
  follow: boolean;
  sound: boolean;
  vol: number;
  layers: Record<Layer, boolean>;
}

const DEFAULTS: Prefs = {
  leftCollapsed: false, consoleCollapsed: false, rightCollapsed: false, focus: false,
  scene: 'rua', follow: true, sound: false, vol: 0.6,
  layers: { motor: true, valvulas: true, partida: true, freio: true, suspensao: true, cambio: true },
};

function load(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...raw, layers: { ...DEFAULTS.layers, ...(raw.layers ?? {}) }, focus: false, sound: false };
  } catch { return { ...DEFAULTS, layers: { ...DEFAULTS.layers } }; }
}

export const prefs: Prefs = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* modo privado */ } };

let openKind: 'scene' | 'sound' | 'panels' | null = null;

/** Aplica o estado dos painéis às classes do DOM. Chamar após qualquer re-render do painel direito. */
export function syncLayout() {
  const left = $('#left'), cons = $('#console'), right = $('#right');
  left.classList.toggle('collapsed', prefs.leftCollapsed);
  cons.classList.toggle('collapsed', prefs.consoleCollapsed);
  right.classList.toggle('collapsed', prefs.rightCollapsed);
  document.body.classList.toggle('lc', prefs.leftCollapsed);
  document.body.classList.toggle('ro', !right.hidden && !prefs.rightCollapsed);
  document.body.classList.toggle('focus', prefs.focus);
  $('#uiShow').hidden = !prefs.focus;
  const set = (sel: string, txt: string, label: string) => { const b = document.querySelector<HTMLButtonElement>(sel); if (b) { b.textContent = txt; b.title = label; b.setAttribute('aria-label', label); } };
  set('[data-col=left]', prefs.leftCollapsed ? '›' : '‹', prefs.leftCollapsed ? 'Expandir controles' : 'Recolher controles');
  set('[data-col=console]', prefs.consoleCollapsed ? '⌃' : '⌄', prefs.consoleCollapsed ? 'Expandir simulação' : 'Recolher simulação');
  set('[data-col=right]', prefs.rightCollapsed ? '+' : '–', prefs.rightCollapsed ? 'Expandir ficha' : 'Recolher ficha');
}

export function toggleCollapse(which: 'left' | 'console' | 'right') {
  if (which === 'left') prefs.leftCollapsed = !prefs.leftCollapsed;
  if (which === 'console') prefs.consoleCollapsed = !prefs.consoleCollapsed;
  if (which === 'right') prefs.rightCollapsed = !prefs.rightCollapsed;
  save(); syncLayout();
}

export function setFocus(on: boolean) { prefs.focus = on; closePop(); syncLayout(); }

function closePop() {
  openKind = null;
  $('#pop').hidden = true;
  document.querySelectorAll('#tb button').forEach(b => b.classList.remove('on'));
}

export function mountChrome(app: App) {
  const pop = $('#pop');
  const audio = app.audio;
  audio.layers = { ...prefs.layers };
  audio.volume = prefs.vol;
  app.scenery.follow = prefs.follow;
  app.scenery.set(prefs.scene);
  syncLayout();

  const soundBtn = document.querySelector<HTMLButtonElement>('[data-tb=sound]')!;
  const refreshSound = () => { soundBtn.setAttribute('aria-pressed', String(audio.enabled)); soundBtn.dataset.tip = audio.enabled ? 'Som ligado' : 'Som desligado'; };
  refreshSound();

  const render = () => {
    if (!openKind) return;
    if (openKind === 'scene') {
      pop.innerHTML = `<h3>Cenário</h3>
      <div class="scn">${SCENES.map(s => `<button class="btn" data-scene="${s.id}" aria-pressed="${prefs.scene === s.id}"><b>${esc(s.label)}</b><small>${esc(s.hint)}</small></button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="follow" ${prefs.follow ? 'checked' : ''}> A rua se move com a velocidade</label>`;
      pop.querySelectorAll<HTMLButtonElement>('[data-scene]').forEach(b => b.onclick = () => { prefs.scene = b.dataset.scene as SceneId; app.scenery.set(prefs.scene); save(); render(); });
      const f = pop.querySelector<HTMLInputElement>('#follow')!;
      f.onchange = () => { prefs.follow = f.checked; app.scenery.follow = f.checked; save(); };
    } else if (openKind === 'sound') {
      pop.innerHTML = `<h3>Som</h3>
      <button class="btn ${audio.enabled ? '' : 'pri'}" id="sndToggle" style="width:100%">${audio.enabled ? 'Desligar o som' : 'Ligar o som'}</button>
      <label class="rng" style="margin-top:10px">Volume <output id="vol-o">${Math.round(prefs.vol * 100)}%</output><input type="range" id="vol" min="0" max="1" step="0.01" value="${prefs.vol}"></label>
      <h3>Camadas</h3>
      ${LAYERS.map(l => `<label class="chk"><input type="checkbox" data-layer="${l.id}" ${prefs.layers[l.id] ? 'checked' : ''}> ${esc(l.label)}</label>`).join('')}
      <p class="note">Sons sintetizados na hora a partir da rotação, do acelerador, do freio e dos solavancos. Dê a partida e acelere para ouvir o motor.</p>`;
      pop.querySelector<HTMLButtonElement>('#sndToggle')!.onclick = async () => {
        if (audio.enabled) audio.disable(); else if (!(await audio.enable())) toast('Este navegador não liberou o áudio.');
        prefs.sound = audio.enabled; refreshSound(); render();
      };
      const v = pop.querySelector<HTMLInputElement>('#vol')!;
      v.oninput = () => { prefs.vol = +v.value; audio.setVolume(prefs.vol); $('#vol-o').textContent = Math.round(prefs.vol * 100) + '%'; };
      v.onchange = save;
      pop.querySelectorAll<HTMLInputElement>('[data-layer]').forEach(c => c.onchange = () => { prefs.layers[c.dataset.layer as Layer] = c.checked; audio.layers[c.dataset.layer as Layer] = c.checked; save(); });
    } else {
      pop.innerHTML = `<h3>Painéis</h3>
      <label class="chk"><input type="checkbox" data-pn="left" ${prefs.leftCollapsed ? '' : 'checked'}> Controles (esquerda)</label>
      <label class="chk"><input type="checkbox" data-pn="console" ${prefs.consoleCollapsed ? '' : 'checked'}> Simulação (embaixo)</label>
      <label class="chk"><input type="checkbox" data-pn="right" ${prefs.rightCollapsed ? '' : 'checked'}> Ficha da peça (direita)</label>
      <div class="row" style="margin-top:8px"><button class="btn pri" id="onlyView">Só o 3D</button><button class="btn" id="resetLayout">Restaurar</button></div>
      <p class="note">Atalhos: <b>U</b> esconde/mostra toda a interface; <b>[</b> e <b>]</b> recolhem os painéis laterais.</p>`;
      pop.querySelectorAll<HTMLInputElement>('[data-pn]').forEach(c => c.onchange = () => {
        const k = c.dataset.pn as 'left' | 'console' | 'right';
        if (k === 'left') prefs.leftCollapsed = !c.checked; if (k === 'console') prefs.consoleCollapsed = !c.checked; if (k === 'right') prefs.rightCollapsed = !c.checked;
        save(); syncLayout();
      });
      pop.querySelector<HTMLButtonElement>('#onlyView')!.onclick = () => setFocus(true);
      pop.querySelector<HTMLButtonElement>('#resetLayout')!.onclick = () => { prefs.leftCollapsed = prefs.consoleCollapsed = prefs.rightCollapsed = false; save(); syncLayout(); render(); };
    }
  };

  document.querySelectorAll<HTMLButtonElement>('#tb [data-tb]').forEach(b => b.onclick = () => {
    const k = b.dataset.tb as 'scene' | 'sound' | 'panels';
    if (openKind === k) { closePop(); return; }
    closePop();
    openKind = k; b.classList.add('on'); pop.hidden = false; render();
  });
  document.addEventListener('pointerdown', e => {
    if (!openKind) return;
    const t = e.target as HTMLElement;
    if (t.closest('#pop') || t.closest('#tb')) return;
    closePop();
  });

  document.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-col]');
    if (b) toggleCollapse(b.dataset.col as 'left' | 'console' | 'right');
  });
  $('#uiShow').onclick = () => setFocus(false);

  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement).matches?.('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'u' || e.key === 'U') { setFocus(!prefs.focus); }
    else if (e.key === '[') toggleCollapse('left');
    else if (e.key === ']') toggleCollapse('right');
    else if (e.key === 'Escape' && openKind) closePop();
  });
}
