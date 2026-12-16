// Sequências guiadas da oficina e roteiros de aprendizado.
// Procedimentos de proprietário vêm do MAN (CONFIRMADA). Procedimentos de oficina não constam
// nos documentos fornecidos: a sequência segue a ordem física de desmontagem e fica INFERIDA.
import type { LearningRoute, Procedure } from '../core/types';
import { LESSONS } from './course';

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

/** As lições do curso (course.ts) também alimentam a busca como roteiros. */
export const ROUTES: LearningRoute[] = LESSONS.map(l => ({
  id: l.id, title: l.title, mode: 'aprendizado' as const,
  steps: l.steps.map(st => ({ title: st.title, text: st.text, focus: st.focus, view: st.view, action: st.action })),
}));
