// Curso guiado "do zero ao avançado": lições em 3 níveis, cada passo com enquadramento próprio,
// peças em foco, o que olhar, o que experimentar e perguntas rápidas.
// Números vêm do Manual do Proprietário (MAN) e das especificações do projeto; o resto é mecânica geral didática.
import type { SystemId } from '../core/types';

export type Scope =
  | 'carro' | 'raiox' | 'cofre' | 'motor' | 'transmissao' | 'chassi' | 'freios' | 'direcao' | 'fluidos'
  | 'eletrica' | 'escape' | 'alimentacao' | 'bancada';

const ENG: SystemId[] = ['motor', 'distribuicao', 'admissao', 'alimentacao', 'ignicao'];
const AUX: SystemId[] = ['lubrificacao', 'arrefecimento', 'eletrica'];
const TRN: SystemId[] = ['embreagem', 'cambio', 'diferencial', 'semieixos'];
const CHS: SystemId[] = ['suspensao', 'direcao', 'freios', 'rodas'];
export const ALL_SYSTEMS: SystemId[] = ['carroceria', 'estrutura', ...ENG, 'escape', ...AUX, ...TRN, ...CHS];

/** `sys` aparece sólido, `ghost` aparece como vidro e o que não estiver em nenhum fica oculto. */
export const SCOPES: Record<Scope, { sys: SystemId[]; ghost: SystemId[]; body: 'solid' | 'ghost' | 'hidden' }> = {
  carro: { sys: ALL_SYSTEMS.filter(s => s !== 'carroceria'), ghost: [], body: 'solid' },
  raiox: { sys: ALL_SYSTEMS.filter(s => s !== 'carroceria'), ghost: [], body: 'ghost' },
  cofre: { sys: [...ENG, ...AUX, 'estrutura'], ghost: [...TRN, ...CHS, 'escape'], body: 'ghost' },
  motor: { sys: [...ENG, 'lubrificacao', 'arrefecimento'], ghost: ['estrutura', 'escape', 'eletrica'], body: 'hidden' },
  transmissao: { sys: TRN, ghost: ['estrutura', ...ENG, ...AUX], body: 'hidden' },
  chassi: { sys: CHS, ghost: ['estrutura', ...ENG, ...TRN], body: 'hidden' },
  freios: { sys: ['freios', 'rodas'], ghost: ['estrutura', 'suspensao', 'direcao', ...ENG, ...TRN], body: 'hidden' },
  direcao: { sys: ['direcao', 'rodas', 'suspensao'], ghost: ['estrutura', 'freios', ...ENG, ...TRN], body: 'hidden' },
  fluidos: { sys: [...ENG, 'arrefecimento', 'lubrificacao'], ghost: ['estrutura', 'escape', ...TRN], body: 'hidden' },
  eletrica: { sys: ['eletrica', 'ignicao'], ghost: ['estrutura', 'motor', 'distribuicao', 'admissao', 'alimentacao', 'arrefecimento', 'lubrificacao'], body: 'hidden' },
  escape: { sys: ['escape'], ghost: ['estrutura', 'motor', 'rodas', 'suspensao', ...TRN], body: 'hidden' },
  alimentacao: { sys: ['alimentacao', 'admissao'], ghost: ['estrutura', 'motor', 'ignicao', 'distribuicao', 'escape'], body: 'hidden' },
  bancada: { sys: ['motor', 'distribuicao', 'lubrificacao'], ghost: [], body: 'hidden' },
};

export interface Quiz { q: string; o: string[]; a: number; why: string }
export interface Step {
  title: string;
  /** Explicação. **negrito** e quebras de parágrafo (\n\n) são aceitos. */
  text: string;
  /** Peças destacadas em âmbar (sempre visíveis, mesmo num sistema em vidro). */
  focus: string[];
  /** Peças do contexto, sólidas mas sem destaque. */
  also?: string[];
  scope: Scope;
  view: string;
  /** Mesma linguagem de comandos da simulação (rpm:, gear:, clutch:, state:…). */
  action?: string;
  /** O que olhar na tela. */
  look?: string;
  /** Convite para mexer na simulação. */
  tryIt?: string;
  /** Termos novos do passo. */
  terms?: [string, string][];
  quiz?: Quiz;
}
export interface Lesson { id: string; title: string; level: 1 | 2 | 3; mins: number; blurb: string; steps: Step[] }

export const LEVELS: Record<1 | 2 | 3, { title: string; sub: string }> = {
  1: { title: 'Nível 1 · Primeiros passos', sub: 'Para quem nunca abriu um capô' },
  2: { title: 'Nível 2 · Como cada sistema funciona', sub: 'O porquê de cada peça' },
  3: { title: 'Nível 3 · Avançado', sub: 'Números do manual, diagnóstico e manutenção' },
};

const PIST = ['motor.pistao_1', 'motor.pistao_2', 'motor.pistao_3', 'motor.pistao_4'];
const BIEL = ['motor.biela_1', 'motor.biela_2', 'motor.biela_3', 'motor.biela_4'];
const VELAS = ['motor.vela_1', 'motor.vela_2', 'motor.vela_3', 'motor.vela_4'];
const INJ = ['motor.injetor_1', 'motor.injetor_2', 'motor.injetor_3', 'motor.injetor_4'];
const RODAS = ['roda.de', 'roda.dd', 'roda.te', 'roda.td'];
const AMORT_D = ['susp.amortecedor_de', 'susp.amortecedor_dd'];
const MOLA_D = ['susp.mola_de', 'susp.mola_dd'];

export const LESSONS: Lesson[] = [
  // =================================================================== NÍVEL 1
  {
    id: 'conheca', title: 'Conheça o Palio por fora e por dentro', level: 1, mins: 4,
    blurb: 'Um passeio pelas partes que você já vê todo dia, com o nome certo de cada uma.',
    steps: [
      { title: 'O carro inteiro', scope: 'carro', view: 'iso', focus: ['carr.capo', 'carr.teto', 'carr.tampa_traseira'],
        text: 'Este é um **Fiat Palio 1.0 EDX, 1997, cinco portas** (quatro portas laterais mais a tampa traseira). É um carro **monobloco**: a própria carroceria de aço é a estrutura, sem chassi separado.\n\nSão **3,73 m** de comprimento, **1,61 m** de largura e **1,45 m** de altura, com **2,36 m entre os eixos** (MAN PDF 251). O motor fica na frente, de lado (transversal), e puxa as rodas da frente.',
        look: 'Gire o carro com o mouse. Destacados: o capô (cobre o motor), o teto e a tampa traseira (a "quinta porta").',
        terms: [['Monobloco', 'carroceria e estrutura numa peça só'], ['Entre-eixos', 'distância entre o centro da roda dianteira e o da traseira']] },
      { title: 'Portas, vidros e retrovisores', scope: 'carro', view: 'direita', focus: ['carr.porta_dd', 'carr.porta_td', 'carr.retrovisor_d', 'carr.parabrisa'],
        text: 'Cada porta tem um **painel externo**, um **forro interno**, o **vidro** (aqui de manivela) e a fechadura. Os retrovisores são ajustados à mão.\n\nO **para-brisa** é de vidro laminado (duas lâminas com uma película no meio), para não se espalhar em estilhaços num acidente.',
        look: 'A porta dianteira direita e a traseira direita estão em destaque.',
        tryIt: 'Use "Transparente" no painel de Controles do modo Veículo para ver a estrutura por trás das portas.' },
      { title: 'Por dentro: o posto do motorista', scope: 'carro', view: 'interior', focus: ['dir.volante', 'carr.quadro_instrumentos', 'carr.painel', 'emb.pedal', 'frei.pedal', 'motor.pedal_acelerador', 'cam.alavanca'],
        text: 'Do lugar do motorista você alcança tudo o que comanda o carro:\n\n- **Volante**: gira as rodas dianteiras.\n- **Pedais** (da esquerda para a direita): **embreagem**, **freio** e **acelerador**.\n- **Alavanca de câmbio**: escolhe a marcha.\n- **Quadro de instrumentos**: velocímetro, nível de combustível e temperatura do motor (o EDX não tem conta-giros).',
        look: 'Os pedais ficam embaixo do painel, à esquerda do volante.',
        quiz: { q: 'Qual pedal fica mais à esquerda?', o: ['Acelerador', 'Freio', 'Embreagem'], a: 2, why: 'Da esquerda para a direita: embreagem, freio, acelerador. A embreagem é só no pé esquerdo.' } },
      { title: 'Por baixo: o que ninguém vê', scope: 'raiox', view: 'chassi', focus: ['est.assoalho', 'est.longarinas', 'est.soleiras'],
        text: 'Tirando a "casca", aparece o **assoalho** (o piso), as **longarinas** (vigas que correm no sentido do comprimento e absorvem batidas) e as **soleiras** (as bordas sob as portas). O macaco do carro apoia nas longarinas, no ponto marcado com ▼ (MAN PDF 165–166).',
        look: 'A carroceria está em vidro: dá para ver motor, câmbio, rodas e escapamento por baixo.',
        tryIt: 'No modo Veículo, escolha "Modo estrutural" e depois "Inferior" nas Vistas.' },
    ],
  },
  {
    id: 'grupos', title: 'Os grandes grupos do carro', level: 1, mins: 5,
    blurb: 'Cinco "famílias" de peças que explicam quase tudo o que um carro faz.',
    steps: [
      { title: 'Cinco famílias', scope: 'raiox', view: 'chassi', focus: ['motor.bloco'],
        text: 'Quase tudo no carro pertence a uma destas famílias:\n\n1. **Motor**: produz a força.\n2. **Transmissão**: leva a força até as rodas (embreagem, câmbio, diferencial).\n3. **Suspensão e direção**: seguram o carro e deixam você virar.\n4. **Freios**: transformam movimento em calor para parar.\n5. **Elétrica e fluidos**: óleo, água, combustível e eletricidade mantêm tudo funcionando.\n\nNos próximos passos vamos acender cada uma.', look: 'A carroceria virou vidro para você ver o conjunto.' },
      { title: '1 · Motor', scope: 'motor', view: 'motor', focus: ['motor.bloco', 'motor.cabecote', 'motor.virabrequim', ...PIST],
        text: 'O **motor 1.0 (994 cm³)** tem quatro cilindros em linha. Dentro de cada cilindro, um **pistão** sobe e desce empurrado por pequenas explosões de combustível. O vaivém vira giro no **virabrequim**.\n\nÉ ele que entrega **61 cv a 6.000 rpm** e **7,9 daN·m de torque a 3.000 rpm** (MAN PDF 237).', look: 'Bloco, cabeçote, virabrequim e os quatro pistões estão em destaque.',
        terms: [['cm³ (cilindrada)', 'volume total dos cilindros'], ['rpm', 'rotações por minuto do virabrequim'], ['Torque', 'a "força de giro", o que empurra o carro']] },
      { title: '2 · Transmissão', scope: 'transmissao', view: 'cambio', focus: ['emb.disco', 'cam.eixo_primario', 'dif.coroa', 'semi.esquerdo', 'semi.direito'],
        text: 'O motor gira rápido demais e com pouca força para mover o carro parado. A **transmissão** ajusta isso: a **embreagem** conecta e desconecta o motor, o **câmbio** escolhe uma "relação" (marcha), e o **diferencial** reparte o giro entre as duas rodas dianteiras pelos **semieixos**.', look: 'Do disco de embreagem aos semieixos, o caminho do giro está destacado.' },
      { title: '3 · Suspensão e direção', scope: 'chassi', view: 'suspensao', focus: [...AMORT_D, ...MOLA_D, 'dir.cremalheira', 'dir.volante'],
        text: 'A **suspensão** (molas e amortecedores) mantém os pneus no chão e absorve os buracos. A **direção** de **pinhão e cremalheira** converte o giro do volante em movimento lateral que vira as rodas da frente.', look: 'Molas, amortecedores, cremalheira e volante.' },
      { title: '4 · Freios', scope: 'freios', view: 'freios', focus: ['frei.pedal', 'frei.servo', 'frei.cilindro_mestre', 'frei.pinca_e', 'frei.disco_e', 'frei.tambor_te'],
        text: 'Na frente há **discos** apertados por **pinças**; atrás, **tambores** com **sapatas** que abrem por dentro. Você empurra o pedal, o **servofreio** multiplica a força e o **cilindro mestre** manda **fluido** sob pressão para as rodas.', look: 'Disco e pinça à frente, tambor atrás, e o caminho do pedal até eles.' },
      { title: '5 · Elétrica e fluidos', scope: 'cofre', view: 'cofre', focus: ['ele.bateria', 'motor.alternador', 'ele.ecu', 'arr.radiador', 'motor.filtro_oleo', 'comb.tanque'],
        text: 'A **bateria** dá a partida e o **alternador** a recarrega com o motor ligado. A **central de injeção (ECU)** é o "cérebro" que decide quanto combustível injetar. Três fluidos circulam: **óleo** (lubrifica), **líquido de arrefecimento** (resfria) e **combustível** (alimenta).', look: 'Bateria, alternador, central, radiador, filtro de óleo e tanque.' },
    ],
  },
  {
    id: 'energia', title: 'O caminho da energia', level: 1, mins: 5,
    blurb: 'Do tanque até o pneu: como a gasolina vira movimento.',
    steps: [
      { title: 'Tudo começa no tanque', scope: 'alimentacao', view: 'chassi', focus: ['comb.tanque', 'comb.bomba', 'comb.filtro', 'comb.linhas'],
        text: 'O **tanque** guarda **48 litros** (reserva de 5 a 7 L, MAN PDF 253). Dentro dele uma **bomba elétrica** empurra a gasolina por **tubulações** até o motor, passando por um **filtro** que segura sujeira.', look: 'Tanque atrás, bomba dentro dele, filtro e linhas até a frente.', action: 'state:ignicao' },
      { title: 'Combustível e ar se encontram', scope: 'alimentacao', view: 'motor', focus: ['motor.flauta', ...INJ, 'motor.corpo_borboleta', 'motor.coletor_admissao'],
        text: 'O ar entra pelo **filtro de ar**, passa pelo **corpo de borboleta** (a "válvula" que o pedal do acelerador abre) e segue pelo **coletor de admissão**. Na entrada de cada cilindro, um **injetor** borrifa gasolina. A mistura ar + combustível vai para dentro do cilindro.', look: 'Corpo de borboleta, coletor, flauta de combustível e os 4 injetores.' },
      { title: 'A explosão', scope: 'motor', view: 'motor', focus: [...VELAS, ...PIST, 'motor.bobina_14', 'motor.bobina_23'],
        text: 'No cilindro, o pistão comprime a mistura e a **vela** solta uma faísca. A mistura queima rápido, a pressão sobe e **empurra o pistão para baixo**. É a única parte do ciclo que "produz" força; o resto do tempo o motor gasta energia só para continuar girando.', look: 'Velas, pistões e as duas bobinas que fazem a faísca.', action: 'ghost:motor.bloco,motor.cabecote,motor.tampa_valvulas,motor.coletor_admissao,motor.coletor_escape;state:lenta;slow:0.25' },
      { title: 'Do pistão ao volante', scope: 'motor', view: 'motor', focus: [...BIEL, 'motor.virabrequim', 'motor.volante'],
        text: 'A **biela** liga cada pistão ao **virabrequim**, que transforma o sobe-e-desce em giro. O **volante do motor** (um disco pesado na ponta) guarda energia entre uma explosão e outra, suavizando o giro.', look: 'Bielas, virabrequim e volante.', action: 'slow:0.25' },
      { title: 'Embreagem, câmbio e rodas', scope: 'transmissao', view: 'cambio', focus: ['emb.disco', 'cam.eixo_primario', 'cam.eixo_secundario', 'dif.coroa', 'semi.esquerdo', 'semi.direito'],
        text: 'O giro passa do volante ao **disco de embreagem**, ao **eixo primário** do câmbio, às engrenagens da marcha escolhida, ao **eixo secundário**, ao **diferencial** e, por fim, pelos **semieixos** às **rodas dianteiras**.', look: 'A cadeia inteira em destaque.', action: 'gear:2;clutch:0;state:movimento', tryIt: 'Aperte "Em movimento" e depois mude a marcha e a embreagem no painel de baixo.' },
      { title: 'Chegou ao asfalto', scope: 'raiox', view: 'iso', focus: ['roda.de', 'roda.dd'],
        text: 'O pneu transforma o giro em **tração** pelo atrito com o chão. No Palio, só as rodas da frente recebem força: é **tração dianteira**. Em 1ª marcha a relação total é 4,091 × 4,357 ≈ **17,8**: o torque do motor chega às rodas multiplicado quase 18 vezes (menos as perdas).', look: 'As rodas dianteiras giram com o carro em movimento.', action: 'state:movimento',
        quiz: { q: 'Qual eixo do Palio recebe a força do motor?', o: ['Dianteiro', 'Traseiro', 'Os dois'], a: 0, why: 'O Palio é tração dianteira: motor e câmbio ficam na frente e acionam as rodas dianteiras.' } },
    ],
  },
  {
    id: 'cofre', title: 'Debaixo do capô: o que é cada coisa', level: 1, mins: 5,
    blurb: 'Abra o capô sem medo: o que verificar toda semana e o que é perigoso mexer.',
    steps: [
      { title: 'Capô aberto', scope: 'cofre', view: 'cofre', focus: ['motor.bloco', 'motor.filtro_ar', 'ele.bateria', 'arr.radiador'],
        text: 'O compartimento do motor (**cofre**) parece confuso, mas dá para se orientar por quatro âncoras: o **motor** no meio, o **filtro de ar** do lado direito, a **bateria** do lado esquerdo e o **radiador** na frente (MAN PDF 201).', look: 'As quatro âncoras destacadas.' },
      { title: 'Olhos de verificação semanal', scope: 'cofre', view: 'cofre', focus: ['lub.vareta', 'arr.reservatorio', 'frei.reservatorio', 'ele.bateria'],
        text: 'Quatro coisas que você pode conferir sozinho:\n\n- **Vareta de óleo**: nível entre o mínimo e o máximo, com o motor frio e o carro plano.\n- **Reservatório de expansão**: nível do líquido de arrefecimento (nunca abra quente).\n- **Reservatório do fluido de freio**: nível entre as marcas, fluido **DOT 4**.\n- **Bateria**: terminais limpos e apertados.', look: 'Cada item em destaque.',
        quiz: { q: 'Por que não se abre o reservatório de arrefecimento com o motor quente?', o: ['O líquido está pressurizado e pode esguichar', 'A tampa trava', 'Fica sem água'], a: 0, why: 'O circuito trabalha sob pressão e acima de 80 °C: o líquido pode esguichar e queimar.' } },
      { title: 'Ar e correias', scope: 'cofre', view: 'motor', focus: ['motor.filtro_ar', 'motor.duto_ar', 'motor.correia_alternador', 'motor.tampa_correia'],
        text: 'O **filtro de ar** impede que poeira entre nos cilindros; a troca é a cada **40.000 km** junto com velas e filtro de combustível (MAN PDF 195–197). A **correia do alternador** aciona o alternador, e a **correia dentada** (atrás da tampa) sincroniza o motor; esta deve ser trocada a cada **60.000 km**.', look: 'Filtro, duto de ar, correia do alternador e a tampa da correia dentada.' },
      { title: 'Fusíveis e central', scope: 'cofre', view: 'cofre', focus: ['ele.central_fusiveis', 'ele.rele_duplo', 'ele.ecu'],
        text: 'A **central de fusíveis** protege os circuitos: fusível queimado = peça que "morreu" de uma vez. O **relé duplo** liga a injeção e a bomba de combustível, e a **ECU** (central de injeção/ignição IAW-1G7) comanda o motor.', look: 'Caixa de fusíveis, relé e central de injeção.' },
    ],
  },
  {
    id: 'dirigir', title: 'Dirija e aprenda: partida, arrancada e frenagem', level: 1, mins: 8,
    blurb: 'Dê a partida, engate, acelere e freie vendo as peças que trabalham a cada ação.',
    steps: [
      { title: 'Controles do teclado', scope: 'raiox', view: 'iso', focus: [],
        text: 'Aqui você dirige o carro. Os comandos também estão no painel de baixo, mas o teclado deixa mais natural:\n\n- **E**: liga e desliga o motor\n- **↑ / W**: acelerar · **↓ / S**: frear\n- **← → / A D**: esterçar\n- **Shift**: segurar a embreagem\n- **0** ponto morto, **1–5** marchas, **R** ré',
        look: 'Abaixo da tela aparece "Em ação agora": as peças que estão trabalhando a cada instante, destacadas no 3D.', tryIt: 'Aperte E e observe a lista "Em ação agora".', action: 'state:desligado;gear:N' },
      { title: 'Ligando a chave', scope: 'raiox', view: 'cofre', focus: ['ele.bateria', 'ele.cabos_bateria', 'motor.motor_partida', 'motor.volante'],
        text: 'Ao girar a chave, a **bateria** manda uma corrente enorme pelo cabo grosso até o **motor de partida**. Ele engrena numa coroa dentada do **volante** e gira o motor até pegar. A bomba de combustível e a ECU ligam logo antes.', look: 'Bateria, cabos, motor de partida e volante.', action: 'state:partida', tryIt: 'Aperte "Partida" no painel ou a tecla E.',
        terms: [['Marcha lenta', 'motor ligado sem acelerar (aqui ≈ 850 rpm)']] },
      { title: 'Arrancando', scope: 'raiox', view: 'iso', focus: ['emb.pedal', 'emb.disco', 'cam.alavanca', 'roda.de', 'roda.dd'],
        text: 'Receita da arrancada: **pise a embreagem** até o fim, **engate a 1ª**, acelere um pouco e **solte a embreagem devagar**. O disco vai "patinando" até acoplar ao volante e o carro se move. Solte rápido demais e o motor **apaga**.', look: 'Pedal de embreagem, disco, alavanca e rodas.', action: 'state:lenta;clutch:1;gear:1;clutchRamp', tryIt: 'Tente você: segure Shift, aperte 1, acelere com ↑ e vá soltando Shift.' },
      { title: 'Acelerando e trocando marcha', scope: 'raiox', view: 'iso', focus: ['motor.corpo_borboleta', 'cam.alavanca', 'cam.sincronizador_12'],
        text: 'O pedal abre a **borboleta**: entra mais ar e a ECU injeta mais gasolina. Com a rotação alta, **pise a embreagem, mude para a marcha seguinte e solte**. O **sincronizador** iguala as rotações para as engrenagens encaixarem sem arranhar.', look: 'Borboleta, alavanca e sincronizador.', tryIt: 'Acelere até ~3.000 rpm, segure Shift, aperte 2 e solte Shift.', action: 'state:acelerando',
        quiz: { q: 'Para que serve pisar a embreagem ao trocar de marcha?', o: ['Desconectar o motor do câmbio por um instante', 'Aumentar a rotação', 'Frear'], a: 0, why: 'A embreagem separa o motor do câmbio, aliviando as engrenagens para o encaixe da próxima marcha.' } },
      { title: 'Frenagem', scope: 'freios', view: 'freios', focus: ['frei.pedal', 'frei.servo', 'frei.cilindro_mestre', 'frei.pinca_e', 'frei.pinca_d', 'frei.pastilhas'],
        text: 'Ao pisar no freio, o **servofreio** (que usa a depressão do motor) multiplica a força do pé, o **cilindro mestre** pressuriza o fluido e as **pinças** apertam as **pastilhas** contra os **discos**. O atrito transforma movimento em **calor**.', look: 'Todo o caminho do pedal até a roda.', action: 'state:movimento;gear:3;clutch:0;rpm:2500', tryIt: 'Acelere um pouco e segure ↓ para frear; observe a velocidade cair.' },
      { title: 'Curva', scope: 'direcao', view: 'suspensao', focus: ['dir.volante', 'dir.coluna', 'dir.cremalheira', 'dir.terminal_e', 'dir.terminal_d'],
        text: 'Girando o volante, a **coluna** gira o **pinhão**, que desloca a **cremalheira** para o lado. Ela empurra os **terminais** e vira as duas rodas. A roda de dentro vira mais que a de fora (geometria de Ackermann), e o **diferencial** deixa a roda de fora girar mais rápido.', look: 'Volante, coluna, cremalheira e terminais.', action: 'steer:0.8', tryIt: 'Use ← e → para esterçar.' },
    ],
  },

  // =================================================================== NÍVEL 2
  {
    id: 'quatro-tempos', title: 'O motor de quatro tempos', level: 2, mins: 8,
    blurb: 'Admissão, compressão, expansão e escape: o ciclo que move o carro.',
    steps: [
      { title: 'O conjunto móvel', scope: 'motor', view: 'motor', focus: ['motor.pistao_1', 'motor.biela_1', 'motor.virabrequim'],
        text: 'O pistão sobe e desce dentro do cilindro; a **biela** liga o pistão ao **moente** do **virabrequim** e transforma o vaivém em rotação. No 1.0 do Palio cada pistão percorre **54,8 mm** num cilindro de **76 mm** de diâmetro (MAN PDF 237).', look: 'Cilindro 1 em destaque; o bloco e o cabeçote ficam transparentes.', action: 'ghost:motor.bloco,motor.cabecote,motor.tampa_valvulas,motor.coletor_admissao,motor.coletor_escape;rpm:120;slow:0.25',
        terms: [['PMS / PMI', 'ponto morto superior / inferior: os extremos do curso do pistão']] },
      { title: '1º tempo: admissão', scope: 'motor', view: 'motor', focus: ['motor.valvulas_admissao', 'motor.pistao_1'], action: 'crank:20',
        text: 'O pistão desce com a **válvula de admissão aberta** e a mistura ar + combustível entra no cilindro. No diagrama do MAN a admissão abre **9° antes do PMS** e fecha **29,5° depois do PMI**, aproveitando a inércia do ar.', look: 'A válvula de admissão aberta e o pistão descendo.', tryIt: 'Use "Ângulo manual do virabrequim" no painel para andar pelo ciclo.' },
      { title: '2º tempo: compressão', scope: 'motor', view: 'motor', focus: ['motor.pistao_1'], action: 'crank:280',
        text: 'Válvulas fechadas, o pistão sobe e **comprime** a mistura até **1/9,35** do volume (taxa de compressão 9,35:1). Comprimida, a mistura queima com mais força.', look: 'Pistão subindo com as duas válvulas fechadas.' },
      { title: '3º tempo: combustão e expansão', scope: 'motor', view: 'motor', focus: ['motor.vela_1', 'motor.pistao_1'], action: 'crank:380',
        text: 'Perto do PMS a **vela** solta a faísca. A pressão dos gases queimados **empurra o pistão para baixo**. É o único tempo que produz trabalho.', look: 'A vela e o pistão sendo empurrado.' },
      { title: '4º tempo: escape', scope: 'motor', view: 'motor', focus: ['motor.valvulas_escape', 'motor.coletor_escape'], action: 'crank:600',
        text: 'A **válvula de escape** abre **38,5° antes do PMI** e o pistão empurra os gases queimados para o **coletor de escape**; fecha no PMS (0°).', look: 'Válvula de escape aberta e coletor de escape.' },
      { title: 'Os quatro cilindros juntos', scope: 'motor', view: 'motor', focus: ['motor.virabrequim', 'motor.comando'], action: 'free;rpm:200;slow:0.25',
        text: 'Cada cilindro completa um ciclo a cada **720°** (duas voltas do virabrequim). A **ordem de ignição é 1-3-4-2** (MAN PDF 238): há uma combustão a cada 180°, o que deixa o giro suave. Os moentes 1 e 4 ficam juntos; 2 e 3, no lado oposto.', look: 'Veja as barras de ciclo dos 4 cilindros no painel de baixo.',
        quiz: { q: 'Quantas voltas do virabrequim um cilindro leva para fazer os 4 tempos?', o: ['1', '2', '4'], a: 1, why: 'Dois tempos por volta: os 4 tempos levam 720°, ou seja, duas voltas completas.' } },
      { title: 'O comando gira na metade', scope: 'motor', view: 'motor', focus: ['motor.correia_dentada', 'motor.engrenagem_comando', 'motor.engrenagem_virabrequim'], action: 'rpm:300',
        text: 'A engrenagem do **comando de válvulas** tem o **dobro de dentes** da do virabrequim: dá **uma volta a cada duas** do virabrequim. Assim cada válvula abre uma só vez por ciclo. A **correia dentada** mantém os dois sincronizados.', look: 'Correia e as duas engrenagens.' },
    ],
  },
  {
    id: 'injecao', title: 'Injeção eletrônica IAW-1G7', level: 2, mins: 7,
    blurb: 'Como a central decide quanto combustível injetar e quando soltar a faísca.',
    steps: [
      { title: 'A central', scope: 'eletrica', view: 'cofre', focus: ['ele.ecu', 'ele.rele_duplo'], action: 'flow:eletrica;state:lenta',
        text: 'A central **IAW-1G7** (35 vias) comanda **injeção e ignição juntas**. Ela lê os sensores, calcula e decide quanto combustível injetar e quando soltar a faísca (MAN PDF 238).', look: 'Central e relé duplo.' },
      { title: 'Os sensores', scope: 'alimentacao', view: 'motor', focus: ['motor.sensor_rotacao', 'motor.map', 'motor.tps', 'motor.sensor_temperatura', 'esc.sonda_lambda'],
        text: 'São os "sentidos" do motor:\n\n- **Rotação** (roda fônica): quão rápido gira.\n- **MAP**: pressão de ar no coletor (carga).\n- **TPS**: posição da borboleta (o pé do motorista).\n- **Temperatura da água** e do ar.\n- **Sonda lambda**: oxigênio no escape.', look: 'Cada sensor em destaque.' },
      { title: 'Combustível sob pressão', scope: 'alimentacao', view: 'motor', focus: ['comb.bomba', 'motor.flauta', 'motor.regulador_pressao', ...INJ], action: 'flow:combustivel',
        text: 'A bomba imersa no tanque mantém **3 bar** na **flauta** (o tubo que reparte aos injetores). Os 4 injetores abrem em **dois bancos**: 1-4 e 2-3 (semi-sequencial). A central varia o **tempo de abertura**: quanto mais tempo aberto, mais combustível.', look: 'Bomba, flauta, regulador e injetores.' },
      { title: 'Malha fechada', scope: 'escape', view: 'chassi', focus: ['esc.sonda_lambda', 'esc.catalisador'], action: 'flow:escape',
        text: 'A **sonda lambda** mede o oxigênio que sobra no escape e avisa a central. Ela corrige a injeção para manter a mistura perto da proporção ideal (**estequiométrica**), em que o **catalisador de 3 vias** funciona melhor.', look: 'Sonda antes do catalisador.' },
      { title: 'Ignição', scope: 'motor', view: 'motor', focus: ['motor.bobina_14', 'motor.bobina_23', ...VELAS],
        text: 'Duas **bobinas duplas**: cada uma solta faísca em **dois cilindros ao mesmo tempo** (1-4 e 2-3). Num deles a mistura está comprimida (faísca útil); no outro é fim de escape (**faísca perdida**). Não há distribuidor.', look: 'As duas bobinas e as quatro velas.' },
    ],
  },
  {
    id: 'lubrificacao', title: 'Lubrificação: o óleo do motor', level: 2, mins: 6,
    blurb: 'Para onde vai o óleo e por que ele protege o motor.',
    steps: [
      { title: 'Reservatório e captação', scope: 'fluidos', view: 'motor', focus: ['motor.carter', 'motor.pescador'], action: 'ghost:motor.bloco,motor.cabecote,motor.carter;flow:lubrificacao;state:lenta',
        text: 'O óleo fica no **cárter**, embaixo do motor: **3,2 L** (3,5 L com filtro) de **SELENIA 20W50** (MAN PDF 253, 255). O **pescador** (tubo com tela) aspira do fundo.', look: 'Cárter e pescador.' },
      { title: 'Bomba e filtro', scope: 'fluidos', view: 'motor', focus: ['motor.bomba_oleo', 'motor.filtro_oleo'],
        text: 'A **bomba de engrenagens**, com válvula limitadora de pressão (MAN PDF 240), empurra o óleo pelo **filtro**, que retém partículas de metal e fuligem. Trocar óleo e filtro: **a cada 20.000 km ou 18 meses**.', look: 'Bomba e filtro de óleo.' },
      { title: 'Galerias e mancais', scope: 'fluidos', view: 'motor', focus: ['lub.galerias', 'motor.bronzinas', 'motor.virabrequim'],
        text: 'A **galeria principal** distribui o óleo para os **mancais** do virabrequim e, por furos internos, para as bielas. Um filme fino de óleo separa as **bronzinas** dos munhões: metal nunca toca metal.', look: 'Galerias, bronzinas e virabrequim.' },
      { title: 'Cabeçote e retorno', scope: 'fluidos', view: 'motor', focus: ['motor.comando', 'motor.tuchos', 'lub.vareta'],
        text: 'Uma derivação sobe ao cabeçote e lubrifica **comando** e **tuchos**; o óleo volta ao cárter por gravidade. A **vareta** mede o nível. Pressão de óleo baixa é emergência: desligue o motor.', look: 'Comando, tuchos e vareta.',
        quiz: { q: 'A luz de pressão de óleo acendeu com o carro andando. O que fazer?', o: ['Continuar e olhar depois', 'Parar e desligar o motor', 'Acelerar mais'], a: 1, why: 'Sem pressão de óleo o motor trabalha sem lubrificação e pode fundir em minutos.' } },
    ],
  },
  {
    id: 'arrefecimento', title: 'Arrefecimento: o líquido que esfria', level: 2, mins: 6,
    blurb: 'Como o motor se mantém na temperatura certa.',
    steps: [
      { title: 'Por que esfriar', scope: 'fluidos', view: 'cofre', focus: ['arr.radiador', 'motor.bomba_agua', 'arr.termostato'], action: 'state:lenta;flow:arrefecimento',
        text: 'Só uma parte da energia do combustível vira movimento. Boa parte vira **calor**, que o **líquido de arrefecimento** (6,6 L, MAN PDF 253) leva do motor até o **radiador**. A **bomba d\'água** faz o líquido circular.', look: 'Radiador, bomba d\'água e termostato.' },
      { title: 'Termostato: aquecer rápido, depois controlar', scope: 'fluidos', view: 'cofre', focus: ['arr.termostato', 'arr.mangueira_superior', 'arr.mangueira_inferior'],
        text: 'Com o motor frio o **termostato** fica fechado e o líquido só circula dentro do motor, que esquenta mais depressa. Ao chegar na temperatura de trabalho, ele abre e o líquido passa pelo radiador. Aqui, a simulação usa ≈ 87 °C (valor ilustrativo).', look: 'Termostato e mangueiras superior e inferior.', tryIt: 'Ligue o motor e acompanhe a temperatura no painel "Simulação" do modo Fluidos.' },
      { title: 'Ventoinha e reservatório', scope: 'fluidos', view: 'cofre', focus: ['arr.ventoinha', 'arr.interruptor_termico', 'arr.reservatorio'],
        text: 'Parado no trânsito não há vento passando pelo radiador. O **eletroventilador** liga sozinho, comandado pelo **interruptor térmico**. O **reservatório de expansão** acomoda a dilatação do líquido quente e guarda a reserva.', look: 'Ventoinha, interruptor térmico e reservatório.' },
      { title: 'O aquecedor da cabine', scope: 'fluidos', view: 'cofre', focus: ['arr.aquecedor', 'arr.mangueiras_aquecedor'],
        text: 'O aquecimento do ar da cabine usa **o mesmo líquido quente**: duas mangueiras levam o líquido a um pequeno radiador (o **aquecedor**) atrás do painel.', look: 'Aquecedor e suas mangueiras.',
        quiz: { q: 'O que o termostato faz com o motor frio?', o: ['Mantém fechado para o motor aquecer mais rápido', 'Liga a ventoinha', 'Esvazia o radiador'], a: 0, why: 'Fechado, o líquido não vai ao radiador e o motor chega mais rápido à temperatura ideal.' } },
    ],
  },
  {
    id: 'embreagem', title: 'A embreagem', level: 2, mins: 6,
    blurb: 'A peça que liga e desliga o motor do câmbio.',
    steps: [
      { title: 'Acoplada (pedal solto)', scope: 'transmissao', view: 'embreagem', focus: ['emb.plato', 'emb.disco', 'motor.volante'], action: 'ghost:cam.carcaca;clutch:0;gear:N;rpm:900',
        text: 'A **mola diafragma** empurra a placa de pressão do **platô** contra o **disco**, que fica prensado no **volante**. O atrito faz o disco, e o eixo primário do câmbio preso a ele, girarem junto com o motor.', look: 'Platô, disco e volante.' },
      { title: 'Pisando no pedal', scope: 'transmissao', view: 'embreagem', focus: ['emb.pedal', 'emb.cabo', 'emb.garfo', 'emb.rolamento', 'emb.mola_diafragma'], action: 'clutch:0.5',
        text: 'O pedal puxa o **cabo**, que movimenta o **garfo**, que empurra o **rolamento de encosto** contra os dedos da mola diafragma. Os dedos funcionam como alavanca e **aliviam a placa de pressão**. O acionamento por cabo é uma dedução (INFERIDA).', look: 'A cadeia do pedal ao rolamento.', tryIt: 'Arraste "Pedal da embreagem" e veja o rolamento avançar.' },
      { title: 'Desacoplada (pedal no fundo)', scope: 'transmissao', view: 'embreagem', focus: ['emb.disco', 'cam.eixo_primario'], action: 'clutch:1',
        text: 'Sem pressão, o disco se separa do volante: o motor continua girando, mas o **torque deixa de chegar ao câmbio**. É isso que permite trocar de marcha e parar o carro sem desligar o motor.', look: 'Há uma folga entre disco e volante.' },
      { title: 'Reacoplamento progressivo', scope: 'transmissao', view: 'embreagem', focus: ['emb.disco', 'emb.plato'], action: 'gear:1;clutchRamp',
        text: 'Soltando o pedal, a força de aperto volta aos poucos: o disco **patina**, a diferença de rotação diminui e o conjunto se acopla. O Palio tem embreagem **auto-regulável**, sem curso morto no pedal (MAN PDF 241).', look: 'Capacidade de torque subindo no painel.',
        quiz: { q: 'O que acontece se soltar a embreagem de uma vez em 1ª marcha?', o: ['O motor pode apagar', 'O carro acelera forte', 'Nada'], a: 0, why: 'O acoplamento brusco "puxa" o motor para a rotação das rodas (parada) e ele apaga.' } },
    ],
  },
  {
    id: 'cambio', title: 'O câmbio e as marchas', level: 2, mins: 7,
    blurb: 'Dois eixos, vários pares de engrenagens e sincronizadores.',
    steps: [
      { title: 'Dois eixos', scope: 'transmissao', view: 'cambio', focus: ['cam.eixo_primario', 'cam.eixo_secundario'], action: 'ghost:cam.carcaca;gear:N;clutch:0;rpm:1200',
        text: 'O **eixo primário** recebe o giro do disco de embreagem; o **secundário** entrega o giro ao pinhão do diferencial. Entre eles há um **par de engrenagens para cada marcha**.', look: 'Os dois eixos paralelos.' },
      { title: 'Sempre engrenadas', scope: 'transmissao', view: 'cambio', focus: ['cam.engrenagens_1', 'cam.engrenagens_2', 'cam.engrenagens_3'],
        text: 'Os pares **giram o tempo todo**; as engrenagens do secundário giram soltas até um **sincronizador** prendê-las ao eixo. Só a marcha engatada transmite força.', look: 'As engrenagens da 1ª, 2ª e 3ª.' },
      { title: 'Engatando a 1ª', scope: 'transmissao', view: 'cambio', focus: ['cam.sincronizador_12', 'cam.engrenagens_1'], action: 'clutch:1;gear:1;clutch:0',
        text: 'A **luva do sincronizador 1-2** desliza, iguala as rotações pelo anel cônico e trava a engrenagem da 1ª no eixo. Relação **4,091**: o secundário gira 4,091 vezes mais devagar, com mais torque.', look: 'A luva do sincronizador junto à engrenagem da 1ª.', tryIt: 'Teste todas as marchas no seletor "H" do painel.' },
      { title: 'Engatando a 5ª', scope: 'transmissao', view: 'cambio', focus: ['cam.sincronizador_5', 'cam.engrenagens_5'], action: 'clutch:1;gear:5;clutch:0',
        text: 'Na 5ª a relação é **0,971**: o secundário gira um pouco mais rápido que o primário (sobremarcha leve). É a marcha de estrada: rotação baixa, consumo menor.', look: 'Sincronizador e engrenagem da 5ª.' },
      { title: 'Ré', scope: 'transmissao', view: 'cambio', focus: ['cam.engrenagens_re'], action: 'clutch:1;gear:R;clutch:0',
        text: 'Na ré, uma **engrenagem intermediária** inverte o sentido de giro do secundário. Relação **3,909**. Engate a ré só com o carro parado (MAN PDF 144).', look: 'Engrenagem de ré.',
        quiz: { q: 'Qual marcha tem mais "força" e menos velocidade?', o: ['1ª', '3ª', '5ª'], a: 0, why: 'A 1ª tem a maior relação (4,091): multiplica mais o torque, mas limita a velocidade.' } },
    ],
  },
  {
    id: 'diferencial', title: 'Diferencial e semieixos', level: 2, mins: 5,
    blurb: 'Como as duas rodas giram em velocidades diferentes na curva.',
    steps: [
      { title: 'Pinhão e coroa', scope: 'transmissao', view: 'cambio', focus: ['dif.pinhao', 'dif.coroa'], action: 'ghost:cam.carcaca;gear:2;clutch:0',
        text: 'O **pinhão** de 14 dentes, no eixo secundário, aciona a **coroa** de 61 dentes: **redução final 4,357** (MAN PDF 242). É uma segunda multiplicação de torque, depois da marcha.', look: 'Pinhão e coroa.' },
      { title: 'Em linha reta', scope: 'transmissao', view: 'cambio', focus: ['dif.caixa', 'dif.satelites', 'dif.planetarias'], action: 'steer:0',
        text: 'A caixa do diferencial gira com a coroa e leva os **satélites**, que não giram sobre o próprio eixo. As duas **planetárias** e os semieixos giram iguais.', look: 'Caixa, satélites e planetárias.' },
      { title: 'Na curva', scope: 'transmissao', view: 'cambio', focus: ['dif.satelites', 'semi.esquerdo', 'semi.direito'], action: 'steer:0.8',
        text: 'A roda de fora percorre um arco maior. Os satélites passam a **girar sobre o próprio eixo**, acelerando uma planetária e atrasando a outra. O torque continua dividido igualmente (diferencial aberto).', look: 'Satélites girando.', tryIt: 'Esterce no painel e compare as rotações das rodas.' },
      { title: 'Semieixos e juntas homocinéticas', scope: 'transmissao', view: 'chassi', focus: ['semi.esquerdo', 'semi.direito', 'semi.homocineticas', 'semi.coifas'],
        text: 'Os **semieixos** levam o giro às rodas, que sobem, descem e esterçam. As **juntas homocinéticas** transmitem giro mesmo com ângulo, e as **coifas** de borracha guardam a graxa. Coifa rasgada: graxa sai e a junta quebra.', look: 'Semieixos, juntas e coifas.' },
    ],
  },
  {
    id: 'freios', title: 'Freios', level: 2, mins: 7,
    blurb: 'Disco na frente, tambor atrás e circuitos em X.',
    steps: [
      { title: 'Do pedal ao fluido', scope: 'freios', view: 'freios', focus: ['frei.pedal', 'frei.servo', 'frei.cilindro_mestre', 'frei.reservatorio'], action: 'state:movimento;gear:3;clutch:0;rpm:2500',
        text: 'O pedal empurra o **servofreio** de 8" (uma câmara que usa a depressão do motor para ajudar) e este o **cilindro mestre**, que pressuriza o **fluido DOT 4** (MAN PDF 243, 255). O fluido não comprime: transmite a força por tubos até as rodas.', look: 'Pedal, servo, cilindro mestre e reservatório.' },
      { title: 'Circuitos em X', scope: 'freios', view: 'chassi', focus: ['frei.tubulacoes', 'frei.flexiveis'],
        text: 'Há **dois circuitos independentes** e cruzados: dianteira esquerda + traseira direita, e dianteira direita + traseira esquerda. Se um vaza, o outro ainda freia, em diagonal. O EDX **não tem ABS**.', look: 'Tubulações e flexíveis.' },
      { title: 'Disco e pinça (frente)', scope: 'freios', view: 'freios', focus: ['frei.pinca_e', 'frei.disco_e', 'frei.pastilhas'], action: 'brakeOn',
        text: 'A **pinça flutuante** aperta duas **pastilhas** contra o **disco** que gira com a roda. Como ela desliza em guias, o pistão empurra um lado e a reação puxa o outro. Disco ventila bem o calor: a frente faz cerca de 70% da frenagem.', look: 'Pinça, pastilhas e disco.', tryIt: 'Pise o freio (↓) com o carro em movimento. Verifique as pastilhas a cada 20.000 km.' },
      { title: 'Tambor e sapatas (trás)', scope: 'freios', view: 'freios', focus: ['frei.tambor_te', 'frei.sapatas', 'frei.cilindro_roda'],
        text: 'Atrás, o **cilindro de roda** abre duas **sapatas** por dentro do **tambor**. Elas se autocentram: o próprio giro ajuda a pressioná-las. Tambor é protegido da água e barato, mas dissipa menos calor.', look: 'Tambor, sapatas e cilindro de roda.' },
      { title: 'Freio de mão', scope: 'freios', view: 'inferior', focus: ['frei.freio_mao'],
        text: 'O **freio de mão** é mecânico: um cabo aciona as sapatas traseiras sem usar o fluido. Serve para estacionar e para uma emergência se o hidráulico falhar.', look: 'Mecanismo do freio de mão.',
        quiz: { q: 'Qual eixo faz a maior parte da frenagem?', o: ['Dianteiro', 'Traseiro', 'Igual'], a: 0, why: 'Na frenagem o peso vai para a frente, aumentando a aderência dos pneus dianteiros.' } },
    ],
  },
  {
    id: 'mcpherson', title: 'Suspensão McPherson e eixo de torção', level: 2, mins: 6,
    blurb: 'Molas, amortecedores e o que acontece num buraco.',
    steps: [
      { title: 'O conjunto dianteiro', scope: 'chassi', view: 'suspensao', focus: ['susp.amortecedor_dd', 'susp.mola_dd', 'susp.bandeja_d', 'susp.manga_d'], action: 'bump:0',
        text: 'No **McPherson** o **amortecedor** é parte da estrutura: guia a **manga de eixo** por cima, enquanto a **bandeja** a guia por baixo. A **mola helicoidal** fica enrolada no amortecedor (MAN PDF 244).', look: 'Amortecedor, mola, bandeja e manga.' },
      { title: 'Compressão', scope: 'chassi', view: 'suspensao', focus: ['susp.mola_dd', 'susp.amortecedor_dd'], action: 'bump:0.9',
        text: 'Numa lombada a roda sobe: a **mola** armazena energia e o **amortecedor** transforma o movimento em calor, controlando a oscilação.', look: 'Mola comprimida.', tryIt: 'Use "Passar numa lombada" no modo Suspensão.' },
      { title: 'Retorno', scope: 'chassi', view: 'suspensao', focus: ['susp.amortecedor_dd'], action: 'bump:-0.6',
        text: 'A mola devolve a roda; o amortecedor **freia o retorno** para o carro não ficar balançando. Amortecedor gasto = carro "quicando".', look: 'Amortecedor controlando o retorno.' },
      { title: 'Esterçamento', scope: 'direcao', view: 'suspensao', focus: ['dir.cremalheira', 'dir.terminal_d', 'susp.manga_d'], action: 'bump:0;steer:0.8',
        text: 'A perna McPherson inteira **gira com a manga** quando a cremalheira empurra a barra axial e o terminal.', look: 'Cremalheira, terminal e manga.' },
      { title: 'Atrás: eixo de torção', scope: 'chassi', view: 'chassi', focus: ['susp.eixo_torcao', 'susp.mola_te', 'susp.mola_td'], action: 'steer:0;bump:0.5',
        text: 'Atrás, dois **braços longitudinais** são unidos por uma **viga** que **torce** quando uma roda sobe mais que a outra (MAN PDF 244). É simples, barato e ocupa pouco espaço.', look: 'Viga, braços e molas traseiras.',
        quiz: { q: 'O que o amortecedor faz?', o: ['Controla a oscilação da mola', 'Sustenta o peso do carro', 'Gira a roda'], a: 0, why: 'Quem sustenta o peso é a mola. O amortecedor controla a velocidade com que ela se move.' } },
    ],
  },
  {
    id: 'direcao', title: 'Direção', level: 2, mins: 4,
    blurb: 'Do volante às rodas, sem assistência hidráulica.',
    steps: [
      { title: 'Coluna e pinhão', scope: 'direcao', view: 'suspensao', focus: ['dir.volante', 'dir.coluna', 'dir.pinhao'],
        text: 'O volante gira a **coluna de direção**, que termina num **pinhão** dentro da caixa de direção. O Palio EDX tem direção **mecânica**, sem assistência: o esforço vem do braço do motorista.', look: 'Volante, coluna e pinhão.' },
      { title: 'Cremalheira e terminais', scope: 'direcao', view: 'suspensao', focus: ['dir.cremalheira', 'dir.caixa', 'dir.barra_axial_e', 'dir.barra_axial_d', 'dir.terminal_e', 'dir.terminal_d'], action: 'steer:0.8',
        text: 'O pinhão engrena na **cremalheira**, que desliza de lado. Nas pontas, **barras axiais** e **terminais** empurram as mangas e viram as rodas. O diâmetro de curva é de **10,4 m** (MAN PDF 245).', look: 'Cremalheira, barras e terminais.', tryIt: 'Esterce no painel ou com as setas.' },
      { title: 'Alinhamento', scope: 'direcao', view: 'frente', focus: ['roda.de', 'roda.dd'],
        text: 'As rodas dianteiras não ficam exatamente em pé nem paralelas. No ED/EDX o **câmber** é de −18′ ± 30′ e o **cáster** de 1°40′ ± 30′ (MAN PDF 245). Alinhamento errado = desgaste irregular do pneu e carro puxando para o lado.', look: 'Rodas dianteiras.' },
    ],
  },
  {
    id: 'eletrica', title: 'Sistema elétrico', level: 2, mins: 5,
    blurb: 'Bateria, alternador, motor de partida e fusíveis.',
    steps: [
      { title: 'Bateria', scope: 'eletrica', view: 'cofre', focus: ['ele.bateria', 'ele.cabos_bateria', 'ele.aterramentos'],
        text: 'O sistema é de **12 V com negativo à massa**: o polo negativo é ligado à carroceria, que serve de "fio de volta". A bateria do EDX é de **32 Ah / 160 A** (MAN PDF 247).', look: 'Bateria, cabos e pontos de massa.' },
      { title: 'Motor de partida', scope: 'eletrica', view: 'motor', focus: ['motor.motor_partida', 'motor.volante'], action: 'state:partida',
        text: 'O **motor de partida (0,8/0,9 kW)** gira o volante por uma engrenagem pequena. Ao ligar o motor ele se desengata sozinho.', look: 'Motor de partida junto ao volante.' },
      { title: 'Alternador', scope: 'eletrica', view: 'motor', focus: ['motor.alternador', 'motor.correia_alternador'], action: 'state:lenta',
        text: 'Com o motor em funcionamento, a **correia** gira o **alternador (65 A)**, que gera eletricidade para o carro e recarrega a bateria. Luz da bateria acesa com o motor ligado: o alternador não está carregando.', look: 'Alternador e sua correia.' },
      { title: 'Fusíveis e relés', scope: 'eletrica', view: 'cofre', focus: ['ele.central_fusiveis', 'ele.rele_duplo', 'ele.rele_ventoinha'],
        text: 'Cada circuito tem **fusível** (um fio fino que queima antes do resto da fiação) e muitos usam **relé**, uma chave elétrica que permite um sinal fraco acionar uma corrente forte, como a da ventoinha.', look: 'Caixa de fusíveis e relés.' },
    ],
  },
  {
    id: 'escape', title: 'Escapamento e emissões', level: 2, mins: 4,
    blurb: 'O caminho dos gases do motor até o tubo final.',
    steps: [
      { title: 'Coletor e tubos', scope: 'escape', view: 'inferior', focus: ['motor.coletor_escape', 'esc.tubo_dianteiro', 'esc.tubo_intermediario'], action: 'flow:escape',
        text: 'Os gases saem de cada cilindro pelo **coletor de escape**, juntam-se num tubo e correm por baixo do carro até a traseira.', look: 'Coletor e tubos.' },
      { title: 'Catalisador e sonda', scope: 'escape', view: 'inferior', focus: ['esc.catalisador', 'esc.sonda_lambda'],
        text: 'O **catalisador de 3 vias** converte monóxido de carbono, hidrocarbonetos não queimados e óxidos de nitrogênio em gases bem menos nocivos. A **sonda lambda** à frente dele ajuda a manter a mistura certa.', look: 'Catalisador e sonda.' },
      { title: 'Silenciosos', scope: 'escape', view: 'inferior', focus: ['esc.silencioso_intermediario', 'esc.silencioso', 'esc.tubo_final'],
        text: 'Os **silenciosos** têm câmaras e chicanas que fazem as ondas sonoras se cancelarem. Sem eles o motor soaria como um estouro contínuo. Furo no escapamento: barulho e risco de gás na cabine.', look: 'Silenciosos intermediário e traseiro.', tryIt: 'Ligue o som (botão do alto-falante) e acelere para ouvir o motor.' },
    ],
  },

  // =================================================================== NÍVEL 3
  {
    id: 'distribuicao', title: 'Distribuição e diagrama de válvulas', level: 3, mins: 8,
    blurb: 'Ângulos, folgas e a correia dentada: o "relógio" do motor.',
    steps: [
      { title: 'Comando, tucho e válvula', scope: 'motor', view: 'motor', focus: ['motor.comando', 'motor.tuchos', 'motor.valvulas_admissao', 'motor.valvulas_escape', 'motor.molas_valvulas'], action: 'ghost:motor.tampa_valvulas;rpm:200;slow:0.25',
        text: 'O **comando** é um eixo com ressaltos (**cames**). Cada came empurra um **tucho**, que abre uma **válvula**; a **mola** a fecha. O motor é **SOHC**: um comando no cabeçote para as 8 válvulas (2 por cilindro).', look: 'Comando, tuchos, válvulas e molas.' },
      { title: 'O diagrama do MAN', scope: 'motor', view: 'motor', focus: ['motor.valvulas_admissao', 'motor.valvulas_escape'],
        text: 'Abertura/fechamento (MAN PDF 237):\n\n- **Admissão** abre 9° antes do PMS e fecha 29,5° depois do PMI.\n- **Escape** abre 38,5° antes do PMI e fecha 0° no PMS.\n\nExiste um intervalo em que as duas ficam abertas ao mesmo tempo (cruzamento). Veja o levantamento de cada válvula no painel.', look: 'Painel de baixo, barras dos 4 cilindros.', action: 'rpm:150;slow:0.25' },
      { title: 'Folga de válvulas', scope: 'motor', view: 'motor', focus: ['motor.tuchos', 'motor.valvulas_admissao'],
        text: 'Entre o came e a válvula deve haver uma folga a frio, porque o metal dilata ao esquentar: **admissão 0,30 ± 0,03 mm** e **escape 0,40 ± 0,03 mm** (MAN PDF 237). Folga demais = **batida de válvulas** (barulho de "tic-tic"). Folga de menos = a válvula não fecha por completo e queima.', look: 'Tuchos.', tryIt: 'Ligue o som e deixe a camada "Batida de válvulas" ativa.' },
      { title: 'Correia dentada', scope: 'motor', view: 'motor', focus: ['motor.correia_dentada', 'motor.tensor', 'motor.engrenagem_comando', 'motor.engrenagem_virabrequim'],
        text: 'A **correia dentada** sincroniza comando e virabrequim, com um **tensor** que mantém a tensão. Se ela rompe, as válvulas param abertas e os pistões podem bater nelas. Troca a cada **60.000 km** (MAN PDF 195–197).', look: 'Correia, tensor e engrenagens.',
        quiz: { q: 'Por que a correia dentada tem de ser trocada no prazo?', o: ['Se romper, o motor pode ser seriamente danificado', 'Só para reduzir ruído', 'Para economizar combustível'], a: 0, why: 'Sem sincronismo, pistões e válvulas se chocam e o prejuízo costuma ser alto.' } },
    ],
  },
  {
    id: 'relacoes', title: 'Relações de marcha, velocidade e torque', level: 3, mins: 7,
    blurb: 'A conta que liga rotação do motor, marcha e velocidade.',
    steps: [
      { title: 'A relação total', scope: 'transmissao', view: 'cambio', focus: ['cam.eixo_primario', 'dif.coroa'],
        text: 'A **relação total** é a relação da marcha vezes a redução final (**4,357**). Em 1ª: 4,091 × 4,357 = **17,8**: o motor gira 17,8 vezes para a roda girar uma vez. Em 5ª: 0,971 × 4,357 = **4,23**.\n\nAs relações do MAN: 4,091 / 2,238 / 1,520 / 1,156 / 0,971 (ré 3,909).', look: 'Primário e coroa.' },
      { title: 'Da rotação à velocidade', scope: 'raiox', view: 'iso', focus: ['roda.de', 'roda.dd'],
        text: 'Velocidade ≈ rotação do motor × raio do pneu ÷ relação total. Com pneu 155/80 R13 (raio ≈ 0,29 m), a **6.000 rpm** o carro chega a cerca de **36 km/h na 1ª**, **69 na 2ª**, **102 na 3ª**, **134 na 4ª** e **152 na 5ª** (MAN PDF 249).', look: 'O painel mostra a velocidade teórica a 6.000 rpm em cada marcha.', action: 'state:movimento;gear:3;clutch:0',
        tryIt: 'Compare a velocidade com 3.000 rpm em 3ª e em 5ª.' },
      { title: 'Torque na roda', scope: 'raiox', view: 'chassi', focus: ['dif.coroa', 'semi.esquerdo', 'semi.direito'],
        text: 'O torque máximo do motor é de **79 N·m a 3.000 rpm**. Multiplicado por 17,8 (1ª) com perdas de ~8%, são ~1.300 N·m somados nas duas rodas dianteiras, e é isso que arranca o carro de 925 kg. Em 5ª, o mesmo torque vira só ~320 N·m na roda: o carro ganha velocidade, perde força.', look: 'Coroa e semieixos.',
        quiz: { q: 'Trocar de 3ª para 5ª, com o mesmo giro do motor, causa o quê?', o: ['Mais velocidade e menos torque na roda', 'Mais torque na roda', 'Nada'], a: 0, why: 'A relação menor (5ª) multiplica menos o torque, mas faz a roda girar mais por volta do motor.' } },
    ],
  },
  {
    id: 'diagnostico', title: 'Diagnóstico por sintoma', level: 3, mins: 8,
    blurb: 'Do sintoma ao sistema: onde olhar primeiro.',
    steps: [
      { title: 'Motor falhando ou sem força', scope: 'motor', view: 'motor', focus: [...VELAS, 'motor.cabos_velas', 'motor.bobina_14', 'motor.bobina_23', 'motor.filtro_ar'],
        text: 'Falha em marcha lenta e perda de potência costumam vir da **ignição** (velas, cabos, bobinas), do **ar** (filtro sujo) ou do **combustível** (filtro, bomba). Velas se trocam a cada **40.000 km**. Comece pelo mais barato e visível.', look: 'Velas, cabos, bobinas e filtro de ar.' },
      { title: 'Embreagem patinando', scope: 'transmissao', view: 'embreagem', focus: ['emb.disco', 'emb.plato', 'emb.rolamento'],
        text: 'Sintoma: o motor sobe de rotação, mas o carro não acompanha, principalmente em subida. Causa típica: **disco gasto**, **platô fraco** ou óleo contaminando o atrito. Já "pedal duro" e ruído ao pisar indicam o **rolamento de encosto**.', look: 'Disco, platô e rolamento.' },
      { title: 'Pedal de freio baixo ou mole', scope: 'freios', view: 'freios', focus: ['frei.reservatorio', 'frei.cilindro_mestre', 'frei.flexiveis', 'frei.pastilhas'],
        text: '**Pedal mole**: ar no sistema ou vazamento; confira o nível do reservatório, as mangueiras flexíveis e o cilindro mestre. **Pedal que desce até o fundo**: pastilhas gastas e vazamento. **Vibração ao frear**: disco empenado. Fluido DOT 4 absorve umidade com o tempo: troque periodicamente.', look: 'Reservatório, cilindro mestre, flexíveis e pastilhas.' },
      { title: 'Superaquecimento', scope: 'fluidos', view: 'cofre', focus: ['arr.reservatorio', 'arr.ventoinha', 'arr.termostato', 'arr.radiador'],
        text: 'Com o ponteiro subindo: **1)** pare em local seguro; **2)** confira se a **ventoinha** liga; **3)** olhe o nível no reservatório (só com o motor frio); **4)** suspeite de **termostato travado fechado** ou **radiador obstruído**. Dirigir superaquecido pode empenar o cabeçote.', look: 'Reservatório, ventoinha, termostato e radiador.' },
      { title: 'Ruídos na suspensão', scope: 'chassi', view: 'suspensao', focus: [...AMORT_D, 'susp.buchas', 'susp.bandeja_d', 'semi.coifas'],
        text: '**Batida seca em buracos**: amortecedor, coxim do amortecedor ou bucha da bandeja. **Estalo ao esterçar**: junta homocinética ou terminal. **Carro "quicando"**: amortecedor gasto. Teste: empurre o canto do carro para baixo; deve voltar e parar, sem balançar.', look: 'Amortecedores, buchas e bandeja.', tryIt: 'Ligue o som e passe na lombada para ouvir o amortecedor.' },
    ],
  },
  {
    id: 'manutencao', title: 'Manutenção programada', level: 3, mins: 5,
    blurb: 'O que fazer e quando, segundo o manual do proprietário.',
    steps: [
      { title: 'Óleo e filtro', scope: 'motor', view: 'motor', focus: ['motor.filtro_oleo', 'motor.carter', 'lub.vareta'],
        text: 'Troca de **óleo e filtro** a cada **20.000 km ou 18 meses** (MAN PDF 195–197), com **SELENIA 20W50 API SH**: 3,2 L, ou 3,5 L com filtro novo. Confira o nível a cada abastecimento.', look: 'Filtro, cárter e vareta.' },
      { title: 'Velas, ar e combustível', scope: 'alimentacao', view: 'motor', focus: [...VELAS, 'motor.filtro_ar', 'comb.filtro'],
        text: 'A cada **40.000 km**: **velas** (NGK BKR6E), **filtro de ar** e **filtro de combustível**.', look: 'Velas e filtros.' },
      { title: 'Correia dentada', scope: 'motor', view: 'motor', focus: ['motor.correia_dentada', 'motor.tensor'],
        text: 'Trocar a **correia dentada** a cada **60.000 km** (60, 120 e 180 mil). Aproveite para verificar tensor e bomba d\'água.', look: 'Correia e tensor.' },
      { title: 'Freios, pneus e fluidos', scope: 'freios', view: 'freios', focus: ['frei.pastilhas', 'frei.disco_e', 'roda.de'],
        text: 'Verifique as **pastilhas dianteiras** a cada **20.000 km**. Pneus **155/80 R13**: **27 psi (1,9 kgf/cm²)** com carga média e 31 psi com carga completa e estepe (MAN PDF 257). Fluido de freio **DOT 4**; líquido de arrefecimento a cada 2 anos.', look: 'Pastilhas, disco e roda.',
        quiz: { q: 'Qual a pressão calibrada a frio com carga média?', o: ['27 psi (1,9 kgf/cm²)', '35 psi', '20 psi'], a: 0, why: 'Valor do MAN PDF 257 para o Palio EDX com carga média.' } },
    ],
  },
];

export const lessonById = (id: string) => LESSONS.find(l => l.id === id);
