// Módulo de transmissão — Fiat Palio EDX 1997 1.0 mpi (178A3011): embreagem, câmbio de 5 marchas + ré,
// diferencial incorporado (pinhão/coroa 14/61) e semieixos com juntas homocinéticas.
// Relações das marchas e do diferencial: MAN PDF 241–242 (CONFIRMADA). Números de dentes das marchas,
// módulos, larguras, posições internas e formas: reconstrução paramétrica APROXIMADA (sem CAD de fábrica).
// Referencial do veículo: X frente, Y cima, Z direita; eixos do câmbio paralelos a Z (motor transversal).
// Convenção visual de giro: virabrequim, primário, coroa e rodas giram no sentido negativo em torno de +Z
// quando o carro anda para a frente (horário visto do lado direito); o secundário gira ao contrário.
import * as THREE from 'three';
import type { BuildCtx, SimFrame, SystemModule } from './contract';
import type { Dependency, Levels, PartInfo, Relation, SourceRef, Status, SystemId } from '../core/types';
import { L } from '../data/layout';
import { num } from '../data/spec';
import { V, lathe, latheZ, gear, spring, polyShape, smoothShape, plate, tube, rod, merge, rbox, cyl, cylZ, cylX } from '../render/geo/helpers';
import type { MatKey } from '../render/materials';

// =====================================================================================
// Parâmetros geométricos (APROXIMADOS, exceto relações e 14/61)
// =====================================================================================

const D2R = Math.PI / 180;
/** sentido visual do virabrequim/primário em torno de +Z com o carro andando para a frente */
const SPIN = -1;
const PX = L.primary.x, PY = L.primary.y;
const SX = L.secondary.x, SY = L.secondary.y;
/** distância entre eixos primário–secundário no plano XY (≈ 76 mm, do layout) */
const CD = Math.hypot(PX - SX, PY - SY);
/** ângulo da reta secundário → primário */
const ALPHA = Math.atan2(PY - SY, PX - SX);
const HELIX_DEG = 20;

type GearKey = '1' | '2' | '3' | '4' | '5';
interface PairDef {
  key: GearKey; id: string; zd: number; zD: number; z: number; w: number; spec: string;
  sync: string; label: string; ratioMan: number;
}
/**
 * Pares escolhidos para reproduzir as relações do MAN (PDF 241) com erro < 0,5 %:
 * 45/11 = 4,0909 · 47/21 = 2,2381 · 38/25 = 1,5200 · 37/32 = 1,1563 · 34/35 = 0,9714 · ré 43/11 = 3,9091.
 * 3ª (38/25) e 4ª (37/32) coincidem com o catálogo CAT M4 (outro mercado); os demais são APROXIMADOS.
 */
const PAIRS: PairDef[] = [
  { key: '1', id: 'cam.engrenagens_1', zd: 11, zD: 45, z: -0.212, w: 0.018, spec: 'trans.r1', sync: 'cam.sincronizador_12', label: '1ª', ratioMan: num('trans.r1', 4.091) },
  { key: '2', id: 'cam.engrenagens_2', zd: 21, zD: 47, z: -0.264, w: 0.017, spec: 'trans.r2', sync: 'cam.sincronizador_12', label: '2ª', ratioMan: num('trans.r2', 2.238) },
  { key: '3', id: 'cam.engrenagens_3', zd: 25, zD: 38, z: -0.296, w: 0.016, spec: 'trans.r3', sync: 'cam.sincronizador_34', label: '3ª', ratioMan: num('trans.r3', 1.52) },
  { key: '4', id: 'cam.engrenagens_4', zd: 32, zD: 37, z: -0.348, w: 0.016, spec: 'trans.r4', sync: 'cam.sincronizador_34', label: '4ª', ratioMan: num('trans.r4', 1.156) },
  { key: '5', id: 'cam.engrenagens_5', zd: 35, zD: 34, z: -0.455, w: 0.016, spec: 'trans.r5', sync: 'cam.sincronizador_5', label: '5ª', ratioMan: num('trans.r5', 0.971) },
];
/** ré: motora 11 (primário) → intermediária 25 (deslizante) → movida 43 (fixa no secundário); dentes retos */
const REV = { zd: 11, zI: 25, zD: 43, m: 0.0025, z: -0.385, zOut: -0.41, w: 0.014, ratioMan: num('trans.rr', 3.909) };
/** diferencial: pinhão 14 / coroa 61 (MAN PDF 242, CONFIRMADA) */
const FINAL = { zp: 14, zc: 61, zPlane: L.diff.z - 0.035, w: 0.024 };
const DIFF_CD = Math.hypot(SX - L.diff.x, SY - L.diff.y);
/** satélites e planetárias cônicos (dentes APROXIMADA) */
const BEVEL = { zs: 10, zp: 16 };
/** sincronizadores: posição Z do cubo e sentido (+1 = luva vai para +Z) da marcha de cada lado */
const SYNC: Record<string, { z: number; plus: GearKey | null; minus: GearKey | null }> = {
  'cam.sincronizador_12': { z: -0.238, plus: '1', minus: '2' },
  'cam.sincronizador_34': { z: -0.322, plus: '3', minus: '4' },
  'cam.sincronizador_5': { z: -0.481, plus: '5', minus: null },
};
const SLEEVE_TRAVEL = 0.006;
/** embreagem: disco Ø 180 mm adotado (spec emb.diametro APROXIMADA) */
const DISC_R = num('emb.diametro', 180) / 2000;
const FLY_Z = L.flywheelZ;
/** fator de exagero visual do afastamento do disco e do recuo do platô */
const GAP_EXAG = 6;

/** transverse module que fecha a distância entre eixos para um par */
const mtOf = (zd: number, zD: number) => (2 * CD) / (zd + zD);
/** torção (graus) do helper gear() para obter hélice de β graus num raio primitivo rp */
const twistDeg = (w: number, rp: number, beta = HELIX_DEG) => ((w * Math.tan(beta * D2R)) / rp) / D2R;

// =====================================================================================
// Destaque do caminho de força por marcha (usado pela interface)
// =====================================================================================

const TAIL = ['cam.eixo_secundario', 'dif.pinhao', 'dif.coroa', 'dif.caixa', 'dif.satelites', 'dif.planetarias', 'semi.esquerdo', 'semi.direito'];

/** Ids envolvidos na transmissão de torque para a marcha indicada ('N', 'R', '1'…'5'). */
export function activeGearParts(gear: string): string[] {
  const head = ['emb.disco', 'cam.eixo_primario'];
  if (gear === 'R') return [...head, 'cam.engrenagens_re', ...TAIL];
  const p = PAIRS.find(x => x.key === gear);
  if (!p) return head; // ponto morto: o torque para no primário
  return [...head, p.id, p.sync, ...TAIL];
}

// =====================================================================================
// Fichas técnicas
// =====================================================================================

const MANr = (page: string, note?: string): SourceRef => ({ doc: 'MAN', page, note });
const CATr = (page: string, note?: string): SourceRef => ({ doc: 'CAT', page, note });
const ENGr: SourceRef = { doc: 'ENG', page: 'reconstrução paramétrica deste gêmeo digital' };
const R_EMB = MANr('PDF 241 (F-11)', 'embreagem auto-regulável, pedal sem curso morto');
const R_CAT_EMB = CATr('tab. 18109/00', 'kit de embreagem monodisco — catálogo de outro mercado');
const R_CAT_CABO = CATr('tab. 18101/05', 'cabo de embreagem — catálogo de outro mercado');
const R_PLANO = MANr('PDF 195–197 (E-3 a E-5)', 'plano de manutenção programada');
const R_REL = MANr('PDF 241 (F-11)', 'relações 4,091 / 2,238 / 1,520 / 1,156 / 0,971 / ré 3,909');
const R_DIF = MANr('PDF 242 (F-12)', 'diferencial incorporado à caixa, 14/61 = 4,357; semieixos com juntas homocinéticas');
const R_OLEO = MANr('PDF 253, 255 (F-23/F-25)', 'Tutela ZC 80/S, SAE 80W EP, API GL4 — 2,0 L');
const R_GRAXA = MANr('PDF 253, 255', 'juntas homocinéticas: graxa Tutela MRM 2/L, 0,075 kg');
const R_VEL = MANr('PDF 249 (F-19)', 'velocidade máxima por marcha 36 / 69 / 102 / 134 / 152 km/h; ré 40');
const R_CAT_M4 = CATr('padrão M4', '3ª 38/25 e 4ª 37/32 coincidem com o EDX; 5ª 37/35 e final 15/61 não (outro mercado)');
const R_CAT_TRAMB = CATr('tab. 21221/05', 'comando por 2 cabos (engate e seleção) — outro mercado');

const lv = (oque: string, paraque: string, como: string, conecta: string, defeito: string, diagnostico: string, manutencao: string): Levels =>
  ({ oque, paraque, como, conecta, defeito, diagnostico, manutencao });
const PT = (...xs: string[]) => ['Veículo', 'Transmissão', ...xs];
const APX: Status = 'APROXIMADA';
const GEO_NOTE = ' Reconstrução paramétrica, não é CAD de fábrica.';

// ------------------------------------------------------------------ embreagem
const EMB_PARTS: PartInfo[] = [
  {
    id: 'emb.plato', name: 'Platô da embreagem', popular: 'platô', technical: 'Conjunto de pressão: carcaça de aço estampado, placa de pressão de ferro fundido e mola diafragma',
    system: 'embreagem', path: PT('Embreagem', 'Platô'),
    location: 'Aparafusado ao volante do motor, no lado esquerdo do motor (Z≈−0,075 a −0,12 m), coaxial ao virabrequim, dentro da capa seca do câmbio.',
    geometry: APX, geometryNote: 'Carcaça por revolução com abas de fixação e janelas; placa de pressão com ressaltos de fulcro; diâmetro coerente com o disco de 180 mm adotado (emb.diametro APROXIMADA). Lâminas tirantes simplificadas.' + GEO_NOTE,
    motion: 'Gira solidário ao virabrequim/volante (crankDeg). A placa de pressão recua em −Z quando a força de aperto cai (pedal acionado) — recuo exagerado ×6 na tela.',
    receives: 'Torque do volante (pelos parafusos) e força do rolamento de encosto via mola diafragma.',
    transmits: 'Força de aperto ao disco e torque por atrito na face da placa de pressão.',
    levels: lv(
      'É o conjunto de pressão da embreagem monodisco a seco: uma carcaça de aço estampado aparafusada ao volante, que abriga a placa de pressão e a mola diafragma. Com o pedal solto ele prende o disco entre a placa e o volante. A construção monodisco com diafragma é INFERIDA do catálogo (CAT 18109/00, outro mercado).',
      'Faz o disco girar junto com o motor (acoplado) ou o solta (desacoplado) para trocar de marcha, parar sem desligar o motor e arrancar de forma progressiva. A força de aperto define quanto torque passa antes de patinar.',
      'A mola diafragma, apoiada em anéis de fulcro na carcaça, empurra a placa de pressão contra o disco com força de alguns quilonewtons. O torque transmissível é T = μ·F·r_médio·2 (duas faces de atrito). Quando o rolamento empurra os dedos do diafragma, ele pivota no fulcro, a borda externa recua e as lâminas tirantes puxam a placa para trás.',
      'Fixado ao volante (motor.volante) por parafusos; prende o disco (emb.disco) contra o volante; é comandado pela mola diafragma (emb.mola_diafragma) e pelo rolamento de encosto (emb.rolamento). Fica dentro da capa seca da carcaça do câmbio (cam.carcaca).',
      'Diafragma cansado ou com dedos desnivelados causa patinação ou trepidação; placa de pressão empenada ou com manchas azuladas (superaquecimento) causa vibração ao arrancar; dedos gastos pelo rolamento deixam o desacoplamento incompleto.',
      'Teste de patinação: em 3ª ou 4ª, em baixa rotação, acelerar fundo — se a rotação sobe sem o carro acompanhar, há patinação. Trepidação na arrancada sugere placa empenada ou disco contaminado. Na bancada: medir a planicidade da placa com régua e lâmina e a altura dos dedos do diafragma.',
      'Troca-se em kit (platô, disco e rolamento) com o câmbio removido, apertando os parafusos em cruz e de forma progressiva, com o disco centralizado por ferramenta. O plano do MAN manda verificar curso/altura do pedal de embreagem a cada 40.000 km. Torques de aperto não constam nas fontes disponíveis.'),
    symptoms: ['Embreagem patinando (rotação sobe e o carro não acompanha)', 'Trepidação ao arrancar', 'Marchas arranhando por desacoplamento incompleto', 'Cheiro de lona queimada'],
    causes: ['Mola diafragma enfraquecida ou dedos desnivelados', 'Placa de pressão empenada por superaquecimento', 'Óleo ou graxa contaminando as faces', 'Desgaste natural'],
    care: ['Não usar o pedal como apoio do pé', 'Evitar meia embreagem prolongada em rampas', 'Trocar platô, disco e rolamento juntos'],
    specs: ['emb.tipo', 'emb.construcao', 'emb.diametro'],
    refs: [R_EMB, R_CAT_EMB, R_PLANO, ENGr],
    tags: ['platô', 'plato', 'placa de pressão', 'pressure plate', 'carcaça da embreagem', 'kit de embreagem', 'embreagem'],
    removable: true,
  },
  {
    id: 'emb.mola_diafragma', name: 'Mola diafragma', popular: 'diafragma do platô / chapéu chinês', technical: 'Mola prato (Belleville) com dedos radiais de alavanca',
    system: 'embreagem', path: PT('Embreagem', 'Platô', 'Mola diafragma'),
    location: 'Dentro do platô, entre a carcaça e a placa de pressão; dedos convergindo para o centro, voltados ao rolamento de encosto (Z≈−0,11 m).',
    geometry: APX, geometryNote: 'Anel cônico com 18 dedos radiais extrudados e janelas de alívio; quantidade de dedos e espessura adotadas.' + GEO_NOTE,
    motion: 'Gira com o platô. Os dedos defletem em +Z conforme o curso do rolamento (f.drive.bearingTravel, até ≈9 mm, APROXIMADA).',
    receives: 'Força axial do rolamento de encosto na ponta dos dedos.',
    transmits: 'Força de aperto à placa de pressão (borda externa) e reação aos anéis de fulcro da carcaça.',
    levels: lv(
      'É uma mola em forma de prato cônico (mola Belleville) com dedos radiais recortados, que funciona ao mesmo tempo como mola de aperto e como alavanca de desacoplamento. Faz parte do platô; sua presença é INFERIDA do catálogo de outro mercado.',
      'Gera a força que prende o disco e permite aliviá-la com pouca força no pedal. Sua curva força × deflexão é decrescente depois de certo achatamento, o que deixa o pedal leve no fim do curso e mantém o aperto quase constante com o desgaste do disco.',
      'A borda externa apoia na placa de pressão e um anel intermediário apoia nos fulcros da carcaça. Empurrando o centro (dedos) em direção ao volante, a mola gira em torno do fulcro como alavanca e sua borda externa se afasta, aliviando a placa. A relação de alavanca é a razão entre as distâncias dedo–fulcro e fulcro–borda.',
      'Montada no platô (emb.plato); recebe o rolamento de encosto (emb.rolamento) no centro e empurra a placa de pressão contra o disco (emb.disco).',
      'Dedos gastos ou desnivelados geram desacoplamento incompleto e trepidação; perda de carga por fadiga térmica causa patinação; dedo trincado provoca ruído e vibração.',
      'Com o câmbio removido: inspecionar as marcas do rolamento nas pontas dos dedos e medir altura e alinhamento dos dedos com relógio comparador. Ruído que muda ao tocar o pedal indica contato rolamento–dedos.',
      'Não é vendida separadamente: substitui-se o platô completo. Verificar o desgaste dos dedos sempre junto com o rolamento de encosto.'),
    symptoms: ['Pedal com degrau ou pesado', 'Marchas arranhando', 'Ruído metálico ao pisar o pedal'],
    causes: ['Desgaste das pontas dos dedos', 'Fadiga térmica da mola', 'Rolamento de encosto travado arrastando os dedos'],
    care: ['Não segurar o carro em rampa patinando a embreagem', 'Trocar junto com o rolamento de encosto'],
    specs: ['emb.construcao', 'emb.tipo'],
    refs: [R_CAT_EMB, R_EMB, ENGr],
    tags: ['diafragma', 'mola prato', 'chapéu chinês', 'Belleville', 'dedos do platô', 'diaphragm spring'],
    removable: false,
  },
  {
    id: 'emb.disco', name: 'Disco de embreagem', popular: 'disco', technical: 'Disco de fricção com cubo estriado, molas de amortecimento torcional e duas faces de lona',
    system: 'embreagem', path: PT('Embreagem', 'Disco'),
    location: 'Entre o volante (Z≈−0,075 m) e a placa de pressão, coaxial ao virabrequim; o cubo desliza nas estrias da ponta do eixo primário.',
    geometry: APX, geometryNote: 'Diâmetro de 180 mm adotado (emb.diametro APROXIMADA, lacuna documental); 6 molas torcionais, rebites e chapa de assentamento ilustrativos.' + GEO_NOTE,
    motion: 'Gira com o eixo primário (f.drive.inputAngle). Afasta-se do volante pelo f.drive.discGap (mm), exagerado ×6 na tela.',
    receives: 'Torque do volante e da placa de pressão, por atrito nas duas faces.',
    transmits: 'Torque ao eixo primário pelo cubo estriado, filtrado pelas molas torcionais.',
    levels: lv(
      'É o disco de fricção da embreagem: uma chapa de aço com duas coroas de material de atrito (lonas) rebitadas, um cubo estriado no centro e molas helicoidais tangenciais entre o cubo e a chapa. O diâmetro do EDX não está documentado; o modelo adota 180 mm (APROXIMADA).',
      'Liga o motor ao câmbio quando apertado entre volante e placa de pressão e permite o acoplamento gradual (patinação controlada) na arrancada. As molas torcionais amortecem as pulsações de torque do motor de 4 cilindros, reduzindo o ruído das engrenagens.',
      'O torque passa por atrito seco: T = μ·F·r_médio·2 faces (μ ≈ 0,3 a 0,4 em lonas orgânicas). Enquanto patina, a diferença de rotação vira calor nas lonas. Do anel de atrito o torque passa às molas torcionais e delas ao cubo, que o entrega ao primário pelas estrias, onde o disco pode deslizar axialmente.',
      'Prensado entre o volante (motor.volante) e a placa do platô (emb.plato); o cubo encaixa nas estrias do eixo primário (cam.eixo_primario).',
      'Lonas gastas até os rebites, vitrificadas ou contaminadas por óleo (retentor do virabrequim ou do primário) causam patinação e trepidação; molas torcionais soltas fazem estalos; estrias gastas geram folga e ruído nas trocas de carga.',
      'Teste de patinação em marcha alta e baixa rotação; observar trepidação na arrancada e cheiro de queimado. Na bancada: medir a espessura das lonas acima dos rebites, o empeno lateral e a folga do cubo nas estrias do primário.',
      'Troca em kit com platô e rolamento, centralizando o disco com ferramenta antes de apertar o platô e respeitando o lado indicado para o volante. Corrigir vazamentos de óleo antes de montar um disco novo.'),
    symptoms: ['Patinação em marchas altas', 'Trepidação na arrancada', 'Estalo ao aplicar ou aliviar o acelerador', 'Cheiro de lona queimada'],
    causes: ['Lonas gastas ou vitrificadas', 'Contaminação por óleo', 'Molas torcionais quebradas', 'Uso prolongado de meia embreagem'],
    care: ['Evitar arrancadas com rotação alta e meia embreagem prolongada', 'Não descansar o pé no pedal', 'Corrigir vazamentos de óleo do motor e do câmbio'],
    specs: ['emb.diametro', 'emb.construcao', 'emb.tipo', 'sim.inercia'],
    refs: [R_EMB, R_CAT_EMB, ENGr],
    tags: ['disco', 'disco de fricção', 'lona da embreagem', 'clutch disc', 'amortecedor torcional', 'molas do disco'],
    removable: true,
  },
  {
    id: 'emb.rolamento', name: 'Rolamento de encosto', popular: 'rolamento da embreagem / colar', technical: 'Rolamento axial de desacoplamento em luva deslizante sobre o tubo-guia',
    system: 'embreagem', path: PT('Embreagem', 'Rolamento de encosto'),
    location: 'Sobre o tubo-guia da tampa do câmbio, ao redor do eixo primário (Z≈−0,115 a −0,135 m), de frente para os dedos do diafragma.',
    geometry: APX, geometryNote: 'Luva, pistas e esferas por revolução; dimensões adotadas.' + GEO_NOTE,
    motion: 'Desliza em +Z na direção do diafragma pelo curso f.drive.bearingTravel (até ≈9 mm, APROXIMADA), empurrado pelo garfo.',
    receives: 'Força do garfo de embreagem.',
    transmits: 'Força axial às pontas dos dedos da mola diafragma, que giram com o motor.',
    levels: lv(
      'É um rolamento axial montado numa luva que desliza sobre o tubo-guia saído do câmbio. Sua face giratória encosta nos dedos do diafragma, que giram com o motor, enquanto a luva fica parada.',
      'Transforma o empurrão do garfo (peça parada) em força sobre o diafragma (peça girando a até ~6000 rpm) sem atrito de escorregamento. É o elo entre o comando do pedal e o platô.',
      'Uma pista gira com os dedos e as esferas rolam entre as pistas, suportando a carga axial do desacoplamento. Como a embreagem é auto-regulável (MAN PDF 241: pedal sem curso morto), uma pequena pré-carga mantém o contato permanente e compensa o desgaste do disco.',
      'Empurrado pelo garfo (emb.garfo); apoia-se na mola diafragma (emb.mola_diafragma); desliza sobre o tubo-guia da carcaça (cam.carcaca) ao redor do eixo primário (cam.eixo_primario).',
      'Chiado ou zumbido que aparece ou muda ao pisar o pedal; travamento que desgasta as pontas dos dedos do diafragma; luva engripada no tubo-guia deixando o pedal áspero.',
      'Com o motor em lenta e em ponto morto, pisar levemente no pedal: se surgir ou mudar um chiado, suspeitar do rolamento. Com o câmbio fora, girar à mão buscando aspereza e verificar as marcas nos dedos do diafragma.',
      'Substituir sempre junto com platô e disco; lubrificar levemente o tubo-guia e os pontos de contato do garfo, sem excesso que possa contaminar o disco.'),
    symptoms: ['Chiado ao pisar o pedal', 'Pedal áspero', 'Vibração no pedal'],
    causes: ['Desgaste natural', 'Pé apoiado no pedal', 'Tubo-guia sem lubrificação'],
    care: ['Não dirigir com o pé apoiado no pedal', 'Trocar junto com o kit de embreagem'],
    specs: ['emb.construcao', 'emb.tipo'],
    refs: [R_CAT_EMB, R_EMB],
    tags: ['rolamento de embreagem', 'colar', 'rolamento de desacoplamento', 'release bearing', 'rolamento axial', 'rolamento de encosto'],
    removable: true,
  },
  {
    id: 'emb.garfo', name: 'Garfo da embreagem', popular: 'garfo', technical: 'Alavanca de desacoplamento com eixo pivô vertical e braço externo para o cabo',
    system: 'embreagem', path: PT('Embreagem', 'Garfo'),
    location: 'Dentro da capa seca do câmbio, atrás do rolamento; o eixo pivô atravessa a carcaça e sai por cima, onde fica o braço que recebe o cabo (X≈1,13–1,27 m, Y≈0,34–0,54 m).',
    geometry: APX, geometryNote: 'Eixo vertical, garfo de duas pontas e braço externo desenhados; posição e forma APROXIMADAS (comando a cabo INFERIDO).' + GEO_NOTE,
    motion: 'Gira em torno do eixo vertical, com ângulo proporcional ao curso do rolamento.',
    receives: 'Tração do cabo no braço externo.',
    transmits: 'Força ao rolamento de encosto, multiplicada pela relação de braços.',
    levels: lv(
      'É uma alavanca que gira em torno de um eixo apoiado na carcaça do câmbio: o braço externo recebe o cabo e as duas pontas internas empurram a luva do rolamento de encosto.',
      'Multiplica a força do cabo e muda sua direção para empurrar o rolamento ao longo do eixo primário. A relação de braços define quanto curso de cabo vira curso de rolamento.',
      'Pelo equilíbrio de momentos, força do cabo × braço externo = força no rolamento × braço interno: braço externo mais longo reduz o esforço e aumenta o curso necessário. A rotação do eixo pivô desloca as pontas do garfo em +Z, empurrando o rolamento contra o diafragma.',
      'Recebe o cabo (emb.cabo) no braço externo; empurra o rolamento (emb.rolamento); seu eixo apoia em buchas na carcaça (cam.carcaca).',
      'Buchas do eixo gastas geram folga e ruído; pontas desgastadas ou trincadas deixam o desacoplamento incompleto; braço empenado altera o curso efetivo.',
      'Movimentar o braço externo à mão com o cabo solto: folga radial indica buchas gastas. Desacoplamento incompleto com o cabo em ordem sugere garfo ou pontas desgastados (conferir com o câmbio fora).',
      'Inspecionar na troca do kit de embreagem; lubrificar levemente os pontos de contato com o rolamento e o eixo pivô.'),
    symptoms: ['Folga anormal no pedal', 'Marchas arranhando', 'Rangido ao pisar o pedal'],
    causes: ['Buchas do eixo pivô gastas', 'Pontas do garfo desgastadas', 'Falta de lubrificação'],
    care: ['Lubrificar as articulações na troca do kit'],
    specs: ['emb.acionamento', 'emb.tipo'],
    refs: [R_CAT_CABO, R_EMB, ENGr],
    tags: ['garfo', 'alavanca da embreagem', 'forquilha', 'release fork', 'braço da embreagem'],
    removable: true,
  },
  {
    id: 'emb.cabo', name: 'Cabo de embreagem', popular: 'cabo da embreagem', technical: 'Cabo de aço com conduíte (cabo Bowden) e dispositivo de auto-regulagem',
    system: 'embreagem', path: PT('Embreagem', 'Comando', 'Cabo'),
    location: 'Do topo do pedal, atravessa o corta-fogo (X≈0,82 m) no lado esquerdo e segue pelo cofre até o braço do garfo, sobre a capa do câmbio.',
    geometry: APX, geometryNote: 'Traçado por curva suave entre pontos-guia APROXIMADOS; acionamento por cabo é INFERIDA (CAT 18101/05, outro mercado).' + GEO_NOTE,
    motion: 'O terminal junto ao garfo acompanha o braço externo.',
    receives: 'Força do pedal.',
    transmits: 'Tração ao braço do garfo.',
    levels: lv(
      'É um cabo de aço que corre dentro de um conduíte flexível (cabo Bowden), ligando o pedal ao garfo da embreagem. O catálogo da família 178 traz cabo em todas as tabelas, mas é de outro mercado: no EDX o acionamento por cabo é INFERIDA e deve ser conferido no carro.',
      'Leva a força do pé até o câmbio por um caminho curvo, sem varões rígidos. O mecanismo auto-regulável (MAN PDF 241) mantém o pedal sem curso morto à medida que o disco se desgasta.',
      'O conduíte apoia nas duas pontas e o cabo interno, tracionado, desliza dentro dele: a força é transmitida por tração, com perdas por atrito que crescem com as curvas do traçado. O auto-regulador compensa a mudança de posição do diafragma quando as lonas se desgastam.',
      'Do pedal (emb.pedal) ao braço do garfo (emb.garfo); atravessa o corta-fogo (est.corta_fogo) e tem o conduíte apoiado num suporte da carcaça do câmbio (cam.carcaca).',
      'Fios rompidos ou ressecamento geram pedal duro e trancos; regulador travado deixa a embreagem desacoplando tarde (marchas arranham) ou patinando; ruptura deixa o pedal solto no fundo.',
      'Pedal pesado ou com degraus: soltar o cabo no garfo e movê-lo à mão para sentir agarramentos. Conferir altura e curso do pedal na verificação do plano de manutenção.',
      'O plano do MAN pede verificar curso/altura do pedal de embreagem a cada 40.000 km. Substituir o cabo ao primeiro sinal de fios rompidos; não lubrificar cabos com revestimento interno de polímero com óleo grosso.'),
    symptoms: ['Pedal duro ou com trancos', 'Pedal sem retorno', 'Embreagem pegando muito alto ou muito baixo'],
    causes: ['Fios rompidos ou oxidados', 'Conduíte amassado', 'Auto-regulador travado'],
    care: ['Verificar curso do pedal a cada 40.000 km', 'Trocar ao sinal de desfiamento'],
    specs: ['emb.acionamento', 'emb.tipo'],
    refs: [R_CAT_CABO, R_EMB, R_PLANO],
    tags: ['cabo', 'cabo da embreagem', 'cabo Bowden', 'comando da embreagem', 'clutch cable'],
    removable: true,
  },
  {
    id: 'emb.pedal', name: 'Pedal de embreagem', popular: 'pedal da embreagem', technical: 'Pedal suspenso pivotado na pedaleira, com mola de retorno',
    system: 'embreagem', path: PT('Embreagem', 'Comando', 'Pedal'),
    location: 'Na pedaleira, à esquerda do pedal de freio (Z≈−0,42 m), sob o painel; sapata em X≈0,62 m, Y≈0,42 m (L.pedals).',
    geometry: APX, geometryNote: 'Braço estampado com sapata e eixo pivô; posição a partir de L.pedals com Z≈−0,42 (APROXIMADA).' + GEO_NOTE,
    motion: 'Gira em torno do eixo pivô proporcional a f.inputs.clutchPedal (0 solto … 1 no fundo).',
    receives: 'Força do pé do motorista.',
    transmits: 'Tração ao cabo de embreagem.',
    levels: lv(
      'É o pedal da esquerda, suspenso num eixo na pedaleira sob o painel. Ao ser pressionado ele puxa o cabo que aciona o garfo. Segundo o MAN (PDF 241), a embreagem é auto-regulável e o pedal não tem curso morto.',
      'Permite ao motorista desacoplar o motor das rodas para dar a partida, trocar de marcha e parar, e dosar o acoplamento na arrancada.',
      'É uma alavanca: o braço longo até a sapata multiplica a força do pé sobre o braço curto onde se prende o cabo. O curso de mais de 100 mm na sapata vira poucos milímetros no rolamento, pela soma das relações de alavanca do pedal, do garfo e do diafragma.',
      'Puxa o cabo (emb.cabo), que aciona o garfo (emb.garfo); fica ao lado do pedal de freio (frei.pedal) na mesma pedaleira.',
      'Bucha do eixo gasta gera folga lateral e rangidos; mola de retorno quebrada deixa o pedal sem voltar; pedal muito alto ou muito baixo indica regulador ou cabo com problema.',
      'Medir altura e curso do pedal e comparar com o padrão do carro; pedal que agarra indica cabo ou regulador; ruído no eixo indica bucha gasta.',
      'Verificar curso/altura do pedal a cada 40.000 km (MAN PDF 195–197); lubrificar o eixo da pedaleira; manter o tapete fixo para não limitar o curso.'),
    symptoms: ['Pedal não volta', 'Rangido no pedal', 'Pedal mais alto ou mais baixo que o normal'],
    causes: ['Mola de retorno quebrada', 'Bucha do eixo gasta', 'Cabo agarrando'],
    care: ['Não apoiar o pé no pedal', 'Manter o tapete fixo'],
    specs: ['emb.tipo', 'emb.acionamento'],
    refs: [R_EMB, R_PLANO, R_CAT_CABO],
    tags: ['pedal', 'pedal da embreagem', 'pedaleira', 'clutch pedal'],
    removable: true,
  },
];

// ------------------------------------------------------------------ câmbio
const fmt = (x: number, d = 3) => x.toFixed(d).replace('.', ',');
const VMAX: Record<GearKey, number> = { '1': 36, '2': 69, '3': 102, '4': 134, '5': 152 };

function pairInfo(p: PairDef): PartInfo {
  const r = p.zD / p.zd;
  const err = (Math.abs(r - p.ratioMan) / p.ratioMan) * 100;
  const mt = mtOf(p.zd, p.zD);
  const mn = mt * Math.cos(HELIX_DEG * D2R);
  const sync = p.sync === 'cam.sincronizador_12' ? '1ª–2ª' : p.sync === 'cam.sincronizador_34' ? '3ª–4ª' : '5ª';
  const cat = p.key === '3' || p.key === '4' ? ' Este par coincide com o catálogo CAT padrão M4 (outro mercado), o que reforça a escolha.' : '';
  const over = r < 1 ? ' É uma sobremarcha (relação < 1): o secundário gira mais rápido que o motor, reduzindo rotação e consumo em velocidade de cruzeiro.' : '';
  return {
    id: p.id, name: `Engrenagens da ${p.label} marcha`, popular: `par da ${p.label}`, technical: `Par de engrenagens cilíndricas helicoidais ${p.zd}/${p.zD} (motora no primário, movida louca no secundário)`,
    system: 'cambio', path: PT('Câmbio', 'Engrenagens', `${p.label} marcha`),
    location: `Dentro da carcaça do câmbio, plano Z≈${fmt(p.z)} m: motora no eixo primário, movida no eixo secundário, ao lado do sincronizador da ${sync}.`,
    geometry: APX,
    geometryNote: `Dentes ${p.zd}/${p.zD} escolhidos para reproduzir a relação do MAN (${fmt(r, 4)} contra ${fmt(p.ratioMan)}; erro ${fmt(err, 2)} %). Dentes reais não documentados (trans.dentes APROXIMADA). Módulo transversal ${fmt(mt * 1000, 2)} mm (normal ≈ ${fmt(mn * 1000, 2)} mm), hélice ≈ ${HELIX_DEG}°, distância entre eixos ≈ ${fmt(CD * 1000, 1)} mm do layout.` + GEO_NOTE,
    motion: `A motora gira com o primário. A movida gira louca no secundário (ângulo do primário ÷ ${fmt(r, 3)}) e fica solidária ao secundário quando a ${p.label} está engatada.`,
    receives: 'Torque do eixo primário (engrenagem motora).',
    transmits: `Torque multiplicado por ${fmt(p.ratioMan)} ao eixo secundário, via sincronizador da ${sync}, quando engatada.`,
    levels: lv(
      `É o par de engrenagens da ${p.label} marcha: uma engrenagem motora fixa no eixo primário e uma movida que gira livre (louca) sobre rolamento de agulhas no eixo secundário. A relação ${fmt(p.ratioMan)} é CONFIRMADA pelo MAN (PDF 241); os dentes ${p.zd}/${p.zD} são APROXIMADOS, escolhidos para reproduzi-la.${cat}`,
      `Define a relação da ${p.label} marcha: multiplica o torque do motor por ${fmt(p.ratioMan)} e divide a rotação na mesma proporção. Com o diferencial 4,357, a ${p.label} dá ${VMAX[p.key]} km/h de velocidade máxima segundo o MAN (PDF 249).${over}`,
      `As engrenagens estão sempre engrenadas (câmbio de engrenamento constante); a movida só transmite torque quando a luva do sincronizador a trava ao secundário. A relação é a razão entre os números de dentes (${p.zD}/${p.zd}). Dentes helicoidais engrenam de forma gradual (vários dentes em contato), mais silenciosos que os retos, mas geram força axial absorvida pelos rolamentos.`,
      `A motora faz parte do eixo primário (cam.eixo_primario); a movida gira no eixo secundário (cam.eixo_secundario) e é travada pelo sincronizador (${p.sync}). O conjunto banha no óleo da caixa (trans.oleo).`,
      'Dentes lascados ou picados (pitting) causam ruído que muda com a carga; folga excessiva nos rolamentos de agulhas da movida provoca uivo em todas as marchas; desgaste dos dentes de engate faz a marcha escapar.',
      `Ruído (uivo) que aparece só na ${p.label} indica o par ou o rolamento da movida; ruído em aceleração e não em desaceleração aponta a face de contato. Com a caixa aberta: inspecionar dentes, dentes de engate e folgas axiais.`,
      'Manter o nível do óleo correto: verificar a cada 40.000 km e trocar a cada 100.000 km (MAN PDF 195–197), com 2,0 L de Tutela ZC 80/S SAE 80W EP API GL4 (MAN PDF 253, 255). Reparo interno exige desmontagem do câmbio.'),
    symptoms: [`Uivo ou ronco só em ${p.label}`, `${p.label} escapando`, 'Ruído que muda com acelerar/desacelerar'],
    causes: ['Óleo baixo ou contaminado', 'Desgaste dos dentes ou do rolamento de agulhas', 'Dentes de engate arredondados'],
    care: ['Respeitar o nível e a troca do óleo da caixa', 'Pisar a embreagem até o fim ao trocar de marcha'],
    specs: [p.spec, 'trans.dentes', 'trans.final', 'trans.oleo'],
    refs: [R_REL, ...(p.key === '3' || p.key === '4' ? [R_CAT_M4] : []), R_VEL, R_OLEO, ENGr],
    tags: [`${p.label} marcha`, ['primeira', 'segunda', 'terceira', 'quarta', 'quinta'][Number(p.key) - 1], 'engrenagem', 'par de engrenagens', 'pinhão', 'engrenagem helicoidal', 'gear'],
    removable: false,
  };
}

function syncInfo(id: string, label: string, gears: string, z: number, extra: string): PartInfo {
  return {
    id, name: `Sincronizador da ${label}`, popular: `sincronizado da ${label}`, technical: 'Cubo estriado + luva deslizante + anéis sincronizadores cônicos (tipo Borg-Warner)',
    system: 'cambio', path: PT('Câmbio', 'Sincronizadores', label),
    location: `No eixo secundário, plano Z≈${fmt(z)} m, ${gears}.`,
    geometry: APX, geometryNote: 'Cubo, luva com canal para o garfo e anéis cônicos por revolução; tipo do sincronizador e dimensões não documentados.' + GEO_NOTE,
    motion: 'Gira com o eixo secundário. A luva desliza ≈6 mm para o lado da marcha selecionada (f.inputs.gear).',
    receives: 'Torque da engrenagem movida engatada (pelos dentes de engate).',
    transmits: 'Torque ao eixo secundário pelo cubo estriado.',
    levels: lv(
      `É o conjunto que trava as engrenagens ${gears} ao eixo secundário: um cubo fixo ao eixo por estrias, uma luva que desliza sobre ele e anéis sincronizadores de bronze com cone de atrito. O tipo (cone simples, padrão Borg-Warner) é INFERIDO.${extra}`,
      'Permite engatar a marcha sem ranger: antes de os dentes da luva encaixarem nos dentes de engate da engrenagem, ele iguala as rotações da engrenagem louca e do eixo.',
      'Ao mover a alavanca, o garfo empurra a luva; ela pressiona o anel contra o cone da engrenagem e o atrito sincroniza as rotações. Enquanto há diferença de rotação, os chanfros do anel bloqueiam a luva; igualadas as rotações, a luva passa e trava a engrenagem ao cubo (acoplamento por forma, sem patinação).',
      `O cubo encaixa no eixo secundário (cam.eixo_secundario); a luva é movida pelo garfo (cam.garfos) e engata as engrenagens ${gears}.`,
      'Anéis gastos fazem a marcha arranhar ao engatar rapidamente; dentes de engate gastos fazem a marcha escapar; molas e chavetas quebradas deixam a luva sem centralizar.',
      'Arranhar só ao engatar rápido indica anel sincronizador gasto; arranhar sempre, mesmo devagar, aponta embreagem que não desacopla. Na bancada: medir a folga entre anel e engrenagem com o anel assentado no cone.',
      'Usar o óleo especificado (GL4 — óleos GL5 podem atacar o bronze) e trocar nos intervalos do MAN; pisar a embreagem até o fim e não forçar a alavanca.'),
    symptoms: ['Marcha arranhando ao engatar', 'Marcha escapando', 'Alavanca dura'],
    causes: ['Anel sincronizador gasto', 'Óleo inadequado', 'Embreagem não desacoplando totalmente'],
    care: ['Trocar de marcha sem pressa excessiva', 'Usar óleo GL4 especificado'],
    specs: ['trans.tipo', 'trans.oleo'],
    refs: [R_REL, R_OLEO, ENGr],
    tags: ['sincronizador', 'sincronizado', 'anel sincronizador', 'luva', 'cubo sincronizador', 'synchro', 'trambulador interno'],
    removable: false,
  };
}

const CAM_PARTS: PartInfo[] = [
  {
    id: 'cam.carcaca', name: 'Carcaça do câmbio', popular: 'caixa de câmbio', technical: 'Carcaça de liga de alumínio fundido com capa seca da embreagem, alojamento do diferencial e tampa traseira',
    system: 'cambio', path: PT('Câmbio', 'Carcaça'),
    location: 'À esquerda do motor (Z≈−0,06 a −0,52 m), fixada ao bloco pela capa seca (sino) da embreagem; o alojamento do diferencial fica atrás e abaixo do primário.',
    geometry: APX, geometryNote: 'Capa seca (sino) por revolução em torno do eixo do virabrequim, da face do bloco (Z≈−0,057) até L.bellhousingZ (−0,16), aberta no setor do diferencial; corpo por extrusão de contorno envolvendo primário, secundário, intermediária da ré e hastes, até L.gearboxEndZ (−0,52); alojamento do diferencial, parede intermediária e tampa traseira. Material e forma APROXIMADOS; pode ser exibida como fantasma.' + GEO_NOTE,
    motion: 'Fixa (apoiada no bloco e nos coxins).',
    receives: 'Reações de torque e forças dos rolamentos dos eixos; peso do conjunto.',
    transmits: 'Reação ao bloco do motor e aos coxins.',
    levels: lv(
      'É o corpo da caixa de mudanças: uma peça fundida em liga de alumínio que, num carro de tração dianteira com motor transversal, reúne a capa seca da embreagem, a caixa de marchas e o alojamento do diferencial (MAN PDF 241–242: diferencial incorporado). Material e forma exatos não estão documentados.',
      'Sustenta os eixos nos rolamentos com distâncias e alinhamentos precisos, guarda o óleo de lubrificação e protege engrenagens e diferencial. Também une rigidamente câmbio e motor, formando o grupo motopropulsor.',
      'Os rolamentos dos eixos ficam em alojamentos usinados; a força de separação e a força axial das engrenagens helicoidais são reagidas pela carcaça. O óleo fica no fundo e é espalhado por borrifo (salpico) pelas engrenagens; um respiro evita pressão interna.',
      'Aparafusada ao bloco (motor.bloco); abriga eixos (cam.eixo_primario, cam.eixo_secundario), sincronizadores, garfos e diferencial (dif.caixa); dela saem os semieixos (semi.esquerdo, semi.direito). Recebe o motor de partida (motor.motor_partida) e o garfo/cabo da embreagem.',
      'Vazamentos pelos retentores dos semieixos ou pela junção das metades; trincas por impacto embaixo; desgaste dos alojamentos de rolamento gerando ruído e marchas escapando.',
      'Manchas de óleo sob o câmbio: limpar e observar a origem (retentor, junta, bujão). Verificar o nível pelo bujão de nível com o carro nivelado. Ruído com variação de carga pode vir de rolamentos dos eixos.',
      'Óleo: 2,0 L de Tutela ZC 80/S SAE 80W EP API GL4 (MAN PDF 253, 255); verificar o nível a cada 40.000 km e trocar a cada 100.000 km (MAN PDF 195–197). Para trocar a embreagem, a caixa precisa ser removida ou afastada do motor.'),
    symptoms: ['Vazamento de óleo sob o câmbio', 'Ruído de rolamento', 'Marchas escapando'],
    causes: ['Retentores ressecados', 'Nível de óleo baixo', 'Impacto na parte inferior'],
    care: ['Verificar o nível a cada 40.000 km', 'Trocar o óleo a cada 100.000 km', 'Evitar impactos em valetas'],
    specs: ['trans.tipo', 'trans.oleo', 'motor.montagem'],
    refs: [R_REL, R_DIF, R_OLEO, R_PLANO, ENGr],
    tags: ['caixa de câmbio', 'carcaça', 'capa seca', 'sino da embreagem', 'transeixo', 'transaxle', 'caixa de mudanças', 'câmbio'],
    removable: true,
  },
  {
    id: 'cam.eixo_primario', name: 'Eixo primário', popular: 'piloto / eixo de entrada', technical: 'Eixo de entrada com estrias para o disco e engrenagens motoras usinadas ou fixas',
    system: 'cambio', path: PT('Câmbio', 'Eixos', 'Primário'),
    location: 'Coaxial ao virabrequim (X≈1,265 m, Y≈0,415 m), da ponta piloto no volante até Z≈−0,50 m.',
    geometry: APX, geometryNote: 'Eixo escalonado por revolução com estrias e engrenagens motoras (1ª e ré usinadas no próprio eixo). Diâmetros e comprimentos adotados.' + GEO_NOTE,
    motion: 'Gira com f.drive.inputAngle (mesmo ângulo do disco de embreagem).',
    receives: 'Torque do disco de embreagem pelas estrias.',
    transmits: 'Torque às engrenagens motoras de todas as marchas.',
    levels: lv(
      'É o eixo de entrada da caixa: recebe o disco de embreagem nas estrias da ponta e leva as engrenagens motoras de todas as marchas (as menores, da 1ª e da ré, são usinadas no próprio eixo). Fica alinhado com o virabrequim.',
      'Leva o torque do motor, depois da embreagem, a todos os pares de engrenagens ao mesmo tempo. Como as engrenagens estão sempre engrenadas, é a escolha do sincronizador que decide qual par trabalha.',
      'Apoia-se em rolamentos na carcaça; a ponta piloto centra-se no volante/virabrequim. Gira na rotação do motor com a embreagem acoplada; com a embreagem acionada e em ponto morto, desacelera sozinho, o que o sincronizador corrige na próxima troca.',
      'Recebe o disco (emb.disco); suas engrenagens engrenam com as movidas (cam.engrenagens_1…5) e, pela intermediária, com a ré (cam.engrenagens_re); o rolamento de encosto (emb.rolamento) desliza sobre o tubo-guia ao redor dele.',
      'Estrias gastas geram trancos e ruído; rolamentos gastos geram uivo constante com a embreagem acoplada; retentor vazando contamina o disco com óleo.',
      'Ruído em ponto morto com a embreagem acoplada que some ao pisar o pedal sugere rolamento do primário. Com a caixa aberta: folga das estrias com o disco e estado dos rolamentos.',
      'Na troca do kit de embreagem, limpar as estrias e aplicar fina camada de graxa; conferir o retentor. Lubrificação pelo óleo da caixa.'),
    symptoms: ['Ruído em ponto morto que some ao pisar a embreagem', 'Óleo no disco de embreagem'],
    causes: ['Rolamento gasto', 'Retentor vazando', 'Estrias desgastadas'],
    care: ['Manter o nível do óleo da caixa'],
    specs: ['trans.tipo', 'trans.dentes'],
    refs: [R_REL, ENGr],
    tags: ['eixo piloto', 'eixo de entrada', 'árvore primária', 'input shaft', 'primário'],
    removable: false,
  },
  {
    id: 'cam.eixo_secundario', name: 'Eixo secundário', popular: 'eixo de saída', technical: 'Eixo de saída com engrenagens movidas loucas, cubos sincronizadores e pinhão do diferencial',
    system: 'cambio', path: PT('Câmbio', 'Eixos', 'Secundário'),
    location: `Paralelo ao primário, atrás e abaixo dele (X≈${fmt(SX, 2)} m, Y≈${fmt(SY, 3)} m), de Z≈−0,15 a −0,50 m; o pinhão de 14 dentes fica na ponta junto à coroa.`,
    geometry: APX, geometryNote: `Distância ao primário ≈ ${fmt(CD * 1000, 1)} mm (layout). Eixo escalonado por revolução; pinhão modelado na peça dif.pinhao.` + GEO_NOTE,
    motion: 'Gira com f.drive.outputAngle (sentido oposto ao primário nas marchas à frente).',
    receives: 'Torque da engrenagem movida engatada, pelo cubo do sincronizador.',
    transmits: 'Torque ao pinhão (14 dentes) do diferencial.',
    levels: lv(
      'É o eixo de saída da caixa, paralelo ao primário: leva as engrenagens movidas (que giram loucas sobre ele), os cubos dos sincronizadores e, na ponta, o pinhão que aciona a coroa do diferencial. Num câmbio de dois eixos de tração dianteira não há eixo intermediário: o secundário já é a saída.',
      'Recebe o torque da marcha engatada e o leva ao diferencial. Sua rotação é a do motor dividida pela relação da marcha.',
      'Nas marchas à frente gira em sentido contrário ao primário (um engrenamento externo); na ré, a engrenagem intermediária inverte mais uma vez o sentido. O pinhão de 14 dentes engrena com a coroa de 61: redução final 4,357 (MAN PDF 242).',
      'Engrenagens movidas das marchas (cam.engrenagens_1…5), sincronizadores (cam.sincronizador_12/34/5), ré (cam.engrenagens_re) e pinhão (dif.pinhao) que engrena com a coroa (dif.coroa).',
      'Rolamentos gastos geram uivo que varia com a velocidade em todas as marchas; folga axial excessiva faz marchas escaparem.',
      'Ruído que acompanha a velocidade do carro em todas as marchas (e não a rotação do motor) aponta secundário, pinhão/coroa ou rolamentos do diferencial.',
      'Lubrificado pelo óleo da caixa; manter nível e intervalos do MAN.'),
    symptoms: ['Uivo proporcional à velocidade', 'Marchas escapando'],
    causes: ['Rolamentos gastos', 'Óleo baixo'],
    care: ['Manter o nível do óleo da caixa'],
    specs: ['trans.tipo', 'trans.final', 'trans.dentes'],
    refs: [R_REL, R_DIF, ENGr],
    tags: ['eixo de saída', 'árvore secundária', 'output shaft', 'secundário'],
    removable: false,
  },
  ...PAIRS.map(pairInfo),
  {
    id: 'cam.engrenagens_re', name: 'Engrenagens da marcha à ré', popular: 'engrenagens da ré', technical: 'Trem de dentes retos 11 → 25 (intermediária deslizante) → 43',
    system: 'cambio', path: PT('Câmbio', 'Engrenagens', 'Ré'),
    location: `Plano Z≈${fmt(REV.z)} m: motora no primário, intermediária num eixo próprio à frente e abaixo do primário, movida fixa no secundário.`,
    geometry: APX, geometryNote: `Dentes 11/25/43 escolhidos para reproduzir a relação do MAN (43/11 = ${fmt(43 / 11, 4)} contra ${fmt(REV.ratioMan)}); módulo ${fmt(REV.m * 1000, 1)} mm, dentes retos. Dentes reais e arranjo (intermediária deslizante) não documentados (trans.dentes APROXIMADA).` + GEO_NOTE,
    motion: 'A intermediária desliza no seu eixo até engrenar quando a ré é selecionada e só então gira; a movida gira sempre com o secundário.',
    receives: 'Torque do eixo primário.',
    transmits: 'Torque com relação 3,909 e sentido invertido ao eixo secundário.',
    levels: lv(
      'São três engrenagens de dentes retos: a motora no primário, a intermediária (que só engrena quando a ré é selecionada) e a movida no secundário. A relação 3,909 é CONFIRMADA (MAN PDF 241); o arranjo e os dentes 11/25/43 são APROXIMADOS.',
      'Fazem o carro andar para trás: a intermediária acrescenta um engrenamento externo e inverte o sentido de giro do secundário. A relação é curta (próxima da 1ª) para manobrar com controle; ré a até 40 km/h (MAN PDF 249).',
      'A intermediária não altera a relação (é uma engrenagem "louca" de passagem): i = 43/11. Por ter dentes retos e não ter sincronizador, a ré só deve ser engatada com o carro parado e a embreagem acionada por um instante — senão os dentes se chocam (arranhar).',
      'Motora no primário (cam.eixo_primario), movida no secundário (cam.eixo_secundario); a intermediária é deslocada pelo garfo da 5ª/ré (cam.garfos).',
      'Dentes lascados por engates com o carro em movimento; ruído característico de dentes retos (zumbido) em ré é normal.',
      'Ré arranhando ao engatar mesmo com o carro parado: esperar 2 a 3 s com a embreagem pisada ou engatar antes uma marcha à frente para parar o primário; se persistir, verificar a embreagem.',
      'Engatar sempre com o carro parado; manter o nível do óleo. Reparo exige abrir a caixa.'),
    symptoms: ['Ré arranhando', 'Ré difícil de engatar', 'Zumbido em ré (normal até certo ponto)'],
    causes: ['Engate com o carro em movimento', 'Embreagem não desacoplando', 'Dentes lascados'],
    care: ['Engatar a ré só com o carro parado', 'Aguardar o primário parar antes de engatar'],
    specs: ['trans.rr', 'trans.dentes', 'trans.oleo'],
    refs: [R_REL, R_VEL, ENGr],
    tags: ['ré', 'marcha à ré', 'engrenagem intermediária', 'reverse', 'engrenagem louca da ré'],
    removable: false,
  },
  syncInfo('cam.sincronizador_12', '1ª–2ª', 'da 1ª (lado do motor) e da 2ª', SYNC['cam.sincronizador_12'].z, ''),
  syncInfo('cam.sincronizador_34', '3ª–4ª', 'da 3ª (lado do motor) e da 4ª', SYNC['cam.sincronizador_34'].z, ''),
  syncInfo('cam.sincronizador_5', '5ª', 'da 5ª (único lado)', SYNC['cam.sincronizador_5'].z, ' Fica na extremidade da caixa, junto à tampa traseira.'),
  {
    id: 'cam.garfos', name: 'Garfos seletores e hastes', popular: 'garfos do câmbio', technical: 'Garfos de engate em hastes deslizantes com travas (interlock) e garfo da ré',
    system: 'cambio', path: PT('Câmbio', 'Comando interno', 'Garfos'),
    location: 'Acima e atrás dos eixos, dentro da carcaça; cada garfo abraça o canal da luva de um sincronizador; o garfo da ré age na intermediária.',
    geometry: APX, geometryNote: 'Três garfos semicirculares, hastes paralelas a Z e garfo da ré; posições internas APROXIMADAS.' + GEO_NOTE,
    motion: 'Cada garfo desliza junto com a luva do seu sincronizador (≈6 mm); o garfo da ré desloca a intermediária.',
    receives: 'Movimento do comando externo (alavanca e cabos de engate/seleção).',
    transmits: 'Força axial às luvas dos sincronizadores e à intermediária da ré.',
    levels: lv(
      'São as peças que empurram as luvas dos sincronizadores: um garfo para 1ª–2ª, um para 3ª–4ª e um para 5ª/ré, cada um preso a uma haste que desliza na carcaça. Um sistema de travas (interlock) impede duas marchas ao mesmo tempo.',
      'Convertem o movimento da alavanca em deslocamento axial da luva certa, permitindo selecionar e engatar a marcha.',
      'O comando externo primeiro escolhe a haste (seleção, movimento lateral da alavanca) e depois a desloca (engate, movimento para frente/para trás). Esferas com mola nas hastes dão o "clique" e mantêm a marcha engatada; o interlock bloqueia as outras hastes.',
      'Recebem o comando da alavanca (cam.alavanca) pelos cabos (cam.cabos_comando); atuam nos sincronizadores (cam.sincronizador_12, cam.sincronizador_34, cam.sincronizador_5) e na intermediária da ré (cam.engrenagens_re).',
      'Sapatas dos garfos gastas deixam a marcha escapar e criam folga; haste empenada faz a alavanca prender; mola da esfera de retenção fraca deixa a marcha saltar.',
      'Marcha que escapa sob carga, com sincronizador em ordem, sugere garfo ou retenção gastos. Com a caixa aberta: medir a folga do garfo no canal da luva.',
      'Peças internas, lubrificadas pelo óleo da caixa; troca exige desmontagem.'),
    symptoms: ['Marcha escapando', 'Alavanca presa', 'Duas marchas tentando engatar'],
    causes: ['Sapatas gastas', 'Hastes empenadas', 'Retenção com mola fraca'],
    care: ['Não descansar a mão na alavanca enquanto dirige'],
    specs: ['trans.tipo'],
    refs: [R_REL, ENGr],
    tags: ['garfo seletor', 'garfos', 'hastes', 'trambulador', 'shift fork', 'interlock'],
    removable: false,
  },
  {
    id: 'cam.alavanca', name: 'Alavanca de câmbio', popular: 'alavanca de marcha / manopla', technical: 'Alavanca com articulação esférica no túnel, padrão em H de 5 marchas + ré',
    system: 'cambio', path: PT('Câmbio', 'Comando externo', 'Alavanca'),
    location: 'No túnel central da cabine, entre os bancos dianteiros (X≈0,45 m, Y≈0,55 m na manopla, Z≈0).',
    geometry: APX, geometryNote: 'Haste, manopla, coifa e base com grade em H desenhadas; padrão com a ré ao lado da 5ª (atrás) é INFERIDO, conferir a manopla do carro.' + GEO_NOTE,
    motion: 'Inclina para a posição da marcha selecionada no padrão H (f.inputs.gear).',
    receives: 'Força da mão do motorista.',
    transmits: 'Movimentos de seleção (lateral) e engate (longitudinal) aos cabos de comando.',
    levels: lv(
      'É a alavanca na cabine com que o motorista escolhe as marchas. Gira numa articulação esférica: o movimento lateral seleciona a coluna (1–2, 3–4, 5–ré) e o longitudinal engata a marcha. O padrão exato da ré é INFERIDO.',
      'Permite escolher a relação adequada à velocidade e à carga. Num motor de 61 CV, as relações curtas de 1ª e 2ª dão força na arrancada e a 5ª (0,971) reduz a rotação em estrada.',
      'É uma alavanca de primeira classe: o pivô fica entre a manopla e a extremidade inferior, que move os cabos (ou varão) até a caixa. A relação de braços define o curso e o esforço na manopla.',
      'Ligada aos cabos de comando (cam.cabos_comando, INFERIDO do CAT 21221/05), que movem as hastes e os garfos (cam.garfos) dentro da carcaça (cam.carcaca).',
      'Buchas da base gastas deixam a alavanca "mole" e imprecisa; cabos esticados ou soltos fazem as marchas não entrarem; coifa rasgada deixa entrar sujeira.',
      'Folga excessiva na manopla com as marchas engatando bem indica buchas da base; dificuldade só em uma coluna sugere regulagem do cabo de seleção.',
      'Lubrificar a articulação da base e trocar a coifa quando rasgada; regulagem dos cabos conforme procedimento de oficina (não documentado nas fontes).'),
    symptoms: ['Alavanca com folga', 'Marchas difíceis de achar', 'Ruído na base'],
    causes: ['Buchas gastas', 'Cabos desregulados', 'Coifa danificada'],
    care: ['Não apoiar a mão na alavanca dirigindo', 'Trocar com a embreagem totalmente pisada'],
    specs: ['trans.tipo', 'trans.r1', 'trans.r5', 'trans.rr'],
    refs: [R_REL, R_CAT_TRAMB, ENGr],
    tags: ['alavanca', 'manopla', 'alavanca de marchas', 'câmbio manual', 'gear lever', 'padrão H'],
    removable: true,
  },
  {
    id: 'cam.cabos_comando', name: 'Cabos de comando do câmbio', popular: 'cabos do trambulador', technical: 'Dois cabos (engate e seleção) entre a base da alavanca e a caixa',
    system: 'cambio', path: PT('Câmbio', 'Comando externo', 'Cabos'),
    location: 'Da base da alavanca, sob o túnel, até a tampa de comando no alto e atrás da carcaça do câmbio.',
    geometry: APX, geometryNote: 'Traçado ilustrativo. Comando por 2 cabos é INFERIDA (CAT 21221/05, outro mercado); a base técnica lista "cabos × varão" como lacuna.' + GEO_NOTE,
    motion: 'Fixos na visualização (o deslocamento é representado pela alavanca e pelos garfos).',
    receives: 'Movimentos da alavanca.',
    transmits: 'Movimentos de seleção e engate às hastes internas.',
    levels: lv(
      'São os cabos que ligam a alavanca da cabine à caixa: um para o engate (frente/trás) e outro para a seleção (lado a lado). O catálogo da família 178 indica dois cabos, mas é de outro mercado; no EDX 1997 o comando pode ser por varão — INFERIDA.',
      'Levam os movimentos da alavanca até a caixa isolando a cabine das vibrações do conjunto motor-câmbio.',
      'Como no cabo de embreagem, um cabo interno desliza dentro do conduíte; aqui ele trabalha em tração e compressão, por isso é mais rígido. As extremidades têm terminais articulados com buchas.',
      'Da alavanca (cam.alavanca) às hastes e garfos (cam.garfos) através da carcaça (cam.carcaca).',
      'Terminais com buchas gastas geram imprecisão; cabo desregulado impede uma coluna de marchas; cabo travado deixa a alavanca dura.',
      'Conferir no carro se o comando é por cabos ou varão; com a alavanca em ponto morto, verificar folgas nos terminais.',
      'Lubrificar terminais e trocar buchas gastas; regular conforme procedimento de oficina.'),
    symptoms: ['Marchas imprecisas', 'Uma coluna de marchas não entra'],
    causes: ['Buchas dos terminais gastas', 'Cabo desregulado'],
    care: ['Inspecionar terminais nas revisões'],
    specs: ['trans.tipo'],
    refs: [R_CAT_TRAMB, ENGr],
    tags: ['cabos de engate', 'cabo de seleção', 'trambulador', 'varão do câmbio', 'shift cable'],
    removable: true,
  },
  {
    id: 'cam.rolamentos', name: 'Rolamentos dos eixos do câmbio', popular: 'rolamentos da caixa', technical: 'Rolamentos de esferas/rolos nos alojamentos da carcaça e da parede intermediária',
    system: 'cambio', path: PT('Câmbio', 'Eixos', 'Rolamentos'),
    location: 'Nas paredes da carcaça: junto à capa seca, na parede intermediária (Z≈−0,43 m) e na tampa traseira, para primário e secundário.',
    geometry: APX, geometryNote: 'Anéis e esferas representados por revolução; tipos e dimensões não documentados.' + GEO_NOTE,
    motion: 'Pista interna gira com o eixo (representação estática da pista externa).',
    receives: 'Cargas radiais e axiais dos eixos (forças de separação e hélice dos dentes).',
    transmits: 'Essas cargas à carcaça.',
    levels: lv(
      'São os rolamentos que apoiam primário e secundário na carcaça. Tipos (esferas, rolos cilíndricos ou cônicos) não estão documentados para o EDX.',
      'Mantêm os eixos na distância correta para o engrenamento e absorvem as forças radiais e axiais com baixo atrito.',
      'O contato rolante substitui o deslizamento; dentes helicoidais geram força axial proporcional a tan(hélice), que precisa ser contida por rolamentos de esferas ou cônicos.',
      'Apoiam o eixo primário (cam.eixo_primario) e o secundário (cam.eixo_secundario) na carcaça (cam.carcaca).',
      'Desgaste gera uivo constante ou que varia com a carga; folga excessiva desalinha os eixos e faz marchas escaparem.',
      'Uivo em ponto morto com embreagem acoplada: rolamentos do primário; uivo proporcional à velocidade em todas as marchas: secundário ou diferencial.',
      'Óleo correto e no nível; troca exige desmontagem da caixa.'),
    symptoms: ['Uivo constante', 'Ruído que varia com a carga'],
    causes: ['Desgaste', 'Óleo baixo ou contaminado'],
    care: ['Manter nível e trocas do óleo'],
    specs: ['trans.oleo'],
    refs: [R_OLEO, ENGr],
    tags: ['rolamento', 'rolamentos do câmbio', 'mancal', 'bearing'],
    removable: false,
  },
];

// ------------------------------------------------------------------ diferencial
const DIF_LOC = `Alojamento do diferencial na carcaça do câmbio, atrás e abaixo do primário (centro X≈${fmt(L.diff.x, 2)}, Y≈${fmt(L.diff.y, 3)}, Z≈${fmt(L.diff.z, 2)} m).`;
const DIF_DIAG_RUIDO = 'Ruído (uivo) que acompanha a velocidade em todas as marchas e muda entre aceleração e desaceleração indica pinhão/coroa ou rolamentos do diferencial; estalos em curva fechada apontam satélites ou planetárias (ou juntas homocinéticas — diferenciar).';
const DIF_PARTS: PartInfo[] = [
  {
    id: 'dif.pinhao', name: 'Pinhão do diferencial', popular: 'pinhão', technical: 'Pinhão cilíndrico helicoidal de 14 dentes na ponta do eixo secundário',
    system: 'diferencial', path: PT('Diferencial', 'Pinhão'),
    location: `Na ponta do eixo secundário do lado do motor (Z≈${fmt(FINAL.zPlane)} m), engrenado à coroa.`,
    geometry: APX, geometryNote: `14 dentes CONFIRMADOS (MAN PDF 242); módulo ≈ ${fmt(((2 * DIFF_CD) / (FINAL.zp + FINAL.zc)) * 1000, 2)} mm derivado da distância secundário–diferencial do layout (APROXIMADA).` + GEO_NOTE,
    motion: 'Gira com o eixo secundário (f.drive.outputAngle).',
    receives: 'Torque do eixo secundário.',
    transmits: 'Torque à coroa de 61 dentes (redução 4,357).',
    levels: lv(
      'É a engrenagem de 14 dentes na ponta do eixo secundário que aciona a coroa do diferencial. O par 14/61 (4,357:1) é CONFIRMADO pelo MAN (PDF 242) para o ED/EDX; o catálogo de outro mercado traz 15/61, que não vale para este carro.',
      'Faz a redução final: multiplica o torque da marcha por 4,357 e reduz a rotação na mesma proporção. Em 1ª a relação total é 4,091 × 4,357 ≈ 17,8:1 (cálculo INFERIDO na base técnica).',
      'Como o motor é transversal, os eixos já são paralelos às rodas: a redução final é um par cilíndrico (não cônico como em tração traseira). Os dentes helicoidais engrenam de forma gradual e silenciosa e geram força axial, absorvida pelos rolamentos.',
      'Faz parte do eixo secundário (cam.eixo_secundario) e engrena com a coroa (dif.coroa).',
      'Desgaste ou ajuste incorreto gera uivo; dentes lascados geram batidas; falta de óleo causa riscos e superaquecimento.',
      DIF_DIAG_RUIDO,
      'Lubrificado pelo mesmo óleo da caixa (2,0 L, MAN PDF 253). O par é substituído sempre em conjunto, com ajuste de folga e pré-carga conforme oficina.'),
    symptoms: ['Uivo proporcional à velocidade', 'Ruído ao aliviar o acelerador'],
    causes: ['Óleo baixo', 'Desgaste do par', 'Rolamentos com folga'],
    care: ['Manter o nível do óleo da caixa'],
    specs: ['trans.final', 'trans.oleo'],
    refs: [R_DIF, R_OLEO, ENGr],
    tags: ['pinhão', 'redução final', 'pinhão e coroa', 'final drive', '14 dentes'],
    removable: false,
  },
  {
    id: 'dif.coroa', name: 'Coroa do diferencial', popular: 'coroa', technical: 'Coroa cilíndrica helicoidal de 61 dentes aparafusada à caixa de satélites',
    system: 'diferencial', path: PT('Diferencial', 'Coroa'),
    location: DIF_LOC,
    geometry: APX, geometryNote: '61 dentes CONFIRMADOS (MAN PDF 242); diâmetro e largura derivados do layout (APROXIMADA).' + GEO_NOTE,
    motion: 'Gira com f.drive.ringAngle, junto com a caixa de satélites.',
    receives: 'Torque do pinhão.',
    transmits: 'Torque à caixa de satélites.',
    levels: lv(
      'É a grande engrenagem de 61 dentes do diferencial, aparafusada à caixa de satélites. Junto com o pinhão de 14 dentes forma a redução final 4,357 (MAN PDF 242, CONFIRMADA).',
      'Recebe o torque já multiplicado pela marcha e o multiplica de novo por 4,357, entregando-o à caixa do diferencial, que gira na velocidade média das duas rodas dianteiras.',
      'Pela razão entre dentes, a coroa gira 61/14 vezes mais devagar que o pinhão e com torque proporcionalmente maior (menos as perdas). Como a caixa de satélites é solidária a ela, a rotação da coroa é a média das rotações das rodas.',
      'Engrena com o pinhão (dif.pinhao); aparafusada à caixa de satélites (dif.caixa).',
      'Desgaste do par gera uivo; parafusos frouxos geram batidas; dentes lascados por trancos (arrancadas bruscas) geram ruído cíclico.',
      DIF_DIAG_RUIDO,
      'Mesmo óleo da caixa; troca do par exige desmontagem e ajuste de pré-carga dos rolamentos do diferencial.'),
    symptoms: ['Uivo proporcional à velocidade', 'Batidas cíclicas'],
    causes: ['Óleo baixo', 'Trancos de arrancada', 'Desgaste'],
    care: ['Evitar arrancadas bruscas', 'Manter o nível do óleo'],
    specs: ['trans.final', 'trans.oleo'],
    refs: [R_DIF, R_OLEO, ENGr],
    tags: ['coroa', 'coroa e pinhão', 'ring gear', '61 dentes', 'redução final'],
    removable: false,
  },
  {
    id: 'dif.caixa', name: 'Caixa do diferencial', popular: 'caixa de satélites', technical: 'Carcaça giratória de ferro fundido com eixo dos satélites, apoiada em rolamentos',
    system: 'diferencial', path: PT('Diferencial', 'Caixa de satélites'),
    location: DIF_LOC,
    geometry: APX, geometryNote: 'Corpo por revolução com janelas, flange da coroa e eixo dos satélites; dimensões adotadas.' + GEO_NOTE,
    motion: 'Gira com a coroa (f.drive.ringAngle).',
    receives: 'Torque da coroa.',
    transmits: 'Torque ao eixo dos satélites e, por ele, aos satélites.',
    levels: lv(
      'É a carcaça giratória do diferencial aberto: a coroa é presa a ela e dentro dela ficam o eixo dos satélites, os satélites e as planetárias. Gira apoiada em rolamentos na carcaça do câmbio.',
      'Leva o torque da coroa aos satélites e permite que as duas rodas girem em velocidades diferentes nas curvas, sem arrastar pneus.',
      'O eixo dos satélites gira com a caixa e arrasta os satélites em volta do eixo das rodas. Em reta os satélites não giram em torno do próprio eixo e tudo gira como um bloco; em curva eles giram e uma roda adianta o que a outra atrasa: ω_caixa = (ω_esq + ω_dir)/2.',
      'Recebe a coroa (dif.coroa); contém os satélites (dif.satelites) e as planetárias (dif.planetarias); apoia-se na carcaça do câmbio (cam.carcaca).',
      'Folga nos rolamentos da caixa gera ruído e vazamento pelos retentores; eixo dos satélites gasto gera batidas em trocas de carga.',
      DIF_DIAG_RUIDO,
      'Lubrificação pelo óleo da caixa; desmontagem só em oficina com ajuste de pré-carga.'),
    symptoms: ['Batidas ao acelerar/aliviar', 'Ruído em curvas'],
    causes: ['Eixo dos satélites gasto', 'Rolamentos com folga'],
    care: ['Manter o nível do óleo'],
    specs: ['trans.final', 'trans.semieixos'],
    refs: [R_DIF, ENGr],
    tags: ['caixa do diferencial', 'caixa de satélites', 'carcaça do diferencial', 'differential case', 'diferencial aberto'],
    removable: false,
  },
  {
    id: 'dif.satelites', name: 'Satélites do diferencial', popular: 'satélites', technical: `Duas engrenagens cônicas (${BEVEL.zs} dentes, APROXIMADA) no eixo da caixa`,
    system: 'diferencial', path: PT('Diferencial', 'Satélites'),
    location: 'Dentro da caixa do diferencial, no eixo transversal, engrenadas às duas planetárias.',
    geometry: APX, geometryNote: `Engrenagens cônicas aproximadas por dentes extrudados afunilados; ${BEVEL.zs} dentes adotados (não documentado).` + GEO_NOTE,
    motion: 'Giram com a caixa em torno do eixo das rodas e, em curva, também em torno do próprio eixo (proporcional a f.drive.diffSpread).',
    receives: 'Torque da caixa pelo eixo dos satélites.',
    transmits: 'Torque igual às duas planetárias (diferencial aberto).',
    levels: lv(
      'São duas pequenas engrenagens cônicas montadas no eixo que atravessa a caixa do diferencial, engrenadas às duas planetárias. O número de dentes não está documentado (APROXIMADA).',
      'Dividem o torque igualmente entre as rodas e permitem que elas girem em velocidades diferentes nas curvas.',
      'Funcionam como uma balança: o eixo empurra os satélites, que empurram as duas planetárias com forças iguais. Se uma roda gira mais rápido, os satélites rolam sobre as planetárias e giram no próprio eixo. Por isso, num diferencial aberto, se uma roda perde aderência ela gira em falso e a outra recebe pouco torque.',
      'Montados no eixo da caixa (dif.caixa) e engrenados às planetárias (dif.planetarias).',
      'Desgaste das faces de apoio e do eixo causa folga e estalos em curvas fechadas e manobras.',
      DIF_DIAG_RUIDO,
      'Lubrificados pelo óleo da caixa; substituídos em conjunto com planetárias e arruelas de encosto.'),
    symptoms: ['Estalos em curvas fechadas', 'Batidas em manobras'],
    causes: ['Desgaste das arruelas de encosto', 'Óleo baixo'],
    care: ['Evitar patinar uma roda por longos períodos (aquece os satélites)'],
    specs: ['trans.final'],
    refs: [R_DIF, ENGr],
    tags: ['satélites', 'satélite', 'engrenagem satélite', 'spider gear', 'diferencial aberto'],
    removable: false,
  },
  {
    id: 'dif.planetarias', name: 'Planetárias do diferencial', popular: 'planetárias', technical: `Duas engrenagens cônicas (${BEVEL.zp} dentes, APROXIMADA) com estrias para os semieixos`,
    system: 'diferencial', path: PT('Diferencial', 'Planetárias'),
    location: 'Dentro da caixa do diferencial, uma de cada lado, coaxiais aos semieixos.',
    geometry: APX, geometryNote: `Engrenagens cônicas aproximadas; ${BEVEL.zp} dentes adotados (não documentado).` + GEO_NOTE,
    motion: 'A esquerda gira com f.drive.wheelAngleL e a direita com f.drive.wheelAngleR.',
    receives: 'Torque dos satélites.',
    transmits: 'Torque aos semieixos pelas estrias internas (juntas tripoides).',
    levels: lv(
      'São as duas engrenagens cônicas laterais do diferencial, coaxiais às rodas, com estrias internas onde encaixam as tulipas das juntas homocinéticas internas.',
      'Entregam o torque a cada semieixo. Em curva, a externa gira mais rápido e a interna mais devagar, sempre com a média igual à rotação da coroa.',
      'Recebem dos satélites forças iguais (torques iguais). A relação cinemática é ω_esq + ω_dir = 2·ω_caixa: se uma para, a outra gira ao dobro da velocidade da caixa.',
      'Engrenadas aos satélites (dif.satelites); acionam os semieixos esquerdo (semi.esquerdo) e direito (semi.direito) pelas juntas internas (semi.homocineticas).',
      'Estrias gastas geram folga e trancos; retentores vazando junto ao semieixo deixam o óleo baixar.',
      DIF_DIAG_RUIDO,
      'Ao remover os semieixos, trocar os retentores e conferir o nível do óleo da caixa.'),
    symptoms: ['Trancos ao acelerar/aliviar', 'Vazamento no retentor do semieixo'],
    causes: ['Estrias gastas', 'Retentor ressecado'],
    care: ['Trocar retentores ao remover semieixos'],
    specs: ['trans.final', 'trans.semieixos'],
    refs: [R_DIF, ENGr],
    tags: ['planetárias', 'planetária', 'engrenagem lateral', 'side gear', 'diferencial'],
    removable: false,
  },
];

// ------------------------------------------------------------------ semieixos
function semiInfo(side: 1 | -1): PartInfo {
  const esq = side < 0;
  const len = Math.abs(L.hubF(side).z - L.diff.z);
  return {
    id: esq ? 'semi.esquerdo' : 'semi.direito', name: `Semieixo ${esq ? 'esquerdo' : 'direito'}`, popular: `semieixo ${esq ? 'esquerdo (motorista)' : 'direito (passageiro)'}`,
    technical: 'Eixo de aço com junta tripoide interna e junta de esferas (Rzeppa) externa',
    system: 'semieixos', path: PT('Semieixos', esq ? 'Esquerdo' : 'Direito'),
    location: `Do lado ${esq ? 'esquerdo' : 'direito'} do diferencial (Z≈${fmt(L.diff.z, 2)}) até o cubo da roda dianteira ${esq ? 'esquerda' : 'direita'} (Z≈${fmt(L.hubF(side).z, 3)} m); ${esq ? 'mais curto' : 'mais longo, passa atrás do cárter do motor'} (≈${fmt(len, 2)} m entre centros).`,
    geometry: APX, geometryNote: 'Comprimentos pelos pontos do layout (diferencial e cubos; bitola CONFIRMADA). Diâmetro do eixo, juntas e eventual eixo intermediário não documentados.' + GEO_NOTE,
    motion: `Gira com f.drive.wheelAngle${esq ? 'L' : 'R'}.`,
    receives: `Torque da planetária ${esq ? 'esquerda' : 'direita'} pela junta interna.`,
    transmits: `Torque ao cubo da roda dianteira ${esq ? 'esquerda' : 'direita'} pela junta externa.`,
    levels: lv(
      `É o eixo que leva o torque do diferencial à roda dianteira ${esq ? 'esquerda' : 'direita'}. O MAN (PDF 242) confirma semieixos com juntas homocinéticas e tração dianteira; o tipo das juntas (tripoide interna e Rzeppa externa) é INFERIDO.`,
      'Transmite o torque às rodas enquanto a suspensão sobe e desce e a roda esterça. Com o diferencial deslocado para a esquerda, os semieixos têm comprimentos diferentes, o que favorece puxadas de direção sob aceleração forte (torque steer).',
      'Juntas homocinéticas mantêm a velocidade de saída igual à de entrada mesmo com ângulo (ao contrário de uma cruzeta simples). A junta interna tripoide também permite variação de comprimento (mergulho) quando a suspensão trabalha; a externa de esferas permite grandes ângulos de esterço.',
      `Recebe torque da planetária (dif.planetarias) pela junta interna (semi.homocineticas) e entrega ao cubo (${esq ? 'susp.cubo_de' : 'susp.cubo_dd'}) e à roda (${esq ? 'roda.de' : 'roda.dd'}); coifas (semi.coifas) protegem as juntas.`,
      'Eixo empenado gera vibração em aceleração; juntas gastas causam estalos (externa, em curvas fechadas) ou vibração (interna, em aceleração); coifa rasgada perde graxa e destrói a junta.',
      'Estalos cíclicos esterçando todo e acelerando: junta externa. Vibração ao acelerar que some ao aliviar: junta interna ou eixo. Inspecionar as coifas a cada revisão.',
      'Juntas engraxadas com Tutela MRM 2/L, 0,075 kg (MAN PDF 253, 255). Ao trocar coifa, limpar e reengraxar a junta e usar abraçadeiras novas; trocar o retentor da caixa ao remover o semieixo.'),
    symptoms: ['Estalos em curvas fechadas', 'Vibração ao acelerar', 'Graxa espalhada na roda'],
    causes: ['Coifa rasgada', 'Junta gasta', 'Eixo empenado por impacto'],
    care: ['Inspecionar coifas nas revisões', 'Evitar arrancar com a direção toda esterçada'],
    specs: ['trans.semieixos', 'trans.final', 'dim.bitola_dianteira'],
    refs: [R_DIF, R_GRAXA, ENGr],
    tags: ['semieixo', 'semi-eixo', 'eixo de tração', 'homocinética', 'drive shaft', 'cardã dianteiro'],
    removable: true,
  };
}

const SEMI_PARTS: PartInfo[] = [
  semiInfo(-1),
  semiInfo(1),
  {
    id: 'semi.homocineticas', name: 'Juntas homocinéticas', popular: 'homocinéticas', technical: 'Juntas internas tripoides (tulipa) e externas de esferas tipo Rzeppa',
    system: 'semieixos', path: PT('Semieixos', 'Juntas homocinéticas'),
    location: 'Nas duas pontas de cada semieixo: internas junto ao diferencial, externas dentro da manga de eixo, junto aos cubos dianteiros.',
    geometry: APX, geometryNote: 'Tulipa com três roletes e campânula com seis esferas desenhadas; tipos INFERIDOS (o MAN só confirma "juntas homocinéticas").' + GEO_NOTE,
    motion: 'Giram com o semieixo do seu lado (wheelAngleL/R).',
    receives: 'Torque da planetária (internas) ou do eixo (externas).',
    transmits: 'Torque com velocidade constante através de ângulo variável.',
    levels: lv(
      'São articulações que transmitem rotação com velocidade constante mesmo quando os eixos formam ângulo. O MAN (PDF 242) confirma juntas homocinéticas; a combinação tripoide interna + Rzeppa externa é a usual em tração dianteira e aqui é INFERIDA.',
      'Permitem que a roda esterce e a suspensão trabalhe sem que o torque oscile a cada volta, o que aconteceria com uma cruzeta simples (junta cardã).',
      'Na Rzeppa, seis esferas em pistas curvas ficam sempre no plano bissetor do ângulo entre os eixos — condição geométrica da homocinética. Na tripoide, três roletes deslizam em canais da tulipa, permitindo ângulo e variação de comprimento.',
      'Internas ligadas às planetárias (dif.planetarias); externas aos cubos (susp.cubo_de, susp.cubo_dd); protegidas pelas coifas (semi.coifas).',
      'Desgaste por falta de graxa (coifa rasgada) gera estalos (Rzeppa) ou vibração (tripoide); folga grande pode levar à quebra.',
      'Estalos esterçando e acelerando: externa. Vibração lateral em aceleração: interna. Verificar folga girando o semieixo à mão com o carro elevado.',
      'Graxa Tutela MRM 2/L (lítio + bissulfeto de molibdênio, NLGI 2), 0,075 kg por junta conforme MAN (PDF 253, 255). Trocar a coifa assim que rasgar.'),
    symptoms: ['Estalos em curva', 'Vibração ao acelerar'],
    causes: ['Coifa rasgada', 'Graxa contaminada', 'Desgaste'],
    care: ['Inspecionar coifas', 'Reengraxar ao trocar coifa'],
    specs: ['trans.semieixos'],
    refs: [R_DIF, R_GRAXA],
    tags: ['homocinética', 'junta homocinética', 'tulipa', 'tripoide', 'Rzeppa', 'CV joint', 'junta de esferas'],
    removable: true,
  },
  {
    id: 'semi.coifas', name: 'Coifas das juntas homocinéticas', popular: 'coifas', technical: 'Foles sanfonados de borracha/termoplástico com abraçadeiras',
    system: 'semieixos', path: PT('Semieixos', 'Coifas'),
    location: 'Sobre cada junta homocinética, as quatro nas pontas dos dois semieixos.',
    geometry: APX, geometryNote: 'Fole sanfonado por revolução com 5–6 dobras; dimensões adotadas.' + GEO_NOTE,
    motion: 'Giram com o semieixo.',
    receives: '—',
    transmits: '—',
    levels: lv(
      'São foles sanfonados que envolvem as juntas homocinéticas, presos por abraçadeiras na junta e no eixo.',
      'Retêm a graxa e impedem a entrada de água, areia e poeira — a causa mais comum de falha das juntas.',
      'As dobras permitem que a coifa acompanhe o ângulo e o mergulho da junta sem esticar. A rotação centrifuga a graxa contra a coifa: um furo pequeno espalha graxa pela caixa de roda.',
      'Cobrem as juntas (semi.homocineticas) dos semieixos (semi.esquerdo, semi.direito).',
      'Ressecamento ou rasgo pelo tempo, calor do escapamento ou objetos na pista; abraçadeira solta.',
      'Procurar graxa espalhada na parte interna da roda e da suspensão; esterçar todo e inspecionar as dobras abertas.',
      'Trocar ao primeiro sinal de rasgo, limpando e reengraxando a junta com graxa Tutela MRM 2/L (MAN PDF 253, 255) e usando abraçadeiras novas.'),
    symptoms: ['Graxa espalhada na roda', 'Estalos começando na junta'],
    causes: ['Ressecamento', 'Rasgo por impacto', 'Abraçadeira solta'],
    care: ['Inspecionar a cada revisão', 'Trocar imediatamente se rasgada'],
    specs: ['trans.semieixos'],
    refs: [R_GRAXA],
    tags: ['coifa', 'coifas', 'fole', 'guarda-pó da homocinética', 'boot'],
    removable: true,
  },
];

const PARTS: PartInfo[] = [...EMB_PARTS, ...CAM_PARTS, ...DIF_PARTS, ...SEMI_PARTS];
// =====================================================================================
// Relações (força = dirigida de quem entrega para quem recebe) e dependências de montagem
// =====================================================================================

const rel = (from: string, to: string, kind: Relation['kind'], label: string, status: Status = 'INFERIDA'): Relation => ({ from, to, kind, label, status });
const SYNC_OF: Record<GearKey, string> = { '1': 'cam.sincronizador_12', '2': 'cam.sincronizador_12', '3': 'cam.sincronizador_34', '4': 'cam.sincronizador_34', '5': 'cam.sincronizador_5' };

const RELATIONS: Relation[] = [
  // caminho do torque
  rel('motor.volante', 'emb.disco', 'forca', 'Torque por atrito seco na face do volante (embreagem acoplada)'),
  rel('motor.volante', 'emb.plato', 'forca', 'Platô aparafusado ao volante gira com o motor'),
  rel('emb.plato', 'emb.disco', 'forca', 'Torque por atrito na face da placa de pressão'),
  rel('emb.disco', 'cam.eixo_primario', 'forca', 'Cubo estriado do disco aciona o primário'),
  ...PAIRS.flatMap(p => [
    rel('cam.eixo_primario', p.id, 'forca', `Engrenagem motora da ${p.label} (relação ${fmt(p.ratioMan)} — MAN PDF 241)`, 'CONFIRMADA'),
    rel(p.id, 'cam.eixo_secundario', 'forca', `Movida da ${p.label} travada ao secundário pela luva do sincronizador`),
    rel(p.id, SYNC_OF[p.key], 'forca', `Dentes de engate da ${p.label} → luva e cubo do sincronizador`),
  ]),
  rel('cam.sincronizador_12', 'cam.eixo_secundario', 'forca', 'Cubo estriado entrega o torque da 1ª/2ª ao secundário'),
  rel('cam.sincronizador_34', 'cam.eixo_secundario', 'forca', 'Cubo estriado entrega o torque da 3ª/4ª ao secundário'),
  rel('cam.sincronizador_5', 'cam.eixo_secundario', 'forca', 'Cubo estriado entrega o torque da 5ª ao secundário'),
  rel('cam.eixo_primario', 'cam.engrenagens_re', 'forca', 'Motora da ré → intermediária (relação 3,909 — MAN PDF 241)', 'CONFIRMADA'),
  rel('cam.engrenagens_re', 'cam.eixo_secundario', 'forca', 'Intermediária inverte o sentido de giro do secundário'),
  rel('cam.eixo_secundario', 'dif.pinhao', 'forca', 'Pinhão de 14 dentes na ponta do secundário'),
  rel('dif.pinhao', 'dif.coroa', 'forca', 'Redução final 14/61 = 4,357 (MAN PDF 242)', 'CONFIRMADA'),
  rel('dif.coroa', 'dif.caixa', 'forca', 'Coroa aparafusada à caixa de satélites'),
  rel('dif.caixa', 'dif.satelites', 'forca', 'Eixo dos satélites arrastado pela caixa'),
  rel('dif.satelites', 'dif.planetarias', 'forca', 'Torque igual às duas planetárias (diferencial aberto)'),
  rel('dif.planetarias', 'semi.esquerdo', 'forca', 'Planetária esquerda → tulipa da junta interna'),
  rel('dif.planetarias', 'semi.direito', 'forca', 'Planetária direita → tulipa da junta interna'),
  rel('semi.esquerdo', 'roda.de', 'forca', 'Semieixo homocinético → cubo → roda dianteira esquerda (MAN PDF 242)', 'CONFIRMADA'),
  rel('semi.direito', 'roda.dd', 'forca', 'Semieixo homocinético → cubo → roda dianteira direita (MAN PDF 242)', 'CONFIRMADA'),
  rel('semi.homocineticas', 'semi.esquerdo', 'fisica', 'Juntas interna (tripoide) e externa (Rzeppa) nas pontas do semieixo'),
  rel('semi.homocineticas', 'semi.direito', 'fisica', 'Juntas interna (tripoide) e externa (Rzeppa) nas pontas do semieixo'),
  rel('semi.esquerdo', 'susp.cubo_de', 'fisica', 'Ponta estriada da junta externa no cubo dianteiro esquerdo'),
  rel('semi.direito', 'susp.cubo_dd', 'fisica', 'Ponta estriada da junta externa no cubo dianteiro direito'),
  rel('semi.coifas', 'semi.homocineticas', 'fisica', 'Coifas retêm a graxa e vedam as juntas'),
  // comando da embreagem
  rel('emb.pedal', 'emb.cabo', 'funcional', 'Pedal puxa o cabo (auto-regulável, sem curso morto — MAN PDF 241)'),
  rel('emb.cabo', 'emb.garfo', 'funcional', 'Cabo gira o braço externo do garfo'),
  rel('emb.garfo', 'emb.rolamento', 'funcional', 'Pontas do garfo empurram a luva do rolamento'),
  rel('emb.rolamento', 'emb.mola_diafragma', 'funcional', 'Rolamento empurra os dedos do diafragma'),
  rel('emb.mola_diafragma', 'emb.plato', 'funcional', 'Diafragma alivia a placa de pressão (desacopla)'),
  rel('emb.mola_diafragma', 'emb.disco', 'funcional', 'Com o pedal solto, o diafragma aperta o disco contra o volante'),
  // comando do câmbio
  rel('cam.alavanca', 'cam.cabos_comando', 'funcional', 'Movimentos de seleção e engate (cabos — CAT 21221/05, outro mercado)'),
  rel('cam.cabos_comando', 'cam.garfos', 'funcional', 'Escolhe e desloca a haste seletora'),
  rel('cam.garfos', 'cam.sincronizador_12', 'funcional', 'Garfo desloca a luva 1ª–2ª'),
  rel('cam.garfos', 'cam.sincronizador_34', 'funcional', 'Garfo desloca a luva 3ª–4ª'),
  rel('cam.garfos', 'cam.sincronizador_5', 'funcional', 'Garfo desloca a luva da 5ª'),
  rel('cam.garfos', 'cam.engrenagens_re', 'funcional', 'Garfo da ré desliza a intermediária para engrenar'),
  // fixações
  rel('motor.volante', 'emb.plato', 'fisica', 'Parafusos do platô no volante'),
  rel('emb.rolamento', 'cam.carcaca', 'fisica', 'Luva desliza no tubo-guia da carcaça'),
  rel('emb.garfo', 'cam.carcaca', 'fisica', 'Eixo pivô apoiado em buchas na capa seca'),
  rel('emb.cabo', 'est.corta_fogo', 'fisica', 'Conduíte atravessa o corta-fogo com passa-cabo'),
  rel('emb.pedal', 'frei.pedal', 'fisica', 'Mesma pedaleira sob o painel'),
  rel('cam.carcaca', 'motor.bloco', 'fisica', 'Capa seca aparafusada ao bloco (grupo motopropulsor)'),
  rel('cam.carcaca', 'motor.motor_partida', 'fisica', 'Motor de partida fixado na flange da capa seca (desenho)'),
  rel('cam.carcaca', 'motor.coxins', 'fisica', 'Coxim do lado do câmbio sustenta o conjunto'),
  rel('cam.rolamentos', 'cam.eixo_primario', 'fisica', 'Mancais do primário'),
  rel('cam.rolamentos', 'cam.eixo_secundario', 'fisica', 'Mancais do secundário'),
  rel('cam.carcaca', 'cam.rolamentos', 'fisica', 'Alojamentos usinados dos rolamentos'),
  rel('cam.carcaca', 'dif.caixa', 'fisica', 'Diferencial incorporado à carcaça do câmbio (MAN PDF 242)', 'CONFIRMADA'),
  rel('cam.carcaca', 'cam.cabos_comando', 'fisica', 'Tampa de comando no alto da carcaça'),
  // lubrificação
  rel('cam.carcaca', 'cam.eixo_primario', 'fluido', 'Óleo 80W EP GL4 (2,0 L) lubrifica engrenagens por salpico (MAN PDF 253, 255)', 'CONFIRMADA'),
  rel('cam.carcaca', 'dif.coroa', 'fluido', 'O mesmo óleo da caixa lubrifica o diferencial (MAN PDF 253)', 'CONFIRMADA'),
];

const dep = (blocker: string, blocked: string, why: string, status: Status = 'INFERIDA'): Dependency => ({ blocker, blocked, why, status });
const INTERNAL = ['cam.eixo_primario', 'cam.eixo_secundario', ...PAIRS.map(p => p.id), 'cam.engrenagens_re', 'cam.sincronizador_12', 'cam.sincronizador_34', 'cam.sincronizador_5', 'cam.garfos', 'cam.rolamentos', 'dif.pinhao', 'dif.coroa', 'dif.caixa', 'dif.satelites', 'dif.planetarias'];

const DEPS: Dependency[] = [
  dep('semi.esquerdo', 'cam.carcaca', 'Os semieixos precisam sair das planetárias antes de afastar o câmbio do motor (procedimento clássico em transversal Fiat; não documentado no MAN).'),
  dep('semi.direito', 'cam.carcaca', 'Os semieixos precisam sair das planetárias antes de afastar o câmbio do motor.'),
  dep('emb.cabo', 'cam.carcaca', 'Desconectar o cabo do braço do garfo e do suporte na carcaça.'),
  dep('motor.motor_partida', 'cam.carcaca', 'O motor de partida fica preso na flange da capa seca (desenho).'),
  dep('cam.cabos_comando', 'cam.carcaca', 'Desconectar os cabos de engate e seleção da tampa de comando.'),
  dep('motor.coxins', 'cam.carcaca', 'Apoiar o motor e soltar o coxim do lado do câmbio.'),
  dep('cam.carcaca', 'emb.plato', 'O platô só fica acessível com o câmbio removido.'),
  dep('emb.plato', 'emb.disco', 'O disco fica preso entre o platô e o volante.'),
  dep('emb.disco', 'motor.volante', 'O volante só pode ser retirado depois do disco (e do platô).'),
  dep('cam.carcaca', 'emb.rolamento', 'O rolamento corre no tubo-guia da carcaça e sai com o câmbio removido.'),
  dep('cam.carcaca', 'emb.garfo', 'O garfo fica dentro da capa seca.'),
  dep('emb.cabo', 'emb.pedal', 'Soltar o cabo do pedal antes de remover o pedal.'),
  dep('cam.cabos_comando', 'cam.alavanca', 'Desconectar os cabos da base da alavanca.'),
  dep('roda.de', 'semi.esquerdo', 'Remover a roda e soltar a porca do cubo.'),
  dep('roda.dd', 'semi.direito', 'Remover a roda e soltar a porca do cubo.'),
  dep('susp.pivo_e', 'semi.esquerdo', 'Soltar o pivô da bandeja para afastar a manga e tirar a junta externa do cubo.'),
  dep('susp.pivo_d', 'semi.direito', 'Soltar o pivô da bandeja para afastar a manga e tirar a junta externa do cubo.'),
  dep('semi.esquerdo', 'semi.coifas', 'As coifas são trocadas com o semieixo na bancada.'),
  dep('semi.direito', 'semi.coifas', 'As coifas são trocadas com o semieixo na bancada.'),
  dep('semi.coifas', 'semi.homocineticas', 'A coifa sai antes de desmontar a junta.'),
  ...INTERNAL.map(id => dep('cam.carcaca', id, 'Peça interna: exige remover e abrir a carcaça do câmbio.')),
];

// =====================================================================================
// Construção
// =====================================================================================

/** referências internas para o update (preenchidas no build) */
const R = {
  crankSpin: [] as THREE.Object3D[],
  primSpin: [] as THREE.Object3D[],
  secSpin: [] as THREE.Object3D[],
  ringSpin: [] as THREE.Object3D[],
  spinL: [] as THREE.Object3D[],
  spinR: [] as THREE.Object3D[],
  discShift: null as THREE.Object3D | null,
  plateShift: null as THREE.Object3D | null,
  fingers: [] as THREE.Object3D[],
  petals: [] as THREE.Object3D[],
  bearing: null as THREE.Object3D | null,
  fork: null as THREE.Object3D | null,
  cableEnd: null as THREE.Object3D | null,
  pedal: null as THREE.Object3D | null,
  driven: {} as Record<string, THREE.Object3D>,
  sleeves: {} as Record<string, THREE.Object3D>,
  forks: {} as Record<string, THREE.Object3D>,
  sleevePos: {} as Record<string, number>,
  idler: null as THREE.Object3D | null,
  idlerSpin: null as THREE.Object3D | null,
  revFork: null as THREE.Object3D | null,
  idlerPos: 0,
  satSpin: [] as THREE.Object3D[],
  lever: null as THREE.Object3D | null,
  leverX: 0,
  leverZ: 0,
  lastGear: 'N',
};

/** grupo de giro com eixo local Z passando por (x, y) */
function axisGroup(parent: THREE.Object3D, x: number, y: number, z = 0, phase = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData.phase = phase;
  g.rotation.z = phase;
  parent.add(g);
  return g;
}
/** fecha um perfil [r, z] para sólido de revolução */
const closed = (p: [number, number][]): [number, number][] => [...p, p[0]];
/** anel (arruela) de revolução em torno de Z */
const ringZ = (r0: number, r1: number, z0: number, z1: number, seg = 40) => latheZ(closed([[r0, z0], [r1, z0], [r1, z1], [r0, z1]]), seg);
/** rolamento de esferas estilizado (pistas + esferas) em torno de Z, centrado em z */
function bearingGeo(rIn: number, rOut: number, w: number, z: number) {
  const t = (rOut - rIn) * 0.28;
  const parts: THREE.BufferGeometry[] = [ringZ(rIn, rIn + t, z - w / 2, z + w / 2, 32), ringZ(rOut - t, rOut, z - w / 2, z + w / 2, 32)];
  const rb = (rOut - rIn) * 0.22, rm = (rIn + rOut) / 2;
  const n = Math.max(7, Math.floor((2 * Math.PI * rm) / (rb * 2.6)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    parts.push(new THREE.SphereGeometry(rb, 8, 6).translate(rm * Math.cos(a), rm * Math.sin(a), z));
  }
  return merge(parts);
}
/** eixo estriado (estrias externas) ao longo de Z */
function splined(rRoot: number, rTip: number, n: number, z0: number, z1: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = (Math.PI * 2) / n;
    for (const [da, r] of [[0, rRoot], [0.2, rTip], [0.5, rTip], [0.7, rRoot]] as [number, number][]) pts.push([r * Math.cos(a + da * s), r * Math.sin(a + da * s)]);
  }
  const g = plate(polyShape(pts), Math.abs(z1 - z0), 0);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
}
/** engrenagem cônica aproximada: dentes extrudados afunilados (eixo Z, base em z=0, ponta em +w) */
function bevelGear(teeth: number, module: number, w: number, taper: number, bore: number) {
  const g = gear({ teeth, module, width: w, bore });
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getZ(i) + w / 2) / w;
    const k = 1 - taper * t;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) + w / 2);
  }
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ embreagem
function buildClutch(E: BuildCtx, root: THREE.Group) {
  const cx = L.crank.x, cy = L.crank.y;
  const zF = FLY_Z;

  // ---- disco (gira com o primário, afasta-se do volante)
  const disco = E.part('emb.disco', root, [0, 0, -0.07], 'embreagem');
  const dShift = new THREE.Group(); disco.add(dShift); R.discShift = dShift;
  const dSpin = axisGroup(dShift, cx, cy); R.primSpin.push(dSpin);
  const rIn = DISC_R * 0.68;
  E.mesh(dSpin, ringZ(rIn, DISC_R, zF - 0.0002, zF - 0.0037, 56), 'friction');
  E.mesh(dSpin, ringZ(rIn, DISC_R, zF - 0.0047, zF - 0.0082, 56), 'friction');
  E.mesh(dSpin, ringZ(0.034, rIn + 0.004, zF - 0.0035, zF - 0.0049, 48), 'steel');
  const rivets: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r = (rIn + DISC_R) / 2;
    rivets.push(cylZ(0.0019, 0.0088, 8).translate(r * Math.cos(a), r * Math.sin(a), zF - 0.0042));
  }
  E.mesh(dSpin, merge(rivets), 'brass');
  // cubo estriado e flange
  E.mesh(dSpin, latheZ(closed([[0.0118, zF + 0.002], [0.019, zF + 0.002], [0.021, zF - 0.003], [0.036, zF - 0.003], [0.036, zF - 0.0055], [0.021, zF - 0.0055], [0.019, zF - 0.023], [0.0118, zF - 0.023]]), 40), 'steel');
  // molas de amortecimento torcional (tangenciais)
  const springs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26, r = 0.046, len = 0.024;
    const s = spring(0.0042, 0.0009, 5, len, 90);
    s.translate(0, -len / 2, 0);
    s.rotateZ(a);
    s.translate(r * Math.cos(a), r * Math.sin(a), zF - 0.0042);
    springs.push(s);
  }
  E.mesh(dSpin, merge(springs), 'steelDark');
  // chapas de retenção das molas (ambos os lados)
  E.mesh(dSpin, ringZ(0.03, 0.054, zF - 0.0008, zF - 0.0016, 40), 'steelDark');
  E.mesh(dSpin, ringZ(0.03, 0.054, zF - 0.0068, zF - 0.0076, 40), 'steelDark');

  // ---- platô (carcaça estampada + placa de pressão); gira com o virabrequim
  const plato = E.part('emb.plato', root, [0, 0, -0.15], 'embreagem');
  const pSpin = axisGroup(plato, cx, cy); R.crankSpin.push(pSpin);
  E.mesh(pSpin, latheZ(closed([[0.104, zF - 0.0002], [0.124, zF - 0.0002], [0.124, zF - 0.0027], [0.1065, zF - 0.0027], [0.1065, -0.1145], [0.071, -0.1145], [0.071, -0.112], [0.104, -0.112]]), 64), 'steelDark');
  const bolts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    bolts.push(latheZ(closed([[0.0001, zF - 0.0027], [0.0065, zF - 0.0027], [0.0065, zF - 0.0085], [0.0001, zF - 0.0085]]), 6).translate(0.116 * Math.cos(a), 0.116 * Math.sin(a), 0));
  }
  // rebites das lâminas tirantes e janelas de ventilação (nervuras)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.7;
    bolts.push(rbox(0.012, 0.026, 0.0016, 0.0006).translate(0.1, 0, -0.1155).rotateZ(a));
  }
  E.mesh(pSpin, merge(bolts), 'zinc');
  const pp = new THREE.Group(); pSpin.add(pp); R.plateShift = pp;
  E.mesh(pp, latheZ(closed([[0.061, zF - 0.0088], [0.097, zF - 0.0088], [0.0985, zF - 0.012], [0.098, -0.0978], [0.0905, -0.0978], [0.0895, -0.1005], [0.0855, -0.1005], [0.0845, -0.0978], [0.064, -0.0978], [0.061, -0.094]]), 56), 'castIron');

  // ---- mola diafragma: pétalas (borda Belleville) e dedos pivotando no fulcro
  const diaf = E.part('emb.mola_diafragma', root, [0, 0, -0.21], 'embreagem');
  const fSpin = axisGroup(diaf, cx, cy); R.crankSpin.push(fSpin);
  const N = 18, rFul = 0.07, zFul = -0.111;
  const fLen = Math.hypot(0.046, 0.007), pLen = Math.hypot(0.018, 0.0105);
  const fingerGeo = plate(polyShape([[0, -0.0104], [-fLen, -0.0031], [-fLen, 0.0031], [0, 0.0104]]), 0.0019, 0.0004).rotateY(-Math.atan2(0.007, 0.046));
  const petalGeo = plate(polyShape([[0, -0.0122], [pLen, -0.0153], [pLen, 0.0153], [0, 0.0122]]), 0.0021, 0.0003).rotateY(-Math.atan2(0.0105, 0.018));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const piv = new THREE.Group();
    piv.position.set(rFul * Math.cos(a), rFul * Math.sin(a), zFul);
    piv.rotation.z = a;
    fSpin.add(piv);
    const fg = new THREE.Group(); piv.add(fg); R.fingers.push(fg);
    E.mesh(fg, i ? fingerGeo.clone() : fingerGeo, 'steel');
    const pg = new THREE.Group(); piv.add(pg); R.petals.push(pg);
    E.mesh(pg, i ? petalGeo.clone() : petalGeo, 'steel');
  }
  // anéis de fulcro (presos à carcaça do platô)
  E.mesh(fSpin, merge([ringZ(0.0675, 0.0725, zFul - 0.0005, zFul - 0.0028, 48), ringZ(0.0675, 0.0725, zFul + 0.0005, zFul + 0.0028, 48)]), 'steelDark');

  // ---- rolamento de encosto (desliza +Z) sobre o tubo-guia
  const rol = E.part('emb.rolamento', root, [0, 0, -0.27], 'embreagem');
  const bShift = new THREE.Group(); rol.add(bShift); R.bearing = bShift;
  const bAx = axisGroup(bShift, cx, cy);
  E.mesh(bAx, latheZ(closed([[0.0196, -0.1405], [0.0262, -0.1405], [0.0262, -0.1365], [0.041, -0.1365], [0.041, -0.1335], [0.0262, -0.1335], [0.0262, -0.131], [0.0196, -0.131]]), 40), 'blackPlastic');
  E.mesh(bAx, bearingGeo(0.0215, 0.036, 0.0105, -0.1255), 'steel');
  E.mesh(bAx, latheZ(closed([[0.0225, -0.1185], [0.0315, -0.1185], [0.0325, -0.121], [0.0225, -0.121]]), 40), 'steel');

  // ---- garfo: eixo pivô vertical em (cx − 0,075; z −0,128), pontas abraçando a luva do rolamento
  const garfo = E.part('emb.garfo', root, [-0.07, 0.13, -0.3], 'embreagem');
  const fx = cx - 0.075, fz = -0.128;
  const fPiv = new THREE.Group(); fPiv.position.set(fx, 0, fz); garfo.add(fPiv); R.fork = fPiv;
  const yTop = 0.535, yBot = cy - 0.045;
  E.mesh(fPiv, cyl(0.0065, yTop + 0.02 - yBot, 20).translate(0, (yTop + 0.02 + yBot) / 2, 0), 'steel');
  // braços internos (duas pontas acima e abaixo da luva)
  const forkArms: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    const y = cy + s * 0.027;
    forkArms.push(rod(V(0, y, 0), V(0.075, y, -0.0115), 0.0045, 10));
    forkArms.push(rbox(0.018, 0.006, 0.008, 0.002).translate(0.072, y, -0.0118));
  }
  forkArms.push(rod(V(0, cy - 0.027, 0), V(0, cy + 0.027, 0), 0.008, 12));
  E.mesh(fPiv, merge(forkArms), 'castIron');
  // braço externo para o cabo (aponta para −X)
  E.mesh(fPiv, merge([rbox(0.07, 0.012, 0.008, 0.003).translate(-0.033, yTop, 0), cylZ(0.006, 0.014, 12).translate(-0.064, yTop, 0)]), 'steelDark');

  // ---- pedal (pivô sob o painel) e cabo
  const pedal = E.part('emb.pedal', root, [-0.16, 0, -0.1], 'embreagem');
  const pz = -0.42, piv = V(L.pedals.x + 0.1, L.pedals.y + 0.26, pz);
  const pg = new THREE.Group(); pg.position.copy(piv); pedal.add(pg); R.pedal = pg;
  const pad = V(L.pedals.x - piv.x, L.pedals.y - piv.y, 0);
  const pedalGeo: THREE.BufferGeometry[] = [
    tube([V(0, 0.07, 0), V(0, 0, 0), V(pad.x * 0.45, pad.y * 0.55, 0), V(pad.x * 0.85, pad.y * 0.92, 0), pad.clone()], 0.0075, 40, 10),
    cylZ(0.012, 0.03, 20),
  ];
  E.mesh(pg, merge(pedalGeo), 'blackMetal');
  E.mesh(pg, rbox(0.04, 0.012, 0.075, 0.004).rotateZ(0.35).translate(pad.x - 0.004, pad.y - 0.006, 0), 'rubber');
  E.mesh(pedal, merge([cylZ(0.004, 0.09, 12).translate(piv.x, piv.y, pz + 0.02), rbox(0.05, 0.09, 0.006, 0.002).translate(piv.x + 0.01, piv.y + 0.02, pz - 0.022)]), 'steelDark');

  const cabo = E.part('emb.cabo', root, [-0.05, 0.16, 0], 'embreagem');
  const lever = V(fx - 0.064, yTop, fz);
  const pTop = V(piv.x + 0.004, piv.y + 0.07, pz);
  const bracket = V(lever.x, lever.y + 0.002, fz - 0.11);
  // passa abaixo do servofreio (L.servo, Ø 8") ao atravessar o corta-fogo
  const fwY = L.servo.y - 0.13;
  const sheath = [pTop.clone().add(V(0.03, 0, 0)), V(0.795, fwY + 0.05, pz), V(L.firewallX, fwY, pz), V(0.96, fwY - 0.02, -0.41), V(1.07, 0.575, -0.33), bracket.clone()];
  E.mesh(cabo, tube(sheath, 0.0042, 80, 8), 'hose');
  E.mesh(cabo, merge([cylZ(0.0065, 0.022, 12).translate(bracket.x, bracket.y, bracket.z + 0.002), rbox(0.03, 0.03, 0.004, 0.002).translate(bracket.x, bracket.y - 0.012, bracket.z - 0.01)]), 'zinc');
  E.mesh(cabo, rbox(0.006, 0.03, 0.03, 0.002).translate(L.firewallX, fwY, pz), 'rubber');
  const cEnd = new THREE.Group(); cabo.add(cEnd); R.cableEnd = cEnd;
  E.mesh(cEnd, merge([rod(V(bracket.x, bracket.y, bracket.z + 0.01), V(lever.x, lever.y, lever.z - 0.006), 0.0013, 8), cyl(0.004, 0.014, 10).translate(lever.x, lever.y, lever.z - 0.004)]), 'steel');
  E.mesh(cabo, rod(pTop, pTop.clone().add(V(0.03, 0, 0)), 0.0013, 8), 'steel');
}

// ------------------------------------------------------------------ câmbio
/** explosão didática das peças internas: sobem e se espalham ao longo de Z */
const exInner = (z: number, dy = 0.17, dx = 0): [number, number, number] => [dx, dy, (z + 0.33) * 0.7];
/** posição da intermediária da ré (interseção de círculos primitivos; solução à frente/abaixo do primário) */
const IDLER = (() => {
  const d1 = ((REV.zd + REV.zI) * REV.m) / 2, d2 = ((REV.zD + REV.zI) * REV.m) / 2;
  const ux = (PX - SX) / CD, uy = (PY - SY) / CD;
  const a = (d2 * d2 - d1 * d1 + CD * CD) / (2 * CD), h = Math.sqrt(Math.max(0, d2 * d2 - a * a));
  return { x: SX + a * ux + h * uy, y: SY + a * uy - h * ux };
})();
/** hastes seletoras (posições APROXIMADAS acima/atrás dos eixos) */
const RAILS: Record<string, { x: number; y: number }> = {
  'cam.sincronizador_12': { x: 1.168, y: 0.455 },
  'cam.sincronizador_34': { x: 1.19, y: 0.464 },
  'cam.sincronizador_5': { x: 1.213, y: 0.47 },
};
const RAIL_R = { x: 1.332, y: 0.392 };

function buildGearbox(C: BuildCtx, root: THREE.Group) {
  // ---- eixo primário
  const prim = C.part('cam.eixo_primario', root, [0.07, 0.05, -0.02], 'cambio');
  const pS = axisGroup(prim, PX, PY); R.primSpin.push(pS);
  E_shaft(C, pS, [[0.0075, -0.058], [0.0075, -0.0712], [0.0105, -0.0714], [0.0105, -0.113], [0.0135, -0.1145], [0.0135, -0.163], [0.0125, -0.1645], [0.0125, -0.44], [0.0115, -0.4415], [0.0115, -0.505]]);
  C.mesh(pS, splined(0.0104, 0.0121, 18, -0.0725, -0.112), 'steel');
  C.mesh(pS, cylZ(0.0165, 0.008, 6).translate(0, 0, -0.501), 'steelDark');

  // ---- eixo secundário
  const sec = C.part('cam.eixo_secundario', root, [-0.05, -0.04, -0.02], 'cambio');
  const sS = axisGroup(sec, SX, SY); R.secSpin.push(sS);
  E_shaft(C, sS, [[0.016, -0.1775], [0.016, -0.2], [0.0145, -0.2015], [0.0145, -0.44], [0.013, -0.4415], [0.013, -0.505]]);
  C.mesh(sS, cylZ(0.019, 0.008, 6).translate(0, 0, -0.501), 'steelDark');
  C.mesh(sS, splined(0.0145, 0.0158, 22, -0.25, -0.226), 'steel');
  C.mesh(sS, splined(0.0145, 0.0158, 22, -0.334, -0.31), 'steel');
  C.mesh(sS, splined(0.013, 0.0143, 22, -0.492, -0.47), 'steel');

  // ---- pares das marchas à frente
  for (const p of PAIRS) {
    const mt = mtOf(p.zd, p.zD);
    const rpd = (p.zd * mt) / 2, rpD = (p.zD * mt) / 2;
    const part = C.part(p.id, root, exInner(p.z), 'cambio');
    const phD = ALPHA + Math.PI, phDn = ALPHA + Math.PI / p.zD;
    const dg = axisGroup(part, PX, PY, p.z, phD); R.primSpin.push(dg);
    const rfd = rpd - 1.25 * mt;
    C.mesh(dg, gear({ teeth: p.zd, module: mt, width: p.w, bore: rfd > 0.017 ? 0.0126 : undefined, helix: twistDeg(p.w, rpd) }), 'steel');
    if (rfd > 0.017) C.mesh(dg, ringZ(0.0126, Math.min(rfd - 0.002, 0.02), -p.w / 2 - 0.003, p.w / 2 + 0.003, 32), 'steel');
    const ng = axisGroup(part, SX, SY, p.z, phDn);
    ng.userData.ratio = p.zd / p.zD;
    R.driven[p.key] = ng;
    C.mesh(ng, gear({ teeth: p.zD, module: mt, width: p.w, bore: 0.0185, helix: -twistDeg(p.w, rpD) }), 'steel');
    // dentes de engate + cone de sincronização do lado do sincronizador
    const sz = SYNC[p.sync].z, s = Math.sign(sz - p.z);
    const zc = s * (p.w / 2 + 0.0025);
    const dog = gear({ teeth: 40, module: 0.0015, width: 0.004, bore: 0.0185 });
    dog.translate(0, 0, zc);
    C.mesh(ng, dog, 'steelDark');
    C.mesh(ng, latheZ(closed([[0.0185, zc + s * 0.002], [0.0255, zc + s * 0.002], [0.0225, zc + s * 0.008], [0.0185, zc + s * 0.008]]), 40), 'steel');
    // rolamento de agulhas (louca)
    C.mesh(ng, ringZ(0.0146, 0.0184, -p.w / 2, p.w / 2, 24), 'steelDark');
  }

  // ---- ré: motora (primário), intermediária deslizante, movida (fixa no secundário)
  const re = C.part('cam.engrenagens_re', root, exInner(REV.z, 0.17, 0.09), 'cambio');
  const b1 = Math.atan2(IDLER.y - PY, IDLER.x - PX);
  const phRd = b1;
  const rdg = axisGroup(re, PX, PY, REV.z, phRd); R.primSpin.push(rdg);
  C.mesh(rdg, gear({ teeth: REV.zd, module: REV.m, width: REV.w }), 'steel');
  const stepI = (Math.PI * 2) / REV.zI;
  const phI = b1 + Math.PI + stepI / 2;
  const gam = Math.atan2(SY - IDLER.y, SX - IDLER.x);
  const tooth = phI + Math.round((gam - phI) / stepI) * stepI;
  const e = gam - tooth;
  const del = Math.atan2(IDLER.y - SY, IDLER.x - SX);
  // dente da intermediária desviado de −e da reta I→S ⇒ a movida gira +e·zI/zD a partir do vão alinhado
  const phRD = del + Math.PI / REV.zD + (e * REV.zI) / REV.zD;
  const rng = axisGroup(re, SX, SY, REV.z, phRD); R.secSpin.push(rng);
  C.mesh(rng, gear({ teeth: REV.zD, module: REV.m, width: REV.w, bore: 0.0145 }), 'steel');
  C.mesh(rng, ringZ(0.0145, 0.026, -REV.w / 2 - 0.003, REV.w / 2 + 0.003, 32), 'steel');
  const iSlide = new THREE.Group(); re.add(iSlide); R.idler = iSlide;
  const iSpin = axisGroup(iSlide, IDLER.x, IDLER.y, REV.zOut, phI); R.idlerSpin = iSpin;
  C.mesh(iSpin, gear({ teeth: REV.zI, module: REV.m, width: REV.w, bore: 0.0095 }), 'steel');
  C.mesh(iSpin, latheZ(closed([[0.0095, -REV.w / 2], [0.017, -REV.w / 2], [0.017, -REV.w / 2 - 0.003], [0.014, -REV.w / 2 - 0.004], [0.014, -REV.w / 2 - 0.008], [0.017, -REV.w / 2 - 0.009], [0.0095, -REV.w / 2 - 0.009]]), 32), 'steel');
  C.mesh(re, cylZ(0.009, 0.062, 20).translate(IDLER.x, IDLER.y, -0.4), 'steelDark');

  // ---- sincronizadores (cubo + luva deslizante + anéis de bronze)
  for (const [id, sd] of Object.entries(SYNC)) {
    const part = C.part(id, root, exInner(sd.z, 0.24), 'cambio');
    const hub = axisGroup(part, SX, SY, sd.z); R.secSpin.push(hub);
    C.mesh(hub, latheZ(closed([[0.0158, -0.01], [0.031, -0.01], [0.031, -0.004], [0.026, -0.004], [0.026, 0.004], [0.031, 0.004], [0.031, 0.01], [0.0158, 0.01]]), 40), 'steelDark');
    const rings: THREE.BufferGeometry[] = [];
    for (const s of sd.minus ? [1, -1] : [1]) rings.push(latheZ(closed([[0.0225, s * 0.0105], [0.029, s * 0.0105], [0.0295, s * 0.0135], [0.026, s * 0.0145], [0.0225, s * 0.0145]]), 36));
    C.mesh(hub, merge(rings), 'bronze');
    const slv = new THREE.Group(); hub.add(slv); R.sleeves[id] = slv; R.sleevePos[id] = 0;
    C.mesh(slv, latheZ(closed([[0.0312, -0.009], [0.042, -0.009], [0.042, -0.0035], [0.037, -0.0035], [0.037, 0.0035], [0.042, 0.0035], [0.042, 0.009], [0.0312, 0.009]]), 48), 'steel');
    const spl: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 24; i++) spl.push(rbox(0.0022, 0.003, 0.016, 0.0004).translate(0, 0.0305, 0).rotateZ((i / 24) * Math.PI * 2));
    C.mesh(slv, merge(spl), 'steel');
  }

  // ---- garfos seletores e hastes
  const garfos = C.part('cam.garfos', root, [-0.07, 0.34, 0], 'cambio');
  for (const [id, sd] of Object.entries(SYNC)) {
    const rl = RAILS[id];
    C.mesh(garfos, cylZ(0.0055, 0.32, 16).translate(rl.x, rl.y, -0.355), 'steel');
    const fg = new THREE.Group(); garfos.add(fg); R.forks[id] = fg;
    const dir = Math.atan2(rl.y - SY, rl.x - SX);
    const arc = new THREE.Shape();
    arc.absarc(0, 0, 0.047, dir - 1.75, dir + 1.75, false);
    arc.absarc(0, 0, 0.0385, dir + 1.75, dir - 1.75, true);
    const ag = plate(arc, 0.005, 0.0006);
    ag.translate(SX, SY, sd.z);
    const top = V(SX + 0.047 * Math.cos(dir), SY + 0.047 * Math.sin(dir), sd.z);
    C.mesh(fg, merge([ag, rod(top, V(rl.x, rl.y, sd.z), 0.0055, 10), cylZ(0.0095, 0.024, 16).translate(rl.x, rl.y, sd.z)]), 'castIron');
  }
  // haste e garfo da ré
  C.mesh(garfos, cylZ(0.0055, 0.08, 16).translate(RAIL_R.x, RAIL_R.y, -0.4), 'steel');
  const rf = new THREE.Group(); garfos.add(rf); R.revFork = rf;
  const zr = REV.zOut - REV.w / 2 - 0.006;
  const toI = Math.atan2(IDLER.y - RAIL_R.y, IDLER.x - RAIL_R.x);
  const shoe = new THREE.Shape();
  shoe.absarc(0, 0, 0.0205, toI + Math.PI - 1.3, toI + Math.PI + 1.3, false);
  shoe.absarc(0, 0, 0.0145, toI + Math.PI + 1.3, toI + Math.PI - 1.3, true);
  const sg = plate(shoe, 0.003, 0.0004); sg.translate(IDLER.x, IDLER.y, zr);
  const sTop = V(IDLER.x - 0.0205 * Math.cos(toI), IDLER.y - 0.0205 * Math.sin(toI), zr);
  C.mesh(rf, merge([sg, rod(sTop, V(RAIL_R.x, RAIL_R.y, zr), 0.004, 8), cylZ(0.009, 0.02, 14).translate(RAIL_R.x, RAIL_R.y, zr)]), 'castIron');

  // ---- rolamentos dos eixos (pistas externas fixas)
  const rol = C.part('cam.rolamentos', root, [0, -0.16, 0], 'cambio');
  C.mesh(rol, merge([
    bearingGeo(0.0136, 0.031, 0.016, -0.175).translate(PX, PY, 0), bearingGeo(0.0126, 0.028, 0.014, -0.432).translate(PX, PY, 0), bearingGeo(0.0116, 0.025, 0.012, -0.493).translate(PX, PY, 0),
    bearingGeo(0.0161, 0.034, 0.016, -0.19).translate(SX, SY, 0), bearingGeo(0.0146, 0.032, 0.014, -0.432).translate(SX, SY, 0), bearingGeo(0.0131, 0.028, 0.012, -0.493).translate(SX, SY, 0),
  ]), 'steel');

  // ---- carcaça (capa seca + corpo + alojamento do diferencial + tampa)
  buildCase(C, root);
}

/** eixo escalonado por revolução a partir de pares [raio, z] (fecha no eixo) */
function E_shaft(C: BuildCtx, parent: THREE.Object3D, prof: [number, number][]) {
  const z0 = prof[0][1], z1 = prof[prof.length - 1][1];
  C.mesh(parent, latheZ([[0.0001, z0], ...prof, [0.0001, z1]], 32), 'steel');
}

/** contorno com parede: anel extrudado entre contorno externo e o mesmo contorno recuado `t` */
function shellExtrude(pts: [number, number][], t: number, z0: number, z1: number) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const outer = smoothShape(pts, 6);
  const inner = pts.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy); const k = (d - t) / d; return new THREE.Vector2(cx + (x - cx) * k, cy + (y - cy) * k); });
  const spl = new THREE.SplineCurve(inner);
  outer.holes.push(new THREE.Path(spl.getPoints(inner.length * 6).reverse()));
  const g = plate(outer, Math.abs(z1 - z0), 0.0015);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
}

const CASE_OUTLINE: [number, number][] = [
  [1.2, 0.297], [1.255, 0.312], [1.302, 0.326], [1.34, 0.358], [1.35, 0.405], [1.328, 0.45], [1.29, 0.472], [1.24, 0.49],
  [1.19, 0.494], [1.15, 0.48], [1.121, 0.447], [1.116, 0.4], [1.126, 0.352], [1.156, 0.312],
];

function buildCase(C: BuildCtx, root: THREE.Group) {
  const car = C.part('cam.carcaca', root, [0, 0.4, -0.28], 'cambio');
  const cx = PX, cy = PY;
  const BZ = L.bellhousingZ, EZ = L.gearboxEndZ;
  // capa seca (sino) em torno do eixo do virabrequim, aberta no setor do diferencial
  const thD = Math.atan2(L.diff.y - cy, L.diff.x - cx);
  const R1 = 0.152, R2 = 0.125, dPD = Math.hypot(L.diff.x - cx, L.diff.y - cy);
  const aa = (R1 * R1 - R2 * R2 + dPD * dPD) / (2 * dPD), hh = Math.sqrt(Math.max(0, R1 * R1 - aa * aa));
  const cutP = Math.atan2(hh, aa), cutD = Math.atan2(hh, dPD - aa);
  const bell = lathe(closed([[0.146, -0.057], [0.17, -0.057], [0.17, -0.066], [0.152, -0.068], [0.152, BZ], [0.146, BZ]]), 56, thD + cutP + Math.PI / 2, Math.PI * 2 - 2 * cutP);
  bell.rotateX(Math.PI / 2);
  C.mesh(car, bell.translate(cx, cy, 0), 'aluminiumCast');
  // parede do fundo do sino: contorno com recorte para coroa/pinhão e furo do tubo-guia
  const wall = new THREE.Shape();
  wall.absarc(cx, cy, R1, thD + cutP, thD + Math.PI * 2 - cutP, false);
  wall.absarc(L.diff.x, L.diff.y, R2, thD + Math.PI + cutD, thD + Math.PI - cutD, true);
  const h1 = new THREE.Path(); h1.absarc(cx, cy, 0.02, 0, Math.PI * 2, true);
  wall.holes.push(h1);
  C.mesh(car, plate(wall, 0.006, 0.001).translate(0, 0, BZ - 0.003), 'aluminiumCast');
  // tubo-guia do rolamento de encosto
  C.mesh(car, latheZ(closed([[0.0145, -0.121], [0.0192, -0.121], [0.0192, BZ + 0.002], [0.03, BZ], [0.0145, BZ]]), 32).translate(cx, cy, 0), 'aluminium');
  // corpo das engrenagens
  C.mesh(car, shellExtrude(CASE_OUTLINE, 0.006, BZ - 0.006, EZ + 0.005), 'aluminiumCast');
  // parede intermediária (mancais centrais) e tampa traseira
  const web = smoothShape(CASE_OUTLINE, 6);
  const wp = new THREE.Path(); wp.absarc(PX, PY, 0.028, 0, Math.PI * 2, true);
  const ws = new THREE.Path(); ws.absarc(SX, SY, 0.032, 0, Math.PI * 2, true);
  web.holes.push(wp, ws);
  C.mesh(car, plate(web, 0.008, 0.001).translate(0, 0, -0.432), 'aluminiumCast');
  C.mesh(car, plate(smoothShape(CASE_OUTLINE, 6), 0.007, 0.002).translate(0, 0, EZ + 0.001), 'aluminiumCast');
  // nervuras externas
  const ribs: THREE.BufferGeometry[] = [];
  for (const z of [-0.22, -0.3, -0.38, -0.47]) ribs.push(rbox(0.006, 0.05, 0.006, 0.002).translate(1.35, 0.4, z), rbox(0.05, 0.006, 0.006, 0.002).translate(1.2, 0.496, z));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - thD), Math.cos(a - thD))) > cutP + 0.1) ribs.push(cylZ(0.0075, 0.012, 10).translate(cx + 0.161 * Math.cos(a), cy + 0.161 * Math.sin(a), -0.0615));
  }
  C.mesh(car, merge(ribs), 'aluminiumCast');
  // alojamento do diferencial: contorno envolvendo coroa e pinhão
  const dpts: [number, number][] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const px = L.diff.x + 0.097 * Math.cos(a), py = L.diff.y + 0.097 * Math.sin(a);
    const qx = SX + 0.04 * Math.cos(a), qy = SY + 0.04 * Math.sin(a);
    const dir = Math.cos(a - Math.atan2(SY - L.diff.y, SX - L.diff.x));
    dpts.push(dir > 0.55 ? [qx * 0.5 + px * 0.5 + (qx - px) * 0.25, qy * 0.5 + py * 0.5 + (qy - py) * 0.25] : [px, py]);
  }
  C.mesh(car, shellExtrude(dpts, 0.006, -0.142, -0.207), 'aluminiumCast');
  const cap = smoothShape(dpts, 4);
  const hc = new THREE.Path(); hc.absarc(L.diff.x, L.diff.y, 0.03, 0, Math.PI * 2, true);
  cap.holes.push(hc);
  C.mesh(car, plate(cap, 0.006, 0.001).translate(0, 0, -0.209), 'aluminiumCast');
  // pescoço do lado direito (saída do semieixo direito, com retentor)
  C.mesh(car, latheZ(closed([[0.029, -0.066], [0.035, -0.066], [0.035, -0.08], [0.06, -0.104], [0.06, -0.142], [0.055, -0.142], [0.055, -0.105], [0.029, -0.082]]), 40).translate(L.diff.x, L.diff.y, 0), 'aluminiumCast');
  C.mesh(car, ringZ(0.022, 0.03, -0.064, -0.07, 32).translate(L.diff.x, L.diff.y, 0), 'rubber');
  C.mesh(car, ringZ(0.022, 0.03, -0.212, -0.218, 32).translate(L.diff.x, L.diff.y, 0), 'rubber');
  // bujões de nível/dreno e respiro
  C.mesh(car, merge([cylX(0.008, 0.012, 6).translate(1.356, 0.36, -0.3), cyl(0.004, 0.02, 8).translate(1.24, 0.5, -0.45)]), 'steelDark');
}

// ------------------------------------------------------------------ diferencial
function buildDiff(D: BuildCtx, root: THREE.Group) {
  const dx = L.diff.x, dy = L.diff.y, dz = L.diff.z;
  const mtF = (2 * DIFF_CD) / (FINAL.zp + FINAL.zc);
  const kap = Math.atan2(dy - SY, dx - SX);
  // pinhão (14) na ponta do secundário
  const pin = D.part('dif.pinhao', root, [-0.05, -0.05, 0.05], 'diferencial');
  const pg = axisGroup(pin, SX, SY, FINAL.zPlane, kap); R.secSpin.push(pg);
  const rpp = (FINAL.zp * mtF) / 2;
  C_gear(D, pg, gear({ teeth: FINAL.zp, module: mtF, width: FINAL.w, helix: twistDeg(FINAL.w, rpp) }));
  // coroa (61) aparafusada à caixa
  const cor = D.part('dif.coroa', root, [-0.1, -0.12, 0.07], 'diferencial');
  const cg = axisGroup(cor, dx, dy, FINAL.zPlane, kap + Math.PI + Math.PI / FINAL.zc); R.ringSpin.push(cg);
  const rpc = (FINAL.zc * mtF) / 2;
  C_gear(D, cg, gear({ teeth: FINAL.zc, module: mtF, width: FINAL.w - 0.002, bore: 0.058, helix: -twistDeg(FINAL.w - 0.002, rpc) }));
  const bolts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    bolts.push(cylZ(0.0055, 0.006, 6).translate(0.066 * Math.cos(a), 0.066 * Math.sin(a), FINAL.w / 2 + 0.002));
  }
  D.mesh(cg, merge(bolts), 'zinc');

  // caixa de satélites (gira com a coroa), com janelas laterais
  const cx = D.part('dif.caixa', root, [-0.16, -0.16, 0], 'diferencial');
  const cs = axisGroup(cx, dx, dy, dz); R.ringSpin.push(cs);
  const prof = closed([[0.016, 0.06], [0.024, 0.06], [0.024, 0.045], [0.036, 0.04], [0.05, 0.022], [0.05, -0.018], [0.058, -0.024], [0.061, -0.028], [0.061, -0.042], [0.036, -0.046], [0.024, -0.06], [0.016, -0.062], [0.016, -0.05], [0.04, -0.038], [0.045, -0.02], [0.045, 0.02], [0.032, 0.036], [0.016, 0.048]]);
  const shell: THREE.BufferGeometry[] = [];
  for (const th of [0, Math.PI]) {
    const g = lathe(prof, 20, th + Math.PI / 2 - 0.95, 1.9);
    g.rotateX(Math.PI / 2);
    shell.push(g);
  }
  // anéis contínuos nas pontas (mancais) e flange
  shell.push(ringZ(0.016, 0.024, 0.045, 0.06, 28), ringZ(0.016, 0.026, -0.062, -0.046, 28), ringZ(0.045, 0.061, -0.042, -0.024, 48));
  D.mesh(cs, merge(shell), 'castIron');
  D.mesh(cs, cylX(0.0068, 0.1, 16), 'steel');

  // satélites (eixo ao longo de X local da caixa) — giram com a caixa e sobre o próprio eixo
  const sat = D.part('dif.satelites', root, [-0.26, -0.2, 0], 'diferencial');
  const carrier = axisGroup(sat, dx, dy, dz); R.ringSpin.push(carrier);
  const mb = 0.0037;
  const rps = (BEVEL.zs * mb) / 2, rpl = (BEVEL.zp * mb) / 2;
  for (const s of [1, -1]) {
    const o = new THREE.Group();
    o.position.set(s * (rpl + 0.002), 0, 0);
    o.rotation.y = -s * Math.PI / 2;
    carrier.add(o);
    const spin = new THREE.Group(); o.add(spin); R.satSpin.push(spin);
    D.mesh(spin, bevelGear(BEVEL.zs, mb, 0.009, 0.28, 0.0068), 'steel');
    D.mesh(spin, ringZ(0.0068, 0.012, -0.002, 0, 20), 'bronze');
  }
  // planetárias (eixo Z), esquerda e direita
  const pl = D.part('dif.planetarias', root, [-0.2, -0.26, 0], 'diferencial');
  for (const s of [-1, 1] as const) {
    const g = axisGroup(pl, dx, dy, dz);
    (s < 0 ? R.spinL : R.spinR).push(g);
    const bg = bevelGear(BEVEL.zp, mb, 0.009, 0.26, 0.0105);
    if (s > 0) bg.rotateX(Math.PI);
    bg.translate(0, 0, s * (rps + 0.002));
    D.mesh(g, bg, 'steel');
    D.mesh(g, latheZ(closed([[0.0105, s * (rps + 0.002)], [0.015, s * (rps + 0.002)], [0.015, s * 0.047], [0.0105, s * 0.047]]), 24), 'steel');
  }
}
const C_gear = (C: BuildCtx, parent: THREE.Object3D, g: THREE.BufferGeometry, k: MatKey = 'steel') => C.mesh(parent, g, k);

// ------------------------------------------------------------------ semieixos
/** grupo orientado com Z local de A (menor z) para B; devolve [grupo de giro, comprimento] */
function shaftFrame(parent: THREE.Object3D, A: THREE.Vector3, B: THREE.Vector3, list: THREE.Object3D[]) {
  const o = new THREE.Group();
  o.position.copy(A);
  o.quaternion.setFromUnitVectors(V(0, 0, 1), B.clone().sub(A).normalize());
  parent.add(o);
  const spin = new THREE.Group(); o.add(spin); list.push(spin);
  return spin;
}
/** fole sanfonado ao longo de Z local, de (rA em zA) a (rB em zB) */
function bootGeo(rA: number, zA: number, rB: number, zB: number, folds = 5) {
  const pts: [number, number][] = [];
  const n = folds * 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const base = rA + (rB - rA) * t;
    const amp = 0.0045 * Math.sin(Math.PI * t) + 0.0012;
    pts.push([base + amp * Math.abs(Math.sin(t * folds * Math.PI)), zA + (zB - zA) * t]);
  }
  return latheZ(pts, 28);
}

function buildSemi(S: BuildCtx, root: THREE.Group) {
  const dx = L.diff.x, dy = L.diff.y;
  const semL = S.part('semi.esquerdo', root, [0, -0.1, -0.14], 'semieixos');
  const semR = S.part('semi.direito', root, [0, -0.1, 0.14], 'semieixos');
  const hom = S.part('semi.homocineticas', root, [0, -0.2, 0], 'semieixos');
  const coi = S.part('semi.coifas', root, [0, -0.28, 0], 'semieixos');
  for (const side of [-1, 1] as const) {
    const list = side < 0 ? R.spinL : R.spinR;
    const hub = L.hubF(side);
    const zIn = side < 0 ? -0.255 : -0.03;
    const Jin = V(dx, dy, zIn), Jout = V(hub.x, hub.y, side * (Math.abs(hub.z) - 0.085));
    const A = side < 0 ? Jout : Jin, B = side < 0 ? Jin : Jout;
    const len = A.distanceTo(B);
    const tIn = side < 0 ? len : 0, tOut = side < 0 ? 0 : len;
    const toC = side < 0 ? -1 : 1; // sentido (em t) da junta interna para o centro do eixo
    // eixo
    const sh = shaftFrame(side < 0 ? semL : semR, A, B, list);
    S.mesh(sh, cylZ(0.0115, len - 0.03, 24).translate(0, 0, len / 2), 'steel');
    S.mesh(sh, merge([splined(0.0105, 0.0122, 16, tIn + toC * 0.018, tIn - toC * 0.004), splined(0.0105, 0.0122, 16, tOut - toC * 0.018, tOut + toC * 0.004)]), 'steelDark');
    // junta interna tripoide: tulipa (eixo do diferencial) + aranha (eixo do semieixo)
    const tul = axisGroup(hom, dx, dy, 0); list.push(tul);
    const s = side;
    const zM = zIn + s * 0.04; // boca da tulipa (lado do semieixo)
    const zB = zIn - s * 0.032;
    S.mesh(tul, latheZ(closed([[0.0001, zB - s * 0.022], [0.016, zB - s * 0.022], [0.016, zB - s * 0.004], [0.033, zB], [0.034, zM], [0.0285, zM], [0.0285, zB + s * 0.006], [0.0001, zB + s * 0.006]]), 36), 'steelDark');
    const spider = shaftFrame(hom, A, B, list);
    const rolls: THREE.BufferGeometry[] = [cylZ(0.014, 0.016, 18).translate(0, 0, tIn)];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      rolls.push(cyl(0.0085, 0.009, 16).rotateZ(a - Math.PI / 2).translate(0.0215 * Math.cos(a), 0.0215 * Math.sin(a), tIn));
      rolls.push(rod(V(0, 0, tIn), V(0.018 * Math.cos(a), 0.018 * Math.sin(a), tIn), 0.0045, 8));
    }
    S.mesh(spider, merge(rolls), 'steel');
    // junta externa de esferas (Rzeppa): campânula no eixo do cubo + pista interna no eixo do semieixo
    const bellG = axisGroup(hom, hub.x, hub.y, 0); list.push(bellG);
    const zo = Jout.z;
    S.mesh(bellG, latheZ(closed([[0.026, zo - s * 0.022], [0.037, zo - s * 0.022], [0.041, zo], [0.038, zo + s * 0.022], [0.022, zo + s * 0.034], [0.014, zo + s * 0.036], [0.014, hub.z + s * 0.012], [0.0001, hub.z + s * 0.012], [0.0001, zo + s * 0.01], [0.03, zo]]), 40), 'steelDark');
    S.mesh(bellG, cylZ(0.019, 0.008, 6).translate(0, 0, hub.z + s * 0.018), 'steel');
    const inner = shaftFrame(hom, A, B, list);
    const balls: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.019, 18, 12).scale(1, 1, 0.7).translate(0, 0, tOut)];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      balls.push(new THREE.SphereGeometry(0.0068, 10, 8).translate(0.0245 * Math.cos(a), 0.0245 * Math.sin(a), tOut));
    }
    S.mesh(inner, merge(balls), 'steel');
    // coifas sanfonadas (giram com o semieixo)
    const boots = shaftFrame(coi, A, B, list);
    const mIn = tIn + toC * 0.038, mOut = tOut - toC * 0.021;
    S.mesh(boots, merge([bootGeo(0.034, mIn, 0.0125, mIn + toC * 0.085, 5), bootGeo(0.038, mOut, 0.0125, mOut - toC * 0.075, 4)]), 'rubber');
    const clamps: THREE.BufferGeometry[] = [];
    for (const [r, t] of [[0.0355, mIn + toC * 0.004], [0.0135, mIn + toC * 0.083], [0.0395, mOut - toC * 0.004], [0.0135, mOut - toC * 0.073]] as [number, number][]) clamps.push(ringZ(r - 0.0012, r + 0.0018, t - 0.003, t + 0.003, 28));
    S.mesh(boots, merge(clamps), 'zinc');
  }
}

// ------------------------------------------------------------------ comando externo do câmbio
function buildShift(C: BuildCtx, root: THREE.Group) {
  const lev = C.part('cam.alavanca', root, [0, 0.26, 0], 'cambio');
  const piv = V(0.47, 0.36, 0);
  const tilt = new THREE.Group(); tilt.position.copy(piv); lev.add(tilt); R.lever = tilt;
  const knob = V(-0.024, 0.215, 0);
  C.mesh(tilt, merge([tube([V(0, -0.05, 0), V(0, 0, 0), V(-0.008, 0.1, 0), V(-0.02, 0.18, 0), knob.clone().add(V(0, -0.02, 0))], 0.0062, 40, 10), new THREE.SphereGeometry(0.016, 18, 12)]), 'blackMetal');
  C.mesh(tilt, lathe([[0.0001, -0.022], [0.016, -0.02], [0.022, -0.006], [0.023, 0.008], [0.019, 0.02], [0.0001, 0.026]], 32).translate(knob.x, knob.y, knob.z), 'blackPlastic');
  // coifa da alavanca e base com grade em H
  C.mesh(lev, lathe([[0.055, -0.02], [0.05, 0.0], [0.038, 0.02], [0.044, 0.03], [0.03, 0.045], [0.034, 0.055], [0.02, 0.07], [0.022, 0.078], [0.009, 0.09]], 36).translate(piv.x, piv.y, piv.z), 'rubber');
  const base = rbox(0.17, 0.012, 0.13, 0.004).translate(piv.x, piv.y - 0.026, 0);
  C.mesh(lev, base, 'blackPlastic');
  const pathH = (x: number, z: number, w: number, d: number) => [rbox(w, 0.004, d, 0.0015).translate(piv.x + x, piv.y - 0.018, z)];
  const gGeo = [...pathH(0, 0, 0.016, 0.1), ...pathH(0, -0.05, 0.11, 0.012), ...pathH(0, 0, 0.11, 0.012), ...pathH(0, 0.05, 0.11, 0.012)];
  C.mesh(lev, merge(gGeo), 'steelDark');

  // cabos de engate e seleção (INFERIDO) da base da alavanca até a tampa de comando da caixa
  const cab = C.part('cam.cabos_comando', root, [0, -0.1, 0], 'cambio');
  const sel = V(1.135, 0.5, -0.4);
  for (const s of [-1, 1]) {
    const pts = [V(0.5, 0.31, s * 0.02), V(0.68, 0.27, s * 0.022), V(0.88, 0.28, s * 0.02 - 0.05), V(1.02, 0.36, -0.26 + s * 0.015), V(1.1, 0.47, -0.36 + s * 0.012), V(sel.x - 0.01, sel.y + 0.005, sel.z + s * 0.012)];
    C.mesh(cab, tube(pts, 0.0045, 90, 8), 'hose');
  }
  C.mesh(cab, merge([rbox(0.05, 0.03, 0.06, 0.004).translate(sel.x, sel.y - 0.005, sel.z), cyl(0.007, 0.03, 12).translate(sel.x + 0.01, sel.y + 0.02, sel.z - 0.015), rbox(0.04, 0.008, 0.012, 0.002).translate(sel.x - 0.005, sel.y + 0.034, sel.z - 0.015)]), 'aluminiumCast');
}

function buildAll(ctxFor: (s: SystemId) => BuildCtx, root: THREE.Group) {
  buildClutch(ctxFor('embreagem'), root);
  buildGearbox(ctxFor('cambio'), root);
  buildDiff(ctxFor('diferencial'), root);
  buildSemi(ctxFor('semieixos'), root);
  buildShift(ctxFor('cambio'), root);
}

// =====================================================================================
// Animação: só aplica poses a partir do SimFrame (sem física nova)
// =====================================================================================

const TWO_PI = Math.PI * 2;
/** os ângulos acumulados da simulação voltam a zero a cada 2000π rad; o virabrequim a cada 1 440 000° */
const SIM_WRAP = Math.PI * 2000;
const prevA: Record<string, number | undefined> = {};
/** incremento de um ângulo acumulado, desfazendo a volta do módulo */
function dAng(key: string, cur: number, period: number) {
  const p = prevA[key];
  prevA[key] = cur;
  if (p === undefined || !Number.isFinite(cur)) return 0;
  let d = cur - p;
  if (d > period / 2) d -= period; else if (d < -period / 2) d += period;
  return d;
}
/**
 * Ângulos visuais contínuos. Com marcha engatada o primário visual segue o secundário pela relação
 * dos DENTES do par (garante engrenamento sem interferência na tela); em ponto morto segue inputAngle.
 */
const VA = { c: 0, p: 0, s: 0, relL: 0, relR: 0 };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const FIN_LEN = Math.hypot(0.046, 0.007), FIN_0 = Math.atan2(0.007, 0.046);
const PET_LEN = Math.hypot(0.018, 0.0105), PET_0 = Math.atan2(0.0105, 0.018);
const ph = (o: THREE.Object3D) => (o.userData.phase as number | undefined) ?? 0;

function update(f: SimFrame) {
  const d = f.drive;
  const g = f.inputs.gear as string;
  const k = f.dt > 0 ? Math.min(1, f.dt * 14) : 1;

  // ---- ângulos
  const dC = dAng('c', d.crankDeg, 1440000) * D2R;
  const dIn = dAng('i', d.inputAngle, SIM_WRAP);
  const dOut = dAng('o', d.outputAngle, SIM_WRAP);
  const dRing = dAng('r', d.ringAngle, SIM_WRAP);
  const dL = dAng('l', d.wheelAngleL, SIM_WRAP);
  const dR = dAng('w', d.wheelAngleR, SIM_WRAP);
  VA.c += dC;
  VA.s += dOut;
  const pair = PAIRS.find(p => p.key === g);
  if (g === 'R' && R.lastGear !== 'R') {
    // ré engatando: alinha o primário à movida (ajuste ≤ meio passo do dente motor)
    const pitch = TWO_PI / REV.zd;
    let adj = ((-VA.s * REV.zD) / REV.zd - VA.p) % pitch;
    if (adj > pitch / 2) adj -= pitch; else if (adj < -pitch / 2) adj += pitch;
    VA.p += adj;
  }
  if (pair) VA.p += dOut * (pair.zD / pair.zd);
  else if (g === 'R') VA.p += -dOut * (REV.zD / REV.zd);
  else VA.p += dIn;
  R.lastGear = g;
  VA.relL += dL - dRing;
  VA.relR += dR - dRing;
  const ringA = (VA.s * FINAL.zp) / FINAL.zc;

  // ---- giros
  for (const o of R.crankSpin) o.rotation.z = SPIN * VA.c + ph(o);
  for (const o of R.primSpin) o.rotation.z = SPIN * VA.p + ph(o);
  for (const o of R.secSpin) o.rotation.z = -SPIN * VA.s + ph(o);
  for (const o of Object.values(R.driven)) o.rotation.z = -SPIN * VA.p * (o.userData.ratio as number) + ph(o);
  for (const o of R.ringSpin) o.rotation.z = SPIN * ringA + ph(o);
  for (const o of R.spinL) o.rotation.z = SPIN * (ringA + VA.relL) + ph(o);
  for (const o of R.spinR) o.rotation.z = SPIN * (ringA + VA.relR) + ph(o);
  for (const o of R.satSpin) o.rotation.z = (VA.relL * BEVEL.zp) / BEVEL.zs;
  if (R.idlerSpin && g === 'R') R.idlerSpin.rotation.z = ph(R.idlerSpin) - (SPIN * VA.p * REV.zd) / REV.zI;

  // ---- sincronizadores, garfos e intermediária da ré
  for (const [id, sd] of Object.entries(SYNC)) {
    const target = sd.plus === g ? SLEEVE_TRAVEL : sd.minus === g ? -SLEEVE_TRAVEL : 0;
    const pos = (R.sleevePos[id] += (target - R.sleevePos[id]) * k);
    if (R.sleeves[id]) R.sleeves[id].position.z = pos;
    if (R.forks[id]) R.forks[id].position.z = pos;
  }
  R.idlerPos += ((g === 'R' ? 1 : 0) - R.idlerPos) * k;
  const iz = (REV.z - REV.zOut) * R.idlerPos;
  if (R.idler) R.idler.position.z = iz;
  if (R.revFork) R.revFork.position.z = iz;

  // ---- embreagem
  const tr = clamp(d.bearingTravel, 0, 12) / 1000;
  if (R.bearing) R.bearing.position.z = tr;
  const fing = FIN_0 + Math.asin(clamp((-0.007 + tr) / FIN_LEN, -1, 1));
  for (const o of R.fingers) o.rotation.y = fing;
  // afastamento do disco exagerado ×6 (aviso na ficha); platô recua com (1 − força de aperto) + folga
  const discVis = (Math.max(0, d.discGap) * GAP_EXAG) / 1000;
  const plateVis = (1 - clamp(d.clampForce, 0, 1)) * 0.0015 + discVis * 1.12;
  if (R.discShift) R.discShift.position.z = -discVis;
  if (R.plateShift) R.plateShift.position.z = -plateVis;
  const pet = PET_0 - Math.asin(clamp((0.0105 - plateVis) / PET_LEN, -1, 1));
  for (const o of R.petals) o.rotation.y = pet;
  const phi = -Math.asin(clamp(tr / 0.075, -1, 1));
  if (R.fork) R.fork.rotation.y = phi;
  if (R.cableEnd) R.cableEnd.position.set(0.064 * (1 - Math.cos(phi)), 0, 0.064 * Math.sin(phi));
  if (R.pedal) R.pedal.rotation.z = clamp(f.inputs.clutchPedal, 0, 1) * 0.42;

  // ---- alavanca no padrão H (1-2 à esquerda, 3-4 ao centro, 5-R à direita; ré atrás — INFERIDO)
  const col = g === '1' || g === '2' ? -1 : g === '5' || g === 'R' ? 1 : 0;
  const fwd = g === '1' || g === '3' || g === '5' ? 1 : g === '2' || g === '4' || g === 'R' ? -1 : 0;
  R.leverX += (col * 0.2 - R.leverX) * k;
  R.leverZ += (-fwd * 0.26 - R.leverZ) * k;
  if (R.lever) R.lever.rotation.set(R.leverX, 0, R.leverZ);
}

export const transmissionModule: SystemModule = {
  id: 'transmission',
  label: 'Embreagem, câmbio, diferencial e semieixos',
  systems: ['embreagem', 'cambio', 'diferencial', 'semieixos'],
  parts: PARTS,
  relations: RELATIONS,
  deps: DEPS,
  build: (ctxFor, root) => buildAll(ctxFor, root),
  update,
};
