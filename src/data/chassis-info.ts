// Fichas técnicas do chassi: suspensão, direção, freios e rodas.
// Fatos confirmados vêm do Manual do Proprietário (MAN); o restante é mecânica geral e fica marcado como
// INFERIDA/APROXIMADA. Peças em pares (esquerda/direita, dianteira/traseira) usam o mesmo modelo.
import type { Dependency, DocId, PartInfo, Relation, SourceRef, Status, SystemId } from '../core/types';

const ref = (doc: DocId, page?: string, note?: string): SourceRef => ({ doc, page, note });
const R = {
  M243: ref('MAN', 'PDF 243 (F-13)', 'freios'),
  M244: ref('MAN', 'PDF 244 (F-14)', 'suspensão'),
  M245: ref('MAN', 'PDF 245 (F-15)', 'direção e alinhamento'),
  M246: ref('MAN', 'PDF 246 (F-16)', 'rodas e pneus'),
  M255: ref('MAN', 'PDF 255 (F-25)', 'fluido de freio'),
  M257: ref('MAN', 'PDF 257', 'pressão dos pneus'),
  M164: ref('MAN', 'PDF 164–169 (D-6 a D-11)', 'troca de roda'),
  M195: ref('MAN', 'PDF 195–197 (E-3 a E-5)', 'plano de manutenção'),
  ENG: ref('ENG', undefined, 'geometria reconstruída pelo projeto'),
};

type Lv = [string, string, string, string, string, string, string];
const lv = (a: Lv) => ({ oque: a[0], paraque: a[1], como: a[2], conecta: a[3], defeito: a[4], diagnostico: a[5], manutencao: a[6] });

interface Def {
  id: string; name: string; popular?: string; technical: string; system: SystemId; path: string[]; location: string;
  geometry?: Status; geometryNote?: string; motion: string; receives: string; transmits: string; levels: Lv;
  symptoms: string[]; causes: string[]; care: string[]; specs?: string[]; refs?: SourceRef[]; tags?: string[]; removable?: boolean;
}
const part = (d: Def): PartInfo => ({
  id: d.id, name: d.name, popular: d.popular, technical: d.technical, system: d.system, path: ['Veículo', ...d.path],
  location: d.location, geometry: d.geometry ?? 'APROXIMADA',
  geometryNote: d.geometryNote ?? 'Forma e proporções reconstruídas a partir de fotos e de catálogos; sem cotas de desenho no material fornecido.',
  motion: d.motion, receives: d.receives, transmits: d.transmits, levels: lv(d.levels),
  symptoms: d.symptoms, causes: d.causes, care: d.care, specs: d.specs, refs: d.refs ?? [R.ENG], tags: d.tags, removable: d.removable ?? true,
});

const SIDE = { e: 'esquerda', d: 'direita' } as const;
const CORNER = { de: 'dianteira esquerda', dd: 'dianteira direita', te: 'traseira esquerda', td: 'traseira direita' } as const;

const out: PartInfo[] = [];
const add = (d: Def) => out.push(part(d));

// ------------------------------------------------------------------------------------- suspensão dianteira
for (const s of ['e', 'd'] as const) {
  const lado = SIDE[s];
  add({
    id: `susp.bandeja_${s}`, name: `Bandeja inferior (${lado})`, popular: 'Bandeja / braço oscilante', technical: 'Braço oscilante inferior de chapa estampada, articulado à travessa e à manga por pivô esférico',
    system: 'suspensao', path: ['Suspensão dianteira', 'Braços'], location: `Embaixo da roda dianteira ${lado}, ligando a travessa à manga de eixo.`,
    motion: 'Gira em torno das buchas da travessa quando a roda sobe e desce.',
    receives: 'Forças de frenagem, aceleração e curva vindas da manga de eixo.', transmits: 'Essas forças à travessa e à carroceria; mantém a roda na posição longitudinal e transversal.',
    levels: ['É o braço inferior da suspensão McPherson: uma peça em "A" ou "L" que liga a roda à carroceria por baixo.', 'Posiciona a roda para frente e para os lados, deixando só o movimento vertical, que é controlado por mola e amortecedor.', 'Uma ponta gira em duas buchas de borracha na travessa; a outra se liga à manga pelo pivô esférico. Como o amortecedor guia a manga por cima, a bandeja só precisa suportar esforços horizontais.', 'Buchas na travessa, pivô na manga, barra estabilizadora (não existe no EDX, MAN PDF 244).', 'Buchas ressecadas causam batidas e "vida" na direção; braço empenado por batida altera o alinhamento.', 'Alavanca no braço com o carro no chão: folga nas buchas. Desgaste irregular do pneu indica alinhamento comprometido.', 'Revisar buchas e pivôs a cada 20.000 km ou nas revisões; alinhar após trocar qualquer peça da suspensão.'],
    symptoms: ['Batida seca em buracos', 'Carro puxando para um lado', 'Pneu gasto só em uma borda'], causes: ['Buchas ressecadas', 'Braço empenado', 'Pivô com folga'], care: ['Inspecionar buchas', 'Alinhar a direção após reparos'],
    specs: ['susp.dianteira', 'susp.alinhamento'], refs: [R.M244], tags: ['braço oscilante', 'bandeja'],
  });
  add({
    id: `susp.pivo_${s}`, name: `Pivô da bandeja (${lado})`, popular: 'Pivô / terminal esférico', technical: 'Articulação esférica entre a bandeja inferior e a manga de eixo',
    system: 'suspensao', path: ['Suspensão dianteira', 'Braços'], location: `Ponta externa da bandeja ${lado}, sob a manga de eixo.`,
    motion: 'Gira em várias direções ao subir, descer e esterçar a roda.', receives: 'Esforços da manga de eixo.', transmits: 'Esforços à bandeja, permitindo ao mesmo tempo o giro do esterçamento.',
    levels: ['Uma esfera de aço dentro de um alojamento, com graxa e coifa de borracha.', 'Deixa a manga esterçar e acompanhar a suspensão ao mesmo tempo.', 'A esfera pivoteia em todas as direções. A coifa mantém a graxa dentro e a sujeira fora.', 'Prende a bandeja à manga de eixo.', 'Com folga, a roda "balança" e o carro vibra; coifa rasgada acelera o desgaste.', 'Com a roda levantada, tente balançar a roda no sentido vertical: folga indica pivô gasto.', 'Trocar quando houver folga; coifa rasgada pede troca imediata.'],
    symptoms: ['Estalos ao esterçar em baixa velocidade', 'Folga na roda levantada'], causes: ['Desgaste da esfera', 'Coifa rasgada'], care: ['Verificar coifa nas revisões'], specs: ['susp.dianteira'], refs: [R.M244], tags: ['pivô', 'rótula'],
  });
  add({
    id: `susp.manga_${s}`, name: `Manga de eixo (${lado})`, popular: 'Manga / ponta de eixo', technical: 'Fusa de ferro fundido que suporta o cubo, o rolamento e a pinça de freio; liga o amortecedor, a bandeja e o terminal de direção',
    system: 'suspensao', path: ['Suspensão dianteira', 'Manga e cubo'], location: `Atrás da roda dianteira ${lado}, entre amortecedor e bandeja.`,
    motion: 'Gira com a roda no esterçamento e sobe/desce com a suspensão.', receives: 'Cargas da roda, do freio e da direção.', transmits: 'Essas cargas ao amortecedor e à bandeja.',
    levels: ['Peça fundida central de cada roda dianteira: tudo que gira ou segura a roda se fixa nela.', 'Concentra os esforços da roda e os distribui à suspensão.', 'No topo recebe o amortecedor; embaixo, o pivô da bandeja; atrás, o terminal da direção; ao centro, o cubo com rolamento e o suporte da pinça.', 'Amortecedor, bandeja, terminal, cubo e pinça.', 'Empenamento por impacto gera desalinhamento que não se corrige com regulagem.', 'Verificar alinhamento e trincas visíveis após batidas fortes.', 'Não requer manutenção; substituir se empenada.'],
    symptoms: ['Alinhamento que não fecha', 'Desgaste irregular do pneu após batida'], causes: ['Impacto forte (meio-fio, buraco)'], care: ['Conferir alinhamento depois de batidas'], specs: ['susp.dianteira', 'susp.alinhamento'], refs: [R.M244], tags: ['fusa', 'ponta de eixo'], removable: true,
  });
}

// amortecedores e molas
for (const c of ['de', 'dd', 'te', 'td'] as const) {
  const lado = CORNER[c];
  const frente = c[0] === 'd';
  add({
    id: `susp.amortecedor_${c}`, name: `Amortecedor ${lado}`, popular: 'Amortecedor', technical: frente ? 'Amortecedor telescópico hidráulico de ação dupla, parte estrutural da perna McPherson' : 'Amortecedor telescópico hidráulico de ação dupla, preso ao eixo de torção e à carroceria',
    system: 'suspensao', path: [frente ? 'Suspensão dianteira' : 'Suspensão traseira', 'Amortecedor'], location: `Roda ${lado}.`,
    motion: 'A haste entra e sai do tubo acompanhando a suspensão.', receives: 'Movimento da roda.', transmits: 'Resistência hidráulica proporcional à velocidade, convertendo o movimento em calor.',
    levels: ['Um cilindro com óleo e um pistão furado na ponta de uma haste.', 'Controla a oscilação da mola: sem ele, o carro quicaria várias vezes após cada buraco.', 'O óleo passa por pequenos orifícios do pistão. Quanto mais rápido o movimento, maior a resistência. O choque vira calor no óleo.', frente ? 'Topo preso à carroceria por um coxim; base presa à manga de eixo. A mola helicoidal se apoia nele.' : 'Topo preso à carroceria, base presa ao eixo de torção.', 'Vazamento de óleo, ruído de batida e carro que continua balançando após lombadas.', 'Pressione o canto do carro e solte: deve subir e parar em um ciclo. Veja óleo escorrendo na haste.', 'Trocar em pares do mesmo eixo. Revisar a cada 20.000 km (MAN PDF 195–197).'],
    symptoms: ['Carro "quicando"', 'Óleo na haste', 'Batida seca nas irregularidades'], causes: ['Desgaste das vedações', 'Óleo envelhecido', 'Coxim ressecado'], care: ['Trocar em pares', 'Conferir coxins e batentes'], specs: [frente ? 'susp.dianteira' : 'susp.traseira'], refs: [frente ? R.M244 : R.M244, R.M195], tags: ['shock', 'amortecimento'],
  });
  add({
    id: `susp.mola_${c}`, name: `Mola helicoidal ${lado}`, popular: 'Mola', technical: 'Mola helicoidal de aço, passo constante',
    system: 'suspensao', path: [frente ? 'Suspensão dianteira' : 'Suspensão traseira', 'Mola'], location: frente ? `Enrolada no amortecedor, roda ${lado}.` : `Sobre o braço do eixo de torção, roda ${lado}.`,
    geometry: 'APROXIMADA', geometryNote: 'Diâmetro do fio, passo e comprimento livre não constam nos documentos; número de espiras é ilustrativo.',
    motion: 'Comprime e estende com a suspensão.', receives: 'Peso do carro e impactos do piso.', transmits: 'Força elástica que sustenta a carroceria e devolve a roda ao piso.',
    levels: ['Uma barra de aço enrolada em espiral.', 'Sustenta o peso do carro e armazena a energia dos impactos.', 'Ao comprimir, a barra de aço torce e guarda energia; ao soltar, devolve. O amortecedor evita que ela oscile indefinidamente.', frente ? 'Apoia-se numa sede soldada ao amortecedor e na sede superior, sob o coxim.' : 'Apoia-se numa sede do braço do eixo e numa sede da carroceria.', 'Mola quebrada ou fraca: o carro "senta" de um lado e a altura cai.', 'Meça a altura do para-lama ao piso dos dois lados e compare.', 'Trocar em pares do mesmo eixo.'],
    symptoms: ['Carro mais baixo de um lado', 'Estalo ao passar em buracos'], causes: ['Fadiga do aço', 'Corrosão'], care: ['Trocar em pares'], specs: [frente ? 'susp.dianteira' : 'susp.traseira'], refs: [R.M244], tags: ['espiral'],
  });
  add({
    id: `susp.cubo_${c}`, name: `Cubo de roda ${lado}`, popular: 'Cubo / rolamento', technical: frente ? 'Cubo com rolamento de esferas de duas carreiras; recebe o semieixo e os parafusos da roda' : 'Cubo traseiro com rolamento; apoia tambor e roda',
    system: 'suspensao', path: [frente ? 'Suspensão dianteira' : 'Suspensão traseira', 'Manga e cubo'], location: `Centro da roda ${lado}.`,
    motion: 'Gira com a roda.', receives: frente ? 'Giro do semieixo.' : 'Carga da roda.', transmits: 'Giro à roda pelos parafusos e carga ao rolamento.',
    levels: ['O "miolo" onde a roda é fixada.', 'Permite que a roda gire livre sobre a manga, carregando o peso do carro.', 'O rolamento tem duas carreiras de esferas e é lubrificado de fábrica. O cubo tem quatro furos de parafuso (MAN PDF 164).', frente ? 'Semieixo (estrias), disco, roda.' : 'Tambor e roda.', 'Zumbido que aumenta com a velocidade e muda ao fazer curva indica rolamento gasto.', 'Levante a roda e gire: ruído ou folga ao balançar a roda.', 'Sem manutenção; trocar se houver ruído ou folga.'],
    symptoms: ['Zumbido proporcional à velocidade', 'Folga na roda'], causes: ['Rolamento gasto', 'Entrada de água'], care: ['Trocar ao primeiro ruído'], specs: ['rodas.aro'], refs: [R.M164], tags: ['rolamento da roda'],
  });
}

// ------------------------------------------------------------------------------------- suspensão traseira e estrutura
add({
  id: 'susp.eixo_torcao', name: 'Eixo de torção traseiro', popular: 'Eixo traseiro', technical: 'Dois braços longitudinais unidos por uma travessa deformável em perfil aberto',
  system: 'suspensao', path: ['Suspensão traseira', 'Eixo'], location: 'Atravessa a traseira, à frente do tanque.',
  motion: 'Os braços giram nas buchas frontais; a travessa torce quando uma roda sobe mais que a outra.', receives: 'Cargas das duas rodas traseiras.', transmits: 'Cargas à carroceria pelas buchas e pelas molas/amortecedores.',
  levels: ['Um conjunto soldado: dois braços ligados por uma viga que se torce.', 'Mantém as rodas traseiras alinhadas, atua como barra estabilizadora e ocupa pouco espaço.', 'A viga em perfil aberto é flexível à torção, mas rígida à flexão. Em curva, ela se torce e reduz a rolagem da carroceria.', 'Buchas nos braços, molas, amortecedores, espelhos e tambores.', 'Buchas gastas deixam a traseira "solta"; empenamento causa desgaste irregular dos pneus.', 'Verificar folga nas buchas e alinhamento do eixo.', 'Revisar as buchas; evitar bater o fundo.'],
  symptoms: ['Traseira instável em curvas', 'Pneu traseiro gasto de lado'], causes: ['Buchas ressecadas', 'Empenamento por impacto'], care: ['Inspecionar as buchas'], specs: ['susp.traseira'], refs: [R.M244], tags: ['eixo de torção', 'eixo traseiro'],
});
add({
  id: 'susp.travessa', name: 'Travessa dianteira (berço)', popular: 'Berço / travessa', technical: 'Subquadro estampado que sustenta as bandejas, a caixa de direção e os coxins',
  system: 'suspensao', path: ['Suspensão dianteira', 'Travessa'], location: 'Sob o motor, entre as rodas dianteiras.', geometry: 'APROXIMADA',
  motion: 'Estática.', receives: 'Cargas das bandejas e da caixa de direção.', transmits: 'Essas cargas às longarinas.',
  levels: ['Um quadro de chapa estampada.', 'Une os braços da suspensão em um conjunto rígido e leva as cargas às longarinas.', 'Parafusada à carroceria, mantém a geometria da suspensão fixa.', 'Bandejas, caixa de direção.', 'Empenar em batida lateral altera o alinhamento.', 'Verificar alinhamento e danos no berço após acidente.', 'Nenhuma.'],
  symptoms: ['Desalinhamento que não corrige'], causes: ['Batida'], care: ['Verificar após colisão'], specs: ['susp.dianteira'], refs: [R.M244], tags: ['subquadro'],
});
add({
  id: 'susp.buchas', name: 'Buchas de borracha da suspensão', popular: 'Buchas', technical: 'Conjunto de buchas elastoméricas nas articulações dos braços e da travessa',
  system: 'suspensao', path: ['Suspensão', 'Articulações'], location: 'Pontos de articulação de bandejas e do eixo traseiro.', geometry: 'APROXIMADA',
  motion: 'Torcem alguns graus conforme os braços giram.', receives: 'Esforços dos braços.', transmits: 'Esforços à carroceria, filtrando vibração.',
  levels: ['Anéis de borracha com núcleo metálico.', 'Permitem o giro dos braços e isolam ruído e vibração.', 'A borracha trabalha em torção; com o tempo resseca e rompe.', 'Braços, travessa e eixo traseiro.', 'Batidas, folgas e instabilidade.', 'Inspeção visual de rachaduras e teste de folga com alavanca.', 'Trocar em conjunto com o alinhamento.'],
  symptoms: ['Batidas', 'Direção imprecisa'], causes: ['Envelhecimento da borracha'], care: ['Trocar ao primeiro sinal'], specs: ['susp.dianteira'], refs: [R.M244], tags: ['bucha'],
});

// ------------------------------------------------------------------------------------- rodas
for (const c of ['de', 'dd', 'te', 'td'] as const) {
  const lado = CORNER[c];
  add({
    id: `roda.${c}`, name: `Roda e pneu ${lado}`, popular: 'Roda', technical: 'Roda de aço estampado 5,0 × 13" com calota, pneu 155/80 R13 79T',
    system: 'rodas', path: ['Rodas e pneus'], location: `Canto ${lado}.`, geometry: 'APROXIMADA',
    geometryNote: 'Raio nominal 289 mm calculado de 155/80 R13 (MAN PDF 246). Desenho da calota e da banda são reconstruções.',
    motion: 'Gira com o cubo; as dianteiras também esterçam.', receives: c[0] === 'd' ? 'Giro do semieixo e esterçamento.' : 'Arrasto do carro.', transmits: 'Tração, frenagem e esforços laterais ao piso, por atrito.',
    levels: ['Roda de aço com pneu radial. As quatro são do mesmo tamanho.', 'É o único contato do carro com o piso: acelera, freia e vira por meio dela.', 'A área de contato de cada pneu é do tamanho de uma palma de mão. A aderência depende da pressão, do desgaste e do piso.', 'Cubo (quatro parafusos), freio e suspensão.', 'Pneu careca ou com pressão errada aumenta a distância de frenagem e causa aquaplanagem.', 'Verifique a profundidade do sulco, bolhas e desgaste irregular.', 'Calibrar a frio: 27 psi (1,9 kgf/cm²) com carga média, 31 psi com carga completa e estepe (MAN PDF 257). Rodízio e alinhamento periódicos.'],
    symptoms: ['Vibração no volante', 'Desgaste irregular', 'Perda de pressão'], causes: ['Desbalanceamento', 'Pressão errada', 'Alinhamento'], care: ['Calibrar semanalmente', 'Rodízio e balanceamento'], specs: ['rodas.pneu', 'rodas.aro', 'rodas.pressao', 'rodas.raio_pneu', 'rodas.largura_pneu'], refs: [R.M246, R.M257, R.M164], tags: ['pneu', 'calota', 'aro'],
  });
}

// ------------------------------------------------------------------------------------- freios
for (const s of ['e', 'd'] as const) {
  const lado = SIDE[s];
  add({
    id: `frei.disco_${s}`, name: `Disco de freio dianteiro (${lado})`, popular: 'Disco', technical: 'Disco de ferro fundido maciço aparafusado ao cubo; ≈240 mm (valor do desenho, não documentado)',
    system: 'freios', path: ['Freios', 'Dianteiro'], location: `Atrás da roda dianteira ${lado}.`, geometry: 'APROXIMADA', geometryNote: 'Diâmetro e espessura não constam no MAN (spec frei.dimensoes: DESCONHECIDA).',
    motion: 'Gira com a roda.', receives: 'Aperto das pastilhas.', transmits: 'Atrito, que vira calor, e dissipa-o no ar.',
    levels: ['Um disco liso de ferro fundido que gira com a roda.', 'É a superfície contra a qual as pastilhas atritam para parar o carro.', 'O atrito transforma energia de movimento em calor; o disco, exposto ao ar, esfria rápido. Os discos dianteiros fazem cerca de 70% da frenagem porque o peso se transfere para a frente (MAN PDF 243).', 'Cubo, pinça e pastilhas.', 'Empenamento causa vibração no pedal; sulcos fundos e espessura abaixo do mínimo exigem troca.', 'Passe a unha na borda: um degrau marcado indica desgaste. Sinta a vibração ao frear de alta velocidade.', 'Verificar com as pastilhas a cada 20.000 km (MAN PDF 195–197).'],
    symptoms: ['Vibração no pedal', 'Ruído metálico', 'Cheiro de queimado'], causes: ['Empenamento por calor', 'Pastilha gasta até o metal'], care: ['Trocar em par'], specs: ['frei.sistema', 'frei.dimensoes'], refs: [R.M243, R.M195], tags: ['disco'],
  });
  add({
    id: `frei.pinca_${s}`, name: `Pinça flutuante (${lado})`, popular: 'Pinça', technical: 'Pinça de pistão único deslizante em guias; carrega as duas pastilhas',
    system: 'freios', path: ['Freios', 'Dianteiro'], location: `Sobre o disco, roda dianteira ${lado}.`, geometry: 'APROXIMADA',
    motion: 'Desliza alguns décimos de milímetro sobre as guias.', receives: 'Pressão hidráulica do circuito.', transmits: 'Força de aperto às pastilhas.',
    levels: ['Um grampo de ferro fundido em volta do disco, com um pistão.', 'Aperta as pastilhas contra o disco quando você pisa no freio.', 'O fluido empurra o pistão contra a pastilha interna; a reação puxa a carcaça e aperta a externa. A vedação do pistão recua um pouco ao soltar, afastando a pastilha.', 'Mangueira flexível, pastilhas, suporte.', 'Pistão ou guias emperrados: roda aquece, puxa para um lado ou desgasta a pastilha só de um lado.', 'Pós-passeio: uma roda muito mais quente que a outra revela pinça agarrada.', 'Lubrificar as guias e trocar a vedação quando necessário; fluido DOT 4 (MAN PDF 255).'],
    symptoms: ['Carro puxando ao frear', 'Roda quente', 'Pastilha gasta de um lado'], causes: ['Guias secas', 'Pistão emperrado'], care: ['Lubrificar guias na troca das pastilhas'], specs: ['frei.sistema', 'frei.fluido'], refs: [R.M243, R.M255], tags: ['caliper'],
  });
  add({
    id: `dir.terminal_${s}`, name: `Terminal de direção (${lado})`, popular: 'Terminal', technical: 'Rótula esférica rosqueada na barra axial que liga a cremalheira à manga',
    system: 'direcao', path: ['Direção', 'Barras'], location: `Atrás da roda dianteira ${lado}.`,
    motion: 'Pivoteia ao esterçar e ao subir e descer da suspensão.', receives: 'Empurrão da barra axial.', transmits: 'Esse empurrão ao braço da manga, girando a roda.',
    levels: ['Uma rótula no fim da barra de direção.', 'Passa o movimento da cremalheira para a roda e permite o movimento da suspensão.', 'A rosca permite regular a convergência. A coifa guarda a graxa.', 'Barra axial e manga de eixo.', 'Folga causa direção imprecisa e desgaste de pneu.', 'Balance a roda no sentido horizontal com ela levantada.', 'Trocar ao primeiro sinal de folga; alinhar depois.'],
    symptoms: ['Direção com folga', 'Ruído ao esterçar'], causes: ['Desgaste da rótula', 'Coifa rasgada'], care: ['Verificar coifa'], specs: ['dir.sistema', 'susp.alinhamento'], refs: [R.M245], tags: ['ponteira'],
  });
  add({
    id: `dir.barra_axial_${s}`, name: `Barra axial (${lado})`, popular: 'Barra de direção', technical: 'Barra com rótula interna presa à ponta da cremalheira',
    system: 'direcao', path: ['Direção', 'Barras'], location: `Entre a cremalheira e o terminal ${lado}.`,
    motion: 'Acompanha a cremalheira lateralmente.', receives: 'Deslocamento da cremalheira.', transmits: 'Esse deslocamento ao terminal.',
    levels: ['Uma haste curta com rótula.', 'Passa o movimento da caixa de direção para a roda.', 'Uma rótula na ponta interna acompanha a cremalheira; o terminal rosqueado na outra ponta regula o comprimento.', 'Cremalheira e terminal.', 'Rótula folgada gera batida na direção.', 'Verifique a folga com o carro no chão e o motor desligado.', 'Trocar com a rótula gasta.'],
    symptoms: ['Batida no volante em buracos'], causes: ['Rótula gasta'], care: ['Inspecionar'], specs: ['dir.sistema'], refs: [R.M245], tags: ['barra axial'],
  });
}
for (const s of ['te', 'td'] as const) {
  const lado = CORNER[s];
  add({
    id: `frei.espelho_${s}`, name: `Espelho do freio ${lado}`, popular: 'Espelho / platô', technical: 'Prato de chapa estampada parafusado ao eixo; sustenta sapatas e cilindro de roda',
    system: 'freios', path: ['Freios', 'Traseiro'], location: `Dentro do tambor ${lado}.`,
    motion: 'Estático.', receives: 'Reação das sapatas.', transmits: 'Essa reação ao eixo traseiro.',
    levels: ['Um prato de chapa preso ao eixo.', 'Dá apoio às sapatas e ao cilindro de roda, e protege o freio da sujeira.', 'As sapatas deslizam sobre ele em guias; o cilindro de roda fica na parte de cima.', 'Eixo de torção, sapatas, cilindro de roda e freio de mão.', 'Corrosão e desgaste dos pontos de apoio.', 'Verifique o desgaste e a lubrificação dos pontos de apoio.', 'Lubrificar os apoios na troca das sapatas.'],
    symptoms: ['Ruído de arranhar ao frear'], causes: ['Falta de lubrificação'], care: ['Lubrificar pontos'], specs: ['frei.sistema'], refs: [R.M243], tags: ['platô de freio'],
  });
  add({
    id: `frei.tambor_${s}`, name: `Tambor de freio ${lado}`, popular: 'Tambor', technical: 'Tambor de ferro fundido ≈185 mm (valor do desenho)',
    system: 'freios', path: ['Freios', 'Traseiro'], location: `Roda traseira ${lado}.`, geometry: 'APROXIMADA', geometryNote: 'Diâmetro não documentado.',
    motion: 'Gira com a roda.', receives: 'Aperto das sapatas.', transmits: 'Atrito e calor.',
    levels: ['Uma "panela" de ferro fundido.', 'Fecha a área de freio e fornece a superfície de atrito para as sapatas.', 'As sapatas abrem por dentro e roçam na parede interna do tambor. É um sistema autocentrante: o giro ajuda a apertar.', 'Cubo traseiro, sapatas e cilindro de roda.', 'Ovalização causa vibração; desgaste excessivo pede troca.', 'Meça o diâmetro interno e procure sulcos profundos.', 'Limpar a poeira e regular quando houver folga.'],
    symptoms: ['Vibração', 'Ruído de raspagem'], causes: ['Ovalização', 'Sapatas gastas'], care: ['Limpar a poeira'], specs: ['frei.sistema', 'frei.dimensoes'], refs: [R.M243], tags: ['tambor'],
  });
}

// ------------------------------------------------------------------------------------- freios (conjunto)
const unique: Def[] = [
  {
    id: 'frei.pedal', name: 'Pedal de freio', popular: 'Pedal do freio', technical: 'Pedal suspenso que aciona a haste do servofreio',
    system: 'freios', path: ['Freios', 'Comando'], location: 'Cabine, no centro dos três pedais.',
    motion: 'Gira em torno de um pino superior.', receives: 'Força do pé.', transmits: 'Essa força, amplificada pela alavanca, à haste do servofreio.',
    levels: ['O pedal do meio.', 'É por ele que você comanda a frenagem.', 'É uma alavanca: multiplica a força do pé antes de chegar ao servofreio.', 'Haste do servofreio e interruptor da luz de freio.', 'Pedal baixo ou mole: ar no circuito ou vazamento. Pedal duro: servofreio sem vácuo.', 'Compare a altura do pedal com o do acelerador e teste a firmeza.', 'Verificar folga e borracha da capa do pedal.'],
    symptoms: ['Pedal baixo', 'Pedal duro'], causes: ['Ar no sistema', 'Falta de vácuo'], care: ['Sangrar o circuito quando necessário'], specs: ['frei.sistema'], refs: [R.M243], tags: ['pedal'],
  },
  {
    id: 'frei.servo', name: 'Servofreio a vácuo 8"', popular: 'Servofreio / hidrovácuo', technical: 'Câmara dupla com diafragma, alimentada pela depressão do coletor de admissão',
    system: 'freios', path: ['Freios', 'Comando'], location: 'Parede corta-fogo, lado do motorista.', geometry: 'APROXIMADA',
    motion: 'O diafragma avança ao receber a diferença de pressão.', receives: 'Força do pedal e vácuo do coletor.', transmits: 'Força amplificada ao cilindro mestre.',
    levels: ['Uma "lata" redonda de 8" de diâmetro entre o pedal e o cilindro mestre.', 'Multiplica a força do pé para que você consiga frear sem esforço.', 'O motor aspira ar do coletor, criando vácuo de um lado do diafragma. Ao pisar, a válvula admite ar atmosférico do outro lado, e a diferença de pressão empurra o diafragma.', 'Coletor de admissão (pela mangueira de vácuo) e cilindro mestre.', 'Vazamento de vácuo deixa o pedal duro e o motor com lenta irregular.', 'Com o motor desligado, pise algumas vezes e segure: ao ligar, o pedal deve afundar um pouco.', 'Revisar mangueira e válvula de retenção.'],
    symptoms: ['Pedal duro', 'Lenta irregular ao frear'], causes: ['Mangueira de vácuo com furo', 'Diafragma rompido'], care: ['Verificar mangueira'], specs: ['frei.sistema'], refs: [R.M243], tags: ['hidrovácuo', 'booster'],
  },
  {
    id: 'frei.cilindro_mestre', name: 'Cilindro mestre', popular: 'Cilindro mestre', technical: 'Cilindro tandem de dois estágios para dois circuitos independentes',
    system: 'freios', path: ['Freios', 'Comando'], location: 'Na frente do servofreio.', geometry: 'APROXIMADA',
    motion: 'Dois pistões deslizam em série.', receives: 'Força do servofreio.', transmits: 'Pressão hidráulica aos circuitos X.',
    levels: ['Uma bomba hidráulica com dois pistões em um único corpo.', 'Transforma o empurrão do servofreio em pressão no fluido de freio.', 'Cada pistão alimenta um circuito: dianteira esquerda + traseira direita e dianteira direita + traseira esquerda (MAN PDF 243). Se um vaza, o outro ainda freia.', 'Reservatório, servofreio e tubulações.', 'Vedação gasta: pedal que afunda devagar com pressão constante.', 'Pise e segure: o pedal não pode descer sozinho.', 'Trocar fluido a cada 2 anos (DOT 4, MAN PDF 255).'],
    symptoms: ['Pedal afundando', 'Fluido baixo'], causes: ['Vedações desgastadas'], care: ['Fluido DOT 4'], specs: ['frei.sistema', 'frei.fluido'], refs: [R.M243, R.M255], tags: ['bomba de freio'],
  },
  {
    id: 'frei.reservatorio', name: 'Reservatório do fluido de freio', popular: 'Reservatório do freio', technical: 'Reservatório translúcido com marcas MIN/MAX e tampa com respiro',
    system: 'freios', path: ['Freios', 'Comando'], location: 'Sobre o cilindro mestre.',
    motion: 'Estático.', receives: 'Fluido de reposição.', transmits: 'Fluido ao cilindro mestre.',
    levels: ['Um tanque de plástico com tampa amarela.', 'Guarda fluido e compensa o desgaste das pastilhas.', 'Conforme as pastilhas gastam, o nível desce lentamente. Queda rápida indica vazamento.', 'Cilindro mestre.', 'Nível baixo ou fluido escuro e úmido.', 'Olhe o nível entre MIN e MAX e a cor.', 'Fluido DOT 4; troca periódica.'],
    symptoms: ['Luz do freio acesa', 'Nível baixo'], causes: ['Pastilha gasta', 'Vazamento'], care: ['Conferir semanalmente'], specs: ['frei.fluido'], refs: [R.M255], tags: ['fluido de freio'],
  },
  {
    id: 'frei.tubulacoes', name: 'Tubulações rígidas de freio', popular: 'Tubos do freio', technical: 'Tubos de aço com revestimento, com conexões flangeadas',
    system: 'freios', path: ['Freios', 'Hidráulica'], location: 'Ao longo do assoalho, do cofre às rodas.', geometry: 'APROXIMADA',
    motion: 'Estáticas.', receives: 'Fluido pressurizado.', transmits: 'Fluido às mangueiras flexíveis.',
    levels: ['Tubos de aço finos.', 'Levam o fluido do cilindro mestre às rodas.', 'Resistem a pressões altas sem se expandir.', 'Cilindro mestre, flexíveis.', 'Corrosão causa vazamento.', 'Procurar umidade e ferrugem nos tubos.', 'Substituir tubos corroídos.'],
    symptoms: ['Pedal afundando', 'Mancha de fluido'], causes: ['Corrosão'], care: ['Inspecionar o assoalho'], specs: ['frei.sistema'], refs: [R.M243], tags: ['tubos'],
  },
  {
    id: 'frei.flexiveis', name: 'Mangueiras flexíveis de freio', popular: 'Flexíveis', technical: 'Mangueira de borracha com trama de aço entre a tubulação e a pinça',
    system: 'freios', path: ['Freios', 'Hidráulica'], location: 'Em cada roda, entre a carroceria e a pinça ou cilindro de roda.', geometry: 'APROXIMADA',
    motion: 'Flexionam com a suspensão e o esterçamento.', receives: 'Fluido pressurizado.', transmits: 'Fluido à pinça.',
    levels: ['Mangueiras de borracha reforçada.', 'Permitem a pinça se mover com a roda.', 'A trama de aço evita que se inflem sob pressão.', 'Tubulação rígida e pinça.', 'Ressecamento e bolhas na superfície.', 'Procure rachaduras e inchaço.', 'Trocar com sinais de envelhecimento.'],
    symptoms: ['Pedal esponjoso', 'Roda que não solta'], causes: ['Envelhecimento'], care: ['Inspecionar nas revisões'], specs: ['frei.sistema'], refs: [R.M243], tags: ['mangueira de freio'],
  },
  {
    id: 'frei.pastilhas', name: 'Pastilhas de freio', popular: 'Pastilhas', technical: 'Material de atrito colado a placa de aço, com avisador de desgaste',
    system: 'freios', path: ['Freios', 'Dianteiro'], location: 'Dentro das pinças dianteiras.', geometry: 'APROXIMADA',
    motion: 'Deslizam alguns décimos de milímetro.', receives: 'Aperto do pistão.', transmits: 'Atrito ao disco.',
    levels: ['Duas placas de atrito por roda.', 'São a peça de desgaste: gastam para que o disco dure.', 'O material de atrito, de resina com fibras, tem coeficiente alto e estável com o calor.', 'Pinça e disco.', 'Chiado agudo (avisador), distância de frenagem maior e barulho metálico.', 'Medir a espessura do material: trocar abaixo do mínimo.', 'Verificar a cada 20.000 km (MAN PDF 195–197).'],
    symptoms: ['Chiado', 'Frenagem longa'], causes: ['Desgaste normal'], care: ['Trocar em par por eixo'], specs: ['frei.sistema'], refs: [R.M243, R.M195], tags: ['lonas', 'pastilha'],
  },
  {
    id: 'frei.sapatas', name: 'Sapatas de freio traseiras', popular: 'Sapatas / lonas', technical: 'Par de sapatas com lona rebitada ou colada, autocentrantes',
    system: 'freios', path: ['Freios', 'Traseiro'], location: 'Dentro dos tambores traseiros.', geometry: 'APROXIMADA',
    motion: 'Abrem e fecham.', receives: 'Força do cilindro de roda.', transmits: 'Atrito ao tambor.',
    levels: ['Duas peças curvas com lona.', 'Frenam as rodas traseiras e seguram o carro com o freio de mão.', 'O cilindro empurra as pontas superiores; a rotação do tambor ajuda a "cravar" a sapata primária (efeito autoservo).', 'Cilindro de roda, espelho e cabo do freio de mão.', 'Lona gasta ou contaminada por graxa.', 'Meça a espessura da lona e observe o brilho vítreo.', 'Trocar em par.'],
    symptoms: ['Freio de mão baixo', 'Ruído metálico'], causes: ['Lona gasta'], care: ['Limpar a poeira'], specs: ['frei.sistema'], refs: [R.M243], tags: ['lonas'],
  },
  {
    id: 'frei.cilindro_roda', name: 'Cilindros de roda traseiros', popular: 'Cilindro de roda', technical: 'Cilindro de dois pistões opostos que abre as sapatas',
    system: 'freios', path: ['Freios', 'Traseiro'], location: 'Na parte de cima do espelho, em cada roda traseira.', geometry: 'APROXIMADA',
    motion: 'Os pistões saem em sentidos opostos.', receives: 'Pressão hidráulica.', transmits: 'Força às sapatas.',
    levels: ['Um pequeno cilindro com dois êmbolos.', 'Abre as sapatas contra o tambor.', 'A pressão empurra os êmbolos para fora, cada um contra uma sapata.', 'Flexível ou tubo e sapatas.', 'Vazamento nas coifas suja as lonas.', 'Procure umidade na coifa de borracha.', 'Trocar vedação/cilindro com vazamento.'],
    symptoms: ['Fluido no tambor', 'Freio traseiro fraco'], causes: ['Vedação gasta'], care: ['Inspecionar ao trocar as sapatas'], specs: ['frei.sistema'], refs: [R.M243], tags: ['cilindro auxiliar'],
  },
  {
    id: 'frei.freio_mao', name: 'Freio de mão', popular: 'Freio de estacionamento', technical: 'Alavanca central com cabos que acionam as sapatas traseiras',
    system: 'freios', path: ['Freios', 'Comando'], location: 'Alavanca entre os bancos; cabos pelo assoalho.', geometry: 'APROXIMADA',
    motion: 'A alavanca tem catraca.', receives: 'Força da mão.', transmits: 'Tração nos cabos que abrem as sapatas.',
    levels: ['Uma alavanca com catraca.', 'Estaciona o carro sem usar o hidráulico.', 'Cabos puxam a alavanca de cada sapata. A catraca mantém a posição.', 'Cabos, sapatas traseiras.', 'Curso longo: cabo esticado ou lona gasta.', 'Conte os dentes: deve segurar o carro em rampa em 4 a 6 dentes.', 'Regulagem na troca das lonas.'],
    symptoms: ['Curso longo', 'Não segura em rampa'], causes: ['Cabo esticado', 'Lona gasta'], care: ['Regular o cabo'], specs: ['frei.sistema'], refs: [R.M164], tags: ['freio de estacionamento'],
  },
  // --------------------------------------------------------------------------- direção
  {
    id: 'dir.caixa', name: 'Caixa de direção', popular: 'Caixa de direção', technical: 'Caixa de pinhão e cremalheira, mecânica, fixada à travessa',
    system: 'direcao', path: ['Direção', 'Caixa'], location: 'Na parte de trás do cofre, junto à parede corta-fogo.',
    motion: 'A cremalheira desliza horizontalmente.', receives: 'Giro da coluna.', transmits: 'Movimento lateral às barras axiais.',
    levels: ['Um tubo que contém o pinhão e a cremalheira.', 'Converte o giro do volante em movimento lateral das rodas.', 'É direta: sem assistência, o esforço é do motorista. O diâmetro de curva é 10,4 m (MAN PDF 245).', 'Coluna, barras axiais e coifas.', 'Folga e vazamento de graxa.', 'Gire o volante parado e procure folga antes de a roda se mover.', 'Verificar coifas.'],
    symptoms: ['Folga excessiva', 'Ruído ao esterçar'], causes: ['Desgaste do pinhão/cremalheira'], care: ['Verificar coifas'], specs: ['dir.sistema', 'dir.esterco'], refs: [R.M245], tags: ['caixa'],
  },
  {
    id: 'dir.cremalheira', name: 'Cremalheira', popular: 'Cremalheira', technical: 'Barra de aço com dentes em um lado',
    system: 'direcao', path: ['Direção', 'Caixa'], location: 'Dentro da caixa de direção.', geometry: 'APROXIMADA',
    motion: 'Translada para os lados.', receives: 'Giro do pinhão.', transmits: 'Deslocamento às barras axiais.',
    levels: ['Uma barra dentada.', 'Move as barras e as rodas.', 'O pinhão engrena nos dentes e a barra desliza.', 'Pinhão e barras.', 'Folga excessiva.', 'Teste de folga.', 'Lubrificada de fábrica.'],
    symptoms: ['Folga'], causes: ['Desgaste'], care: ['Verificar coifas'], specs: ['dir.sistema'], refs: [R.M245], tags: ['pinhão e cremalheira'],
  },
  {
    id: 'dir.pinhao', name: 'Pinhão da direção', popular: 'Pinhão', technical: 'Engrenagem pequena na ponta da coluna',
    system: 'direcao', path: ['Direção', 'Caixa'], location: 'Dentro da caixa de direção.', geometry: 'APROXIMADA',
    motion: 'Gira com o volante.', receives: 'Giro da coluna.', transmits: 'Deslocamento da cremalheira.',
    levels: ['Uma engrenagem pequena.', 'Gira a cremalheira.', 'Seus dentes engrenam na cremalheira.', 'Coluna e cremalheira.', 'Folga e ruído.', 'Gire o volante sem mover as rodas.', 'Nenhuma.'],
    symptoms: ['Folga'], causes: ['Desgaste'], care: ['—'], specs: ['dir.sistema'], refs: [R.M245], tags: [],
  },
  {
    id: 'dir.coifas', name: 'Coifas da caixa de direção', popular: 'Coifas', technical: 'Foles de borracha nas extremidades da caixa',
    system: 'direcao', path: ['Direção', 'Caixa'], location: 'Nas duas pontas da caixa.', geometry: 'APROXIMADA',
    motion: 'Dobram com a cremalheira.', receives: '—', transmits: '—',
    levels: ['Foles de borracha.', 'Guardam a graxa e impedem entrada de água.', 'Dobram-se conforme as barras se movem.', 'Caixa e barras.', 'Rasgos permitem entrada de sujeira.', 'Procure rachaduras e graxa fora da coifa.', 'Trocar ao primeiro rasgo.'],
    symptoms: ['Graxa vazando'], causes: ['Envelhecimento'], care: ['Inspecionar'], specs: ['dir.sistema'], refs: [R.M245], tags: ['fole'],
  },
  {
    id: 'dir.coluna', name: 'Coluna de direção', popular: 'Coluna', technical: 'Eixo articulado com juntas cardan e seção retrátil de segurança',
    system: 'direcao', path: ['Direção', 'Comando'], location: 'Do volante à caixa de direção, atravessando a parede corta-fogo.', geometry: 'APROXIMADA',
    motion: 'Gira com o volante.', receives: 'Giro do volante.', transmits: 'Giro ao pinhão.',
    levels: ['Um eixo que liga o volante à caixa.', 'Passa o giro do volante ao pinhão.', 'Tem juntas que permitem o desvio angular, e dobra em colisões.', 'Volante e pinhão.', 'Folga na junta e ruído.', 'Gire o volante e procure folga.', 'Nenhuma.'],
    symptoms: ['Folga no volante'], causes: ['Juntas gastas'], care: ['—'], specs: ['dir.sistema'], refs: [R.M245], tags: [],
  },
  {
    id: 'dir.volante', name: 'Volante', popular: 'Volante', technical: 'Volante de duas hastes com aro de poliuretano',
    system: 'direcao', path: ['Direção', 'Comando'], location: 'Frente do motorista.', geometry: 'APROXIMADA',
    motion: 'Gira.', receives: 'Força das mãos.', transmits: 'Giro à coluna.',
    levels: ['O aro que o motorista segura.', 'Comanda a direção.', 'O diâmetro oferece alavanca para vencer a resistência.', 'Coluna.', 'Aro rachado ou frouxo.', 'Verifique folga e centralização.', 'Nenhuma.'],
    symptoms: ['Volante descentralizado'], causes: ['Desalinhamento'], care: ['Alinhar'], specs: ['dir.sistema'], refs: [R.M245], tags: ['direção'],
  },
];
for (const d of unique) add(d);

export const CHASSIS_PARTS: PartInfo[] = out;

// ------------------------------------------------------------------------------------- relações e dependências
const rel = (from: string, to: string, kind: Relation['kind'], label: string, status: Status = 'CONFIRMADA'): Relation => ({ from, to, kind, label, status });
const dep = (blocker: string, blocked: string, why: string, status: Status = 'INFERIDA'): Dependency => ({ blocker, blocked, why, status });

export const CHASSIS_RELATIONS: Relation[] = [
  rel('frei.pedal', 'frei.servo', 'forca', 'O pedal empurra a haste do servofreio', 'CONFIRMADA'),
  rel('frei.servo', 'frei.cilindro_mestre', 'forca', 'Servo amplifica a força e empurra o cilindro mestre'),
  rel('frei.reservatorio', 'frei.cilindro_mestre', 'fluido', 'Reservatório alimenta o cilindro mestre'),
  rel('frei.cilindro_mestre', 'frei.tubulacoes', 'fluido', 'Dois circuitos cruzados saem do cilindro mestre'),
  rel('frei.tubulacoes', 'frei.flexiveis', 'fluido', 'Tubo rígido até a mangueira flexível'),
  rel('frei.flexiveis', 'frei.pinca_e', 'fluido', 'Flexível alimenta a pinça', 'INFERIDA'),
  rel('frei.flexiveis', 'frei.pinca_d', 'fluido', 'Flexível alimenta a pinça', 'INFERIDA'),
  rel('frei.flexiveis', 'frei.cilindro_roda', 'fluido', 'Atrás, o fluido chega aos cilindros de roda', 'INFERIDA'),
  rel('frei.pinca_e', 'frei.pastilhas', 'forca', 'Pinça aperta as pastilhas'),
  rel('frei.pinca_d', 'frei.pastilhas', 'forca', 'Pinça aperta as pastilhas'),
  rel('frei.pastilhas', 'frei.disco_e', 'funcional', 'Atrito pastilha–disco'),
  rel('frei.pastilhas', 'frei.disco_d', 'funcional', 'Atrito pastilha–disco'),
  rel('frei.cilindro_roda', 'frei.sapatas', 'forca', 'Cilindro de roda abre as sapatas'),
  rel('frei.sapatas', 'frei.tambor_te', 'funcional', 'Atrito sapata–tambor'),
  rel('frei.sapatas', 'frei.tambor_td', 'funcional', 'Atrito sapata–tambor'),
  rel('frei.freio_mao', 'frei.sapatas', 'funcional', 'Cabo aciona as sapatas sem usar o hidráulico', 'INFERIDA'),
  rel('dir.volante', 'dir.coluna', 'forca', 'Volante gira a coluna'),
  rel('dir.coluna', 'dir.pinhao', 'forca', 'Coluna gira o pinhão'),
  rel('dir.pinhao', 'dir.cremalheira', 'forca', 'Pinhão desloca a cremalheira'),
  rel('dir.cremalheira', 'dir.barra_axial_e', 'forca', 'Cremalheira empurra a barra axial'),
  rel('dir.cremalheira', 'dir.barra_axial_d', 'forca', 'Cremalheira empurra a barra axial'),
  rel('dir.barra_axial_e', 'dir.terminal_e', 'forca', 'Barra aciona o terminal'),
  rel('dir.barra_axial_d', 'dir.terminal_d', 'forca', 'Barra aciona o terminal'),
  rel('dir.terminal_e', 'susp.manga_e', 'forca', 'Terminal gira a manga de eixo'),
  rel('dir.terminal_d', 'susp.manga_d', 'forca', 'Terminal gira a manga de eixo'),
  rel('susp.amortecedor_de', 'susp.manga_e', 'fisica', 'Amortecedor guia a manga por cima'),
  rel('susp.amortecedor_dd', 'susp.manga_d', 'fisica', 'Amortecedor guia a manga por cima'),
  rel('susp.bandeja_e', 'susp.manga_e', 'fisica', 'Bandeja guia a manga por baixo (pivô esférico)'),
  rel('susp.bandeja_d', 'susp.manga_d', 'fisica', 'Bandeja guia a manga por baixo (pivô esférico)'),
  rel('susp.travessa', 'susp.bandeja_e', 'fisica', 'Bandeja articulada na travessa'),
  rel('susp.travessa', 'susp.bandeja_d', 'fisica', 'Bandeja articulada na travessa'),
  rel('susp.travessa', 'dir.caixa', 'fisica', 'Caixa de direção parafusada na travessa', 'INFERIDA'),
  rel('susp.manga_e', 'susp.cubo_de', 'fisica', 'Cubo montado na manga'),
  rel('susp.manga_d', 'susp.cubo_dd', 'fisica', 'Cubo montado na manga'),
  rel('susp.cubo_de', 'roda.de', 'fisica', 'Roda aparafusada ao cubo (4 parafusos)'),
  rel('susp.cubo_dd', 'roda.dd', 'fisica', 'Roda aparafusada ao cubo (4 parafusos)'),
  rel('susp.cubo_te', 'roda.te', 'fisica', 'Roda aparafusada ao cubo (4 parafusos)'),
  rel('susp.cubo_td', 'roda.td', 'fisica', 'Roda aparafusada ao cubo (4 parafusos)'),
  rel('susp.eixo_torcao', 'susp.cubo_te', 'fisica', 'Braço do eixo suporta o cubo'),
  rel('susp.eixo_torcao', 'susp.cubo_td', 'fisica', 'Braço do eixo suporta o cubo'),
  rel('susp.mola_dd', 'susp.amortecedor_dd', 'fisica', 'Mola enrolada no amortecedor'),
  rel('susp.mola_de', 'susp.amortecedor_de', 'fisica', 'Mola enrolada no amortecedor'),
  rel('frei.disco_e', 'susp.cubo_de', 'fisica', 'Disco aparafusado ao cubo'),
  rel('frei.disco_d', 'susp.cubo_dd', 'fisica', 'Disco aparafusado ao cubo'),
  rel('frei.tambor_te', 'susp.cubo_te', 'fisica', 'Tambor montado no cubo'),
  rel('frei.tambor_td', 'susp.cubo_td', 'fisica', 'Tambor montado no cubo'),
];

export const CHASSIS_DEPS: Dependency[] = [
  dep('roda.de', 'frei.pinca_e', 'A roda cobre a pinça: sai primeiro', 'CONFIRMADA'),
  dep('roda.dd', 'frei.pinca_d', 'A roda cobre a pinça: sai primeiro', 'CONFIRMADA'),
  dep('roda.de', 'frei.disco_e', 'A roda cobre o disco', 'CONFIRMADA'),
  dep('roda.dd', 'frei.disco_d', 'A roda cobre o disco', 'CONFIRMADA'),
  dep('roda.de', 'susp.cubo_de', 'A roda cobre o cubo'),
  dep('roda.dd', 'susp.cubo_dd', 'A roda cobre o cubo'),
  dep('roda.te', 'susp.cubo_te', 'A roda cobre o cubo'),
  dep('roda.td', 'susp.cubo_td', 'A roda cobre o cubo'),
  dep('roda.te', 'frei.tambor_te', 'A roda cobre o tambor'),
  dep('roda.td', 'frei.tambor_td', 'A roda cobre o tambor'),
  dep('frei.pinca_e', 'frei.disco_e', 'A pinça abraça o disco: sai antes'),
  dep('frei.pinca_d', 'frei.disco_d', 'A pinça abraça o disco: sai antes'),
  dep('frei.pinca_e', 'frei.pastilhas', 'As pastilhas ficam dentro da pinça'),
  dep('frei.pinca_d', 'frei.pastilhas', 'As pastilhas ficam dentro da pinça'),
  dep('frei.tambor_te', 'frei.sapatas', 'As sapatas ficam dentro do tambor'),
  dep('frei.tambor_td', 'frei.sapatas', 'As sapatas ficam dentro do tambor'),
  dep('frei.tambor_te', 'frei.cilindro_roda', 'O cilindro de roda fica atrás do tambor'),
  dep('frei.tambor_td', 'frei.cilindro_roda', 'O cilindro de roda fica atrás do tambor'),
  dep('frei.tambor_te', 'frei.espelho_te', 'O espelho fica atrás do tambor'),
  dep('frei.tambor_td', 'frei.espelho_td', 'O espelho fica atrás do tambor'),
  dep('dir.terminal_e', 'susp.manga_e', 'O terminal prende a manga de eixo'),
  dep('dir.terminal_d', 'susp.manga_d', 'O terminal prende a manga de eixo'),
  dep('dir.terminal_e', 'dir.barra_axial_e', 'O terminal está rosqueado na barra: desrosqueia-se antes'),
  dep('dir.terminal_d', 'dir.barra_axial_d', 'O terminal está rosqueado na barra: desrosqueia-se antes'),
];
