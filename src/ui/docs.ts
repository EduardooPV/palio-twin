// Painel "Base técnica e fontes": inventário documental, especificações rastreáveis,
// injeção IAW-1G7, divergências, lacunas, arquitetura e plano de modelagem.
import { DOCS, SPECS } from '../data/spec';
import { registry } from '../core/registry';
import { DRIVE } from '../sim/model';
import { speedAt } from '../sim/driveline';
import kbRaw from '../data/kb.json';
import { $, esc, norm } from './dom';
import { chip } from './sheet';

const kb = kbRaw as any;

// Divergências entre fontes, com a decisão adotada no modelo.
const DIVERGENCES: { topic: string; a: string; b: string; decision: string; status: string }[] = [
  { topic: 'Estratégia de dosagem', a: 'MAN PDF 238: injeção calculada pelo ângulo da borboleta e rotação', b: 'INJ PDF 32: speed-density (pressão do coletor MAP + temperatura do ar + rotação)', decision: 'O texto segue o MAN; o sensor MAP é modelado porque a pinagem e os testes do INJ o exigem na IAW-1G7.', status: 'CORROBORADA' },
  { topic: 'Rotação de marcha lenta', a: 'MAN PDF 237–238: 850 ± 50 rpm', b: 'INJ PDF 30: 900 ± 50 rpm quente / 1200 ± 50 rpm frio', decision: 'Simulação usa 850 rpm (MAN, nível 1 e específico do 1.0).', status: 'CONFIRMADA' },
  { topic: 'Vela de ignição', a: 'MAN PDF 238 e 217: NGK BKR6E', b: 'DIS PDF 124 (ficha MY98): NGK BKR6EKC', decision: 'BKR6E (MAN). A ficha MY98 é de ano-modelo posterior.', status: 'CONFIRMADA' },
  { topic: 'Alternador', a: 'MAN PDF 248: 65 A', b: 'DIS PDF 125 (MY98): 85 A (versão com ar-condicionado)', decision: '65 A para o EDX sem A/C; 85 A só se o carro tiver A/C.', status: 'CONFIRMADA' },
  { topic: 'Fluido de freio', a: 'MAN PDF 255 (F-25): DOT 4', b: 'MAN PDF 211 (E-19): DOT 3', decision: 'DOT 4 (tabela de abastecimento, mais exigente e compatível).', status: 'INFERIDA' },
  { topic: 'Álcool na gasolina', a: 'MAN PDF 253: 21 %', b: 'MAN PDF 254: 21 a 23 %', decision: 'Faixa 21–23 % de AEAC.', status: 'CONFIRMADA' },
  { topic: 'Reservatório de expansão', a: 'MAN PDF 240 e 206: reservatório separado', b: 'DIS PDF 125 (MY98): incorporado ao radiador', decision: 'Separado (MAN, com figura do cofre).', status: 'CONFIRMADA' },
  { topic: 'Torque máximo', a: 'MAN PDF 237: 7,9 daN·m (79 N·m) a 3000 rpm', b: 'DIS PDF 151: 69,2 N·m a 3500 rpm (ensaio de bancada com outro combustível)', decision: 'MAN para a simulação; o ensaio acadêmico não representa a especificação de fábrica.', status: 'CONFIRMADA' },
  { topic: 'Redução final', a: 'MAN PDF 242: 4,357 (14/61)', b: 'CAT 21200/03 (padrão M4): 15/61 = 4,067', decision: '14/61 (MAN). O catálogo é de outro mercado.', status: 'CONFIRMADA' },
  { topic: 'Relação da 5ª marcha', a: 'MAN PDF 241: 0,971', b: 'CAT 21215/03 (M4): 37/35 → 0,946', decision: '0,971 (MAN).', status: 'CONFIRMADA' },
  { topic: 'Aro da roda', a: 'MAN PDF 246: 5,0 × 13', b: 'CAT 44316/00: 5.00 B × 14', decision: 'Aro 13 com pneu 155/80 R13 (MAN).', status: 'CONFIRMADA' },
  { topic: 'Pressão de combustível', a: 'MAN PDF 238: 3 bar', b: 'DIS PDF 78: 1 bar (texto teórico, sistema monoponto)', decision: '3 bar (MAN).', status: 'CONFIRMADA' },
  { topic: 'Acionamento da embreagem', a: 'CAT 18101/05: cabo', b: 'MAN PDF 255: DOT 4 "freios e embreagem" (sugere comando hidráulico)', decision: 'Cabo, auto-regulável (INFERIDA). Conferir no carro: existe reservatório de embreagem?', status: 'INFERIDA' },
  { topic: 'ABS', a: 'MAN PDF 243: descreve ABS de 4 canais', b: 'MAN PDF 253: fluido de ABS só nas versões equipadas', decision: 'EDX sem ABS.', status: 'INFERIDA' },
  { topic: 'Suspensão traseira', a: 'MAN PDF 244: "rodas independentes" (texto genérico)', b: 'MAN PDF 244: eixo de torção (tabela)', decision: 'Eixo de torção (semi-independente).', status: 'CONFIRMADA' },
  { topic: 'Sensor de temperatura a 95 °C', a: 'INJ PDF 25–26: ≈ 240 Ω', b: 'INJ tabela NTC: ≈ 215 Ω (interpolado)', decision: 'Tabela NTC; valor exato depende da peça.', status: 'INFERIDA' },
];

const GAPS: { item: string; why: string; how: string }[] = [
  { item: 'Diâmetro e espessura de discos e tambores', why: 'Nenhum documento traz as cotas.', how: 'Medir no carro ou consultar manual de reparação Fiat.' },
  { item: 'Disco de embreagem: diâmetro e tipo de acionamento', why: 'Catálogo é de outro mercado; MAN ambíguo (DOT 4 "freios e embreagem").', how: 'Inspecionar se há cabo no garfo ou cilindro escravo; medir o disco na troca.' },
  { item: 'Temperatura de abertura do termostato e da ventoinha', why: 'MAN só mostra o circuito.', how: 'Gravação na válvula termostática; interruptor térmico do radiador.' },
  { item: 'Molas e amortecedores', why: 'Sem rigidez, comprimento livre nem curso.', how: 'Medir no carro ou catálogo de fabricante de molas.' },
  { item: 'Torques de aperto', why: 'O manual do proprietário não traz torques de montagem.', how: 'Manual de reparação Fiat 178.' },
  { item: 'Roda fônica', why: 'Número de dentes e falha não documentados (sensor 570–790 Ω é CONFIRMADO).', how: 'Contar no volante ou polia.' },
  { item: 'Posição exata de MAP, ECT, detonação e central', why: 'INJ descreve funções, não coordenadas.', how: 'Fotografar o cofre do carro real.' },
  { item: 'Acionamento da bomba d’água', why: 'Correia dentada × correia auxiliar não está escrito.', how: 'Remover a capa da distribuição.' },
  { item: 'Geometria interna do motor', why: 'Biela, perfil de came, levante, diâmetro de válvulas e passo entre cilindros não documentados (diâmetro 76, curso 54,8 e fases CONFIRMADOS).', how: 'Manual de reparação ou medição na retífica.' },
  { item: 'Código e nome da cor cinza', why: 'Informado pela tarefa, sem plaqueta.', how: 'Etiqueta de pintura no carro.' },
  { item: 'VIN e ano-modelo', why: 'Nenhum documento imprime o ano; MAN mostra um VIN ilustrativo.', how: '10º caractere do VIN no para-brisa ou documento do carro.' },
  { item: 'Opcionais do carro (DH, A/C, vidros)', why: 'Tabela F-23 do MAN deixa DH opcional no EDX.', how: 'Conferir no carro real.' },
  { item: 'Centro de gravidade e peso por eixo', why: 'Só o peso em ordem de marcha (925 kg) é documentado.', how: 'Pesar por eixo em balança.' },
  { item: 'Raio dinâmico do pneu e curva de torque completa', why: 'Só o ponto de torque máximo e o de potência máxima.', how: 'Ensaio em dinamômetro; usa-se 0,97 × raio nominal (INFERIDA).' },
  { item: 'Mapas da central (avanço, injeção)', why: 'Calibração proprietária.', how: 'Leitura com scanner/emulador.' },
  { item: 'Esquema elétrico completo', why: 'Só fusíveis, relés e pinagem da central.', how: 'Esquema elétrico Fiat do 178.' },
  { item: 'Traçado do escapamento', why: 'Só os componentes (catalisador, silencioso).', how: 'Fotografar por baixo do carro.' },
  { item: 'Número de dentes das engrenagens do câmbio', why: 'Só as relações são documentadas (MAN).', how: 'Catálogo brasileiro ou contagem na desmontagem.' },
];

type Tab = 'inventario' | 'specs' | 'transmissao' | 'injecao' | 'divergencias' | 'lacunas' | 'manutencao' | 'arquitetura';
const TABS: [Tab, string][] = [
  ['inventario', 'Inventário'], ['specs', 'Especificações'], ['transmissao', 'Transmissão'], ['injecao', 'Injeção IAW-1G7'],
  ['divergencias', 'Divergências'], ['lacunas', 'Lacunas'], ['manutencao', 'Manutenção'], ['arquitetura', 'Arquitetura e plano'],
];
let tab: Tab = 'inventario';
let filter = '';

const counts = () => {
  const c: Record<string, number> = {};
  for (const s of SPECS) c[s.status] = (c[s.status] ?? 0) + 1;
  return c;
};

function body(): string {
  switch (tab) {
    case 'inventario': {
      const id = kb.identificacao_veiculo ?? {};
      return `<p class="p">Hierarquia de fontes: 1 documento oficial Fiat do modelo → 2 catálogo de peças → 3 manuais de reparação → 5 acadêmico → 6 parâmetro de engenharia deste projeto. Cada dado do modelo leva documento, página e status.</p>
      <table class="tbl"><thead><tr><th>Nível</th><th>Documento</th><th>Autor</th><th>Ano</th><th>Aplica-se a</th><th>Páginas</th><th>Observação</th></tr></thead><tbody>
      ${DOCS.map(d => `<tr><td class="mono">${d.level} · ${esc(d.id)}</td><td><b>${esc(d.title)}</b><br><small>${esc(d.kind)}</small></td><td>${esc(d.maker)}</td><td>${esc(d.year)}</td><td>${esc(d.applies)}</td><td>${esc(d.pages)}</td><td>${esc(d.notes)}</td></tr>`).join('')}
      </tbody></table>
      <h3>Identificação do veículo-alvo</h3>
      <table class="tbl"><tbody>${Object.entries(id).map(([k, v]) => `<tr><th>${esc(k.replace(/_/g, ' '))}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h3>Catálogo de peças: por que não vale direto para o EDX</h3>
      <p class="p">${esc(kb.decodificacao_catalogo?.conclusao ?? '')}</p>
      <table class="tbl"><tbody>${Object.entries(kb.decodificacao_catalogo?.padroes ?? {}).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
    }
    case 'specs': {
      const c = counts();
      const f = norm(filter);
      const rows = SPECS.filter(s => !f || norm(`${s.label} ${s.id} ${s.value} ${s.status}`).includes(f));
      return `<div class="row" style="gap:10px;margin-bottom:8px">${Object.entries(c).map(([k, v]) => `<span>${chip(k)} ${v}</span>`).join('')}<input id="specf" type="search" placeholder="Filtrar especificações" value="${esc(filter)}" style="margin-left:auto;height:32px;border-radius:7px;border:1px solid var(--line2);background:#121316;padding:0 10px;font-size:14px;min-width:200px"></div>
      <table class="tbl"><thead><tr><th>Especificação</th><th>Valor</th><th>Status</th><th>Fonte</th><th>Compatibilidade</th></tr></thead><tbody>
      ${rows.map(s => `<tr><td><b>${esc(s.label)}</b><br><small class="mono">${esc(s.id)}</small></td><td>${esc(s.value)}${s.unit ? ' ' + esc(s.unit) : ''}</td><td>${chip(s.status)}</td><td>${s.src.map(x => esc(x.doc + (x.page ? ' ' + x.page : ''))).join('<br>')}</td><td>${esc(s.compat ?? '')}</td></tr>`).join('')}
      </tbody></table>`;
    }
    case 'transmissao': {
      const g = ['1', '2', '3', '4', '5', 'R'] as const;
      const vmax = [36, 69, 102, 134, 152, 0];
      return `<p class="p">Relações das marchas e do diferencial: MAN PDF 241 (F-11) e 242 (F-12) ${chip('CONFIRMADA')}. Velocidades derivadas com pneu 155/80 R13 e raio dinâmico 0,97 × nominal ${chip('INFERIDA')}; o MAN PDF 249 dá as máximas por marcha.</p>
      <table class="tbl"><thead><tr><th>Marcha</th><th>Relação</th><th>Total (× 4,357)</th><th>km/h a 1000 rpm</th><th>km/h a 6000 rpm (calc.)</th><th>Máxima MAN</th></tr></thead><tbody>
      ${g.map((k, i) => { const r = DRIVE.ratios[k]; return `<tr><td class="mono">${k === 'R' ? 'Ré' : k + 'ª'}</td><td>${r.toFixed(3).replace('.', ',')}</td><td>${(r * DRIVE.final).toFixed(2).replace('.', ',')}</td><td>${speedAt(1000, r, DRIVE).toFixed(1).replace('.', ',')}</td><td>${speedAt(6000, r, DRIVE).toFixed(0)}</td><td>${vmax[i] ? vmax[i] + ' km/h' : '—'}</td></tr>`; }).join('')}
      </tbody></table>
      <p class="p">${esc(kb.relacoes_transmissao?.calculos_derivados?.observacao ?? '')}</p>`;
    }
    case 'injecao': {
      const pins = kb.pinagem_central?.pinos ?? {};
      const codes = kb.codigos_falha?.codigos ?? {};
      return `<p class="p">Magneti Marelli IAW-1G7 multiponto semi-sequencial (bancos 1-4 pelo pino 18 e 2-3 pelo pino 25), ignição de centelha perdida com duas bobinas duplas. Fonte: manual EasyCar (INJ, nível 3) ${chip('CORROBORADA')} pela ficha MY98 da dissertação. Vale condicionado a o carro ter a IAW-1G7 (conferir a etiqueta da central).</p>
      <h3>Sensores e atuadores</h3><ul class="ul">${(kb.sensores_atuadores ?? []).map((s: string) => `<li>${esc(s)}</li>`).join('')}</ul>
      <h3>Pinagem do conector de 35 vias (${esc(kb.pinagem_central?.status ?? '')})</h3>
      <table class="tbl"><thead><tr><th>Pino</th><th>Ligação</th></tr></thead><tbody>${Object.entries(pins).map(([k, v]) => `<tr><td class="mono">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h3>Códigos de falha (piscadas) · ${esc(kb.codigos_falha?.fonte ?? '')}</h3>
      <table class="tbl"><thead><tr><th>Código</th><th>Significado</th></tr></thead><tbody>${Object.entries(codes).map(([k, v]) => `<tr><td class="mono">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
    }
    case 'divergencias':
      return `<p class="p">Quando duas fontes discordam, vale a de nível mais alto e mais específica para o 1.0 EDX. Nada foi descartado em silêncio.</p>
      <table class="tbl"><thead><tr><th>Tema</th><th>Fonte A</th><th>Fonte B</th><th>Decisão no modelo</th><th>Status</th></tr></thead><tbody>
      ${DIVERGENCES.map(d => `<tr><td><b>${esc(d.topic)}</b></td><td>${esc(d.a)}</td><td>${esc(d.b)}</td><td>${esc(d.decision)}</td><td>${chip(d.status)}</td></tr>`).join('')}
      </tbody></table>`;
    case 'lacunas':
      return `<p class="p">Itens sem documento. Onde o 3D ou a simulação precisam de um valor, ele aparece como ${chip('APROXIMADA')} ou ${chip('DESCONHECIDA')} na ficha da peça, nunca como dado de fábrica.</p>
      <table class="tbl"><thead><tr><th>Lacuna</th><th>Por que falta</th><th>Como resolver</th></tr></thead><tbody>
      ${GAPS.map(g => `<tr><td><b>${esc(g.item)}</b></td><td>${esc(g.why)}</td><td>${esc(g.how)}</td></tr>`).join('')}
      </tbody></table>`;
    case 'manutencao':
      return `<h3>Plano de manutenção (${esc(kb.manutencao_programada?.fonte ?? 'MAN')})</h3>
      <table class="tbl"><tbody>${Object.entries(kb.manutencao_programada?.itens ?? {}).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h3>Fluidos e lubrificantes</h3><ul class="ul">${(kb.fluidos_lubrificantes ?? []).map((s: string) => `<li>${esc(s)}</li>`).join('')}</ul>
      <h3>Códigos de peças encontrados</h3><ul class="ul">${(kb.codigos_pecas ?? []).map((s: string) => `<li>${esc(s)}</li>`).join('')}</ul>
      <h3>Procedimentos do manual do proprietário</h3><ul class="ul">${(kb.procedimentos ?? []).map((p: any) => `<li><b>${esc(p.titulo)}</b> — ${esc(p.fonte ?? '')} ${esc(p.paginas ?? '')}</li>`).join('')}</ul>`;
    case 'arquitetura': {
      const n = registry.parts.size;
      return `<h3>Camadas</h3>
      <table class="tbl"><tbody>
      <tr><th>Dados</th><td>Especificações com documento, página e status (spec.ts); base de conhecimento da Fase 0 (kb.json); fichas de ${n} peças com 7 níveis de explicação.</td></tr>
      <tr><th>Grafo</th><td>Relações físicas, funcionais, de força, de fluido e elétricas, e dependências de montagem. Alimenta "Conexões", "Caminho da força", a busca e a oficina.</td></tr>
      <tr><th>Simulação</th><td>Separada do desenho. Cinemática exata da biela-manivela, diagrama de distribuição e ordem de ignição do MAN; trem de força com embreagem (capacidade de torque, travamento e patinação), relações do MAN, diferencial aberto com Ackermann e resistências ao avanço. Passo fixo de 4 ms.</td></tr>
      <tr><th>Representação 3D</th><td>Three.js com materiais físicos, uma hierarquia por peça (pose da simulação dentro, explosão e arraste fora), corte por plano com faces internas destacadas, bancada da oficina.</td></tr>
      <tr><th>Interface</th><td>10 modos sobre o mesmo modelo, ficha técnica, console de simulação, busca por perguntas.</td></tr>
      </tbody></table>
      <h3>O que cada movimento significa</h3>
      <table class="tbl"><tbody>
      <tr><th>Dado documentado</th><td>Relações de marcha, fases de válvula, ordem de ignição, cotas externas, capacidades.</td></tr>
      <tr><th>Simulação cinemática</th><td>Pistões, bielas, virabrequim, comando, válvulas, engrenagens, diferencial, direção.</td></tr>
      <tr><th>Simulação física simplificada</th><td>Rotação do motor, embreagem, velocidade do carro. Parâmetros APROXIMADOS, não validada contra o carro real.</td></tr>
      <tr><th>Animação visual</th><td>Chama da combustão, fluxos de água, óleo, combustível, gases e eletricidade; deslocamento da suspensão.</td></tr>
      </tbody></table>
      <h3>Plano de modelagem por fases</h3>
      <table class="tbl"><thead><tr><th>Fase</th><th>Conteúdo</th><th>Situação</th></tr></thead><tbody>
      <tr><td>0</td><td>Leitura dos 5 arquivos, inventário, rastreabilidade, divergências e lacunas</td><td>feito</td></tr>
      <tr><td>1</td><td>Carroceria com cotas do MAN, capô e painéis removíveis, cofre, motor como conjunto, seleção e ficha</td><td>feito (superfícies APROXIMADAS)</td></tr>
      <tr><td>2</td><td>Motor detalhado com 4 tempos sincronizados, distribuição e injeção/ignição</td><td>feito (geometria interna APROXIMADA)</td></tr>
      <tr><td>3</td><td>Embreagem, câmbio de 5 marchas, diferencial e semieixos com simulação</td><td>feito (dentes APROXIMADOS)</td></tr>
      <tr><td>4</td><td>Suspensão, direção, freios e rodas</td><td>feito (dimensões de freio DESCONHECIDAS)</td></tr>
      <tr><td>5</td><td>Fluidos, elétrica essencial, oficina com dependências, roteiros</td><td>feito, a ampliar</td></tr>
      <tr><td>6</td><td>Conferência com o carro real: VIN/ano, cor, embreagem cabo × hidráulica, medidas de freio e embreagem, fotos do cofre</td><td>pendente (exige o carro)</td></tr>
      <tr><td>7</td><td>Manual de reparação Fiat 178: torques, folgas internas, dentes, esquema elétrico</td><td>pendente (exige documento)</td></tr>
      </tbody></table>`;
    }
  }
}

export function mountDocs() {
  const ov = $('#docs');
  const render = () => {
    $('#docTabs').innerHTML = TABS.map(([k, l]) => `<button data-t="${k}" aria-pressed="${tab === k}">${l}</button>`).join('');
    $('#docBody').innerHTML = body();
    $('#docTabs').querySelectorAll<HTMLButtonElement>('button').forEach(b => b.onclick = () => { tab = b.dataset.t as Tab; render(); $('#docBody').scrollTop = 0; });
    const f = document.getElementById('specf') as HTMLInputElement | null;
    if (f) f.oninput = () => { filter = f.value; render(); const n = document.getElementById('specf') as HTMLInputElement; n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  };
  const open = (t?: Tab) => { if (t) tab = t; render(); ov.hidden = false; };
  $('#docsBtn').onclick = () => open();
  $('#docsClose').onclick = () => (ov.hidden = true);
  ov.addEventListener('pointerdown', e => { if (e.target === ov) ov.hidden = true; });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.hidden) ov.hidden = true; });
  return { open };
}
