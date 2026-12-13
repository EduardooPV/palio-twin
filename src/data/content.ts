// Sequências guiadas da oficina e roteiros de aprendizado.
// Procedimentos de proprietário vêm do MAN (CONFIRMADA). Procedimentos de oficina não constam
// nos documentos fornecidos: a sequência segue a ordem física de desmontagem e fica INFERIDA.
import type { LearningRoute, Procedure } from '../core/types';

export const PROCEDURES: Procedure[] = [
  {
    id: 'embreagem',
    title: 'Desmontagem da embreagem',
    system: 'embreagem',
    intro: 'Sequência de oficina para expor platô, disco, volante e acionamento. Os documentos fornecidos não descrevem a troca da embreagem: a ordem abaixo é a ordem física imposta pelas peças (INFERIDA). O acionamento por cabo também é INFERIDO (catálogo de outro mercado).',
    steps: [
      { title: 'Identificar o conjunto', text: 'A embreagem fica entre o volante do motor e a caixa de mudanças, escondida dentro da capa seca do câmbio (lado esquerdo do cofre, Z negativo). Destacados: volante, platô, disco, rolamento e garfo.', focus: ['motor.volante', 'emb.plato', 'emb.disco', 'emb.rolamento', 'emb.garfo'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Pontos de acesso', text: 'Acesso por cima (capô aberto) para o cabo e a fixação superior do câmbio, e por baixo para semieixos e fixações inferiores. Remova o capô para enxergar o conjunto.', remove: ['carr.capo'], focus: ['emb.cabo', 'cam.carcaca'], view: 'cofre', status: 'INFERIDA' },
      { title: 'Soltar o acionamento', text: 'Desligar o cabo da embreagem do garfo. Sem isso a caixa não sai.', remove: ['emb.cabo'], focus: ['emb.garfo'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Retirar os semieixos', text: 'Os semieixos encaixam nas planetárias do diferencial, que fica dentro da caixa. Eles precisam sair (ou ser desacoplados) antes de afastar o câmbio.', remove: ['semi.esquerdo', 'semi.direito'], focus: ['dif.planetarias'], view: 'cambio', status: 'INFERIDA' },
      { title: 'Retirar o motor de partida', text: 'O motor de partida atravessa a capa seca e engrena na cremalheira do volante; ele trava a separação.', remove: ['motor.motor_partida'], focus: ['motor.volante'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Separar motor e câmbio', text: 'Com o motor apoiado, soltar as fixações da capa seca e afastar a caixa no sentido do eixo primário, até o eixo sair do cubo estriado do disco.', remove: ['cam.carcaca'], focus: ['cam.eixo_primario', 'emb.disco'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Expor a embreagem', text: 'Agora o platô aparece aparafusado ao volante. O rolamento e o garfo ficam na caixa, que foi afastada.', focus: ['emb.plato', 'emb.mola_diafragma'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Remover o platô', text: 'Soltar os parafusos do platô em cruz e aos poucos, para a mola diafragma aliviar sem empenar a carcaça.', remove: ['emb.plato', 'emb.mola_diafragma'], focus: ['emb.disco'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Remover o disco', text: 'O disco sai livre. Observe o lado do cubo (lado do volante x lado da caixa) para remontar na mesma orientação.', remove: ['emb.disco'], focus: ['motor.volante'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Inspecionar o volante', text: 'Procurar marcas de aquecimento (manchas azuladas), trincas radiais e desgaste da face de atrito, além dos dentes da cremalheira de partida.', focus: ['motor.volante'], view: 'embreagem', status: 'INFERIDA' },
      { title: 'Rolamento e acionamento', text: 'Na caixa ficam o rolamento de encosto (desliza sobre o tubo guia) e o garfo que o empurra. Verificar ruído do rolamento e desgaste do pivô do garfo. Pedal sem curso morto e embreagem auto-regulável (MAN PDF 241).', focus: ['emb.rolamento', 'emb.garfo', 'emb.pedal'], view: 'embreagem', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] },
    ],
  },
  {
    id: 'roda',
    title: 'Troca de roda (pneu furado)',
    system: 'rodas',
    intro: 'Procedimento do Manual do Proprietário (MAN PDF 164–169, D-6 a D-11). Torques de aperto não são informados no manual.',
    steps: [
      { title: 'Preparar o carro', text: 'Parar em terreno plano, puxar o freio de mão e engatar a 1ª ou a ré; calçar as rodas se houver declive.', focus: ['frei.freio_mao', 'cam.alavanca'], view: 'iso', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 164' }] },
      { title: 'Afrouxar os parafusos', text: 'Com a roda no chão, afrouxar cerca de uma volta os 4 parafusos da roda.', focus: ['roda.de'], view: 'freios', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 165' }] },
      { title: 'Posicionar o macaco', text: 'Encaixar a ranhura do macaco na longarina, no ponto marcado com ▼ mais próximo da roda, e levantar até a roda ficar alguns centímetros acima do chão.', focus: ['est.soleiras'], view: 'esquerda', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 165–166' }] },
      { title: 'Retirar a roda', text: 'Remover os 4 parafusos, a calota e a roda.', remove: ['roda.de'], focus: ['susp.cubo_de', 'frei.disco_e'], view: 'freios', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 166' }] },
      { title: 'Montar e apertar', text: 'Montar a roda encaixando os furos nos pinos-guia, colocar a calota alinhada à válvula, atarraxar os parafusos, baixar o carro e apertar em cruz na ordem da figura 9.', focus: ['susp.cubo_de'], view: 'freios', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 167–168' }] },
    ],
  },
  {
    id: 'freio-dianteiro',
    title: 'Inspeção do freio dianteiro',
    system: 'freios',
    intro: 'Acesso a pinça, pastilhas e disco. O MAN pede verificação das pastilhas a cada 20.000 km (PDF 195–197). A ordem de desmontagem é física (INFERIDA); diâmetros de disco não documentados.',
    steps: [
      { title: 'Retirar a roda', text: 'Mesmo procedimento da troca de roda.', remove: ['roda.de'], focus: ['frei.pinca_e'], view: 'freios', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 164–169' }] },
      { title: 'Retirar a pinça flutuante', text: 'A pinça flutuante desliza em guias: com o pistão de um lado, a reação puxa a carcaça e aperta a pastilha externa.', remove: ['frei.pinca_e'], focus: ['frei.pastilhas', 'frei.disco_e'], view: 'freios', status: 'INFERIDA' },
      { title: 'Inspecionar pastilhas e disco', text: 'Medir a espessura das pastilhas e procurar sulcos, empenamento ou manchas de superaquecimento no disco.', focus: ['frei.pastilhas', 'frei.disco_e'], view: 'freios', status: 'INFERIDA' },
    ],
  },
  {
    id: 'cabecote',
    title: 'Acesso ao comando e às válvulas',
    system: 'distribuicao',
    intro: 'Ordem física de desmontagem da parte alta do motor 1.0 SOHC. Torques e sequência de aperto não constam nos documentos (INFERIDA). A folga de válvulas a frio é documentada: admissão 0,30 ± 0,03 mm, escape 0,40 ± 0,03 mm (MAN PDF 237).',
    steps: [
      { title: 'Abrir o cofre', text: 'Remover o capô para acessar o motor por cima.', remove: ['carr.capo'], focus: ['motor.tampa_valvulas'], view: 'motor', status: 'INFERIDA' },
      { title: 'Filtro e duto de ar', text: 'A caixa do filtro de ar fica à direita do cofre (MAN PDF 201). O duto liga o filtro ao corpo de borboleta.', remove: ['motor.filtro_ar', 'motor.duto_ar'], focus: ['motor.corpo_borboleta'], view: 'motor', status: 'APROXIMADA' },
      { title: 'Tampa de válvulas', text: 'Sob a tampa ficam o comando, os tuchos e as molas.', remove: ['motor.tampa_valvulas'], focus: ['motor.comando', 'motor.tuchos'], view: 'motor', status: 'INFERIDA' },
      { title: 'Correia dentada', text: 'Retirar a tampa e a correia dentada (troca prevista aos 60.000 km — MAN). Antes, alinhar as marcas de sincronismo do virabrequim e do comando.', remove: ['motor.tampa_correia', 'motor.correia_dentada'], focus: ['motor.engrenagem_comando', 'motor.engrenagem_virabrequim', 'motor.tensor'], view: 'motor', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 195–197' }] },
      { title: 'Comando e válvulas', text: 'Com o comando exposto vê-se como cada came empurra um tucho e abre uma válvula, na fase indicada pelo diagrama de distribuição (MAN PDF 237).', focus: ['motor.comando', 'motor.valvulas_admissao', 'motor.valvulas_escape'], view: 'motor', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] },
    ],
  },
];

export const ROUTES: LearningRoute[] = [
  {
    id: 'quatro-tempos', title: 'Como funciona um motor de quatro tempos', mode: 'motor',
    steps: [
      { title: 'O conjunto móvel', text: 'O pistão sobe e desce dentro do cilindro; a biela liga o pistão ao moente do virabrequim e transforma o vaivém em rotação. No 1.0 do Palio cada pistão percorre 54,8 mm num cilindro de 76 mm (MAN PDF 237).', focus: ['motor.pistao_1', 'motor.biela_1', 'motor.virabrequim'], view: 'motor', action: 'ghost:motor.bloco,motor.cabecote,motor.tampa_valvulas,motor.coletor_admissao,motor.coletor_escape,carr.capo;rpm:120;slow:0.25' },
      { title: '1º tempo — admissão', text: 'O pistão desce com a válvula de admissão aberta e a mistura ar-combustível entra. No diagrama do MAN a admissão abre 9° antes do PMS e fecha 29,5° depois do PMI: aproveita a inércia do ar.', focus: ['motor.valvulas_admissao', 'motor.pistao_1'], view: 'motor', action: 'crank:20' },
      { title: '2º tempo — compressão', text: 'Válvulas fechadas, o pistão sobe e comprime a mistura até 1/9,35 do volume (taxa 9,35:1, MAN).', focus: ['motor.pistao_1'], view: 'motor', action: 'crank:280' },
      { title: '3º tempo — combustão e expansão', text: 'Perto do PMS a vela solta a faísca; a pressão dos gases empurra o pistão para baixo. É o único tempo que produz trabalho.', focus: ['motor.vela_1', 'motor.pistao_1'], view: 'motor', action: 'crank:380' },
      { title: '4º tempo — escape', text: 'A válvula de escape abre 38,5° antes do PMI e o pistão empurra os gases queimados para o coletor; fecha no PMS (0°).', focus: ['motor.valvulas_escape', 'motor.coletor_escape'], view: 'motor', action: 'crank:600' },
      { title: 'Sincronização dos 4 cilindros', text: 'Cada cilindro faz um ciclo a cada 720° (duas voltas). Com ordem de ignição 1-3-4-2 (MAN PDF 238), há uma combustão a cada 180°. Os moentes 1 e 4 ficam juntos, 2 e 3 opostos.', focus: ['motor.virabrequim', 'motor.comando'], view: 'motor', action: 'free;rpm:200;slow:0.25' },
      { title: 'Comando a meia rotação', text: 'A engrenagem do comando tem o dobro de dentes da do virabrequim: o comando dá uma volta a cada duas do virabrequim, e cada válvula abre uma vez por ciclo.', focus: ['motor.correia_dentada', 'motor.engrenagem_comando', 'motor.engrenagem_virabrequim'], view: 'motor', action: 'rpm:300' },
    ],
  },
  {
    id: 'embreagem', title: 'Como funciona a embreagem', mode: 'transmissao',
    steps: [
      { title: 'Acoplada (pedal solto)', text: 'A mola diafragma empurra a placa de pressão do platô contra o disco, que fica prensado no volante. O atrito faz o disco — e o eixo primário estriado nele — girar junto com o motor.', focus: ['emb.plato', 'emb.disco', 'motor.volante'], view: 'embreagem', action: 'ghost:cam.carcaca,carr.capo;clutch:0;gear:N;rpm:900' },
      { title: 'Pisando no pedal', text: 'O cabo puxa o garfo, que empurra o rolamento contra os dedos da mola diafragma. Os dedos funcionam como alavanca e aliviam a placa de pressão.', focus: ['emb.pedal', 'emb.cabo', 'emb.garfo', 'emb.rolamento', 'emb.mola_diafragma'], view: 'embreagem', action: 'clutch:0.5' },
      { title: 'Desacoplada (pedal no fundo)', text: 'Sem pressão, o disco se separa: o motor continua girando, mas o torque deixa de chegar ao câmbio. É o que permite trocar de marcha e parar sem desligar o motor.', focus: ['emb.disco', 'cam.eixo_primario'], view: 'embreagem', action: 'clutch:1' },
      { title: 'Reacoplamento progressivo', text: 'Soltando o pedal, a força de aperto volta aos poucos: o disco patina, a diferença de rotação diminui e o conjunto se acopla. O Palio tem embreagem auto-regulável, sem curso morto no pedal (MAN PDF 241).', focus: ['emb.disco', 'emb.plato'], view: 'embreagem', action: 'gear:1;clutchRamp' },
    ],
  },
  {
    id: 'cambio', title: 'Como funciona o câmbio', mode: 'transmissao',
    steps: [
      { title: 'Dois eixos', text: 'O eixo primário recebe o giro do disco de embreagem; o secundário entrega o giro ao pinhão do diferencial. Entre eles há um par de engrenagens para cada marcha.', focus: ['cam.eixo_primario', 'cam.eixo_secundario'], view: 'cambio', action: 'ghost:cam.carcaca,carr.capo;gear:N;clutch:0;rpm:1200' },
      { title: 'Engrenagens sempre engrenadas', text: 'Os pares giram o tempo todo; as engrenagens do secundário giram soltas até um sincronizador prendê-las ao eixo.', focus: ['cam.engrenagens_1', 'cam.engrenagens_2', 'cam.engrenagens_3'], view: 'cambio' },
      { title: 'Engatando a 1ª', text: 'A luva do sincronizador 1-2 desliza, iguala as rotações pelo anel cônico e trava a engrenagem da 1ª no eixo. Relação 4,091 (MAN PDF 241): o secundário gira 4,091 vezes mais devagar e com mais torque.', focus: ['cam.sincronizador_12', 'cam.engrenagens_1'], view: 'cambio', action: 'clutch:1;gear:1;clutch:0' },
      { title: 'Engatando a 5ª', text: 'Na 5ª a relação é 0,971: o secundário gira um pouco mais rápido que o primário (sobremarcha leve).', focus: ['cam.sincronizador_5', 'cam.engrenagens_5'], view: 'cambio', action: 'clutch:1;gear:5;clutch:0' },
      { title: 'Ré', text: 'Na ré uma engrenagem intermediária inverte o sentido de giro do secundário. Relação 3,909.', focus: ['cam.engrenagens_re'], view: 'cambio', action: 'clutch:1;gear:R;clutch:0' },
    ],
  },
  {
    id: 'diferencial', title: 'Como o diferencial distribui o torque', mode: 'transmissao',
    steps: [
      { title: 'Pinhão e coroa', text: 'O pinhão de 14 dentes no eixo secundário aciona a coroa de 61 dentes: redução final 4,357 (MAN PDF 242).', focus: ['dif.pinhao', 'dif.coroa'], view: 'cambio', action: 'ghost:cam.carcaca,carr.capo;gear:2;clutch:0' },
      { title: 'Em linha reta', text: 'A caixa do diferencial gira com a coroa e leva consigo os satélites, que não giram sobre o próprio eixo: as duas planetárias e os semieixos giram iguais.', focus: ['dif.caixa', 'dif.satelites', 'dif.planetarias'], view: 'cambio', action: 'steer:0' },
      { title: 'Na curva', text: 'A roda de fora precisa percorrer um arco maior. Os satélites passam a girar sobre o próprio eixo, acelerando uma planetária e atrasando a outra. O torque continua dividido igualmente (diferencial aberto).', focus: ['dif.satelites', 'semi.esquerdo', 'semi.direito'], view: 'cambio', action: 'steer:0.8' },
    ],
  },
  {
    id: 'mcpherson', title: 'Como funciona a suspensão McPherson', mode: 'suspensao',
    steps: [
      { title: 'O conjunto', text: 'No McPherson o amortecedor é parte da estrutura: ele guia a manga de eixo por cima, enquanto a bandeja a guia por baixo. A mola helicoidal fica em volta do amortecedor (MAN PDF 244).', focus: ['susp.amortecedor_dd', 'susp.mola_dd', 'susp.bandeja_d', 'susp.manga_d'], view: 'suspensao', action: 'hide:carroceria;bump:0' },
      { title: 'Compressão', text: 'Num buraco ou lombada a roda sobe: a mola armazena energia e o amortecedor transforma o movimento em calor, controlando a oscilação.', focus: ['susp.mola_dd', 'susp.amortecedor_dd'], view: 'suspensao', action: 'bump:0.9' },
      { title: 'Retorno', text: 'A mola devolve a roda; o amortecedor freia o retorno para o carro não ficar balançando.', focus: ['susp.amortecedor_dd'], view: 'suspensao', action: 'bump:-0.6' },
      { title: 'Esterçamento', text: 'Toda a perna McPherson gira com a manga quando a cremalheira empurra a barra axial e o terminal.', focus: ['dir.cremalheira', 'dir.terminal_d', 'susp.manga_d'], view: 'suspensao', action: 'bump:0;steer:0.8' },
      { title: 'Atrás: eixo de torção', text: 'Atrás, os dois braços longitudinais são unidos por uma viga que torce quando uma roda sobe mais que a outra (MAN PDF 244).', focus: ['susp.eixo_torcao', 'susp.mola_te', 'susp.mola_td'], view: 'chassi', action: 'steer:0;bump:0.5' },
    ],
  },
  {
    id: 'lubrificacao', title: 'Como funciona a lubrificação', mode: 'fluidos',
    steps: [
      { title: 'Reservatório e captação', text: 'O óleo fica no cárter (3,2 L, 3,5 L com filtro — MAN PDF 253). O pescador aspira do fundo.', focus: ['motor.carter', 'motor.pescador'], view: 'motor', action: 'ghost:motor.bloco,motor.cabecote,motor.carter,carr.capo;flow:lubrificacao;state:lenta' },
      { title: 'Bomba e filtro', text: 'A bomba de engrenagens, com válvula limitadora de pressão (MAN PDF 240), empurra o óleo pelo filtro.', focus: ['motor.bomba_oleo', 'motor.filtro_oleo'], view: 'motor' },
      { title: 'Galerias e mancais', text: 'A galeria principal distribui o óleo para os mancais do virabrequim e, por furos internos, para as bielas. Um filme de óleo separa as bronzinas dos munhões.', focus: ['lub.galerias', 'motor.bronzinas', 'motor.virabrequim'], view: 'motor' },
      { title: 'Cabeçote', text: 'Uma derivação sobe até o cabeçote e lubrifica o comando e os tuchos; o óleo volta ao cárter por gravidade.', focus: ['motor.comando', 'motor.tuchos'], view: 'motor' },
    ],
  },
  {
    id: 'injecao', title: 'Como funciona a injeção eletrônica IAW-1G7', mode: 'fluidos',
    steps: [
      { title: 'A central', text: 'A central IAW-1G7 (35 vias) comanda injeção e ignição juntas (MAN PDF 238; INJ). Ela lê os sensores e decide quanto combustível injetar e quando soltar a faísca.', focus: ['ele.ecu'], view: 'cofre', action: 'flow:eletrica;state:lenta' },
      { title: 'Sensores', text: 'Rotação (roda fônica), pressão do coletor (MAP), posição da borboleta (TPS), temperatura do líquido (ECT), temperatura do ar e a sonda lambda informam o estado do motor.', focus: ['motor.sensor_rotacao', 'motor.map', 'motor.tps', 'motor.sensor_temperatura', 'esc.sonda_lambda'], view: 'motor' },
      { title: 'Combustível', text: 'A bomba imersa no tanque mantém 3 bar na flauta (MAN PDF 238). Os 4 injetores abrem em dois bancos, 1-4 e 2-3 (semi-sequencial, INJ PDF 38).', focus: ['comb.bomba', 'motor.flauta', 'motor.injetor_1', 'motor.injetor_4'], view: 'motor', action: 'flow:combustivel' },
      { title: 'Malha fechada', text: 'A sonda lambda mede o oxigênio no escape e a central corrige a injeção para manter a mistura perto da estequiométrica, condição em que o catalisador de 3 vias funciona melhor (DIS; MAN PDF 136).', focus: ['esc.sonda_lambda', 'esc.catalisador'], view: 'chassi', action: 'flow:escape' },
      { title: 'Ignição', text: 'Duas bobinas duplas: cada uma solta faísca em dois cilindros ao mesmo tempo (1-4 e 2-3), um em compressão e outro em escape — a centelha perdida.', focus: ['motor.bobina_14', 'motor.bobina_23', 'motor.vela_1', 'motor.vela_4'], view: 'motor' },
    ],
  },
  {
    id: 'forca', title: 'Como o motor transmite força às rodas', mode: 'funcionamento',
    steps: [
      { title: 'Do pistão ao volante', text: 'A pressão da combustão empurra o pistão; a biela gira o virabrequim; o volante acumula energia entre as combustões.', focus: ['motor.pistao_1', 'motor.biela_1', 'motor.virabrequim', 'motor.volante'], view: 'motor', action: 'state:lenta;path:motor.pistao_1' },
      { title: 'Embreagem e câmbio', text: 'O disco de embreagem leva o torque ao eixo primário; o par de engrenagens da marcha engatada multiplica o torque.', focus: ['emb.disco', 'cam.eixo_primario', 'cam.eixo_secundario'], view: 'cambio', action: 'clutch:1;gear:1;clutch:0' },
      { title: 'Diferencial e semieixos', text: 'Pinhão 14 e coroa 61 (4,357) reduzem mais uma vez; o diferencial divide entre os semieixos com juntas homocinéticas (MAN PDF 242).', focus: ['dif.coroa', 'semi.esquerdo', 'semi.direito'], view: 'chassi' },
      { title: 'Rodas', text: 'Em 1ª, a relação total é 4,091 × 4,357 ≈ 17,8: o torque do motor chega multiplicado às rodas (menos as perdas). Ver a velocidade calculada em cada marcha no painel.', focus: ['roda.de', 'roda.dd'], view: 'iso', action: 'state:movimento' },
    ],
  },
];
