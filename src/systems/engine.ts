// Módulo do motor 178A3011 (1.0 mpi 8V, IAW-1G7) — Fiat Palio EDX 1997.
// Geometria: reconstrução paramétrica APROXIMADA (sem CAD de fábrica). Números rastreáveis vêm de
// data/spec.ts (via GEO/L do layout e ENGINE da simulação); o resto é desenho declarado em PartInfo.
// Referencial local do motor: origem no eixo do virabrequim (L.crank), X para a frente, Y para cima,
// Z para a direita (cil. 1 no lado da distribuição, +Z). Admissão +X / escape −X é INFERIDA (L.intakeSide).
import * as THREE from 'three';
import type { BuildCtx, SimFrame, SystemModule } from './contract';
import type { Dependency, Levels, PartCode, PartInfo, Relation, SourceRef, Status, SystemId } from '../core/types';
import { GEO, L } from '../data/layout';
import { lathe, latheZ, gear, spring, polyShape, plate, beltAround, beltPath, stripeTexture, tube, rod, merge, place, rbox, cyl, cylZ, cylX } from '../render/geo/helpers';
import { clipPlanes, type MatKey } from '../render/materials';
import { ENGINE } from '../sim/model';
import { cycleOffsets, engineSnapshot, type EngineSnapshot } from '../sim/engine';

// =====================================================================================
// Fichas técnicas (PartInfo)
// =====================================================================================

const M = (page: string): SourceRef => ({ doc: 'MAN', page: 'PDF ' + page });
const INJ = (page: string): SourceRef => ({ doc: 'INJ', page: 'PDF ' + page });
const DIS = (page: string): SourceRef => ({ doc: 'DIS', page: 'PDF ' + page });
const ENGR: SourceRef = { doc: 'ENG', page: 'parâmetro adotado' };
const lv = (oque: string, paraque: string, como: string, conecta: string, defeito: string, diagnostico: string, manutencao: string): Levels =>
  ({ oque, paraque, como, conecta, defeito, diagnostico, manutencao });
const easy = (code: string, desc: string, note = 'Código do manual EasyCar (independente); conferir no catálogo antes de comprar.'): PartCode =>
  ({ code, desc, status: 'INFERIDA', src: INJ('8'), note });
const TRIPLE = easy('7079246', 'TPS / IAC / MAP (mesmo código no EasyCar)', 'O mesmo número aparece para três peças diferentes: não usar sem conferir no catálogo.');
const pi = (p: PartInfo) => p;
const P = (...xs: string[]) => ['Veículo', 'Motor', ...xs];

const CYL_POS = ['junto à distribuição (lado direito, +Z)', 'segundo a partir da distribuição', 'terceiro a partir da distribuição', 'junto ao volante (lado do câmbio, −Z)'];
const FIRE_IDX: Record<number, string> = { 1: '1ª', 3: '2ª', 4: '3ª', 2: '4ª' };
const PIN_DEG = (n: number) => ENGINE.pinAngle[n - 1];

function pistonInfo(n: number): PartInfo {
  return pi({
    id: `motor.pistao_${n}`, name: `Pistão ${n}`, popular: 'pistão',
    technical: 'Pistão de liga leve com três canaletas de anéis, pino flutuante e cabeça levemente côncava',
    system: 'motor', path: P('Conjunto móvel', `Pistão ${n}`),
    location: `Cilindro ${n} (${CYL_POS[n - 1]}).`,
    geometry: 'APROXIMADA',
    geometryNote: 'Diâmetro 76 mm e curso 54,8 mm CONFIRMADOS; altura de compressão, saia, canaletas e concavidade da cabeça reconstruídas. Posição calculada pela biela-manivela exata da simulação.',
    motion: `Sobe e desce no cilindro ${n}; PMS com o moente a ${PIN_DEG(n)}° do virabrequim. Na ordem 1-3-4-2 faz a ${FIRE_IDX[n]} combustão do ciclo.`,
    receives: 'Pressão dos gases na cabeça e calor da combustão.',
    transmits: `Força ao pino e à biela ${n}; calor aos anéis, ao cilindro e ao óleo.`,
    levels: lv(
      `É o êmbolo do cilindro ${n}: uma peça de liga leve com três anéis (dois de compressão e um raspador de óleo) e um pino de aço que o liga à biela ${n}.`,
      'Forma a parede móvel da câmara de combustão: aspira a mistura, comprime-a (taxa 9,35:1), recebe o empurrão da combustão e expulsa os gases queimados.',
      'Na expansão a pressão age sobre a área da cabeça (π × 38² ≈ 4536 mm²): cada bar de pressão gera cerca de 454 N de força. Os anéis vedam pressionados contra a parede do cilindro e raspam o excesso de óleo; a saia guia o pistão, empurrado contra a parede pela inclinação da biela.',
      `Desliza no cilindro ${n} do bloco; liga-se à biela ${n} pelo pino; a cabeça fica sob a câmara do cabeçote, onde a vela ${n} produz a faísca.`,
      'Anéis gastos ou colados, saia riscada, cabeça furada ou derretida por detonação, canaletas quebradas.',
      'Teste de compressão seco e úmido (se a leitura sobe com óleo, os anéis vedam mal), teste de estanqueidade, consumo de óleo com fumaça azul, inspeção com boroscópio pela rosca da vela.',
      'Não tem troca periódica. Depende de filtro de ar íntegro (troca a cada 40 mil km), óleo correto e combustível adequado para não haver detonação.'),
    symptoms: ['Fumaça azul no escapamento', 'Perda de potência', 'Consumo de óleo', 'Batida metálica com o motor frio'],
    causes: ['Detonação', 'Superaquecimento', 'Filtro de ar furado (poeira abrasiva)', 'Óleo vencido'],
    care: ['Usar combustível de qualidade', 'Trocar o filtro de ar no prazo', 'Aquecer o motor antes de exigir carga'],
    specs: ['motor.diametro', 'motor.curso', 'motor.taxa', 'motor.ordem'],
    refs: [M('237 (F-7)'), M('238 (F-8)')],
    tags: ['pistão', 'êmbolo', 'anéis', 'anéis de segmento', 'pino do pistão', `cilindro ${n}`],
    removable: true,
  });
}

function rodInfo(n: number): PartInfo {
  return pi({
    id: `motor.biela_${n}`, name: `Biela ${n}`, popular: 'biela',
    technical: 'Biela de aço com seção em I, capa aparafusada e bronzina no olhal maior',
    system: 'motor', path: P('Conjunto móvel', `Biela ${n}`),
    location: `Dentro do bloco, cilindro ${n} (${CYL_POS[n - 1]}).`,
    geometry: 'APROXIMADA',
    geometryNote: 'Comprimento entre centros de 110 mm ADOTADO (não documentado); seção em I, capa, parafusos e bronzinas reconstruídos.',
    motion: 'Movimento plano: o olhal menor sobe e desce com o pistão e o maior gira com o moente; inclinação máxima ≈ ±14° (arco-seno de 27,4/110).',
    receives: `Força do pistão ${n} pelo pino.`,
    transmits: 'Força ao moente do virabrequim, que vira torque.',
    levels: lv(
      `É a haste que liga o pistão ${n} ao virabrequim. O olhal menor envolve o pino do pistão e o maior abraça o moente com uma capa aparafusada e bronzinas.`,
      'Converte o movimento retilíneo do pistão em rotação, junto com a manivela do virabrequim.',
      'Trabalha como barra articulada: na expansão é comprimida; no fim do escape e começo da admissão é tracionada pela inércia do pistão. Sua inclinação faz o pistão fugir do movimento senoidal puro (biela-manivela: x = r·cosθ + √(l² − r²·sen²θ)). A seção em I dá rigidez com pouca massa.',
      `Pino do pistão ${n} em cima; moente ${n} do virabrequim embaixo, com bronzinas lubrificadas pelo óleo que chega pelos furos do virabrequim.`,
      'Bronzina de biela fundida (batida), biela empenada por calço hidráulico, parafusos alongados, olhal ovalizado.',
      'Batida metálica que acompanha a aceleração e diminui ao cortar o cilindro; pressão de óleo baixa; folga medida com plastigage na desmontagem.',
      'Não tem manutenção periódica. Na desmontagem, manter cada capa na sua biela e na mesma posição (são usinadas juntas).'),
    symptoms: ['Batida metálica rítmica', 'Luz de pressão do óleo acesa', 'Ruído que cresce com a rotação'],
    causes: ['Falta de óleo', 'Rotação excessiva', 'Água no cilindro (calço hidráulico)'],
    care: ['Não atravessar alagamentos', 'Manter o óleo no nível'],
    specs: ['motor.biela', 'motor.curso'],
    refs: [M('237 (F-7)'), ENGR],
    tags: ['biela', 'haste', 'olhal', 'capa da biela', 'bronzina de biela', `cilindro ${n}`],
    removable: true,
  });
}

const BANK = (n: number) => (n === 1 || n === 4 ? { bank: '1-4', pin: 18, partner: n === 1 ? 4 : 1, code: '015' } : { bank: '2-3', pin: 25, partner: n === 2 ? 3 : 2, code: '016' });

function injectorInfo(n: number): PartInfo {
  const b = BANK(n);
  return pi({
    id: `motor.injetor_${n}`, name: `Eletroinjetor ${n}`, popular: 'bico injetor',
    technical: `Válvula solenoide de injeção do cilindro ${n}, banco ${b.bank} (pino ${b.pin} da central)`,
    system: 'alimentacao', path: P('Alimentação', 'Eletroinjetores', `Eletroinjetor ${n}`),
    location: `No coletor de admissão, junto ao duto do cilindro ${n}, apontado para a válvula de admissão.`,
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo, conector e anéis reconstruídos; inclinação e posição no duto ADOTADAS.',
    motion: `Abre e fecha eletricamente; no modelo pulsa junto com o injetor ${b.partner} sempre que um cilindro do banco ${b.bank} está no início da admissão (semi-sequencial).`,
    receives: 'Gasolina a 3 bar da flauta; pulso de massa da central.',
    transmits: `Jato de gasolina atomizada no duto do cilindro ${n}.`,
    levels: lv(
      `É a válvula eletromagnética que pulveriza gasolina no duto de admissão do cilindro ${n}.`,
      'Dosar o combustível para a quantidade de ar admitida, mantendo a mistura perto da estequiométrica exigida pelo catalisador de 3 vias.',
      `A central aterra o circuito e a bobina puxa a agulha contra a mola; com pressão constante, a massa injetada é proporcional ao tempo de abertura. No IAW-1G7 os injetores são acionados em dois bancos: 1-4 pelo pino 18 e 2-3 pelo pino 25, então este injetor abre junto com o ${b.partner}.`,
      `Flauta (combustível), coletor de admissão, central IAW-1G7 (pino ${b.pin}) e relé duplo (alimentação).`,
      `Bico entupido ou gotejando, bobina aberta (código ${b.code}), anel de vedação ressecado.`,
      'Resistência 15–17 Ω por injetor (7–9 Ω por banco); caneta de polaridade no borne 2; teste de vazão em bancada (INJ, teste P23).',
      'Limpeza por ultrassom quando houver falha de vazão; usar combustível de qualidade e trocar o filtro de combustível a cada 40 mil km.'),
    symptoms: ['Falha em um cilindro', 'Marcha lenta irregular', 'Consumo alto'],
    causes: ['Combustível sujo', 'Verniz após longos períodos parado'],
    care: ['Trocar o filtro de combustível no prazo', 'Despressurizar a linha antes de remover'],
    codes: [easy('7078993', 'Eletroinjetor')],
    specs: ['alim.injetores', 'alim.pressao', 'alim.sistema'],
    refs: [INJ('37–40'), INJ('10'), INJ('17')],
    tags: ['injetor', 'bico injetor', 'eletroinjetor', 'válvula injetora', `cilindro ${n}`, `banco ${b.bank}`],
    removable: true,
  });
}

function plugInfo(n: number): PartInfo {
  const coil = n === 1 || n === 4 ? '1-4' : '2-3';
  return pi({
    id: `motor.vela_${n}`, name: `Vela de ignição ${n}`, popular: 'vela',
    technical: 'NGK BKR6E (modelo indicado no Manual do Proprietário)',
    system: 'ignicao', path: P('Ignição', 'Velas', `Vela ${n}`),
    location: `Cabeçote, cilindro ${n}, inclinada para o lado do escape (inclinação ADOTADA).`,
    geometry: 'APROXIMADA',
    geometryNote: 'Modelo comercial CONFIRMADO (MAN); forma desenhada como vela com sextavado, isolador cerâmico e terminal; inclinação de 13° ADOTADA.',
    motion: 'Fixa; brilho na ponta indica a faísca útil e um brilho mais fraco a faísca perdida do par.',
    receives: `Alta tensão da bobina ${coil}.`,
    transmits: 'Faísca que inicia a combustão; calor ao cabeçote.',
    levels: lv(
      `É a vela do cilindro ${n}: isolador cerâmico com eletrodo central e eletrodo de massa, rosqueada no cabeçote com a ponta dentro da câmara.`,
      'Produzir a faísca que acende a mistura comprimida no instante calculado pela central (avanço inicial 3° ± 3° a 850 rpm, INFERIDA).',
      'A alta tensão ioniza o gás entre os eletrodos e cria um arco; o núcleo de chama cresce e queima a mistura em alguns milissegundos, por isso a faísca vem antes do PMS e o avanço cresce com a rotação. O grau térmico define quanto calor a ponta perde: quente demais causa pré-ignição, fria demais acumula carvão.',
      `Cabeçote (rosca e arruela), cabo de vela, bobina ${coil}.`,
      'Eletrodos gastos (folga grande), carbonização, isolador trincado, superaquecimento.',
      'Cor da ponta (marrom-claro é normal; preta = mistura rica ou óleo; branca = pobre ou quente), falha em um cilindro, teste com centelhador.',
      'Trocar a cada 40 mil km pela NGK BKR6E do MAN (a ficha MY98 cita BKR6EKC; prevalece o MAN).'),
    symptoms: ['Falha em aceleração', 'Partida difícil', 'Consumo alto'],
    causes: ['Quilometragem vencida', 'Mistura rica', 'Óleo na câmara'],
    care: ['Trocar com o motor frio', 'Usar o modelo do manual'],
    codes: [{ code: 'NGK BKR6E', desc: 'Vela de ignição', status: 'CONFIRMADA', src: M('238 (F-8) e 217') }],
    specs: ['ign.sistema', 'man.velas', 'ign.avanco'],
    refs: [M('238 (F-8)'), M('217'), M('195–197')],
    tags: ['vela', 'vela de ignição', 'spark plug', 'eletrodo', `cilindro ${n}`],
    removable: true,
  });
}

function coilInfo(a: number, b: number): PartInfo {
  return pi({
    id: `motor.bobina_${a}${b}`, name: `Bobina de ignição (cilindros ${a} e ${b})`, popular: 'bobina',
    technical: 'Bobina dupla de centelha perdida, com duas saídas de alta tensão',
    system: 'ignicao', path: P('Ignição', 'Bobinas', `Bobina ${a}-${b}`),
    location: 'Suporte na extremidade esquerda do cabeçote (local de montagem não informado no INJ).',
    geometry: 'APROXIMADA',
    geometryNote: `Quantidade (2) CORROBORADA; pares 1-4 e 2-3 INFERIDOS; local e forma APROXIMADOS.${a === 1 ? ' O suporte metálico das duas bobinas está incluído nesta peça.' : ''}`,
    motion: 'Fixa; dispara uma faísca a cada volta do virabrequim (centelha perdida).',
    receives: 'Comando do primário pela central (pinos 1/19) e 12 V do relé duplo.',
    transmits: `Alta tensão às velas ${a} e ${b} pelos cabos.`,
    levels: lv(
      `É uma bobina dupla que alimenta ao mesmo tempo as velas ${a} e ${b}.`,
      'Transformar os 12 V da bateria nos milhares de volts necessários para a faísca atravessar a mistura comprimida.',
      `Quando a central interrompe a corrente do primário, o campo magnético colapsa e induz alta tensão no secundário (lei de Faraday, relação de espiras). As duas pontas do secundário vão aos cilindros ${a} e ${b}, defasados 360°: um está no fim da compressão (faísca útil) e o outro no fim do escape (faísca perdida, quase sem resistência).`,
      `Central IAW-1G7, relé duplo e cabos das velas ${a} e ${b}.`,
      'Primário ou secundário interrompido (códigos 018/021), isolamento trincado com fuga de faísca.',
      'Primário 0,5–0,6 Ω (pinos 1 e 19 ao borne 13 do relé); falha em dois cilindros ao mesmo tempo aponta para a bobina do par.',
      'Manter limpa e seca; trocar cabos e velas no prazo para não sobrecarregar a bobina.'),
    symptoms: ['Falha em dois cilindros do mesmo par', 'Motor trepidando', 'Luz de injeção acesa'],
    causes: ['Cabos de vela ruins', 'Umidade', 'Calor'],
    care: ['Não lavar o motor com jato forte'],
    codes: [easy('7626232', 'Bobina de ignição')],
    specs: ['ign.bobinas', 'ign.sistema', 'motor.ordem'],
    refs: [INJ('10'), INJ('17'), DIS('139'), M('238 (F-8)')],
    tags: ['bobina', 'bobina de ignição', 'centelha perdida', 'wasted spark', 'transformador de ignição'],
    removable: true,
  });
}

const PARTS: PartInfo[] = [
  pi({
    id: 'motor.bloco', name: 'Bloco do motor', popular: 'bloco',
    technical: 'Bloco de cilindros em ferro fundido, 4 cilindros em linha, cárter superior com 5 mancais',
    system: 'motor', path: P('Bloco e cabeçote', 'Bloco'),
    location: 'Centro do cofre, motor transversal; cilindros verticais entre Z −0,04 e +0,29 m e eixo do virabrequim a 0,415 m do solo (posições APROXIMADAS).',
    geometry: 'APROXIMADA',
    geometryNote: 'Diâmetro de 76 mm CONFIRMADO e passo de 84 mm ADOTADO; paredes, camisa d’água, nervuras, saias e capas de mancal reconstruídas. Construído em casca (paredes, cilindros siameses e camisa d’água vazia) para o corte mostrar o interior corretamente.',
    motion: 'Fixo (apoiado nos coxins).',
    receives: 'Pressão dos gases (pelo cabeçote e pelos mancais), reação de torque e calor da combustão.',
    transmits: 'Apoio ao virabrequim pelos mancais, reação de torque aos coxins e calor ao líquido de arrefecimento.',
    levels: lv(
      'É a estrutura principal do motor: uma peça fundida com os quatro cilindros, a camisa d’água em volta deles e o cárter superior, onde o virabrequim se apoia em cinco mancais. A ficha MY98 indica bloco de ferro fundido.',
      'Mantém alinhados cilindros, mancais e cabeçote, suporta as forças da combustão e das peças em movimento e conduz água e óleo por passagens internas.',
      'A pressão dos gases empurra o pistão para baixo e, por ação e reação, o cabeçote para cima; parafusos e bloco fecham esse esforço como um vaso de pressão. A massa e a rigidez do ferro fundido abafam vibrações, e a água em volta dos cilindros retira o calor que atravessa a parede.',
      'Recebe cabeçote e junta, cárter de óleo, bomba d’água, bomba e filtro de óleo, alternador, caixa de mudanças (com o motor de partida na capa seca) e se apoia na carroceria pelos coxins.',
      'Trinca por congelamento ou superaquecimento, empenamento da face superior, cilindros ovalizados e mancais danificados por falta de óleo.',
      'Teste de compressão e de estanqueidade, teste de pressão do sistema de arrefecimento, óleo emulsionado (água no óleo), medição dos cilindros com súbito e da planicidade da face com régua.',
      'Sem manutenção própria: dura enquanto óleo (SELENIA 20W50 API SH, troca a cada 20.000 km ou 18 meses) e líquido de arrefecimento (30% Paraflu, troca a cada 2 anos) forem mantidos.'),
    symptoms: ['Perda de líquido de arrefecimento sem vazamento visível', 'Óleo com aspecto de maionese', 'Fumaça azul e consumo de óleo', 'Batida grave com o motor quente'],
    causes: ['Superaquecimento', 'Água sem aditivo (corrosão ou congelamento)', 'Lubrificação deficiente', 'Desgaste por quilometragem'],
    care: ['Manter o nível e a proporção do aditivo', 'Não acelerar forte com o motor frio', 'Trocar óleo e filtro no prazo'],
    codes: [{ code: '71716946 / 71717309', desc: 'Motor semi-completo (C4189 / D4189)', status: 'INFERIDA', src: { doc: 'CAT', page: 'tab. 10000/00 (padrão M4)' }, note: 'Catálogo de outro mercado; possível, não confirmado para o EDX 1997.' }],
    specs: ['motor.arquitetura', 'motor.construcao', 'motor.cilindrada', 'motor.diametro', 'motor.curso', 'motor.passo_cilindros', 'motor.montagem'],
    refs: [M('237 (F-7)'), DIS('124 (ficha MY98)'), M('253 (F-23)')],
    tags: ['bloco', 'bloco de cilindros', 'carcaça do motor', 'cilindros', 'camisas', 'camisa d’água', 'cárter superior', '178A3011'],
    removable: false,
  }),
  pi({
    id: 'motor.cabecote', name: 'Cabeçote', popular: 'cabeçote',
    technical: 'Cabeçote de liga leve, SOHC 8 válvulas, com câmaras de combustão e dutos de admissão (frente) e escape (trás)',
    system: 'motor', path: P('Bloco e cabeçote', 'Cabeçote'),
    location: 'Sobre o bloco, face inferior a 0,587 m do solo; admissão voltada para a frente e escape para o corta-fogo (orientação INFERIDA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Câmaras, sedes, guias, dutos, alojamentos dos tuchos e mancais do comando reconstruídos. Válvulas em linha sob o comando único; alturas seguem o layout (comando a 75 mm da face do bloco).',
    motion: 'Fixo.',
    receives: 'Pressão e calor da combustão; mistura ar-combustível pelos dutos de admissão; força dos cames pelos tuchos.',
    transmits: 'Gases queimados ao coletor de escape; calor ao líquido de arrefecimento; apoio ao comando e às válvulas.',
    levels: lv(
      'É a tampa dos cilindros, fundida em liga leve. Nela ficam as câmaras de combustão, as sedes e guias das oito válvulas, os dutos de admissão e escape, as velas e os mancais do comando único (SOHC).',
      'Fecha a câmara de combustão, controla por onde o gás entra e sai (com as válvulas) e transfere parte do calor da queima para a água.',
      'Na admissão o pistão desce e cria depressão; a mistura entra pelo duto com a válvula aberta. Na compressão e na expansão as válvulas ficam na sede e a câmara precisa vedar pressões altas. No escape o gás sai pelo duto traseiro. O alumínio conduz bem o calor, por isso a água passa logo acima das câmaras.',
      'Aparafusado ao bloco sobre a junta; recebe coletores de admissão e escape, velas, tampa de válvulas, comando e sua engrenagem, sensor de temperatura e a saída de água.',
      'Empenamento após superaquecimento, trinca entre sedes, guias gastas (consumo de óleo), sedes queimadas e roscas de vela danificadas.',
      'Compressão baixa em cilindros vizinhos sugere junta ou empenamento; bolhas no reservatório de expansão indicam gás no arrefecimento; planicidade medida com régua após a remoção.',
      'Sem troca periódica. Folga de válvulas a frio: admissão 0,30 ± 0,03 mm e escape 0,40 ± 0,03 mm; o plano do manual lista a verificação periódica só para o motor 1.5. Torque e sequência dos parafusos não constam nos documentos.'),
    symptoms: ['Superaquecimento repetido', 'Perda de compressão', 'Fumaça branca no escapamento', 'Chiado de escape junto ao motor'],
    causes: ['Falta de líquido de arrefecimento', 'Ventoinha que não liga', 'Aperto incorreto na montagem', 'Detonação prolongada'],
    care: ['Desligar o motor ao primeiro sinal de temperatura alta', 'Esperar esfriar antes de abrir o sistema'],
    specs: ['motor.construcao', 'dist.comando', 'dist.folgas', 'motor.taxa'],
    refs: [M('237 (F-7)'), DIS('124 (ficha MY98)')],
    tags: ['cabeçote', 'cabeça do motor', 'câmara de combustão', 'dutos de admissão', 'dutos de escape', 'SOHC', '8V'],
    removable: true,
  }),
  pi({
    id: 'motor.junta_cabecote', name: 'Junta do cabeçote', popular: 'junta de cabeçote',
    technical: 'Junta de vedação bloco–cabeçote com anéis de fogo nos cilindros (construção não documentada)',
    system: 'motor', path: P('Bloco e cabeçote', 'Junta do cabeçote'),
    location: 'Entre a face superior do bloco e a face inferior do cabeçote.',
    geometry: 'APROXIMADA',
    geometryNote: 'Espessura de 1,2 mm ADOTADA; furos de água, óleo e parafusos ilustrativos.',
    motion: 'Fixa (comprimida).',
    receives: 'Força de aperto dos parafusos e pressão de combustão.',
    transmits: 'Vedação entre cilindros, água e óleo.',
    levels: lv(
      'É a lâmina de vedação entre bloco e cabeçote, com aberturas para os quatro cilindros, para a água e para o óleo que sobe ao cabeçote.',
      'Compensa pequenas irregularidades das faces e mantém separados gás de combustão, líquido de arrefecimento e óleo.',
      'O aperto dos parafusos comprime a junta; o anel metálico em volta de cada cilindro (anel de fogo) concentra a pressão de contato onde a pressão do gás é maior. Se a força de aperto ficar menor que a força com que o gás tenta separar as peças, ele escapa.',
      'Fica entre bloco e cabeçote e acompanha suas passagens de água e óleo.',
      'Queima entre cilindros, passagem de gás para a água, mistura de água e óleo, vazamento externo.',
      'Compressão baixa em dois cilindros vizinhos, bolhas no reservatório, teste de CO no líquido de arrefecimento, óleo emulsionado.',
      'Sempre substituída quando o cabeçote é removido; nunca reaproveitar. Conferir a planicidade das faces antes de montar.'),
    symptoms: ['Fumaça branca constante', 'Bolhas no reservatório de expansão', 'Superaquecimento', 'Óleo leitoso'],
    causes: ['Superaquecimento', 'Detonação', 'Aperto incorreto', 'Face empenada'],
    care: ['Evitar superaquecimento', 'Seguir a sequência de aperto do fabricante (não consta no MAN)'],
    specs: ['motor.taxa', 'arref.sistema'],
    refs: [M('237 (F-7)'), M('240 (F-10)')],
    tags: ['junta', 'junta do cabeçote', 'anel de fogo', 'vedação do cabeçote'],
    removable: true,
  }),
  pi({
    id: 'motor.tampa_valvulas', name: 'Tampa de válvulas', popular: 'tampa do comando',
    technical: 'Tampa do cabeçote com bocal de óleo e respiro do cárter',
    system: 'motor', path: P('Bloco e cabeçote', 'Tampa de válvulas'),
    location: 'Topo do motor, logo abaixo do capô.',
    geometry: 'APROXIMADA',
    geometryNote: 'Forma, nervuras, bocal e respiro reconstruídos; material (chapa ou liga) não documentado.',
    motion: 'Fixa.',
    receives: 'Respingos de óleo do comando e gases de blow-by.',
    transmits: 'Gases de blow-by ao duto de ar pelo respiro; permite abastecer óleo.',
    levels: lv(
      'É a tampa que fecha o topo do cabeçote e protege comando, tuchos e molas. Tem o bocal de abastecimento de óleo e a saída do respiro do cárter.',
      'Impede o vazamento do óleo lançado pelo comando e a entrada de sujeira, e encaminha os gases que passam pelos anéis (blow-by) para a admissão, onde são queimados.',
      'O comando gira em névoa de óleo; tampa e junta formam uma câmara fechada. A depressão da admissão aspira os vapores pelo respiro, evitando pressão dentro do motor e emissões para a atmosfera.',
      'Aparafusada ao cabeçote com junta de borracha; mangueira de respiro ligada ao duto de ar; cabos de vela passam ao lado.',
      'Vazamento pela junta, respiro entupido (pressão interna força retentores), tampa de óleo perdida ou mal fechada.',
      'Óleo escorrendo pelo cabeçote e cheiro de queimado no coletor de escape; conferir a mangueira de respiro.',
      'Trocar a junta sempre que remover a tampa. Nível pela vareta com o motor quente em terreno plano: entre MIN e MAX há cerca de 1 litro; nunca passar do MAX. Completar com SELENIA 20W50 API SH.'),
    symptoms: ['Óleo no topo do motor', 'Cheiro de óleo queimado', 'Fumaça leve no cofre'],
    causes: ['Junta ressecada', 'Parafusos frouxos', 'Respiro obstruído'],
    care: ['Fechar bem a tampa após completar o óleo', 'Não exceder o nível MAX'],
    specs: ['lub.oleo', 'lub.sistema'],
    refs: [M('204–205 (E-12/E-13)'), M('253 (F-23)')],
    tags: ['tampa de válvulas', 'tampa do cabeçote', 'tampa do comando', 'bocal de óleo', 'respiro', 'blow-by', 'PCV'],
    removable: true,
  }),
  pi({
    id: 'motor.carter', name: 'Cárter de óleo', popular: 'cárter',
    technical: 'Cárter inferior em chapa de aço estampada, reservatório do óleo do motor',
    system: 'motor', path: P('Lubrificação', 'Cárter'),
    location: 'Embaixo do motor, visível por baixo do carro.',
    geometry: 'APROXIMADA',
    geometryNote: 'Profundidade e forma reconstruídas (chapa estampada com bujão); recuado atrás para dar folga ao semieixo direito (decisão de desenho).',
    motion: 'Fixo.',
    receives: 'Óleo que escorre dos mancais, cilindros e cabeçote.',
    transmits: 'Óleo ao pescador da bomba e parte do calor do óleo ao ar.',
    levels: lv(
      'É a bandeja de chapa aparafusada embaixo do bloco que guarda o óleo do motor (3,2 L; 3,5 L com o filtro) e tem o bujão de dreno.',
      'Serve de reservatório e de área onde o óleo se acalma, libera ar e esfria antes de ser aspirado de novo.',
      'Depois de lubrificar, o óleo cai por gravidade até o cárter; o pescador aspira do ponto mais baixo e a chapa troca calor com o ar que passa sob o carro.',
      'Aparafusado ao bloco com junta; dentro ficam o pescador e o crivo; a vareta mede o nível nele.',
      'Amassado por pancada (pode esmagar o pescador), vazamento pela junta ou pelo bujão, rosca do bujão espanada.',
      'Manchas de óleo no chão, luz de pressão acesa após pancada embaixo do carro, nível baixando sem fumaça.',
      'Drenar pelo bujão a cada troca (20.000 km ou 18 meses) e trocar a arruela; óleo SELENIA SAE 20W50 API SH.'),
    symptoms: ['Gotejamento de óleo', 'Luz de óleo acesa', 'Raspagem por baixo do carro'],
    causes: ['Pancada em valetas e lombadas', 'Junta ressecada', 'Aperto excessivo do bujão'],
    care: ['Atenção a obstáculos baixos', 'Trocar a arruela do bujão a cada troca'],
    specs: ['lub.oleo', 'lub.sistema', 'man.oleo'],
    refs: [M('240 (F-10)'), M('253 (F-23)'), M('195–197')],
    tags: ['cárter', 'bandeja de óleo', 'reservatório de óleo', 'bujão', 'dreno'],
    removable: true,
  }),
  pi({
    id: 'motor.virabrequim', name: 'Virabrequim', popular: 'virabrequim',
    technical: 'Árvore de manivelas com 5 mancais, 4 moentes (1 e 4 a 0°, 2 e 3 a 180°) e contrapesos',
    system: 'motor', path: P('Conjunto móvel', 'Virabrequim'),
    location: 'Parte baixa do bloco, eixo paralelo ao eixo das rodas (Z), a 0,415 m do solo (APROXIMADO).',
    geometry: 'APROXIMADA',
    geometryNote: 'Raio de manivela 27,4 mm (curso 54,8 mm CONFIRMADO) e moentes 1-4 / 2-3 a 180°; diâmetros de munhões e moentes e forma dos contrapesos ADOTADOS.',
    motion: 'Gira na rotação do motor (lenta 850 rpm a ~6000 rpm), sentido horário visto pelo lado da distribuição (adotado).',
    receives: 'Força das quatro bielas nos moentes.',
    transmits: 'Torque ao volante e à embreagem; movimento à correia dentada (comando e bomba d’água no desenho), à polia auxiliar (alternador) e à bomba de óleo.',
    levels: lv(
      'É o eixo de manivelas que transforma o vai-e-vem dos quatro pistões em rotação. Tem cinco munhões apoiados no bloco, quatro moentes onde trabalham as bielas e contrapesos.',
      'Gera o torque de saída do motor (7,9 daNm a 3000 rpm) e aciona todos os sistemas que dependem do motor girando.',
      'A força da biela age a uma distância do eixo igual a meio curso: torque = força × braço. Com moentes 1 e 4 a 0° e 2 e 3 a 180°, dois pistões sobem enquanto dois descem e as forças primárias se equilibram; a ordem 1-3-4-2 dá uma combustão a cada 180°. Os contrapesos reduzem vibração e carga nos mancais.',
      'Apoia-se nas bronzinas; recebe as quatro bielas; na ponta direita leva bomba de óleo (desenho), engrenagem da correia dentada e polia auxiliar; na esquerda, roda fônica e volante.',
      'Munhões ou moentes riscados ou ovalizados por falta de óleo, empenamento, trinca, folga axial excessiva.',
      'Batida grave que aumenta com carga, pressão de óleo baixa a quente, medição com micrômetro após desmontar, folga axial com relógio comparador.',
      'Sem manutenção periódica; depende de óleo limpo e no nível. Em retífica, bronzinas na sobremedida correspondente.'),
    symptoms: ['Batida grave no fundo do motor', 'Luz de pressão do óleo piscando', 'Vibração anormal'],
    causes: ['Falta de óleo ou óleo vencido', 'Rotação excessiva', 'Bronzinas gastas'],
    care: ['Trocar o óleo no prazo', 'Não manter rotação máxima por longos períodos'],
    specs: ['motor.curso', 'motor.ordem', 'motor.torque', 'motor.potencia', 'sim.inercia'],
    refs: [M('237 (F-7)'), M('238 (F-8)')],
    tags: ['virabrequim', 'girabrequim', 'eixo de manivelas', 'árvore de manivelas', 'cambota', 'munhões', 'moentes', 'contrapesos'],
    removable: true,
  }),
  pistonInfo(1), pistonInfo(2), pistonInfo(3), pistonInfo(4),
  rodInfo(1), rodInfo(2), rodInfo(3), rodInfo(4),
  pi({
    id: 'motor.bronzinas', name: 'Bronzinas e mancais', popular: 'bronzinas',
    technical: 'Casquilhos antifricção dos 5 munhões, com arruelas de encosto axial no mancal central',
    system: 'motor', path: P('Conjunto móvel', 'Bronzinas'),
    location: 'Nos cinco mancais do bloco, entre bloco/capas e os munhões do virabrequim.',
    geometry: 'APROXIMADA',
    geometryNote: 'Espessuras e posição do encosto axial ADOTADAS. As bronzinas de biela aparecem dentro de cada biela.',
    motion: 'Fixas no mancal; o munhão gira sobre a película de óleo.',
    receives: 'Carga do virabrequim (combustão e inércia).',
    transmits: 'Carga ao bloco através da película de óleo.',
    levels: lv(
      'São meias-cascas de aço revestidas com liga antifricção que formam a superfície dos mancais do virabrequim.',
      'Permitem que o virabrequim gire sob carga alta com pouco atrito e podem ser trocadas sem trocar o bloco.',
      'O munhão girando arrasta o óleo para uma cunha entre ele e a bronzina; essa cunha gera pressão hidrodinâmica que sustenta o eixo sem contato metálico. Por isso importam a pressão da bomba e também a rotação e a viscosidade.',
      'Montadas no bloco e nas capas de mancal; recebem óleo pelas galerias; envolvem os munhões do virabrequim.',
      'Desgaste até a camada de base, giro da bronzina no alojamento, fusão por falta de óleo, riscos por sujeira.',
      'Pressão de óleo baixa com motor quente, batida grave, partículas metálicas no óleo e no filtro, folga medida com plastigage.',
      'Trocar óleo e filtro no prazo (20.000 km ou 18 meses); evitar acelerar logo após a partida a frio.'),
    symptoms: ['Luz de óleo em marcha lenta quente', 'Batida grave', 'Limalha no óleo'],
    causes: ['Óleo vencido ou baixo', 'Filtro saturado', 'Sujeira na montagem'],
    care: ['Trocar o filtro junto com o óleo', 'Usar a viscosidade do manual (20W50)'],
    specs: ['lub.sistema', 'lub.pressao', 'lub.oleo'],
    refs: [M('240 (F-10)'), DIS('125 (ficha MY98)')],
    tags: ['bronzina', 'bronzinas', 'casquilho', 'mancal', 'munhão', 'arruela de encosto'],
    removable: true,
  }),
  pi({
    id: 'motor.volante', name: 'Volante do motor', popular: 'volante',
    technical: 'Volante de inércia em ferro fundido com cremalheira de partida e face de atrito da embreagem',
    system: 'motor', path: P('Conjunto móvel', 'Volante'),
    location: 'Ponta esquerda do virabrequim (lado do câmbio, −Z), dentro da capa seca.',
    geometry: 'APROXIMADA',
    geometryNote: 'Face de atrito no plano Z = −0,075 m do layout; diâmetro ~250 mm e cremalheira de 104 dentes ADOTADOS.',
    motion: 'Gira junto com o virabrequim.',
    receives: 'Torque do virabrequim e, na partida, do motor de partida pela cremalheira.',
    transmits: 'Torque ao platô e ao disco de embreagem.',
    levels: lv(
      'É um disco pesado aparafusado na ponta do virabrequim, com uma coroa dentada (cremalheira) na borda e uma face plana onde o disco de embreagem é apertado.',
      'Acumula energia para manter a rotação entre uma combustão e outra, permite a partida pelo motor de arranque e serve de superfície de atrito da embreagem.',
      'Energia cinética = ½·I·ω²: quanto maior a inércia, menor a variação de rotação causada pelos impulsos dos pistões. A cremalheira, de diâmetro grande, recebe o pinhão pequeno do motor de partida e multiplica seu torque pela relação de dentes.',
      'Virabrequim (flange e parafusos), platô e disco de embreagem, pinhão do motor de partida; entre ele e o bloco fica a roda fônica (desenho).',
      'Face de atrito com manchas azuladas ou trincas por aquecimento, cremalheira com dentes gastos, desbalanceamento.',
      'Ruído de raspagem na partida (dentes), trepidação ao arrancar, inspeção visual com o câmbio removido.',
      'Inspecionar sempre que trocar a embreagem; retificar a face só dentro do limite do fabricante (não documentado).'),
    symptoms: ['Motor de partida raspando', 'Trepidação na saída', 'Vibração'],
    causes: ['Embreagem patinando por muito tempo', 'Partida acionada com o motor girando'],
    care: ['Não acionar a partida com o motor funcionando', 'Não segurar o carro na embreagem em rampas'],
    specs: ['sim.inercia', 'emb.tipo', 'elet.partida'],
    refs: [M('241 (F-11)'), M('248 (F-18)')],
    tags: ['volante', 'volante do motor', 'volante de inércia', 'cremalheira', 'coroa de partida', 'flywheel'],
    removable: true,
  }),
  pi({
    id: 'motor.polia_virabrequim', name: 'Polia do virabrequim', popular: 'polia do motor',
    technical: 'Polia auxiliar de canais múltiplos (Poly-V) com anel amortecedor',
    system: 'motor', path: P('Correia auxiliar', 'Polia do virabrequim'),
    location: 'Ponta direita do virabrequim, por fora da tampa da correia dentada.',
    geometry: 'APROXIMADA',
    geometryNote: 'Diâmetro de 110 mm e 4 canais ADOTADOS; o anel amortecedor de borracha é desenho (não documentado).',
    motion: 'Gira com o virabrequim.',
    receives: 'Torque do virabrequim.',
    transmits: 'Movimento à correia auxiliar e ao alternador.',
    levels: lv(
      'É a polia presa à ponta do virabrequim que aciona a correia auxiliar (V/Poly-V citada no manual).',
      'Leva movimento ao alternador, que recarrega a bateria e alimenta o sistema elétrico.',
      'A correia tensionada aperta os flancos dos canais em V e o atrito transmite força tangencial. Relação de velocidades = diâmetro da polia motora ÷ diâmetro da movida (no desenho, 2:1 para o alternador).',
      'Virabrequim, correia auxiliar e alternador.',
      'Borracha do amortecedor rachada ou descolada (polia oscilando), canais gastos, chaveta danificada.',
      'Oscilação visível em marcha lenta, ruído e desgaste irregular da correia.',
      'Inspecionar ao verificar a tensão da correia auxiliar (a cada 20.000 km, MAN).'),
    symptoms: ['Correia chiando', 'Polia oscilando', 'Vibração na frente do motor'],
    causes: ['Envelhecimento da borracha', 'Correia esticada demais'],
    care: ['Verificar a tensão da correia no prazo'],
    specs: ['elet.alternador'],
    refs: [M('195–197')],
    tags: ['polia', 'polia do virabrequim', 'polia auxiliar', 'damper', 'amortecedor de vibração', 'Poly-V'],
    removable: true,
  }),
  pi({
    id: 'motor.engrenagem_virabrequim', name: 'Engrenagem do virabrequim (distribuição)', popular: 'engrenagem da correia dentada',
    technical: 'Polia dentada motora da distribuição (21 dentes adotados)',
    system: 'distribuicao', path: P('Distribuição', 'Engrenagem do virabrequim'),
    location: 'Ponta direita do virabrequim, atrás da tampa da correia.',
    geometry: 'APROXIMADA',
    geometryNote: 'Número de dentes não documentado: 21 dentes com passo de 9,525 mm ADOTADOS; a relação 2:1 com o comando é obrigatória no ciclo de 4 tempos.',
    motion: 'Gira com o virabrequim.',
    receives: 'Torque do virabrequim.',
    transmits: 'Movimento à correia dentada.',
    levels: lv(
      'É a polia dentada do virabrequim que puxa a correia dentada da distribuição.',
      'Sincroniza o comando com os pistões: cada válvula abre e fecha em ângulos fixos do virabrequim (MAN: admissão abre 9° APMS e fecha 29,5° DPMI; escape abre 38,5° APMI e fecha 0° DPMS).',
      'Os dentes engrenam na correia sem escorregar. Como a engrenagem do comando tem o dobro de dentes, o comando dá uma volta a cada duas do virabrequim, uma por ciclo completo de 720°.',
      'Virabrequim e correia dentada; tem marca de ponto para a montagem.',
      'Dentes gastos, chaveta cisalhada (motor sai do ponto).',
      'Conferir as marcas de ponto com o pistão 1 no PMS; inspecionar os dentes na troca da correia.',
      'Inspecionar a cada troca da correia dentada (60, 120 e 180 mil km).'),
    symptoms: ['Motor fora do ponto', 'Ruído na distribuição'],
    causes: ['Correia que pulou dentes', 'Chaveta danificada'],
    care: ['Trocar correia e tensor no prazo'],
    specs: ['dist.comando', 'dist.fases', 'man.correia'],
    refs: [M('237 (F-7)'), M('195–197'), DIS('124')],
    tags: ['engrenagem do virabrequim', 'polia dentada', 'pinhão da distribuição', 'sincronismo'],
    removable: true,
  }),
  pi({
    id: 'motor.comando', name: 'Comando de válvulas', popular: 'comando',
    technical: 'Árvore de comando única no cabeçote (SOHC) com 8 cames',
    system: 'distribuicao', path: P('Distribuição', 'Comando de válvulas'),
    location: 'Dentro do cabeçote, sob a tampa de válvulas, paralelo ao virabrequim.',
    geometry: 'APROXIMADA',
    geometryNote: 'Cames orientados pela ordem 1-3-4-2 e pelas fases do MAN (separação admissão–escape ≈ 104,75° no comando); levantamento de 8 mm e diâmetros ADOTADOS.',
    motion: 'Gira na metade da rotação do virabrequim, no mesmo sentido.',
    receives: 'Torque da engrenagem do comando.',
    transmits: 'Movimento aos tuchos e às válvulas.',
    levels: lv(
      'É o eixo com oito ressaltos (cames), um por válvula, montado no cabeçote e girado pela correia dentada.',
      'Define quando e quanto cada válvula abre. Fases do 1.0 mpi (MAN F-7): admissão abre 9° antes do PMS e fecha 29,5° depois do PMI; escape abre 38,5° antes do PMI e fecha no PMS.',
      'O perfil do came empurra o tucho e a válvula; a mola fecha a válvula quando o ressalto passa. Cada abertura dura 218,5° do virabrequim (109,25° do comando). Os cames de admissão e escape de um cilindro ficam defasados cerca de 105° no eixo, e cada cilindro vem 90° de comando depois do anterior na ordem 1-3-4-2.',
      'Mancais do cabeçote, engrenagem do comando e tuchos (que acionam as válvulas).',
      'Cames gastos (perda de potência), mancais riscados, empenamento, retentor vazando.',
      'Ruído de batida no cabeçote, levantamento medido com relógio comparador, inspeção visual dos ressaltos.',
      'Lubrificado pelo óleo do motor; folga de válvulas a frio 0,30 mm (admissão) e 0,40 mm (escape).'),
    symptoms: ['Tec-tec no cabeçote', 'Perda de potência', 'Marcha lenta irregular'],
    causes: ['Óleo vencido', 'Folga de válvulas incorreta', 'Correia fora do ponto'],
    care: ['Trocar o óleo no prazo', 'Respeitar a troca da correia dentada'],
    specs: ['dist.comando', 'dist.fases', 'dist.folgas', 'dist.levante', 'motor.ordem'],
    refs: [M('237 (F-7)'), DIS('124')],
    tags: ['comando de válvulas', 'árvore de comando', 'eixo de cames', 'camshaft', 'came', 'ressalto', 'SOHC'],
    removable: true,
  }),
  pi({
    id: 'motor.engrenagem_comando', name: 'Engrenagem do comando', popular: 'polia do comando',
    technical: 'Polia dentada movida da distribuição (42 dentes adotados, relação 2:1)',
    system: 'distribuicao', path: P('Distribuição', 'Engrenagem do comando'),
    location: 'Ponta direita do comando, atrás da parte superior da tampa da correia.',
    geometry: 'APROXIMADA',
    geometryNote: '42 dentes ADOTADOS para respeitar a relação 2:1; janelas de alívio e cubo reconstruídos.',
    motion: 'Gira na metade da rotação do virabrequim.',
    receives: 'Força da correia dentada.',
    transmits: 'Torque ao comando de válvulas.',
    levels: lv(
      'É a polia dentada grande presa ao comando de válvulas.',
      'Reduz a rotação pela metade: com o dobro de dentes da engrenagem do virabrequim, o comando faz uma volta a cada duas do motor.',
      'Relação = dentes da movida ÷ dentes da motora = 42 ÷ 21 = 2. A correia mantém a sincronia exata porque não escorrega; um dente pulado já desloca o comando 360°/42 ≈ 8,6° (17° no virabrequim).',
      'Comando de válvulas e correia dentada; tem marca de ponto do comando.',
      'Dentes gastos, parafuso de fixação solto, guia/chaveta danificada.',
      'Conferir o alinhamento das marcas de ponto; procurar folga na fixação.',
      'Inspecionar na troca da correia dentada (60/120/180 mil km).'),
    symptoms: ['Motor fora do ponto', 'Perda de potência'],
    causes: ['Correia frouxa', 'Fixação solta'],
    care: ['Montar a correia com as marcas alinhadas'],
    specs: ['dist.comando', 'dist.fases', 'man.correia'],
    refs: [M('237 (F-7)'), M('195–197')],
    tags: ['polia do comando', 'engrenagem do comando', 'polia dentada', 'relação 2:1'],
    removable: true,
  }),
  pi({
    id: 'motor.correia_dentada', name: 'Correia dentada', popular: 'correia dentada',
    technical: 'Correia sincronizadora de borracha com cordonéis, acionando o comando e (no desenho) a bomba d’água',
    system: 'distribuicao', path: P('Distribuição', 'Correia dentada'),
    location: 'Lado direito do motor (+Z), sob a tampa plástica da distribuição.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado calculado em volta das polias (virabrequim, bomba, comando e tensor); a textura animada mostra o movimento dos dentes. Largura e passo ADOTADOS. O acionamento da bomba d’água pela correia é DESCONHECIDO (desenho).',
    motion: 'Corre em volta das polias com a velocidade periférica da engrenagem do virabrequim (v = ω × r).',
    receives: 'Torque da engrenagem do virabrequim.',
    transmits: 'Torque à engrenagem do comando e à polia da bomba d’água (desenho).',
    levels: lv(
      'É uma correia de borracha com dentes internos e cordonéis de fibra que liga o virabrequim ao comando de válvulas.',
      'Mantém o comando sincronizado com os pistões. Se romper, as válvulas param e o motor apaga; se há risco de colisão entre válvulas e pistões neste motor, os documentos não dizem.',
      'Os cordonéis suportam a tração quase sem alongar e os dentes impedem o escorregamento. O trecho que puxa o comando (lado tenso) fica do lado da admissão; o tensor atua no lado frouxo para manter o engrenamento.',
      'Engrenagem do virabrequim, engrenagem do comando, tensor e polia da bomba d’água (desenho).',
      'Ruptura por idade, dentes arrancados, contaminação por óleo ou água, desgaste lateral por desalinhamento.',
      'Inspeção visual (trincas, dentes, lateral brilhante), zumbido na distribuição, motor que gira na partida mas não pega após um estalo.',
      'Troca obrigatória aos 60, 120 e 180 mil km (verificar a cada 20 mil em uso severo), junto com o tensor; nunca reaproveitar.'),
    symptoms: ['Motor gira mas não pega', 'Zumbido na distribuição', 'Perda súbita de potência'],
    causes: ['Quilometragem vencida', 'Tensor travado', 'Óleo ou água sobre a correia'],
    care: ['Respeitar a troca do manual', 'Corrigir vazamentos próximos'],
    specs: ['dist.comando', 'man.correia', 'arref.bomba_acionamento'],
    refs: [M('195–197'), DIS('124')],
    tags: ['correia dentada', 'correia da distribuição', 'correia sincronizadora', 'timing belt', 'correia do comando'],
    removable: true,
  }),
  pi({
    id: 'motor.tensor', name: 'Tensor da correia dentada', popular: 'tensor',
    technical: 'Rolete tensor com rolamento e placa excêntrica (tipo não documentado)',
    system: 'distribuicao', path: P('Distribuição', 'Tensor'),
    location: 'Lado frouxo da correia dentada, lado do escape, sob a tampa.',
    geometry: 'APROXIMADA',
    geometryNote: 'Posição, diâmetro e tipo (excêntrico fixo ou automático) ADOTADOS.',
    motion: 'Rolete gira tocado pela correia (1,5× a rotação do virabrequim no desenho).',
    receives: 'Reação da tensão da correia.',
    transmits: 'Força de tensão à correia.',
    levels: lv(
      'É uma roldana com rolamento montada numa placa excêntrica, apoiada na correia dentada.',
      'Mantém a correia na tensão certa: frouxa, ela pula dentes; esticada demais, gasta rolamentos e chia.',
      'Girando a placa excêntrica o centro do rolete se desloca e empurra a correia, aumentando a tensão (força proporcional à deformação). Depois do ajuste, a porca trava a posição.',
      'Fixado no motor; apoia-se na correia dentada.',
      'Rolamento ruidoso ou travado, perda de tensão, desalinhamento que puxa a correia para o lado.',
      'Ronco de rolamento em marcha lenta, folga ao girar com a mão, desgaste lateral da correia.',
      'Trocar junto com a correia dentada (60/120/180 mil km).'),
    symptoms: ['Chiado ou ronco na distribuição', 'Correia gasta de um lado'],
    causes: ['Rolamento sem graxa', 'Tensão errada'],
    care: ['Trocar sempre com a correia'],
    specs: ['man.correia', 'dist.comando'],
    refs: [M('195–197')],
    tags: ['tensor', 'tensionador', 'rolete tensor', 'esticador da correia'],
    removable: true,
  }),
  pi({
    id: 'motor.tampa_correia', name: 'Tampa da correia dentada', popular: 'capa da correia',
    technical: 'Capa plástica de proteção da distribuição',
    system: 'distribuicao', path: P('Distribuição', 'Tampa da correia'),
    location: 'Lado direito do motor, sobre a correia dentada; a polia auxiliar fica por fora dela.',
    geometry: 'APROXIMADA',
    geometryNote: 'Contorno calculado como envoltória das polias com 12 mm de folga; divisão em partes não documentada.',
    motion: 'Fixa.',
    receives: 'Respingos e sujeira do cofre.',
    transmits: 'Proteção à correia.',
    levels: lv(
      'É a capa plástica que cobre a correia dentada e as polias da distribuição.',
      'Protege a correia de sujeira, pedras, óleo e água, que encurtam sua vida, e protege as mãos de quem trabalha no cofre.',
      'É apenas uma barreira física: a correia não encosta nela. Tem passagens para os eixos e bordas que reduzem a entrada de sujeira.',
      'Fixada no bloco e no cabeçote; o virabrequim atravessa para receber a polia auxiliar.',
      'Tampa quebrada ou faltando (correia contaminada), presilhas soltas que fazem ruído.',
      'Inspeção visual; batidas plásticas em certas rotações.',
      'Remover para inspecionar a correia (a cada 20 mil km em uso severo) e na troca da correia.'),
    symptoms: ['Ruído plástico', 'Sujeira na correia'],
    causes: ['Presilhas quebradas', 'Montagem incompleta'],
    care: ['Recolocar todos os parafusos'],
    specs: ['man.correia'],
    refs: [M('195–197')],
    tags: ['tampa da correia', 'capa da correia', 'tampa da distribuição', 'protetor da correia'],
    removable: true,
  }),
  pi({
    id: 'motor.valvulas_admissao', name: 'Válvulas de admissão (4)', popular: 'válvulas de admissão',
    technical: 'Válvulas tipo cogumelo, uma por cilindro, com cabeça maior que a de escape',
    system: 'distribuicao', path: P('Distribuição', 'Válvulas de admissão'),
    location: 'No cabeçote, em linha sob o comando, voltadas para os dutos da frente (+X).',
    geometry: 'APROXIMADA',
    geometryNote: 'Cabeça de 33 mm, haste de 7 mm e comprimento ~50 mm ADOTADOS (cabem na altura do cabeçote do layout); levantamento de 8 mm ADOTADO. Válvulas em linha sob o comando único; em cada cilindro a de admissão fica do lado do volante (−Z) e a de escape do lado da distribuição (ADOTADO).',
    motion: 'Descem e sobem com o came: aberta de 9° APMS a 29,5° DPMI (218,5° de virabrequim).',
    receives: 'Força do came pelo tucho e força da mola para fechar.',
    transmits: 'Passagem da mistura para o cilindro; vedação na sede durante compressão e expansão.',
    levels: lv(
      'São quatro válvulas, uma por cilindro, que abrem a passagem do duto de admissão para a câmara de combustão.',
      'Deixam entrar a mistura ar-combustível na admissão e fecham para a compressão.',
      'Abrem antes do PMS (9°) e fecham bem depois do PMI (29,5°): o ar embalado no duto continua entrando por inércia mesmo com o pistão subindo. A cabeça maior que a de escape facilita o enchimento, que depende apenas da diferença de pressão entre coletor e cilindro.',
      'Sedes e guias do cabeçote, molas, tuchos, comando; duto de admissão e coletor.',
      'Sede com carvão (vedação ruim), haste empenada após correia rompida, guia gasta (consumo de óleo).',
      'Compressão baixa em um cilindro, estalos no coletor (retorno de chama), ar escapando pela admissão no teste de estanqueidade.',
      'Folga a frio 0,30 ± 0,03 mm; o plano de manutenção lista verificação apenas para o motor 1.5.'),
    symptoms: ['Estouros no coletor de admissão', 'Marcha lenta irregular', 'Compressão baixa'],
    causes: ['Folga zerada', 'Correia rompida', 'Depósitos de carvão'],
    care: ['Conferir a folga quando houver ruído ou falha'],
    specs: ['dist.fases', 'dist.folgas', 'dist.levante'],
    refs: [M('237 (F-7)')],
    tags: ['válvula de admissão', 'válvulas', 'cogumelo', 'sede de válvula', 'guia de válvula'],
    removable: true,
  }),
  pi({
    id: 'motor.valvulas_escape', name: 'Válvulas de escape (4)', popular: 'válvulas de escape',
    technical: 'Válvulas tipo cogumelo de escape, cabeça menor, em liga resistente ao calor (material não documentado)',
    system: 'distribuicao', path: P('Distribuição', 'Válvulas de escape'),
    location: 'No cabeçote, em linha sob o comando, voltadas para os dutos de trás (−X).',
    geometry: 'APROXIMADA',
    geometryNote: 'Cabeça de 28 mm ADOTADA (menor que a de admissão); demais medidas como as de admissão.',
    motion: 'Aberta de 38,5° APMI a 0° DPMS (218,5° de virabrequim).',
    receives: 'Força do came e da mola; calor intenso dos gases.',
    transmits: 'Saída dos gases queimados para o coletor de escape.',
    levels: lv(
      'São quatro válvulas que abrem a câmara de combustão para o duto e o coletor de escape.',
      'Expulsam os gases queimados no tempo de escape.',
      'Abrem 38,5° antes do PMI, ainda na expansão: a pressão residual expulsa boa parte do gás sozinha. Fecham no PMS, no fim do escape. São menores porque o gás sai com pressão, mas trabalham muito mais quentes e perdem calor pela sede e pela guia.',
      'Sedes e guias do cabeçote, molas, tuchos, comando; duto e coletor de escape.',
      'Válvula queimada (borda trincada), sede erodida, folga zerada que impede o fechamento.',
      'Compressão baixa com ar saindo pelo escapamento no teste de estanqueidade; falha constante em um cilindro.',
      'Folga a frio 0,40 ± 0,03 mm (maior que a de admissão porque a válvula de escape dilata mais).'),
    symptoms: ['Falha em um cilindro', 'Estalos no escapamento', 'Perda de potência'],
    causes: ['Folga zerada', 'Mistura pobre', 'Superaquecimento'],
    care: ['Evitar mistura pobre e detonação'],
    specs: ['dist.fases', 'dist.folgas', 'dist.levante'],
    refs: [M('237 (F-7)')],
    tags: ['válvula de escape', 'válvula de descarga', 'sede', 'escape'],
    removable: true,
  }),
  pi({
    id: 'motor.molas_valvulas', name: 'Molas de válvula (8)', popular: 'molas de válvula',
    technical: 'Molas helicoidais de compressão com pratos e travas',
    system: 'distribuicao', path: P('Distribuição', 'Molas de válvula'),
    location: 'No cabeçote, em volta das hastes, dentro dos tuchos.',
    geometry: 'APROXIMADA',
    geometryNote: 'Mola simples de 3,5 espiras e ≈18 mm de altura montada ADOTADA para caber no cabeçote do layout (aloja-se dentro do tucho); rigidez não documentada. Prato e travas incluídos.',
    motion: 'Comprimem quando a válvula abre e estendem quando fecha.',
    receives: 'Deslocamento imposto pelo came (via tucho e válvula).',
    transmits: 'Força de fechamento à válvula e de contato do tucho com o came.',
    levels: lv(
      'São as molas que mantêm cada válvula fechada contra a sede e o tucho encostado no came.',
      'Garantem a vedação da câmara e fazem a válvula seguir o perfil do came em alta rotação.',
      'Lei de Hooke: F = k·x. Em alta rotação a válvula precisa desacelerar muito rápido no fim da abertura; se a força da mola for menor que a inércia (m·a), a válvula “flutua” e perde o sincronismo.',
      'Cabeçote (assento), pratos e travas na haste da válvula, interior do tucho.',
      'Mola quebrada ou cansada (perde força), travas soltas.',
      'Falha acima de certa rotação, ruído no cabeçote, altura e força medidas em bancada.',
      'Sem troca periódica; trocar no recondicionamento do cabeçote ou em caso de falha.'),
    symptoms: ['Falha acima de certa rotação', 'Ruído no cabeçote'],
    causes: ['Fadiga', 'Rotação excessiva'],
    care: ['Não exceder a rotação máxima'],
    specs: ['dist.levante', 'dist.comando'],
    refs: [M('237 (F-7)'), ENGR],
    tags: ['mola de válvula', 'pratos', 'travas', 'chavetas de válvula', 'flutuação de válvula'],
    removable: true,
  }),
  pi({
    id: 'motor.tuchos', name: 'Tuchos (8)', popular: 'tuchos',
    technical: 'Tuchos mecânicos tipo copo com pastilha de regulagem (tipo exato não documentado)',
    system: 'distribuicao', path: P('Distribuição', 'Tuchos'),
    location: 'No cabeçote, entre os cames e as hastes das válvulas.',
    geometry: 'APROXIMADA',
    geometryNote: 'A folga especificada indica tucho mecânico (INFERIDA); desenhado como copo com pastilha de 27 mm (ADOTADO).',
    motion: 'Deslizam verticalmente com o levantamento da válvula.',
    receives: 'Força do came.',
    transmits: 'Força à haste da válvula.',
    levels: lv(
      'São copos de aço que deslizam em alojamentos do cabeçote, entre o came e a válvula.',
      'Recebem o atrito lateral do came e o transformam em empurrão reto na válvula; a pastilha define a folga.',
      'O came escorrega sobre a face do tucho e só a componente vertical chega à válvula, poupando a guia de esforços laterais. A folga a frio compensa a dilatação: aquecidas, as peças crescem e a folga diminui sem impedir o fechamento.',
      'Cames do comando, hastes das válvulas e alojamentos do cabeçote.',
      'Face gasta, folga excessiva (ruído) ou nula (válvula não fecha e queima).',
      'Batida que se repete a cada duas voltas do motor; folga medida com calibre de lâminas entre came e tucho.',
      'Folga a frio: admissão 0,30 ± 0,03 mm, escape 0,40 ± 0,03 mm.'),
    symptoms: ['Batida metálica no cabeçote', 'Falha com o motor quente'],
    causes: ['Folga desajustada', 'Óleo inadequado'],
    care: ['Regular a folga com o motor frio'],
    specs: ['dist.tuchos', 'dist.folgas'],
    refs: [M('237 (F-7)')],
    tags: ['tucho', 'tucho mecânico', 'copo', 'pastilha de regulagem', 'folga de válvula'],
    removable: true,
  }),
];

// =====================================================================================
// Módulo (export) — montado por blocos abaixo
// =====================================================================================

// ---------- admissão, alimentação, escape e acelerador ----------
const PARTS_ADM: PartInfo[] = [
  pi({
    id: 'motor.filtro_ar', name: 'Filtro de ar (caixa e elemento)', popular: 'filtro de ar',
    technical: 'Caixa plástica com elemento filtrante de papel plissado, tomada de ar fresco e saída para o duto da borboleta',
    system: 'admissao', path: P('Admissão', 'Filtro de ar'),
    location: 'Lado direito do cofre, acima do conjunto de distribuição (MAN PDF 201: filtro de ar à direita).',
    geometry: 'APROXIMADA',
    geometryNote: 'Lado do cofre segundo a figura do MAN (layout APROXIMADO); dimensões da caixa, tomada e pregas do elemento reconstruídas.',
    motion: 'Fixo.',
    receives: 'Ar externo pela tomada frontal.',
    transmits: 'Ar limpo ao duto e ao corpo de borboleta.',
    levels: lv(
      'É a caixa onde fica o elemento de papel que limpa o ar antes de ele entrar no motor.',
      'Reter poeira e areia, que agiriam como lixa nos cilindros, anéis e válvulas.',
      'O ar atravessa as pregas do papel: as partículas ficam presas nas fibras e o ar segue. Quanto mais sujo, maior a queda de pressão (resistência ao fluxo), o que reduz o enchimento dos cilindros em plena carga.',
      'Tomada de ar, duto de borracha até o corpo de borboleta e respiro do cárter (quando ligado à caixa).',
      'Elemento entupido, rasgado ou mal assentado; caixa trincada deixando passar ar não filtrado.',
      'Inspeção visual do elemento contra a luz; perda de potência em plena carga; poeira no duto depois do filtro indica vazamento.',
      'Troca do elemento a cada 40 mil km (MAN); em estrada de terra, inspecionar com mais frequência.'),
    symptoms: ['Perda de potência em subidas', 'Consumo maior', 'Poeira dentro do duto'],
    causes: ['Elemento vencido', 'Uso em estrada de terra', 'Tampa mal fechada'],
    care: ['Trocar o elemento no prazo', 'Conferir as presilhas da tampa'],
    specs: ['man.velas', 'carr.cofre'],
    refs: [M('195–197'), M('201 (E-9)')],
    tags: ['filtro de ar', 'caixa do filtro', 'elemento filtrante', 'purificador de ar'],
    removable: true,
  }),
  pi({
    id: 'motor.duto_ar', name: 'Duto de ar (filtro → borboleta)', popular: 'mangueira do filtro de ar',
    technical: 'Duto sanfonado de borracha entre a caixa do filtro e o corpo de borboleta',
    system: 'admissao', path: P('Admissão', 'Duto de ar'),
    location: 'Sobre o lado direito do motor, ligando a caixa do filtro ao corpo de borboleta.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado e diâmetro (≈55 mm) ADOTADOS para ligar a caixa do filtro do layout ao corpo de borboleta.',
    motion: 'Fixo; o trecho sanfonado absorve o balanço do motor sobre os coxins.',
    receives: 'Ar filtrado.',
    transmits: 'Ar ao corpo de borboleta.',
    levels: lv(
      'É o tubo flexível que leva o ar já filtrado até a borboleta.',
      'Conduzir o ar sem vazamento e acompanhar o movimento do motor em relação à carroceria.',
      'Depois do filtro o motor mede o ar indiretamente pelo MAP: qualquer furo no duto antes da borboleta deixa entrar ar sem filtrar, e um furo depois da borboleta (coletor) deixa entrar ar não medido, empobrecendo a mistura.',
      'Caixa do filtro de ar e corpo de borboleta, presos por abraçadeiras.',
      'Trinca na sanfona, abraçadeira solta.',
      'Inspeção visual flexionando o duto; ruído de sucção; poeira no corpo de borboleta.',
      'Inspecionar junto com a troca do filtro de ar.'),
    symptoms: ['Assobio de ar', 'Poeira no corpo de borboleta'],
    causes: ['Ressecamento da borracha', 'Abraçadeira frouxa'],
    care: ['Reapertar abraçadeiras ao trocar o filtro'],
    specs: ['carr.cofre'],
    refs: [M('201 (E-9)')],
    tags: ['duto de ar', 'mangueira de admissão', 'sanfona', 'tubo do filtro'],
    removable: true,
  }),
  pi({
    id: 'motor.corpo_borboleta', name: 'Corpo de borboleta', popular: 'TBI / borboleta',
    technical: 'Corpo de alumínio com válvula borboleta acionada por cabo, onde ficam o TPS e o atuador de marcha lenta',
    system: 'admissao', path: P('Admissão', 'Corpo de borboleta'),
    location: 'Na entrada do plenum do coletor de admissão, lado direito do motor.',
    geometry: 'APROXIMADA',
    geometryNote: 'Diâmetro de passagem (≈45 mm), setor do cabo e posição ADOTADOS; TPS e IAC no corpo conforme INJ.',
    motion: 'A borboleta gira de ≈0° (lenta) a ≈80° (plena) com o pedal do acelerador.',
    receives: 'Ar do duto; tração do cabo do acelerador.',
    transmits: 'Ar dosado ao plenum; posição da borboleta ao TPS.',
    levels: lv(
      'É a “torneira de ar” do motor: um disco (borboleta) dentro de um tubo, girado pelo pedal do acelerador.',
      'Controlar quanto ar entra e, com isso, a carga e o torque do motor (num motor a gasolina a mistura é dosada; quem manda é o ar).',
      'Fechada, a borboleta cria vácuo no coletor (pressão absoluta baixa, lida pelo MAP); aberta, a pressão se aproxima da atmosférica e os cilindros se enchem mais. Em lenta a borboleta fica quase fechada e o IAC abre um desvio calibrado para manter a rotação.',
      'Duto de ar, plenum do coletor, cabo do acelerador, TPS e IAC.',
      'Borra de óleo/carvão na borda (lenta instável), eixo com folga, mola quebrada.',
      'Lenta oscilando ou morrendo; inspeção visual da borda; leitura do TPS e do passo do IAC no scanner.',
      'Limpeza da borda com produto próprio quando houver acúmulo; não forçar a borboleta (pode descalibrar o batente).'),
    symptoms: ['Marcha lenta irregular', 'Motor morrendo ao parar', 'Acelerador preso'],
    causes: ['Vapores do respiro do cárter', 'Cabo ressecado'],
    care: ['Limpeza periódica', 'Lubrificar o cabo'],
    specs: ['alim.sistema', 'alim.dosagem'],
    refs: [INJ('27–31'), M('238 (F-8)')],
    tags: ['corpo de borboleta', 'borboleta', 'TBI', 'acelerador', 'throttle body'],
    removable: true,
  }),
  pi({
    id: 'motor.tps', name: 'Sensor de posição da borboleta (TPS)', popular: 'TPS',
    technical: 'Potenciômetro de 3 fios montado no eixo da borboleta',
    system: 'admissao', path: P('Admissão', 'Sensores', 'TPS'),
    location: 'Na ponta do eixo da borboleta, no corpo de borboleta.',
    geometry: 'APROXIMADA',
    geometryNote: 'Forma do corpo e conector reconstruídos; posição no corpo de borboleta conforme INJ.',
    motion: 'Fixo; o cursor interno gira com o eixo da borboleta.',
    receives: '5 V de referência (pino 14) e massa (pino 16) da central.',
    transmits: 'Tensão proporcional ao ângulo da borboleta (pino 30).',
    levels: lv(
      'É um sensor que informa à central o quanto a borboleta está aberta.',
      'Permitir à central reconhecer lenta, carga parcial e plena carga, enriquecer em acelerações e cortar combustível em desacelerações.',
      'É um divisor de tensão: uma trilha resistiva recebe 5 V e um cursor preso ao eixo coleta uma fração dessa tensão. INJ: 0,45–0,75 V em lenta e 4,0–5,0 V em plena carga; resistência 1,2–1,4 kΩ.',
      'Eixo da borboleta e central IAW-1G7 (pinos 14, 16 e 30).',
      'Trilha gasta (falhas em um ponto do curso), conector oxidado (código 038).',
      'Varredura lenta com multímetro ou osciloscópio: a tensão deve subir sem saltos; teste P19 do INJ.',
      'Sem manutenção; não lavar o conector com jato.'),
    symptoms: ['Trancos ao acelerar', 'Lenta alta ou baixa', 'Luz de injeção acesa (038)'],
    causes: ['Desgaste da trilha', 'Umidade no conector'],
    care: ['Proteger o conector na lavagem'],
    codes: [TRIPLE],
    specs: ['alim.sistema', 'elet.ecu'],
    refs: [INJ('27–30'), INJ('17'), INJ('10')],
    tags: ['TPS', 'sensor da borboleta', 'potenciômetro', 'sensor de posição'],
    removable: true,
  }),
  pi({
    id: 'motor.iac', name: 'Atuador de marcha lenta (IAC)', popular: 'motor de passo',
    technical: 'Motor de passo bipolar que regula um desvio de ar em volta da borboleta',
    system: 'admissao', path: P('Admissão', 'Atuadores', 'IAC'),
    location: 'No corpo de borboleta, ao lado da passagem principal.',
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo cilíndrico, flange e conector reconstruídos; montagem no corpo de borboleta conforme INJ.',
    motion: 'O pistão do atuador avança ou recua em passos, abrindo mais ou menos o desvio de ar.',
    receives: 'Pulsos das duas bobinas (pinos 2-20 e 3-21 da central).',
    transmits: 'Ar de desvio para o plenum.',
    levels: lv(
      'É um pequeno motor de passo que controla o ar da marcha lenta com a borboleta fechada.',
      'Manter a lenta em 850 ± 50 rpm mesmo com o motor frio ou com cargas (ventoinha, faróis), e amortecer a queda de rotação ao tirar o pé.',
      'A central energiza as duas bobinas em sequência; o rotor gira em passos e uma rosca transforma o giro em avanço linear do obturador. Mais área de desvio = mais ar = mais rotação, em malha fechada com o sinal de rotação.',
      'Corpo de borboleta (desvio de ar) e central IAW-1G7 (pinos 2, 3, 20 e 21).',
      'Obturador sujo ou travado, bobina aberta (código 035).',
      'Resistência 40–60 Ω por bobina (INJ, teste P20); lenta oscilante ou motor morrendo.',
      'Limpeza do canal de desvio junto com o corpo de borboleta.'),
    symptoms: ['Lenta oscilando', 'Motor morre ao desacelerar', 'Lenta alta'],
    causes: ['Carvão no canal de desvio', 'Bobina interrompida'],
    care: ['Não empurrar o obturador com a mão'],
    codes: [TRIPLE],
    specs: ['motor.lenta', 'elet.ecu'],
    refs: [INJ('30–31'), INJ('17'), INJ('10')],
    tags: ['IAC', 'atuador de marcha lenta', 'motor de passo', 'válvula de lenta'],
    removable: true,
  }),
  pi({
    id: 'motor.map', name: 'Sensor de pressão absoluta (MAP)', popular: 'MAP',
    technical: 'Sensor piezorresistivo de pressão absoluta do coletor, ligado por mangueira',
    system: 'admissao', path: P('Admissão', 'Sensores', 'MAP'),
    location: 'Preso perto do coletor, ligado ao plenum por uma mangueira de vácuo (posição exata ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo, conector e mangueira reconstruídos; ligação ao coletor por mangueira conforme INJ.',
    motion: 'Fixo.',
    receives: 'Pressão do coletor pela mangueira; 5 V (pino 14) e massa (pino 16).',
    transmits: 'Tensão proporcional à pressão absoluta (pino 32).',
    levels: lv(
      'É o sensor que mede a pressão (vácuo) dentro do coletor de admissão.',
      'Com a rotação e a temperatura do ar, permite à central estimar a massa de ar de cada ciclo (estratégia speed-density, INJ).',
      'Um diafragma de silício com resistores deforma com a pressão; um circuito converte a variação em tensão. INJ: ≈4,1 V a 0 bar de vácuo, 3,0 V a −0,2, 1,9 V a −0,4 e 0,9 V a −0,6 bar. Pela lei dos gases ideais, massa ≈ p·V/(R·T).',
      'Plenum do coletor (mangueira) e central (pinos 14, 16, 32).',
      'Mangueira furada ou solta (leitura de pressão alta), sensor com defeito (código 042).',
      'Comparar a tensão com o vacuômetro (teste P21); lenta com ignição ligada e motor parado deve indicar pressão atmosférica.',
      'Conferir a mangueira em cada revisão.'),
    symptoms: ['Consumo alto', 'Fumaça preta', 'Perda de potência'],
    causes: ['Mangueira rachada', 'Entrada de óleo no sensor'],
    care: ['Manter a mangueira bem encaixada'],
    codes: [TRIPLE],
    specs: ['alim.dosagem', 'elet.ecu'],
    refs: [INJ('32–35'), INJ('17'), INJ('10')],
    tags: ['MAP', 'sensor de pressão', 'sensor de vácuo', 'pressão absoluta do coletor'],
    removable: true,
  }),
  pi({
    id: 'motor.coletor_admissao', name: 'Coletor de admissão', popular: 'coletor de admissão',
    technical: 'Plenum com quatro dutos (runners) para os dutos do cabeçote; aloja os eletroinjetores e o sensor ACT',
    system: 'admissao', path: P('Admissão', 'Coletor de admissão'),
    location: 'Lado da admissão do cabeçote (frente do motor, +X — orientação INFERIDA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Lado de admissão para a frente INFERIDO (layout); comprimento dos dutos, plenum e material ADOTADOS. Sensor ACT incluído no corpo do coletor.',
    motion: 'Fixo; o ar pulsa em cada duto na abertura da válvula de admissão.',
    receives: 'Ar dosado pela borboleta.',
    transmits: 'Ar aos dutos de cada cilindro; vácuo ao MAP e ao servo-freio.',
    levels: lv(
      'É o conjunto de tubos que distribui o ar da borboleta para os quatro cilindros.',
      'Dividir o ar por igual entre os cilindros e servir de base para injetores, sensores e tomada de vácuo.',
      'O plenum funciona como pulmão: amortece os pulsos de cada cilindro. O comprimento dos dutos aproveita ondas de pressão (inércia da coluna de ar) para encher melhor o cilindro numa faixa de rotação. A injeção é feita no duto, perto da válvula.',
      'Cabeçote (dutos de admissão), corpo de borboleta, eletroinjetores, flauta, MAP, ACT e servo-freio (vácuo, INFERIDO).',
      'Junta vazando (entrada falsa de ar), trinca, conexão de vácuo solta.',
      'Teste de fumaça; spray de limpeza nas juntas com o motor em lenta (rotação muda se há entrada de ar).',
      'Trocar as juntas sempre que o coletor for removido.'),
    symptoms: ['Lenta irregular', 'Assobio', 'Pedal de freio duro (vácuo do servo)'],
    causes: ['Junta ressecada', 'Aperto irregular'],
    care: ['Aperto em sequência com torque correto'],
    specs: ['alim.sistema', 'alim.dosagem', 'alim.injetores'],
    refs: [INJ('35–38'), M('238 (F-8)'), M('243')],
    tags: ['coletor de admissão', 'plenum', 'runners', 'dutos de admissão', 'ACT', 'sensor de temperatura do ar'],
    removable: true,
  }),
  pi({
    id: 'motor.flauta', name: 'Tubo distribuidor (flauta)', popular: 'flauta',
    technical: 'Tubo de combustível que alimenta os quatro eletroinjetores à pressão de 3 bar',
    system: 'alimentacao', path: P('Alimentação', 'Tubo distribuidor'),
    location: 'Sobre os injetores, ao longo do coletor de admissão.',
    geometry: 'APROXIMADA',
    geometryNote: 'Seção, comprimento e suportes reconstruídos para cobrir os quatro injetores.',
    motion: 'Fixo; cheio de gasolina pressurizada.',
    receives: 'Gasolina da linha de alimentação (bomba no tanque, filtro).',
    transmits: 'Gasolina aos injetores; excesso ao regulador de pressão.',
    levels: lv(
      'É o tubo que distribui a gasolina pressurizada aos quatro bicos injetores.',
      'Garantir a mesma pressão em todos os injetores, para que o tempo de abertura defina a quantidade.',
      'Funciona como um pequeno acumulador: o volume interno amortece as variações de pressão provocadas pela abertura dos injetores. O regulador na ponta mantém 3 bar e devolve o excesso ao tanque.',
      'Linha de combustível, eletroinjetores (anéis de vedação) e regulador de pressão.',
      'Vazamento nos anéis dos injetores, conexão frouxa.',
      'Cheiro de gasolina; manômetro na linha (3 bar); inspeção dos anéis.',
      'Despressurizar antes de abrir; trocar os anéis dos injetores sempre que removidos.'),
    symptoms: ['Cheiro de gasolina', 'Partida difícil a quente'],
    causes: ['Anéis ressecados', 'Conexão mal apertada'],
    care: ['Despressurizar a linha antes de qualquer serviço'],
    specs: ['alim.pressao', 'alim.injetores'],
    refs: [INJ('38'), M('238 (F-8)')],
    tags: ['flauta', 'tubo distribuidor', 'rail', 'galeria de combustível'],
    removable: true,
  }),
  pi({
    id: 'motor.regulador_pressao', name: 'Regulador de pressão de combustível', popular: 'regulador',
    technical: 'Válvula de membrana na ponta da flauta que mantém a pressão de 3 bar e devolve o excesso ao tanque',
    system: 'alimentacao', path: P('Alimentação', 'Regulador de pressão'),
    location: 'Na extremidade da flauta, lado da distribuição (posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo de membrana, tomada de vácuo e retorno reconstruídos; posição ADOTADA.',
    motion: 'Fixo; a membrana interna abre o retorno quando a pressão passa do valor de calibração.',
    receives: 'Gasolina da flauta; referência de pressão do coletor (quando houver tomada).',
    transmits: 'Excesso de gasolina à linha de retorno.',
    levels: lv(
      'É a válvula que fixa a pressão da gasolina na flauta.',
      'Manter 3 bar (MAN) para que a quantidade injetada dependa só do tempo de abertura dos injetores.',
      'Uma mola empurra a membrana contra a saída de retorno; quando a força da pressão (p·A) vence a mola, a válvula abre e o excesso volta ao tanque. Equilíbrio de forças: p = F_mola / A.',
      'Flauta, linha de retorno ao tanque e coletor de admissão.',
      'Membrana furada (gasolina na mangueira de vácuo), mola cansada (pressão baixa).',
      'Manômetro na linha: 3 bar; desligado, a pressão deve se manter por alguns minutos.',
      'Sem manutenção; trocar se a pressão estiver fora.'),
    symptoms: ['Fumaça preta', 'Falta de potência', 'Partida difícil'],
    causes: ['Membrana envelhecida', 'Combustível contaminado'],
    care: ['Usar combustível de qualidade'],
    specs: ['alim.pressao'],
    refs: [M('238 (F-8)'), INJ('23')],
    tags: ['regulador de pressão', 'válvula reguladora', 'retorno de combustível'],
    removable: true,
  }),
  pi({
    id: 'motor.coletor_escape', name: 'Coletor de escape', popular: 'coletor de escape',
    technical: 'Coletor 4 em 1 de ferro fundido, com flange para o tubo dianteiro',
    system: 'escape', path: P('Escape', 'Coletor de escape'),
    location: 'Lado do escape do cabeçote (traseira do motor, −X — orientação INFERIDA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Configuração 4-1 e ferro fundido ADOTADOS (não documentados); lado de escape para trás INFERIDO; protetor térmico não desenhado.',
    motion: 'Fixo; muito quente em funcionamento.',
    receives: 'Gases de escape dos quatro cilindros.',
    transmits: 'Gases ao tubo dianteiro (sonda lambda e catalisador).',
    levels: lv(
      'É a peça que recolhe os gases quentes dos quatro cilindros e os junta numa só saída.',
      'Levar os gases para o escapamento e aquecer rapidamente a sonda e o catalisador.',
      'Os gases saem com alta temperatura e em pulsos; o ferro fundido suporta o calor e a dilatação. O desenho dos dutos influi na “limpeza” dos cilindros na fase de cruzamento das válvulas.',
      'Cabeçote (dutos de escape, com junta) e tubo dianteiro do escapamento.',
      'Trinca por choque térmico, junta queimada, prisioneiros quebrados.',
      'Ruído de escape com o motor frio; fuligem na junta; leitura errada da sonda se entra ar falso.',
      'Trocar a junta ao remover; evitar jogar água fria com o motor quente.'),
    symptoms: ['Ruído de escape (“batida”) no frio', 'Cheiro de gás no cofre'],
    causes: ['Choque térmico', 'Prisioneiros corroídos'],
    care: ['Não lavar o motor quente'],
    specs: ['alim.emissoes'],
    refs: [M('136'), INJ('22')],
    tags: ['coletor de escape', 'cabeçote de escape', 'manifold'],
    removable: true,
  }),
  pi({
    id: 'motor.pedal_acelerador', name: 'Pedal do acelerador e cabo', popular: 'acelerador',
    technical: 'Pedal suspenso com cabo de aço até o setor da borboleta',
    system: 'admissao', path: P('Admissão', 'Pedal do acelerador'),
    location: 'Assoalho do motorista (lado esquerdo), à direita do pedal de freio; cabo atravessa o corta-fogo até o corpo de borboleta.',
    geometry: 'APROXIMADA',
    geometryNote: 'Acionamento por cabo INFERIDO (TPS potenciômetro e IAC indicam borboleta mecânica); forma do pedal e traçado do cabo ADOTADOS.',
    motion: 'O pedal gira em torno do pivô superior conforme a abertura da borboleta.',
    receives: 'Força do pé do motorista.',
    transmits: 'Tração do cabo ao eixo da borboleta.',
    levels: lv(
      'É o pedal da direita e o cabo de aço que ele puxa.',
      'Comandar a abertura da borboleta, isto é, a quantidade de ar e a potência do motor.',
      'O pedal é uma alavanca: o pé faz força perto da ponta e o cabo sai perto do pivô (menos força, mais curso). Uma mola de retorno fecha a borboleta quando o pé é retirado.',
      'Assoalho e corta-fogo; corpo de borboleta (setor do cabo).',
      'Cabo engripado ou desfiado, mola fraca (pedal não volta).',
      'Pedal duro ou que não retorna; conferir a abertura total da borboleta com o pedal no fundo.',
      'Lubrificar o cabo e ajustar a folga quando necessário.'),
    symptoms: ['Pedal duro', 'Pedal que não volta', 'Borboleta não abre toda'],
    causes: ['Cabo ressecado', 'Tapete sob o pedal'],
    care: ['Manter o tapete fixo', 'Lubrificar o cabo'],
    specs: ['alim.sistema'],
    refs: [INJ('27–30'), ENGR],
    tags: ['pedal do acelerador', 'acelerador', 'cabo do acelerador'],
    removable: true,
  }),
];

// ---------- ignição, sensores e auxiliares ----------
const PARTS_AUX: PartInfo[] = [
  pi({
    id: 'motor.cabos_velas', name: 'Cabos de vela (4)', popular: 'cabos de vela',
    technical: 'Cabos de alta tensão com capas isolantes entre as bobinas e as velas',
    system: 'ignicao', path: P('Ignição', 'Cabos de vela'),
    location: 'Sobre o cabeçote, das bobinas (extremidade esquerda) até cada vela.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado ADOTADO a partir da posição das bobinas e velas do modelo.',
    motion: 'Fixos; brilham levemente quando a faísca passa.',
    receives: 'Alta tensão das bobinas 1-4 e 2-3.',
    transmits: 'Alta tensão às velas.',
    levels: lv(
      'São os fios grossos que levam a alta tensão das bobinas até as velas.',
      'Conduzir dezenas de milhares de volts sem deixar a faísca escapar para a massa.',
      'O condutor interno tem resistência para reduzir interferência de rádio; o isolamento espesso impede o arco elétrico para o motor. Como a tensão sobe até a mistura “romper”, qualquer caminho mais fácil (trinca, umidade) rouba a faísca.',
      'Saídas das duas bobinas e terminais das quatro velas.',
      'Isolamento trincado, terminal oxidado, resistência alta.',
      'Faíscas visíveis no escuro; resistência fora do especificado; falha que piora com umidade.',
      'Trocar junto com as velas quando houver desgaste; não puxar pelo fio, só pela capa.'),
    symptoms: ['Falha com tempo úmido', 'Motor trepidando'],
    causes: ['Envelhecimento por calor', 'Remoção puxando pelo fio'],
    care: ['Remover sempre pela capa'],
    specs: ['ign.sistema', 'ign.bobinas'],
    refs: [M('238 (F-8)'), INJ('10')],
    tags: ['cabos de vela', 'cabos de ignição', 'cabos de alta tensão'],
    removable: true,
  }),
  pi({
    id: 'motor.sensor_rotacao', name: 'Sensor de rotação (ESS)', popular: 'sensor de rotação',
    technical: 'Sensor indutivo (relutância variável) voltado para a roda fônica do volante',
    system: 'ignicao', path: P('Ignição', 'Sensores', 'Sensor de rotação'),
    location: 'Junto à roda fônica do volante, na extremidade esquerda do bloco (INJ: “junto à roda fônica (volante)”).',
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo, suporte e conector reconstruídos; posição angular ADOTADA.',
    motion: 'Fixo.',
    receives: 'Variação de fluxo magnético causada pela passagem dos dentes.',
    transmits: 'Sinal alternado de rotação e referência de PMS à central (pinos 11 e 28).',
    levels: lv(
      'É o sensor que “conta os dentes” da roda fônica para a central saber a rotação e a posição do virabrequim.',
      'Sem ele a central não sabe quando injetar nem quando disparar as bobinas: o motor não pega.',
      'Um ímã e uma bobina formam um circuito magnético; cada dente que passa muda a relutância e induz tensão alternada (lei de Faraday, proporcional à velocidade). A falha de dentes marca a referência de PMS dos pares 1-4 / 2-3.',
      'Roda fônica, central IAW-1G7 (pinos 11-28).',
      'Bobina interrompida, folga excessiva, sujeira metálica no ímã (código 067).',
      'Resistência 570–790 Ω entre os pinos 11 e 28; sinal alternado ao dar partida.',
      'Sem manutenção; ao remover, limpar a ponta e manter a folga.'),
    symptoms: ['Motor não pega', 'Motor apaga de repente', 'Conta-giros oscilando'],
    causes: ['Calor', 'Limalha no ímã', 'Chicote danificado'],
    care: ['Manter o chicote preso longe do escape'],
    codes: [easy('46479975', 'Sensor de rotação ESS')],
    specs: ['ign.sistema', 'elet.ecu'],
    refs: [INJ('17'), INJ('20'), DIS('139')],
    tags: ['sensor de rotação', 'ESS', 'sensor de PMS', 'sensor do virabrequim', 'CKP'],
    removable: true,
  }),
  pi({
    id: 'motor.roda_fonica', name: 'Roda fônica', popular: 'roda fônica',
    technical: 'Anel dentado de referência solidário ao volante do motor',
    system: 'ignicao', path: P('Ignição', 'Roda fônica'),
    location: 'Face do volante voltada para o bloco (INJ: sensor junto à roda fônica do volante).',
    geometry: 'APROXIMADA',
    geometryNote: 'Número de dentes NÃO documentado: o padrão 60−2 desenhado é apenas ilustrativo (DESCONHECIDA); diâmetro ADOTADO.',
    motion: 'Gira com o virabrequim.',
    receives: 'Rotação do virabrequim (pelo volante).',
    transmits: 'Passagem dos dentes ao sensor de rotação.',
    levels: lv(
      'É um anel com dentes e uma falha que gira junto com o motor.',
      'Servir de régua angular para o sensor de rotação.',
      'Os dentes igualmente espaçados dão a velocidade; a falha cria um pulso diferente que a central usa como marca de posição (PMS de um par de cilindros).',
      'Volante (fixação) e sensor de rotação (sem contato).',
      'Dentes amassados, roda solta ou desalinhada.',
      'Sinal irregular no osciloscópio; inspeção visual com o motor desmontado.',
      'Cuidado ao manusear o volante para não deformar os dentes.'),
    symptoms: ['Falha de ignição intermitente', 'Motor não pega'],
    causes: ['Pancada na desmontagem'],
    care: ['Não apoiar o volante sobre os dentes'],
    specs: ['ign.sistema'],
    refs: [INJ('17'), DIS('139')],
    tags: ['roda fônica', 'roda dentada de referência', 'reluctor'],
    removable: true,
  }),
  pi({
    id: 'motor.sensor_temperatura', name: 'Sensor de temperatura da água (ECT)', popular: 'sensor de temperatura',
    technical: 'Termistor NTC rosqueado na saída de água do cabeçote',
    system: 'arrefecimento', path: P('Arrefecimento', 'Sensor de temperatura (ECT)'),
    location: 'Na caixa de saída de água/termostato, extremidade esquerda do cabeçote (posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Corpo roscado e conector reconstruídos; ponto de instalação ADOTADO (INJ: circuito de arrefecimento do motor).',
    motion: 'Fixo.',
    receives: 'Calor do líquido de arrefecimento; referência da central.',
    transmits: 'Resistência variável com a temperatura (pino 13).',
    levels: lv(
      'É o sensor que informa à central a temperatura do motor.',
      'Enriquecer a mistura e ajustar a lenta e o avanço com o motor frio; detectar superaquecimento.',
      'NTC: a resistência cai quando a temperatura sobe (INJ: 2100 Ω a 25 °C, 1200 Ω a 40 °C, 400 Ω a 60 °C, 310 Ω a 80 °C). A central mede a tensão num divisor de tensão e converte em temperatura.',
      'Galeria de água do cabeçote e central (pinos 13 e 16).',
      'Sensor aberto ou em curto (código 049), leitura deslocada (consumo alto, partida difícil).',
      'Medir a resistência em várias temperaturas e comparar com a tabela do INJ (teste P18).',
      'Trocar o líquido de arrefecimento no prazo para não corroer a ponta.'),
    symptoms: ['Partida difícil a frio', 'Consumo alto', 'Ventoinha fora de hora'],
    causes: ['Corrosão', 'Conector oxidado'],
    care: ['Usar aditivo correto no arrefecimento'],
    codes: [easy('7547977', 'Sensor ECT')],
    specs: ['arref.sistema', 'elet.ecu'],
    refs: [INJ('24–27'), INJ('17'), INJ('10')],
    tags: ['ECT', 'sensor de temperatura da água', 'NTC', 'termistor', 'CTS'],
    removable: true,
  }),
  pi({
    id: 'motor.sensor_detonacao', name: 'Sensor de detonação (KS)', popular: 'sensor de batida',
    technical: 'Acelerômetro piezoelétrico parafusado no bloco',
    system: 'ignicao', path: P('Ignição', 'Sensores', 'Sensor de detonação'),
    location: 'No bloco, lado da admissão, entre os cilindros 2 e 3 (INJ: ponto não informado; posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Ponto de fixação não informado (INJ/DIS); arruela piezoelétrica e conector reconstruídos.',
    motion: 'Fixo; vibra com o bloco.',
    receives: 'Vibrações mecânicas do bloco.',
    transmits: 'Sinal de tensão à central quando há detonação.',
    levels: lv(
      'É um “microfone” preso ao bloco que percebe a batida de pino.',
      'Permitir à central atrasar a ignição só quando há detonação, protegendo pistões e usando o máximo avanço possível no resto do tempo.',
      'Um cristal piezoelétrico, comprimido por uma massa, gera tensão proporcional à aceleração (F = m·a). A detonação tem frequência característica; a central filtra essa faixa e atrasa o avanço do cilindro suspeito.',
      'Bloco (fixação com torque definido) e central.',
      'Sensor solto (perde sensibilidade), cristal danificado, chicote rompido (código 063).',
      'Bater levemente no bloco perto do sensor com o motor em lenta e observar o atraso no scanner.',
      'Respeitar o torque de fixação ao reinstalar.'),
    symptoms: ['Batida de pino', 'Perda de potência com gasolina ruim'],
    causes: ['Fixação frouxa', 'Combustível de baixa octanagem'],
    care: ['Usar combustível de boa qualidade'],
    codes: [easy('60602832', 'Sensor de detonação')],
    specs: ['ign.sistema', 'ign.avanco'],
    refs: [INJ('8'), DIS('125'), INJ('10')],
    tags: ['sensor de detonação', 'KS', 'knock sensor', 'batida de pino'],
    removable: true,
  }),
  pi({
    id: 'motor.alternador', name: 'Alternador (65 A)', popular: 'alternador',
    technical: 'Alternador trifásico com retificador e regulador incorporados, 65 A (MAN)',
    system: 'eletrica', path: P('Elétrica', 'Alternador'),
    location: 'Frente do motor, lado da distribuição, abaixo do coletor de admissão (posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Corrente CONFIRMADA (MAN); carcaça, polia (≈58 mm) e suportes ADOTADOS; relação de polias resultante (≈1,9:1) APROXIMADA.',
    motion: 'Rotor e polia giram ≈1,9 vez a rotação do motor (relação de polias APROXIMADA).',
    receives: 'Torque da correia auxiliar.',
    transmits: 'Corrente contínua à bateria e aos consumidores (12 V).',
    levels: lv(
      'É o gerador do carro: transforma parte do giro do motor em energia elétrica.',
      'Recarregar a bateria e alimentar ignição, injeção, faróis e ventoinha com o motor ligado (até 65 A).',
      'O rotor é um eletroímã que gira dentro de três enrolamentos fixos; o campo variável induz corrente alternada trifásica (lei de Faraday). Diodos a retificam e o regulador controla a corrente do rotor para manter ≈14 V.',
      'Correia auxiliar (polia do virabrequim), bateria (cabo grosso), massa e lâmpada de carga.',
      'Escovas gastas, diodos queimados, rolamento ruidoso, regulador com defeito.',
      'Tensão na bateria com motor a 2000 rpm entre 13,8 e 14,5 V (referência geral); luz de carga acesa; ruído de rolamento.',
      'Verificar a tensão da correia a cada 20 mil km (MAN).'),
    symptoms: ['Luz da bateria acesa', 'Bateria descarregando', 'Chiado de correia'],
    causes: ['Correia frouxa', 'Escovas gastas', 'Água no alternador'],
    care: ['Não desligar a bateria com o motor funcionando'],
    specs: ['elet.alternador', 'elet.sistema'],
    refs: [M('248 (F-18)'), M('195–197')],
    tags: ['alternador', 'gerador', 'carga', 'regulador de voltagem', 'dínamo'],
    removable: true,
  }),
  pi({
    id: 'motor.correia_alternador', name: 'Correia auxiliar (alternador)', popular: 'correia do alternador',
    technical: 'Correia em V / Poly-V entre a polia do virabrequim e o alternador (MAN)',
    system: 'eletrica', path: P('Correia auxiliar', 'Correia do alternador'),
    location: 'Extremidade direita do motor, por fora da tampa da correia dentada.',
    geometry: 'APROXIMADA',
    geometryNote: 'Tipo V/Poly-V CONFIRMADO (MAN); 4 canais, traçado e comprimento ADOTADOS. O que mais ela aciona além do alternador é DESCONHECIDO (sem direção hidráulica nem A/C no modelo).',
    motion: 'Corre em volta das polias; a textura listrada mostra o sentido e a velocidade.',
    receives: 'Torque da polia do virabrequim.',
    transmits: 'Torque ao alternador.',
    levels: lv(
      'É a correia de borracha que gira o alternador.',
      'Transmitir potência do virabrequim aos acessórios.',
      'Transmite por atrito: a força máxima depende da tensão e do ângulo de abraçamento (equação de Euler-Eytelwein, T1/T2 = e^(μθ)). Os canais em V aumentam a força normal e o atrito; se frouxa, patina e chia.',
      'Polia do virabrequim e polia do alternador (esticador pelo próprio suporte do alternador, ADOTADO).',
      'Trincas, canais gastos, tensão baixa (chiado), contaminação por óleo.',
      'Inspeção visual torcendo a correia; deflexão no tramo mais longo; chiado ao ligar faróis e ventoinha.',
      'Tensão a cada 20 mil km; inspeção visual 60/100/140/180 mil km (MAN).'),
    symptoms: ['Chiado ao dar partida', 'Luz de carga acesa'],
    causes: ['Tensão baixa', 'Óleo na correia'],
    care: ['Conferir a tensão no prazo'],
    specs: ['elet.alternador'],
    refs: [M('195–197')],
    tags: ['correia do alternador', 'correia auxiliar', 'correia em V', 'poly-V', 'correia de acessórios'],
    removable: true,
  }),
  pi({
    id: 'motor.motor_partida', name: 'Motor de partida (0,8/0,9 kW)', popular: 'arranque',
    technical: 'Motor elétrico de corrente contínua com solenoide e pinhão de engrenamento (bendix)',
    system: 'eletrica', path: P('Elétrica', 'Motor de partida'),
    location: 'Preso à carcaça da embreagem, na frente do motor, com o pinhão voltado para a cremalheira do volante.',
    geometry: 'APROXIMADA',
    geometryNote: 'Potência CONFIRMADA (MAN); carcaça, solenoide, pinhão de 9 dentes e posição ADOTADOS.',
    motion: 'Na partida o pinhão avança até a cremalheira e gira; depois recua.',
    receives: '12 V da bateria (cabo grosso) e comando da chave de ignição.',
    transmits: 'Torque à cremalheira do volante.',
    levels: lv(
      'É o motor elétrico que gira o motor a combustão para ele pegar.',
      'Fazer o virabrequim girar rápido o bastante (algumas centenas de rpm) para haver compressão, injeção e faísca.',
      'O solenoide empurra o pinhão contra a cremalheira e fecha o contato de alta corrente. A grande redução pinhão/cremalheira multiplica o torque do motor elétrico (torque × relação de dentes). Uma roda livre evita que o motor, ao pegar, arraste o arranque.',
      'Bateria (positivo direto), chave de ignição, carcaça da embreagem e cremalheira do volante.',
      'Escovas gastas, solenoide falhando (só “clique”), pinhão gasto, bucha com folga.',
      'Queda de tensão na bateria durante a partida; corrente de partida; ruído de engrenamento.',
      'Manter a bateria carregada e os cabos limpos e apertados.'),
    symptoms: ['Só um clique ao dar partida', 'Partida lenta', 'Ruído de raspagem'],
    causes: ['Bateria fraca', 'Cabos oxidados', 'Escovas gastas'],
    care: ['Não acionar a partida por mais de alguns segundos seguidos'],
    specs: ['elet.partida', 'elet.bateria'],
    refs: [M('248 (F-18)')],
    tags: ['motor de partida', 'arranque', 'bendix', 'solenoide', 'motor de arranque'],
    removable: true,
  }),
  pi({
    id: 'motor.bomba_agua', name: 'Bomba d’água', popular: 'bomba d’água',
    technical: 'Bomba centrífuga de rotor fechado na extremidade da distribuição',
    system: 'arrefecimento', path: P('Arrefecimento', 'Bomba d’água'),
    location: 'Frente do bloco, lado da distribuição, com a polia no plano da correia dentada (acionamento DESCONHECIDO).',
    geometry: 'APROXIMADA',
    geometryNote: 'Bomba centrífuga CONFIRMADA (MAN); acionamento pela correia dentada é DESCONHECIDO (desenho); polia dentada de 20 dentes, rotor e carcaça ADOTADOS.',
    motion: 'Gira pela correia dentada na relação de polias do desenho (21/20 ≈ 1,05 × motor, APROXIMADA).',
    receives: 'Torque da correia dentada (desenho); líquido do radiador e do aquecedor.',
    transmits: 'Fluxo de líquido para as galerias do bloco e do cabeçote.',
    levels: lv(
      'É a bomba que faz o líquido de arrefecimento circular pelo motor e pelo radiador.',
      'Retirar o calor das paredes dos cilindros e do cabeçote e levá-lo ao radiador.',
      'O rotor centrífugo acelera o líquido do centro para a periferia; a carcaça em voluta converte velocidade em pressão. A vazão cresce com a rotação, por isso o motor aquece mais em lenta prolongada.',
      'Correia dentada (polia), galerias do bloco, mangueira inferior do radiador e retorno do aquecedor.',
      'Selo vazando (pinga pelo furo de dreno), rolamento com folga, rotor corroído.',
      'Gotejamento no furo de dreno; ruído de rolamento; folga radial na polia com a correia removida.',
      'Avaliar a troca junto com a correia dentada (60, 120 e 180 mil km), já que a desmontagem é a mesma.'),
    symptoms: ['Vazamento de líquido', 'Superaquecimento', 'Ruído na distribuição'],
    causes: ['Líquido sem aditivo', 'Tensão excessiva da correia'],
    care: ['Usar aditivo correto', 'Trocar junto com a correia dentada'],
    specs: ['arref.sistema', 'arref.bomba_acionamento', 'man.correia'],
    refs: [M('240 (F-10)'), M('195–197')],
    tags: ['bomba d’água', 'bomba de água', 'bomba centrífuga', 'arrefecimento'],
    removable: true,
  }),
  pi({
    id: 'motor.bomba_oleo', name: 'Bomba de óleo', popular: 'bomba de óleo',
    technical: 'Bomba de engrenagens com válvula limitadora de pressão (MAN), acionada pelo virabrequim',
    system: 'lubrificacao', path: P('Lubrificação', 'Bomba de óleo'),
    location: 'Extremidade direita do bloco, envolvendo a ponta do virabrequim, atrás da engrenagem da distribuição (posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Tipo de engrenagens CONFIRMADO (MAN); acionamento direto pelo virabrequim e forma da carcaça ADOTADOS.',
    motion: 'As engrenagens internas giram com o virabrequim.',
    receives: 'Rotação do virabrequim; óleo do pescador.',
    transmits: 'Óleo sob pressão ao filtro e às galerias.',
    levels: lv(
      'É a bomba que manda o óleo do cárter para os mancais, o comando e as demais peças.',
      'Manter uma película de óleo pressurizado entre as peças que giram (lubrificação hidrodinâmica) e retirar calor.',
      'Duas engrenagens engrenadas carregam o óleo nos vãos dos dentes da sucção para o recalque (bomba volumétrica: vazão ∝ rotação). A válvula limitadora abre quando a pressão passa do limite e devolve o excesso ao cárter. DIS: > 4,5 bar a 4000 rpm e 100 °C (INFERIDA).',
      'Pescador (sucção), filtro de óleo e galerias do bloco.',
      'Desgaste das engrenagens (pressão baixa), válvula limitadora travada.',
      'Manômetro no lugar do interruptor de pressão; luz do óleo piscando em lenta a quente.',
      'Trocar óleo e filtro a cada 20 mil km ou 18 meses (MAN).'),
    symptoms: ['Luz do óleo acesa', 'Ruído de tuchos', 'Batida no motor'],
    causes: ['Óleo velho ou contaminado', 'Pescador entupido'],
    care: ['Óleo e filtro no prazo', 'Usar a especificação do MAN'],
    specs: ['lub.sistema', 'lub.pressao', 'lub.oleo'],
    refs: [M('240 (F-10)'), DIS('125')],
    tags: ['bomba de óleo', 'bomba de engrenagens', 'válvula limitadora', 'lubrificação'],
    removable: true,
  }),
  pi({
    id: 'motor.pescador', name: 'Pescador (tubo de sucção de óleo)', popular: 'pescador',
    technical: 'Tubo de sucção com tela filtrante mergulhado no fundo do cárter',
    system: 'lubrificacao', path: P('Lubrificação', 'Pescador'),
    location: 'Dentro do cárter, do fundo até a entrada da bomba de óleo.',
    geometry: 'APROXIMADA',
    geometryNote: 'Traçado e tela ADOTADOS.',
    motion: 'Fixo.',
    receives: 'Óleo do fundo do cárter.',
    transmits: 'Óleo à bomba.',
    levels: lv(
      'É o tubo com uma peneira que suga o óleo do fundo do cárter.',
      'Garantir que a bomba aspire óleo e não ar, mesmo em curvas e frenagens.',
      'A boca fica perto do ponto mais baixo do cárter; a tela retém partículas grandes. Se o nível baixa ou a tela entope, entra ar e a pressão cai.',
      'Bomba de óleo e cárter.',
      'Tela entupida por borra, junta da flange vazando.',
      'Pressão baixa que melhora com óleo novo; inspeção ao remover o cárter.',
      'Limpar ao remover o cárter; trocar o óleo no prazo para não formar borra.'),
    symptoms: ['Luz do óleo piscando em curvas', 'Pressão baixa'],
    causes: ['Borra por óleo vencido'],
    care: ['Manter o nível entre as marcas da vareta'],
    specs: ['lub.sistema', 'lub.oleo'],
    refs: [M('240 (F-10)')],
    tags: ['pescador', 'tubo de sucção', 'tela do óleo'],
    removable: true,
  }),
  pi({
    id: 'motor.filtro_oleo', name: 'Filtro de óleo', popular: 'filtro de óleo',
    technical: 'Filtro de cartucho blindado rosqueado no bloco (MAN: filtro de cartucho)',
    system: 'lubrificacao', path: P('Lubrificação', 'Filtro de óleo'),
    location: 'Frente do bloco, lado da admissão (posição ADOTADA).',
    geometry: 'APROXIMADA',
    geometryNote: 'Tipo cartucho CONFIRMADO (MAN); dimensões e posição ADOTADAS.',
    motion: 'Fixo.',
    receives: 'Óleo pressurizado da bomba.',
    transmits: 'Óleo filtrado à galeria principal.',
    levels: lv(
      'É a lata com papel filtrante por onde passa todo o óleo antes de ir aos mancais.',
      'Reter partículas de desgaste, fuligem e poeira que riscariam bronzinas e cilindros.',
      'O óleo entra pela periferia, atravessa o papel plissado de fora para dentro e sai pelo centro. Uma válvula de alívio deixa o óleo passar sem filtrar se o elemento entupir (melhor óleo sujo que nenhum).',
      'Bloco (rosca e junta), bomba de óleo e galeria principal.',
      'Elemento saturado, junta vazando, filtro amassado.',
      'Vazamento na junta; pressão baixa após troca com filtro errado.',
      'Trocar junto com o óleo a cada 20 mil km ou 18 meses (MAN); 3,5 L com filtro.'),
    symptoms: ['Vazamento de óleo', 'Luz do óleo'],
    causes: ['Aperto excessivo ou insuficiente', 'Filtro de aplicação errada'],
    care: ['Untar a junta com óleo e apertar à mão'],
    specs: ['lub.sistema', 'lub.oleo', 'man.oleo'],
    refs: [M('240 (F-10)'), M('195–197'), M('253 (F-23)')],
    tags: ['filtro de óleo', 'filtro de cartucho', 'elemento filtrante'],
    removable: true,
  }),
  pi({
    id: 'motor.coxins', name: 'Coxins do motor', popular: 'coxins',
    technical: 'Suportes elásticos de borracha e aço que prendem o conjunto motor-câmbio à carroceria',
    system: 'motor', path: P('Fixação', 'Coxins'),
    location: 'Um no lado direito (distribuição), um no lado do câmbio e um tirante inferior (quantidade e posição ADOTADAS).',
    geometry: 'APROXIMADA',
    geometryNote: 'Número, posição e forma ADOTADOS; o coxim do lado do câmbio é desenhado aqui por simplicidade.',
    motion: 'Fixos; a borracha deforma com as reações de torque.',
    receives: 'Peso e reação de torque do conjunto motor-câmbio.',
    transmits: 'Esforços amortecidos à estrutura (longarinas).',
    levels: lv(
      'São os “calços” de borracha que seguram o motor no carro.',
      'Sustentar o conjunto e isolar a carroceria das vibrações do motor.',
      'A borracha funciona como mola com amortecimento: filtra as vibrações de alta frequência (2ª ordem do motor de 4 cilindros) e limita o balanço causado pela reação ao torque (ação e reação).',
      'Bloco e caixa de mudanças de um lado; longarinas e travessa da carroceria do outro.',
      'Borracha rasgada ou descolada, óleo amolecendo a borracha.',
      'Tranco ao engatar ou soltar a embreagem; motor balançando muito ao acelerar em ponto morto.',
      'Inspeção visual; trocar em conjunto quando houver trincas.'),
    symptoms: ['Tranco nas trocas de marcha', 'Vibração na cabine'],
    causes: ['Envelhecimento da borracha', 'Vazamento de óleo sobre o coxim'],
    care: ['Corrigir vazamentos de óleo'],
    specs: ['motor.montagem'],
    refs: [M('242 (F-12)'), ENGR],
    tags: ['coxim', 'coxins', 'suporte do motor', 'calço do motor'],
    removable: true,
  }),
];

const ALL_PARTS: PartInfo[] = [
  ...PARTS,
  ...PARTS_AUX,
  ...[1, 2, 3, 4].map(injectorInfo),
  ...[1, 2, 3, 4].map(plugInfo),
  coilInfo(1, 4), coilInfo(2, 3),
  ...PARTS_ADM,
];
// =====================================================================================
// Relações (forca = caminho do torque, de quem entrega para quem recebe) e dependências de montagem
// =====================================================================================
const rel = (from: string, to: string, kind: Relation['kind'], label: string, status: Status): Relation => ({ from, to, kind, label, status });
const dep = (blocker: string, blocked: string, why: string, status: Status): Dependency => ({ blocker, blocked, why, status });
const CYLS = [1, 2, 3, 4];
const coilOf = (n: number) => (n === 1 || n === 4 ? 'motor.bobina_14' : 'motor.bobina_23');

const RELATIONS: Relation[] = [
  // ---- caminho da força: gases → pistão → biela → virabrequim → volante → embreagem
  ...CYLS.flatMap(n => [
    rel(`motor.pistao_${n}`, `motor.biela_${n}`, 'forca', `Pressão dos gases do cilindro ${n} empurra a biela pelo pino`, 'CONFIRMADA'),
    rel(`motor.biela_${n}`, 'motor.virabrequim', 'forca', `Biela ${n} gira o moente ${n} (biela-manivela)`, 'CONFIRMADA'),
    rel(`motor.pistao_${n}`, 'motor.bloco', 'fisica', `Desliza no cilindro ${n}`, 'CONFIRMADA'),
  ]),
  rel('motor.virabrequim', 'motor.volante', 'forca', 'Torque de saída do motor', 'CONFIRMADA'),
  rel('motor.volante', 'emb.plato', 'forca', 'Platô aparafusado ao volante gira com ele', 'INFERIDA'),
  rel('motor.volante', 'emb.disco', 'forca', 'Face de atrito do volante arrasta o disco', 'INFERIDA'),
  rel('motor.motor_partida', 'motor.volante', 'forca', 'Pinhão engrena na cremalheira só durante a partida', 'INFERIDA'),
  // ---- distribuição
  rel('motor.virabrequim', 'motor.engrenagem_virabrequim', 'forca', 'Engrenagem chavetada na ponta do virabrequim', 'CORROBORADA'),
  rel('motor.engrenagem_virabrequim', 'motor.correia_dentada', 'forca', 'Dentes puxam a correia', 'CORROBORADA'),
  rel('motor.correia_dentada', 'motor.engrenagem_comando', 'forca', 'Correia gira a engrenagem do comando (relação 2:1)', 'CORROBORADA'),
  rel('motor.engrenagem_comando', 'motor.comando', 'forca', 'Engrenagem fixa no comando', 'CORROBORADA'),
  rel('motor.comando', 'motor.tuchos', 'forca', 'Cames empurram os tuchos', 'INFERIDA'),
  rel('motor.tuchos', 'motor.valvulas_admissao', 'forca', 'Tuchos abrem as válvulas de admissão', 'INFERIDA'),
  rel('motor.tuchos', 'motor.valvulas_escape', 'forca', 'Tuchos abrem as válvulas de escape', 'INFERIDA'),
  rel('motor.molas_valvulas', 'motor.valvulas_admissao', 'forca', 'Molas fecham as válvulas de admissão', 'INFERIDA'),
  rel('motor.molas_valvulas', 'motor.valvulas_escape', 'forca', 'Molas fecham as válvulas de escape', 'INFERIDA'),
  rel('motor.correia_dentada', 'motor.bomba_agua', 'forca', 'Correia dentada aciona a bomba d’água (desenho)', 'DESCONHECIDA'),
  rel('motor.tensor', 'motor.correia_dentada', 'fisica', 'Mantém a tensão da correia', 'INFERIDA'),
  rel('motor.tampa_correia', 'motor.correia_dentada', 'fisica', 'Protege a correia de sujeira e óleo', 'INFERIDA'),
  rel('motor.cabecote', 'motor.comando', 'fisica', 'Mancais do comando no cabeçote', 'CORROBORADA'),
  rel('motor.cabecote', 'motor.valvulas_admissao', 'fisica', 'Sedes e guias', 'CONFIRMADA'),
  rel('motor.cabecote', 'motor.valvulas_escape', 'fisica', 'Sedes e guias', 'CONFIRMADA'),
  rel('motor.cabecote', 'motor.tuchos', 'fisica', 'Alojamentos dos tuchos', 'INFERIDA'),
  // ---- correia auxiliar e lubrificação acionada pelo virabrequim
  rel('motor.virabrequim', 'motor.polia_virabrequim', 'forca', 'Polia fixa na ponta do virabrequim', 'INFERIDA'),
  rel('motor.polia_virabrequim', 'motor.correia_alternador', 'forca', 'Polia de 4 canais traciona a correia auxiliar', 'CONFIRMADA'),
  rel('motor.correia_alternador', 'motor.alternador', 'forca', 'Correia gira o alternador', 'CONFIRMADA'),
  rel('motor.virabrequim', 'motor.bomba_oleo', 'forca', 'Engrenagem motora da bomba no virabrequim (desenho)', 'INFERIDA'),
  rel('motor.virabrequim', 'motor.roda_fonica', 'fisica', 'Roda fônica gira com o volante', 'CORROBORADA'),
  rel('motor.volante', 'motor.roda_fonica', 'fisica', 'Roda fônica fixa no volante', 'CORROBORADA'),
  // ---- estrutura
  rel('motor.bloco', 'motor.junta_cabecote', 'fisica', 'Junta apoiada na face do bloco', 'CONFIRMADA'),
  rel('motor.junta_cabecote', 'motor.cabecote', 'fisica', 'Veda câmaras, água e óleo entre bloco e cabeçote', 'CONFIRMADA'),
  rel('motor.cabecote', 'motor.tampa_valvulas', 'fisica', 'Tampa aparafusada sobre o cabeçote', 'CONFIRMADA'),
  rel('motor.bloco', 'motor.carter', 'fisica', 'Cárter aparafusado sob o bloco', 'CONFIRMADA'),
  rel('motor.bloco', 'motor.bronzinas', 'fisica', 'Bronzinas nos mancais do bloco', 'CONFIRMADA'),
  rel('motor.bronzinas', 'motor.virabrequim', 'fisica', 'Película de óleo sustenta os munhões', 'CONFIRMADA'),
  rel('motor.coxins', 'motor.bloco', 'fisica', 'Sustentam o conjunto motor-câmbio', 'INFERIDA'),
  rel('motor.coxins', 'est.longarinas', 'fisica', 'Fixados às longarinas da carroceria', 'INFERIDA'),
  rel('motor.coxins', 'cam.carcaca', 'fisica', 'Coxim do lado do câmbio', 'INFERIDA'),
  rel('motor.alternador', 'motor.bloco', 'fisica', 'Suportes no bloco', 'INFERIDA'),
  rel('motor.bomba_agua', 'motor.bloco', 'fisica', 'Carcaça na frente do bloco', 'INFERIDA'),
  rel('motor.motor_partida', 'cam.carcaca', 'fisica', 'Fixado à carcaça da embreagem', 'INFERIDA'),
  rel('motor.filtro_oleo', 'motor.bloco', 'fisica', 'Rosqueado no bloco', 'INFERIDA'),
  rel('motor.sensor_detonacao', 'motor.bloco', 'fisica', 'Parafusado no bloco', 'CORROBORADA'),
  rel('motor.sensor_temperatura', 'motor.cabecote', 'fisica', 'Rosqueado na saída de água', 'INFERIDA'),
  rel('motor.coletor_admissao', 'motor.cabecote', 'fisica', 'Flange nos dutos de admissão', 'CONFIRMADA'),
  rel('motor.coletor_escape', 'motor.cabecote', 'fisica', 'Flange nos dutos de escape', 'CONFIRMADA'),
  rel('motor.corpo_borboleta', 'motor.coletor_admissao', 'fisica', 'Na entrada do plenum', 'CORROBORADA'),
  rel('motor.tps', 'motor.corpo_borboleta', 'fisica', 'No eixo da borboleta', 'CONFIRMADA'),
  rel('motor.iac', 'motor.corpo_borboleta', 'fisica', 'No corpo de borboleta', 'CONFIRMADA'),
  rel('motor.pedal_acelerador', 'motor.corpo_borboleta', 'funcional', 'Cabo do acelerador gira a borboleta', 'INFERIDA'),
  rel('motor.pedal_acelerador', 'est.corta_fogo', 'fisica', 'Suporte do pedal e passagem do cabo', 'INFERIDA'),
  // ---- fluxos de ar, gases, combustível, óleo e água
  rel('motor.filtro_ar', 'motor.duto_ar', 'fluido', 'Ar filtrado', 'CONFIRMADA'),
  rel('motor.duto_ar', 'motor.corpo_borboleta', 'fluido', 'Ar ao corpo de borboleta', 'CONFIRMADA'),
  rel('motor.corpo_borboleta', 'motor.coletor_admissao', 'fluido', 'Ar dosado ao plenum', 'CONFIRMADA'),
  rel('motor.iac', 'motor.coletor_admissao', 'fluido', 'Ar de desvio da marcha lenta', 'CONFIRMADA'),
  rel('motor.coletor_admissao', 'motor.map', 'fluido', 'Pressão do coletor pela mangueira', 'CONFIRMADA'),
  rel('motor.coletor_admissao', 'motor.cabecote', 'fluido', 'Ar (e gasolina) aos dutos de admissão', 'CONFIRMADA'),
  rel('motor.coletor_admissao', 'frei.servo', 'fluido', 'Vácuo para o servo-freio', 'INFERIDA'),
  rel('motor.cabecote', 'motor.coletor_escape', 'fluido', 'Gases queimados', 'CONFIRMADA'),
  rel('motor.coletor_escape', 'esc.tubo_dianteiro', 'fluido', 'Gases ao tubo dianteiro (sonda e catalisador)', 'CONFIRMADA'),
  rel('comb.linhas', 'motor.flauta', 'fluido', 'Gasolina a 3 bar', 'CONFIRMADA'),
  rel('motor.flauta', 'motor.regulador_pressao', 'fluido', 'Pressão controlada na ponta da flauta', 'CORROBORADA'),
  rel('motor.regulador_pressao', 'comb.linhas', 'fluido', 'Retorno do excesso ao tanque', 'CORROBORADA'),
  ...CYLS.flatMap(n => [
    rel('motor.flauta', `motor.injetor_${n}`, 'fluido', 'Gasolina pressurizada', 'CORROBORADA'),
    rel(`motor.injetor_${n}`, 'motor.coletor_admissao', 'fluido', `Jato de gasolina no duto do cilindro ${n}`, 'CORROBORADA'),
    rel('ele.ecu', `motor.injetor_${n}`, 'eletrica', n === 1 || n === 4 ? 'Pino 18 (banco 1-4)' : 'Pino 25 (banco 2-3)', 'CONFIRMADA'),
    rel('motor.cabos_velas', `motor.vela_${n}`, 'eletrica', `Alta tensão à vela ${n}`, 'CONFIRMADA'),
    rel(coilOf(n), `motor.vela_${n}`, 'eletrica', `Faísca ${n === 1 || n === 4 ? 'do par 1-4' : 'do par 2-3'} (centelha perdida)`, 'INFERIDA'),
    rel(`motor.vela_${n}`, 'motor.cabecote', 'fisica', `Rosqueada na câmara do cilindro ${n}`, 'CONFIRMADA'),
  ]),
  rel('motor.carter', 'motor.pescador', 'fluido', 'Óleo do fundo do cárter', 'CONFIRMADA'),
  rel('motor.pescador', 'motor.bomba_oleo', 'fluido', 'Sucção da bomba', 'CONFIRMADA'),
  rel('motor.bomba_oleo', 'motor.filtro_oleo', 'fluido', 'Óleo sob pressão', 'CONFIRMADA'),
  rel('motor.filtro_oleo', 'lub.galerias', 'fluido', 'Óleo filtrado à galeria principal', 'CONFIRMADA'),
  rel('lub.galerias', 'motor.bronzinas', 'fluido', 'Lubrificação dos mancais', 'CONFIRMADA'),
  rel('arr.mangueira_inferior', 'motor.bomba_agua', 'fluido', 'Líquido frio do radiador', 'CONFIRMADA'),
  rel('motor.bomba_agua', 'arr.passagens', 'fluido', 'Líquido às galerias do bloco e cabeçote', 'CONFIRMADA'),
  rel('arr.passagens', 'motor.sensor_temperatura', 'fluido', 'Temperatura do líquido na saída do cabeçote', 'CORROBORADA'),
  // ---- elétrica e controle
  rel('ele.ecu', 'motor.bobina_14', 'eletrica', 'Primário pelo pino 1 ou 19', 'CORROBORADA'),
  rel('ele.ecu', 'motor.bobina_23', 'eletrica', 'Primário pelo pino 1 ou 19', 'CORROBORADA'),
  rel('motor.bobina_14', 'motor.cabos_velas', 'eletrica', 'Alta tensão às velas 1 e 4', 'INFERIDA'),
  rel('motor.bobina_23', 'motor.cabos_velas', 'eletrica', 'Alta tensão às velas 2 e 3', 'INFERIDA'),
  rel('motor.roda_fonica', 'motor.sensor_rotacao', 'funcional', 'Dentes passam pelo sensor indutivo', 'CONFIRMADA'),
  rel('motor.sensor_rotacao', 'ele.ecu', 'eletrica', 'Rotação e referência de PMS (pinos 11-28)', 'CONFIRMADA'),
  rel('motor.tps', 'ele.ecu', 'eletrica', 'Posição da borboleta (pino 30)', 'CONFIRMADA'),
  rel('motor.map', 'ele.ecu', 'eletrica', 'Pressão do coletor (pino 32)', 'CONFIRMADA'),
  rel('motor.sensor_temperatura', 'ele.ecu', 'eletrica', 'Temperatura da água (pino 13)', 'CONFIRMADA'),
  rel('motor.sensor_detonacao', 'ele.ecu', 'eletrica', 'Sinal de detonação', 'CORROBORADA'),
  rel('ele.ecu', 'motor.iac', 'eletrica', 'Pulsos do motor de passo (pinos 2, 3, 20, 21)', 'CONFIRMADA'),
  rel('motor.alternador', 'ele.bateria', 'eletrica', 'Recarga (65 A)', 'CONFIRMADA'),
  rel('ele.bateria', 'motor.motor_partida', 'eletrica', 'Corrente de partida', 'CONFIRMADA'),
];

const DEPS: Dependency[] = [
  dep('carr.capo', 'motor.tampa_valvulas', 'Acesso por cima do cofre', 'INFERIDA'),
  dep('carr.capo', 'motor.filtro_ar', 'Acesso por cima do cofre', 'INFERIDA'),
  dep('motor.cabos_velas', 'motor.tampa_valvulas', 'Cabos passam sobre a tampa', 'APROXIMADA'),
  dep('motor.tampa_valvulas', 'motor.comando', 'O comando fica sob a tampa de válvulas', 'CONFIRMADA'),
  dep('motor.correia_dentada', 'motor.comando', 'Sem a correia o comando pode ser solto (marcar o sincronismo antes)', 'CONFIRMADA'),
  dep('motor.engrenagem_comando', 'motor.comando', 'Engrenagem sai antes de extrair o comando', 'INFERIDA'),
  dep('motor.comando', 'motor.tuchos', 'Os tuchos ficam sob os cames', 'INFERIDA'),
  dep('motor.tuchos', 'motor.molas_valvulas', 'Molas ficam dentro dos tuchos', 'INFERIDA'),
  dep('motor.molas_valvulas', 'motor.valvulas_admissao', 'Comprimir a mola e soltar as travas', 'CONFIRMADA'),
  dep('motor.molas_valvulas', 'motor.valvulas_escape', 'Comprimir a mola e soltar as travas', 'CONFIRMADA'),
  dep('motor.correia_alternador', 'motor.polia_virabrequim', 'Correia auxiliar sai antes da polia', 'CONFIRMADA'),
  dep('motor.correia_alternador', 'motor.alternador', 'Soltar a correia para remover o alternador', 'CONFIRMADA'),
  dep('motor.polia_virabrequim', 'motor.tampa_correia', 'A polia fica sobre a tampa da correia', 'INFERIDA'),
  dep('motor.tampa_correia', 'motor.correia_dentada', 'Tampa protege a correia', 'CONFIRMADA'),
  dep('motor.correia_dentada', 'motor.tensor', 'Aliviar e retirar a correia antes do tensor', 'INFERIDA'),
  dep('motor.correia_dentada', 'motor.engrenagem_virabrequim', 'A correia envolve a engrenagem', 'CONFIRMADA'),
  dep('motor.correia_dentada', 'motor.engrenagem_comando', 'A correia envolve a engrenagem', 'CONFIRMADA'),
  dep('motor.correia_dentada', 'motor.bomba_agua', 'Bomba no traçado da correia (desenho)', 'DESCONHECIDA'),
  dep('motor.correia_dentada', 'motor.cabecote', 'Desacoplar a distribuição antes de soltar o cabeçote', 'CONFIRMADA'),
  dep('motor.tampa_valvulas', 'motor.cabecote', 'Acesso aos parafusos do cabeçote', 'CONFIRMADA'),
  dep('motor.coletor_escape', 'motor.cabecote', 'Soltar o coletor (ou retirar junto) antes do cabeçote', 'INFERIDA'),
  dep('motor.cabecote', 'motor.junta_cabecote', 'A junta fica entre cabeçote e bloco', 'CONFIRMADA'),
  ...CYLS.flatMap(n => [
    dep('motor.cabecote', `motor.pistao_${n}`, 'O pistão sai por cima do cilindro', 'CONFIRMADA'),
    dep('motor.carter', `motor.biela_${n}`, 'Acesso à capa da biela por baixo', 'CONFIRMADA'),
    dep(`motor.biela_${n}`, 'motor.virabrequim', 'Soltar as capas das bielas', 'CONFIRMADA'),
    dep('motor.cabos_velas', `motor.vela_${n}`, 'Retirar o cachimbo antes da vela', 'CONFIRMADA'),
    dep('motor.flauta', `motor.injetor_${n}`, 'Injetores presos entre flauta e coletor', 'CORROBORADA'),
  ]),
  dep('motor.carter', 'motor.virabrequim', 'Acesso às capas dos mancais', 'CONFIRMADA'),
  dep('motor.carter', 'motor.pescador', 'Pescador fica dentro do cárter', 'CONFIRMADA'),
  dep('motor.pescador', 'motor.bomba_oleo', 'Soltar o tubo de sucção da bomba', 'INFERIDA'),
  dep('motor.volante', 'motor.virabrequim', 'Volante aparafusado na flange traseira', 'CONFIRMADA'),
  dep('motor.volante', 'motor.roda_fonica', 'Roda fônica presa ao volante', 'INFERIDA'),
  dep('emb.plato', 'motor.volante', 'Platô aparafusado sobre o volante', 'CONFIRMADA'),
  dep('emb.disco', 'motor.volante', 'Disco preso entre platô e volante', 'CONFIRMADA'),
  dep('motor.bronzinas', 'motor.virabrequim', 'Capas e bronzinas de mancal saem para liberar o virabrequim', 'CONFIRMADA'),
  dep('motor.duto_ar', 'motor.corpo_borboleta', 'Retirar o duto de ar', 'CONFIRMADA'),
  dep('motor.duto_ar', 'motor.filtro_ar', 'Soltar o duto da caixa do filtro', 'INFERIDA'),
  dep('motor.corpo_borboleta', 'motor.coletor_admissao', 'Corpo de borboleta montado no plenum', 'INFERIDA'),
  dep('motor.flauta', 'motor.coletor_admissao', 'Flauta e injetores fixos no coletor', 'INFERIDA'),
  dep('motor.map', 'motor.coletor_admissao', 'Mangueira do MAP ligada ao plenum', 'INFERIDA'),
  dep('esc.tubo_dianteiro', 'motor.coletor_escape', 'Soltar a flange do tubo dianteiro', 'CONFIRMADA'),
  dep('ele.cabos_bateria', 'motor.motor_partida', 'Desligar a bateria antes de mexer no circuito de partida', 'CONFIRMADA'),
  dep('ele.cabos_bateria', 'motor.alternador', 'Desligar a bateria antes de soltar o borne B+', 'CONFIRMADA'),
  dep('arr.mangueira_inferior', 'motor.bomba_agua', 'Drenar e soltar a mangueira da bomba', 'INFERIDA'),
];

// =====================================================================================
// Geometria — referencial local do motor (origem no eixo do virabrequim, eixos do veículo)
// =====================================================================================
const D2R = Math.PI / 180;
const BR = GEO.bore / 2;                  // raio do cilindro 0,038 (CONFIRMADO)
const CRK = GEO.stroke / 2;               // raio de manivela 0,0274 (CONFIRMADO)
const ROD = GEO.rod;                      // 0,110 entre centros (ADOTADO)
const PITCH = GEO.pitch;                  // 0,084 (ADOTADO)
const CZ = L.cylZ;                        // cil. 1..4 (1 no lado da distribuição, +Z)
const DECK = L.deckY - L.crank.y;         // face do bloco 0,172
const CAMY = L.camY - L.crank.y;          // eixo do comando 0,247
const HTOP = L.headTopY - L.crank.y;      // topo do cabeçote 0,277
const IN = L.intakeSide;                  // +1: admissão para a frente (INFERIDA)
const ZMAX = Math.max(...CZ), ZMIN = Math.min(...CZ), ZMID = (ZMAX + ZMIN) / 2;
const BZ1 = ZMAX + PITCH / 2 + 0.017;     // face do bloco no lado da distribuição
const BZ0 = ZMIN - PITCH / 2 - 0.006;     // face do bloco no lado do volante
const BEAR_Z = [ZMAX + PITCH / 2, ...CZ.slice(0, -1).map((z, i) => (z + CZ[i + 1]) / 2), ZMIN - PITCH / 2];
const ZT = BZ1 + 0.025;                   // plano da correia dentada
const ZA = ZT + 0.036;                    // plano da correia auxiliar
const COMP_H = DECK - (CRK + ROD) - 0.0006; // pino → coroa do pistão (folga de 0,6 mm no PMS)
const VFACE = DECK + 0.007;               // face da válvula fechada
const VLEN = 0.0525;                      // comprimento da válvula (ADOTADO)
const TAP_TOP = VFACE + VLEN + 0.002;     // topo do copo do tucho
const SHIM = 0.0025;
const CAM_RB = CAMY - (TAP_TOP + SHIM) - 0.0003; // raio de base do came (folga ≈ 0,3 mm)
const LIFT = ENGINE.timing.liftI;         // 8 mm (ADOTADO)
const VALVE_Z = (n: number, k: 'I' | 'E') => CZ[n - 1] + (k === 'I' ? -0.0165 : 0.0165);
const PLUG_TILT = 13 * D2R;
const PLUG_P0 = { x: -IN * 0.025, y: DECK + 0.006 };
// distribuição: passo 9,525 mm (ADOTADO) → módulo equivalente p/π
const TM = 0.009525 / Math.PI;
const T_CRANK = 21, T_CAM = 42, T_PUMP = 20;
const rpOf = (t: number) => (t * TM) / 2;
const PUMP_C = { x: IN * 0.1, y: 0.09 };
const TENS_C = { x: -IN * 0.05, y: 0.125 }, TENS_R = 0.022;
const ALT_C = { x: IN * 0.175, y: -0.02 }, ALT_R = 0.029, CPUL_R = 0.055;
const RING_T = 104, RING_M = 0.00235, PIN_T = 9;
const RING_RP = (RING_T * RING_M) / 2, PIN_RP = (PIN_T * RING_M) / 2;
const STARTER_DIR = new THREE.Vector2(0.995, -0.1).normalize();
const STARTER_D = RING_RP + PIN_RP + 0.0008;
const STARTER_C = { x: IN * STARTER_DIR.x * STARTER_D, y: STARTER_DIR.y * STARTER_D };
const THROTTLE_C = new THREE.Vector3(IN * 0.205, 0.245, 0.295);
const PLENUM = { x: IN * 0.205, y: 0.245, z0: ZMIN - 0.035, z1: ZMAX + 0.025, r: 0.036 };
const RAIL = { x: IN * 0.125, y: 0.268 };

type Ctx = BuildCtx;
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Referências guardadas no build e usadas pelo update (só poses e efeitos). */
const S = {
  crankRot: [] as THREE.Object3D[],
  camRot: [] as THREE.Object3D[],
  pistons: [] as THREE.Object3D[],
  rods: [] as THREE.Object3D[],
  valves: [] as { g: THREE.Object3D; n: number; k: 'I' | 'E'; y0: number }[],
  tappets: [] as { g: THREE.Object3D; n: number; k: 'I' | 'E'; y0: number }[],
  springs: [] as { g: THREE.Object3D; n: number; k: 'I' | 'E'; len: number }[],
  retainers: [] as { g: THREE.Object3D; n: number; k: 'I' | 'E'; y0: number }[],
  pump: null as THREE.Object3D | null,
  tensor: null as THREE.Object3D | null,
  alt: null as THREE.Object3D | null,
  oilGear: null as THREE.Object3D | null,
  belts: [] as { tex: THREE.Texture; rep: number; r: number }[],
  ang: { pump: 0, tensor: 0, alt: 0, pinion: 0 },
  sparkHold: [0, 0, 0, 0],
  spark: [] as THREE.Mesh[],
  burn: [] as THREE.Mesh[],
  spray: [] as THREE.Mesh[],
  cableFx: [] as THREE.Mesh[],
  coilFx: [] as THREE.Mesh[],
  pinion: null as THREE.Object3D | null,
  pinionZ: [0, 0] as [number, number],
  throttle: null as THREE.Object3D | null,
  pedal: null as THREE.Object3D | null,
  prevCrank: 0,
  totalCrank: 0,
  starter: 0,
  throttleAng: 0,
};

// ---------- helpers locais ----------
const rectXZ = (x0: number, x1: number, z0: number, z1: number): [number, number][] => [[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]];
function pathOf(pts: [number, number][]) { return new THREE.Path(pts.map(([a, b]) => new THREE.Vector2(a, b))); }
function circlePath(x: number, y: number, r: number) { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; }
/** Extrusão de um contorno XY ao longo de Z (de z0 a z1). */
function extZ(shape: THREE.Shape, z0: number, z1: number, bevel = 0, curveSegments = 12) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments });
  g.translate(0, 0, z0);
  return g;
}
/** Extrusão vertical de um contorno de planta (coordenadas do contorno: x, −z). */
function extY(shape: THREE.Shape, y0: number, y1: number, curveSegments = 12) {
  const g = extZ(shape, 0, y1 - y0, 0, curveSegments);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}
const ringY = (r0: number, r1: number, y0: number, y1: number, seg = 40) => lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]], seg);
const ringZ = (r0: number, r1: number, z0: number, z1: number, seg = 40) => latheZ([[r0, z0], [r1, z0], [r1, z1], [r0, z1], [r0, z0]], seg);
/** Casca de espessura t a partir de uma polilinha aberta (t > 0 desloca para a esquerda do percurso). */
function shellShape(pts: [number, number][], t: number) {
  const n = pts.length;
  const inner: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(n - 1, i + 1)];
    let d1x = b[0] - a[0], d1y = b[1] - a[1], d2x = c[0] - b[0], d2y = c[1] - b[1];
    if (i === 0) { d1x = d2x; d1y = d2y; }
    if (i === n - 1) { d2x = d1x; d2y = d1y; }
    const l1 = Math.hypot(d1x, d1y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
    let nx = -(d1y / l1 + d2y / l2), ny = d1x / l1 + d2x / l2;
    const ln = Math.hypot(nx, ny) || 1; nx /= ln; ny /= ln;
    const cos = nx * (-d1y / l1) + ny * (d1x / l1);
    const k = t / Math.max(0.35, cos);
    inner.push([b[0] + nx * k, b[1] + ny * k]);
  }
  return polyShape([...pts, ...inner.reverse()]);
}
/** Tubo reto entre dois pontos com raio r (eixo qualquer). */
const bar = (a: V3, b: V3, r: number, seg = 16) => rod(a, b, r, seg);
/** Malha de efeito visual (faísca, combustão, jato): fora da seleção e do destaque. */
function fxMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, opacity = 0.9) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  (m.material as THREE.Material).clippingPlanes = clipPlanes;
  m.userData.partId = 'fx:engine';
  m.userData.pickable = false;
  m.visible = false;
  m.renderOrder = 6;
  parent.add(m);
  return m;
}
/** Correia por beltAround com UV ao longo do comprimento (para a textura listrada animada). */
function beltGeo(pulleys: { x: number; y: number; r: number }[], width: number, thick: number, rep: number) {
  const { geo, length } = beltAround(pulleys, width, thick, 240);
  const path = beltPath(pulleys, 240);
  const cum: number[] = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const sOf = (x: number, y: number) => {
    let best = 0, bd = Infinity;
    for (let i = 0; i < path.length; i++) {
      const d = (path[i].x - x) ** 2 + (path[i].y - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return cum[best];
  };
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = sOf(pos.getX(i), pos.getY(i)) / rep; uv[i * 2 + 1] = (pos.getZ(i) + width / 2) / width; }
  // triângulos que cruzam a emenda (s = 0 / s = L): desdobra o u
  const span = length / rep;
  const tri = geo.index ? null : pos.count / 3;
  if (tri) for (let t = 0; t < tri; t++) {
    const us = [uv[t * 6], uv[t * 6 + 2], uv[t * 6 + 4]];
    if (Math.max(...us) - Math.min(...us) > span / 2) for (let k = 0; k < 3; k++) if (us[k] < span / 2) uv[t * 6 + k * 2] += span;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
function beltMesh(c: Ctx, parent: THREE.Object3D, geo: THREE.BufferGeometry, rep: number, c1: string, c2: string, r: number) {
  const m = c.mesh(parent, geo, 'belt');
  const tex = stripeTexture(c1, c2, 8);
  const mm = m.material as THREE.MeshPhysicalMaterial;
  mm.map = tex;
  mm.color.setHex(0xffffff);   // a cor vem da textura listrada
  mm.needsUpdate = true;
  S.belts.push({ tex, rep, r });
  return m;
}

// ---------- bloco, cabeçote, junta, tampa de válvulas, cárter ----------
function buildBlock(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.bloco', E, [0, -0.06, 0], 'motor');
  const XW = 0.064, TW = 0.006, YJ = 0.052;
  const geos: THREE.BufferGeometry[] = [];
  // camisas (cilindros siameses) — visíveis no corte
  for (const z of CZ) geos.push(place(ringY(BR, BR + 0.0065, YJ, DECK - 0.002, 40), 0, 0, z));
  // parede externa da camisa d'água
  const jacket = polyShape(rectXZ(-XW, XW, BZ0, BZ1));
  jacket.holes.push(pathOf(rectXZ(-XW + TW, XW - TW, BZ0 + TW, BZ1 - TW)));
  geos.push(extY(jacket, YJ, DECK - 0.008));
  // face superior (deck) com cilindros e furos de água
  const deck = polyShape(rectXZ(-XW, XW, BZ0, BZ1));
  for (const z of CZ) {
    deck.holes.push(circlePath(0, -z, BR + 0.0005));
    deck.holes.push(circlePath(0.052, -z, 0.004), circlePath(-0.052, -z, 0.004));
  }
  geos.push(extY(deck, DECK - 0.008, DECK, 24));
  // fundo da camisa d'água
  const floor = polyShape(rectXZ(-XW, XW, BZ0, BZ1));
  for (const z of CZ) floor.holes.push(circlePath(0, -z, BR + 0.003));
  geos.push(extY(floor, YJ, YJ + 0.006, 24));
  // paredes do cárter superior (saias)
  geos.push(extZ(polyShape([[XW - TW, YJ + 0.004], [XW, YJ + 0.004], [0.092, -0.012], [0.085, -0.012]]), BZ0, BZ1));
  geos.push(extZ(polyShape([[-XW, YJ + 0.004], [-XW + TW, YJ + 0.004], [-0.085, -0.012], [-0.092, -0.012]]), BZ0, BZ1));
  // paredes das extremidades e paredes dos mancais (com berço do virabrequim)
  const endShape = (top: number, xb: number) => {
    const s = new THREE.Shape();
    s.moveTo(-xb, -0.012); s.lineTo(-0.032, -0.012); s.lineTo(-0.032, 0);
    s.absarc(0, 0, 0.032, Math.PI, 0, true);
    s.lineTo(0.032, -0.012); s.lineTo(xb, -0.012); s.lineTo(XW, YJ); s.lineTo(XW, top); s.lineTo(-XW, top); s.lineTo(-XW, YJ);
    s.closePath();
    return s;
  };
  geos.push(extZ(endShape(DECK, 0.092), BZ1 - 0.008, BZ1, 0, 16), extZ(endShape(DECK, 0.092), BZ0, BZ0 + 0.008, 0, 16));
  for (const z of BEAR_Z) {
    geos.push(extZ(endShape(YJ, 0.085), z - 0.008, z + 0.008, 0, 16));
    // meia-luz superior do mancal (assento da bronzina)
    const up = new THREE.Shape();
    up.moveTo(0.033, 0); up.absarc(0, 0, 0.033, 0, Math.PI, false); up.lineTo(-0.0232, 0); up.absarc(0, 0, 0.0232, Math.PI, 0, true); up.closePath();
    geos.push(extZ(up, z - 0.008, z + 0.008, 0, 16));
  }
  c.mesh(g, merge(geos), 'castIron', { name: 'bloco' });
  // capas de mancal com parafusos
  const caps: THREE.BufferGeometry[] = [], bolts: THREE.BufferGeometry[] = [];
  for (const z of BEAR_Z) {
    const cap = new THREE.Shape();
    cap.moveTo(0.042, 0); cap.lineTo(0.0232, 0); cap.absarc(0, 0, 0.0232, 0, Math.PI, true); cap.lineTo(-0.042, 0); cap.lineTo(-0.038, -0.034); cap.lineTo(0.038, -0.034); cap.closePath();
    caps.push(extZ(cap, z - 0.009, z + 0.009, 0.001, 16));
    for (const sx of [-1, 1]) bolts.push(place(cyl(0.0055, 0.008, 6), sx * 0.032, -0.038, z), place(cyl(0.004, 0.04, 10), sx * 0.032, -0.02, z));
  }
  c.mesh(g, merge(caps), 'castIron', { name: 'capas de mancal' });
  c.mesh(g, merge(bolts), 'steelDark', { name: 'parafusos de mancal' });
  // ressaltos: filtro de óleo, sensor de detonação e bomba d'água
  const boss = merge([
    place(cylX(0.03, 0.014, 32), IN * 0.085, -0.004, 0.17),
    place(cylX(0.012, 0.01, 20), IN * 0.066, 0.09, (CZ[1] + CZ[2]) / 2),
    place(rbox(0.05, 0.05, 0.03, 0.006), IN * 0.083, 0.09, BZ1 - 0.018),
  ]);
  c.mesh(g, boss, 'castIron', { name: 'ressaltos' });
}

function buildHead(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.cabecote', E, [0, 0.22, 0], 'motor');
  const XW = 0.064, Y0 = DECK + 0.0012, YF = DECK + 0.011;
  const geos: THREE.BufferGeometry[] = [];
  // face de fogo com câmaras
  const fire = polyShape(rectXZ(-XW, XW, BZ0, BZ1));
  for (const z of CZ) fire.holes.push(circlePath(0, -z, 0.034));
  geos.push(extY(fire, Y0, YF, 24));
  for (const z of CZ) geos.push(place(lathe([[0.034, Y0], [0.031, DECK + 0.006], [0.02, DECK + 0.0095], [0.0, DECK + 0.0105]], 40), 0, 0, z));
  // paredes laterais e extremidades
  geos.push(extZ(polyShape([[XW - 0.006, YF], [XW, YF], [XW - 0.004, HTOP], [XW - 0.01, HTOP]]), BZ0, BZ1));
  geos.push(extZ(polyShape([[-XW, YF], [-XW + 0.006, YF], [-XW + 0.01, HTOP], [-XW + 0.004, HTOP]]), BZ0, BZ1));
  const endW = (hole: boolean) => {
    const s = polyShape([[-XW, YF], [XW, YF], [XW - 0.004, HTOP], [-XW + 0.004, HTOP]]);
    if (hole) s.holes.push(circlePath(0, CAMY, 0.0145));
    return s;
  };
  geos.push(extZ(endW(true), BZ1 - 0.008, BZ1, 0, 20), extZ(endW(false), BZ0, BZ0 + 0.008, 0, 20));
  // piso dos tuchos (assento das molas) e topo com abertura do comando e poços das velas
  const floor = polyShape(rectXZ(-0.03, 0.03, BZ0 + 0.008, BZ1 - 0.008));
  for (let n = 1; n <= 4; n++) for (const k of ['I', 'E'] as const) floor.holes.push(circlePath(0, -VALVE_Z(n, k), 0.0068));
  geos.push(extY(floor, VFACE + 0.022, VFACE + 0.028, 16));
  const top = polyShape(rectXZ(-XW + 0.004, XW - 0.004, BZ0, BZ1));
  top.holes.push(pathOf(rectXZ(-0.03, 0.03, BZ0 + 0.008, BZ1 - 0.008)));
  const plugTopX = PLUG_P0.x - Math.tan(PLUG_TILT) * IN * (HTOP - PLUG_P0.y);
  for (const z of CZ) top.holes.push(circlePath(plugTopX, -z, 0.0115));
  geos.push(extY(top, HTOP - 0.006, HTOP, 16));
  // guias de válvula e alojamentos dos tuchos
  for (let n = 1; n <= 4; n++) for (const k of ['I', 'E'] as const) {
    const z = VALVE_Z(n, k);
    geos.push(place(ringY(0.0036, 0.0065, DECK + 0.02, VFACE + 0.036, 16), 0, 0, z));
    geos.push(place(ringY(0.0137, 0.0165, VFACE + 0.028, TAP_TOP - 0.002, 32), 0, 0, z));
  }
  // torres e capas dos mancais do comando
  for (const z of BEAR_Z) {
    const tw = new THREE.Shape();
    tw.moveTo(-0.03, VFACE + 0.028); tw.lineTo(0.03, VFACE + 0.028); tw.lineTo(0.03, CAMY); tw.lineTo(0.0137, CAMY);
    tw.absarc(0, CAMY, 0.0137, 0, Math.PI, true); tw.lineTo(-0.03, CAMY); tw.closePath();
    const cp = new THREE.Shape();
    cp.moveTo(0.03, CAMY); cp.lineTo(0.0137, CAMY); cp.absarc(0, CAMY, 0.0137, 0, Math.PI, false); cp.lineTo(-0.03, CAMY);
    cp.lineTo(-0.03, CAMY + 0.008); cp.lineTo(-0.018, CAMY + 0.02); cp.lineTo(0.018, CAMY + 0.02); cp.lineTo(0.03, CAMY + 0.008); cp.closePath();
    geos.push(extZ(tw, z - 0.006, z + 0.006, 0, 16), extZ(cp, z - 0.006, z + 0.006, 0.0008, 16));
  }
  // poços das velas (inclinados para o escape)
  for (const z of CZ) {
    const len = (HTOP - PLUG_P0.y) / Math.cos(PLUG_TILT);
    const w = ringY(0.0108, 0.0128, 0.012, len, 24);
    w.rotateZ(IN * PLUG_TILT);
    w.translate(PLUG_P0.x, PLUG_P0.y, z);
    geos.push(w);
  }
  // dutos de admissão (+X) e escape (−X)
  for (let n = 1; n <= 4; n++) {
    const cz = CZ[n - 1], zi = VALVE_Z(n, 'I'), ze = VALVE_Z(n, 'E');
    geos.push(tube([V(0, DECK + 0.011, zi), V(IN * 0.012, DECK + 0.023, zi), V(IN * 0.036, DECK + 0.035, zi * 0.6 + cz * 0.4), V(IN * (XW + 0.002), DECK + 0.04, cz - 0.008)], 0.0135, 24, 14));
    geos.push(tube([V(0, DECK + 0.011, ze), V(-IN * 0.012, DECK + 0.022, ze), V(-IN * 0.036, DECK + 0.03, ze + 0.004), V(-IN * (XW + 0.002), DECK + 0.035, cz + 0.024)], 0.011, 24, 14));
  }
  c.mesh(g, merge(geos), 'aluminiumCast', { name: 'cabeçote' });
  // sedes de válvula (anéis de aço) e parafusos do cabeçote
  const extra: THREE.BufferGeometry[] = [];
  for (let n = 1; n <= 4; n++) for (const k of ['I', 'E'] as const) extra.push(place(ringY(k === 'I' ? 0.0145 : 0.0122, k === 'I' ? 0.0172 : 0.0148, VFACE - 0.0006, VFACE + 0.003, 28), 0, 0, VALVE_Z(n, k)));
  for (const z of BEAR_Z) for (const sx of [-1, 1]) extra.push(place(cyl(0.0068, 0.008, 12), sx * 0.045, HTOP + 0.002, z));
  c.mesh(g, merge(extra), 'steelDark', { name: 'sedes e parafusos' });
}

function buildGasket(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.junta_cabecote', E, [0, 0.12, 0], 'motor');
  const s = polyShape(rectXZ(-0.064, 0.064, BZ0, BZ1));
  for (const z of CZ) {
    s.holes.push(circlePath(0, -z, BR + 0.001));
    s.holes.push(circlePath(0.052, -z, 0.004), circlePath(-0.052, -z, 0.004));
  }
  for (const z of BEAR_Z) for (const sx of [-1, 1]) s.holes.push(circlePath(sx * 0.045, -z, 0.0055));
  c.mesh(g, extY(s, DECK, DECK + 0.0012, 24), 'gasket', { name: 'junta' });
  c.mesh(g, merge(CZ.map(z => place(ringY(BR + 0.001, BR + 0.0045, DECK - 0.0001, DECK + 0.0014, 40), 0, 0, z))), 'steel', { name: 'anéis de fogo' });
}

function buildValveCover(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.tampa_valvulas', E, [0, 0.55, 0], 'motor');
  const H = HTOP, W = 0.036;
  const arch: [number, number][] = [[-W, H + 0.004], [-W, H + 0.026], [-W + 0.009, H + 0.04], [W - 0.009, H + 0.04], [W, H + 0.026], [W, H + 0.004]];
  const z0 = BZ0 + 0.004, z1 = BZ1 - 0.004;
  const geos: THREE.BufferGeometry[] = [extZ(shellShape(arch, -0.003), z0, z1)];
  const endS = polyShape([...arch]);
  geos.push(extZ(endS, z0 - 0.003, z0, 0, 8), extZ(endS, z1, z1 + 0.003, 0, 8));
  // flange de apoio e nervuras
  const fl = polyShape(rectXZ(-W - 0.006, W + 0.006, z0 - 0.006, z1 + 0.006));
  fl.holes.push(pathOf(rectXZ(-W + 0.002, W - 0.002, z0 + 0.002, z1 - 0.002)));
  geos.push(extY(fl, H, H + 0.005));
  for (let i = 0; i < 5; i++) geos.push(place(rbox(0.05, 0.004, 0.004, 0.0015), 0, H + 0.041, z0 + 0.03 + i * ((z1 - z0 - 0.06) / 4)));
  c.mesh(g, merge(geos), 'blackMetal', { name: 'tampa de válvulas' });
  // bocal de abastecimento de óleo e respiro
  c.mesh(g, merge([
    place(lathe([[0, 0], [0.019, 0], [0.019, 0.006], [0.017, 0.012], [0, 0.013]], 32), 0, H + 0.04, ZMID + 0.06),
    place(cylX(0.006, 0.03, 14), IN * 0.03, H + 0.03, ZMIN + 0.02),
  ]), 'blackPlastic', { name: 'tampa de óleo e respiro' });
}

function buildSump(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.carter', E, [0, -0.25, 0], 'lubrificacao');
  // perfil recuado atrás (−X) para dar folga ao semieixo direito (decisão de desenho)
  const prof: [number, number][] = [[-0.1, -0.012], [-0.092, -0.016], [-0.088, -0.056], [-0.036, -0.066], [-0.024, -0.138], [0.08, -0.142], [0.09, -0.02], [0.1, -0.012]].map(([x, y]) => [x * IN, y] as [number, number]);
  if (IN < 0) prof.reverse();
  const z0 = BZ0 + 0.001, z1 = BZ1 - 0.001;
  const end = polyShape(prof);
  c.mesh(g, merge([
    extZ(shellShape(prof, 0.0018), z0, z1),
    extZ(end, z0 - 0.0018, z0, 0, 8), extZ(end, z1, z1 + 0.0018, 0, 8),
  ]), 'steelDark', { name: 'cárter' });
  c.mesh(g, merge([place(cyl(0.009, 0.006, 6), IN * 0.03, -0.146, ZMID), place(cyl(0.006, 0.008, 16), IN * 0.03, -0.14, ZMID)]), 'zinc', { name: 'bujão' });
}

// ---------- conjunto móvel: virabrequim, bronzinas, pistões, bielas, volante, roda fônica ----------
const FLY = { hub: BZ0 - 0.0035, back: -0.0605, face: L.flywheelZ, r: 0.113 };

function buildCrank(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.virabrequim', E, [0, -0.12, 0], 'motor');
  S.crankRot.push(g);
  const pol: THREE.BufferGeometry[] = [], forged: THREE.BufferGeometry[] = [];
  for (const z of BEAR_Z) pol.push(place(cylZ(0.0215, 0.02, 32), 0, 0, z));
  for (let n = 1; n <= 4; n++) {
    const pa = ENGINE.pinAngle[n - 1] * D2R, cz = CZ[n - 1];
    pol.push(place(cylZ(0.019, 0.0222, 28), -CRK * Math.sin(pa), CRK * Math.cos(pa), cz));
    // braços com contrapesos (contorno extrudado, moente para +Y antes de girar)
    const web = new THREE.Shape();
    web.moveTo(0.024, CRK);
    web.absarc(0, CRK, 0.024, 0, Math.PI, false);
    web.lineTo(0.052 * Math.cos(-155 * D2R), 0.052 * Math.sin(-155 * D2R));
    web.absarc(0, 0, 0.052, -155 * D2R, -25 * D2R, false);
    web.closePath();
    const zHi = BEAR_Z[n - 1] - 0.01, zLo = BEAR_Z[n] + 0.01;
    for (const [a, b] of [[cz + 0.0111, zHi], [zLo, cz - 0.0111]]) {
      const w = extZ(web, a + 0.0008, b - 0.0008, 0.0008, 16);
      w.rotateZ(pa);
      forged.push(w);
    }
  }
  // ponta dianteira (engrenagem e polia) e flange traseira (volante)
  pol.push(place(cylZ(0.016, ZA + 0.012 - BEAR_Z[0], 28), 0, 0, (ZA + 0.012 + BEAR_Z[0]) / 2));
  forged.push(place(cylZ(0.02, BEAR_Z[4] - FLY.hub, 28), 0, 0, (BEAR_Z[4] + FLY.hub) / 2));
  forged.push(ringZ(0.001, 0.036, FLY.hub, BZ0 - 0.0005, 36));
  c.mesh(g, merge(pol), 'steel', { name: 'munhões e moentes' });
  c.mesh(g, merge(forged), 'steelDark', { name: 'braços e contrapesos' });
}

function buildBearings(c: Ctx, E: THREE.Object3D) {
  const g = c.part('motor.bronzinas', E, [0, -0.07, 0], 'motor');
  const geos = BEAR_Z.map(z => ringZ(0.0215, 0.0232, z - 0.0095, z + 0.0095, 36));
  const zc = BEAR_Z[2];
  geos.push(ringZ(0.024, 0.035, zc + 0.008, zc + 0.0102, 36), ringZ(0.024, 0.035, zc - 0.0102, zc - 0.008, 36));
  c.mesh(g, merge(geos), 'bronze', { name: 'bronzinas de mancal' });
}

function pistonGeo() {
  const t = COMP_H;
  const R0 = BR - 0.0004, RL = BR - 0.0003, RG = BR - 0.0035;
  return lathe([
    [0, t - 0.002], [0.03, t], [RL - 0.0008, t], [RL, t - 0.0008],
    [RL, t - 0.006], [RG, t - 0.006], [RG, t - 0.0075], [RL, t - 0.0075],
    [RL, t - 0.0105], [RG, t - 0.0105], [RG, t - 0.012], [RL, t - 0.012],
    [RL, t - 0.0155], [RG + 0.0002, t - 0.0155], [RG + 0.0002, t - 0.0185], [R0, t - 0.0185],
    [R0, -0.022], [0.0345, -0.022], [0.0345, 0.008], [0, 0.016],
  ], 44);
}

function rodGeos() {
  const big = new THREE.Shape();
  big.moveTo(0.036, 0); big.lineTo(0.036, 0.01); big.lineTo(0.022, 0.03); big.lineTo(-0.022, 0.03); big.lineTo(-0.036, 0.01); big.lineTo(-0.036, 0);
  big.lineTo(-0.0195, 0); big.absarc(0, 0, 0.0195, Math.PI, 0, true); big.closePath();
  const small = new THREE.Shape(); small.absarc(0, ROD, 0.0135, 0, Math.PI * 2, false);
  small.holes.push(circlePath(0, ROD, 0.0098));
  const web = polyShape([[0.0115, 0.028], [0.0072, ROD - 0.011], [-0.0072, ROD - 0.011], [-0.0115, 0.028]]);
  const flR = polyShape([[0.0115, 0.028], [0.0072, ROD - 0.011], [0.0042, ROD - 0.011], [0.0083, 0.028]]);
  const flL = polyShape([[-0.0083, 0.028], [-0.0042, ROD - 0.011], [-0.0072, ROD - 0.011], [-0.0115, 0.028]]);
  const body = merge([extZ(big, -0.0095, 0.0095, 0, 20), extZ(small, -0.0095, 0.0095, 0, 20), extZ(web, -0.0035, 0.0035), extZ(flR, -0.0095, 0.0095), extZ(flL, -0.0095, 0.0095)]);
  const capS = new THREE.Shape();
  capS.moveTo(0.036, 0); capS.lineTo(0.0195, 0); capS.absarc(0, 0, 0.0195, 0, Math.PI, true); capS.lineTo(-0.036, 0); capS.lineTo(-0.036, -0.008); capS.lineTo(-0.02, -0.028); capS.lineTo(0.02, -0.028); capS.lineTo(0.036, -0.008); capS.closePath();
  const cap = extZ(capS, -0.0095, 0.0095, 0, 20);
  const bolts = merge([-1, 1].flatMap(s => [bar(V(s * 0.028, -0.03, 0), V(s * 0.028, 0.014, 0), 0.0042, 10), place(cyl(0.0068, 0.006, 6), s * 0.028, -0.031, 0)]));
  const brg = merge([ringZ(0.019, 0.0195, -0.009, 0.009, 32), place(ringZ(0.0095, 0.0098, -0.0095, 0.0095, 24), 0, ROD, 0)]);
  return { body, cap, bolts, brg };
}

function buildPistonsRods(c: Ctx, E: THREE.Object3D) {
  const pg = pistonGeo();
  const ringG = [[COMP_H - 0.0075, COMP_H - 0.006], [COMP_H - 0.012, COMP_H - 0.0105], [COMP_H - 0.0185, COMP_H - 0.0155]].map(([a, b]) => ringY(BR - 0.0034, BR - 0.0002, a, b, 40));
  const rings = merge(ringG);
  const pin = cylZ(0.0095, 0.062, 24);
  const bosses = merge([-1, 1].map(s => place(rbox(0.024, 0.026, 0.012, 0.003), 0, 0.002, s * 0.022)));
  const rg = rodGeos();
  const burnGeo = cyl(BR * 0.97, 1, 32);
  for (let n = 1; n <= 4; n++) {
    const anchor = new THREE.Group();
    anchor.position.z = CZ[n - 1];
    E.add(anchor);
    const p = c.part(`motor.pistao_${n}`, anchor, [0, 0.14, 0], 'motor');
    p.position.y = CRK + ROD;
    c.mesh(p, n === 1 ? pg : pg.clone(), 'aluminium', { name: 'pistão' });
    c.mesh(p, n === 1 ? bosses : bosses.clone(), 'aluminium', { name: 'cubos do pino' });
    c.mesh(p, n === 1 ? rings : rings.clone(), 'steelDark', { name: 'anéis' });
    c.mesh(p, n === 1 ? pin : pin.clone(), 'steel', { name: 'pino' });
    S.pistons.push(p);
    const burn = fxMesh(p, burnGeo, 0xff8a2a, 0.0);
    burn.position.y = COMP_H + 0.003;
    S.burn.push(burn);
    const r = c.part(`motor.biela_${n}`, anchor, [0, 0.06, 0.0], 'motor');
    r.position.set(0, CRK, 0);
    c.mesh(r, n === 1 ? rg.body : rg.body.clone(), 'steel', { name: 'corpo da biela' });
    c.mesh(r, n === 1 ? rg.cap : rg.cap.clone(), 'steelDark', { name: 'capa' });
    c.mesh(r, n === 1 ? rg.bolts : rg.bolts.clone(), 'steelDark', { name: 'parafusos' });
    c.mesh(r, n === 1 ? rg.brg : rg.brg.clone(), 'bronze', { name: 'bronzina e bucha' });
    S.rods.push(r);
  }
}

function buildFlywheel(cm: Ctx, ci: Ctx, E: THREE.Object3D) {
  const g = cm.part('motor.volante', E, [0, 0, -0.15], 'motor');
  S.crankRot.push(g);
  cm.mesh(g, latheZ([[0.02, FLY.hub], [0.05, FLY.hub], [0.058, FLY.back], [FLY.r, FLY.back], [FLY.r, FLY.face], [0.081, FLY.face], [0.081, FLY.face + 0.0015], [0.028, FLY.face + 0.0015], [0.02, FLY.hub]], 56), 'castIron', { name: 'volante' });
  cm.mesh(g, ringZ(0.082, 0.111, FLY.face - 0.0004, FLY.face + 0.0004, 56), 'steel', { name: 'face de atrito' });
  const ring = gear({ teeth: RING_T, module: RING_M, width: 0.0095, bore: 0.108 });
  ring.translate(0, 0, FLY.face + 0.0055);
  cm.mesh(g, ring, 'steel', { name: 'cremalheira (104 dentes, ADOTADO)' });
  const bolts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; bolts.push(place(cylZ(0.0062, 0.005, 6), Math.cos(a) * 0.026, Math.sin(a) * 0.026, FLY.face + 0.0035)); }
  cm.mesh(g, merge(bolts), 'steelDark', { name: 'parafusos do volante' });
  // roda fônica na face voltada ao bloco (número de dentes NÃO documentado: 60−2 ilustrativo)
  const f = ci.part('motor.roda_fonica', E, [0, 0, -0.1], 'ignicao');
  S.crankRot.push(f);
  const s = new THREE.Shape();
  const rIn = 0.101, rOut = 0.107, N = 60;
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a0 = (i * 6 - 1.5) * D2R, a1 = (i * 6 + 1.5) * D2R;
    const tooth = i < N - 2;
    pts.push([rIn * Math.cos(a0), rIn * Math.sin(a0)]);
    if (tooth) pts.push([rOut * Math.cos(a0), rOut * Math.sin(a0)], [rOut * Math.cos(a1), rOut * Math.sin(a1)]);
    pts.push([rIn * Math.cos(a1), rIn * Math.sin(a1)]);
  }
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  s.holes.push(circlePath(0, 0, 0.095));
  ci.mesh(f, extZ(s, FLY.back + 0.0002, FLY.back + 0.0032, 0, 4), 'steelDark', { name: 'roda fônica' });
}

// ---------- distribuição ----------
const OFF = cycleOffsets(ENGINE.firingOrder);
const mod = (a: number, n: number) => ((a % n) + n) % n;
function lobeCenter(k: 'I' | 'E') {
  const t = ENGINE.timing;
  const [o, cl] = k === 'I' ? [t.ivo, t.ivc] : [t.evo, t.evc];
  const dur = mod(cl - o, 720);
  return { center: mod(o + dur / 2, 720), dur };
}
/** Contorno do came: raio = base + levantamento seno² em torno do nariz (ângulo horário a partir de +Y). */
function lobeShape(n: number, k: 'I' | 'E') {
  const { center, dur } = lobeCenter(k);
  const camPeak = (OFF[n] + center) / 2;            // graus do comando
  const nose = 180 - camPeak;                       // nariz para baixo no pico
  const camDur = dur / 2;
  const s = new THREE.Shape();
  const N = 96;
  for (let i = 0; i < N; i++) {
    const psi = (i / N) * 360;
    const d = mod(psi - nose + 180, 360) - 180;
    const x = 0.5 + d / camDur;
    const lift = Math.abs(d) <= camDur / 2 ? LIFT * Math.sin(Math.PI * x) ** 2 : 0;
    const r = CAM_RB + lift;
    const px = r * Math.sin(psi * D2R), py = r * Math.cos(psi * D2R);
    if (i) s.lineTo(px, py); else s.moveTo(px, py);
  }
  s.closePath();
  return s;
}
const TIP = (t: number) => rpOf(t) + TM;
const TIMING_PULLEYS = () => [
  { x: 0, y: 0, r: TIP(T_CRANK) },
  { x: PUMP_C.x, y: PUMP_C.y, r: TIP(T_PUMP) },
  { x: 0, y: CAMY, r: TIP(T_CAM) },
  { x: TENS_C.x, y: TENS_C.y, r: TENS_R },
];
const BELT_REP = 4 * 0.009525;   // 1 repetição da textura = 4 dentes

function buildTiming(cd: Ctx, cr: Ctx, cl: Ctx, E: THREE.Object3D) {
  // engrenagem do virabrequim
  const gc = cd.part('motor.engrenagem_virabrequim', E, [0, 0, 0.1], 'distribuicao');
  S.crankRot.push(gc);
  const g21 = gear({ teeth: T_CRANK, module: TM, width: 0.018, bore: 0.0158 });
  g21.translate(0, 0, ZT);
  cd.mesh(gc, g21, 'steel', { name: 'engrenagem 21 dentes (ADOTADO)' });
  cd.mesh(gc, merge([ringZ(0.0158, TIP(T_CRANK) + 0.003, ZT + 0.0092, ZT + 0.0108, 40), ringZ(0.0158, TIP(T_CRANK) + 0.003, ZT - 0.0108, ZT - 0.0092, 40)]), 'steelDark', { name: 'flanges' });

  // comando e engrenagem do comando (eixo em CAMY)
  const camAxis = new THREE.Group();
  camAxis.position.set(0, CAMY, 0);
  E.add(camAxis);
  const cam = cd.part('motor.comando', camAxis, [0, 0.44, 0], 'distribuicao');
  S.camRot.push(cam);
  const shaft: THREE.BufferGeometry[] = [place(cylZ(0.0095, ZT + 0.012 - (BZ0 + 0.01), 24), 0, 0, (ZT + 0.012 + BZ0 + 0.01) / 2)];
  for (const z of BEAR_Z) shaft.push(place(cylZ(0.0135, 0.0118, 32), 0, 0, z));
  const lobes: THREE.BufferGeometry[] = [];
  for (let n = 1; n <= 4; n++) for (const k of ['I', 'E'] as const) {
    const z = VALVE_Z(n, k);
    lobes.push(extZ(lobeShape(n, k), z - 0.0053, z + 0.0053, 0.0004, 4));
  }
  cd.mesh(cam, merge(shaft), 'steel', { name: 'eixo e munhões' });
  cd.mesh(cam, merge(lobes), 'castIron', { name: 'cames (ordem 1-3-4-2)' });
  const gcm = cd.part('motor.engrenagem_comando', camAxis, [0, 0, 0.12], 'distribuicao');
  S.camRot.push(gcm);
  const g42 = gear({ teeth: T_CAM, module: TM, width: 0.018, bore: 0.05 });
  g42.translate(0, 0, ZT);
  cd.mesh(gcm, g42, 'steel', { name: 'engrenagem 42 dentes (ADOTADO)' });
  const webS = new THREE.Shape(); webS.absarc(0, 0, 0.051, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; webS.holes.push(circlePath(Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0.011)); }
  webS.holes.push(circlePath(0, 0, 0.0095));
  cd.mesh(gcm, merge([extZ(webS, ZT - 0.004, ZT + 0.004, 0.0005, 20), ringZ(0.0095, 0.018, ZT - 0.012, ZT + 0.01, 32)]), 'aluminium', { name: 'alma e cubo' });
  cd.mesh(gcm, place(cylZ(0.009, 0.006, 6), 0, 0, ZT + 0.013), 'steelDark', { name: 'parafuso' });

  // correia dentada (traçado por beltAround; textura listrada mostra os dentes em movimento)
  const belt = cd.part('motor.correia_dentada', E, [0, 0, 0.16], 'distribuicao');
  const bg = beltGeo(TIMING_PULLEYS(), 0.017, 0.0042, BELT_REP);
  bg.translate(0, 0, ZT);
  beltMesh(cd, belt, bg, BELT_REP, '#141414', '#3a3a3a', rpOf(T_CRANK));

  // tensor (polia lisa em excêntrico)
  const ten = cd.part('motor.tensor', E, [-IN * 0.06, 0, 0.1], 'distribuicao');
  cd.mesh(ten, merge([
    extZ(smoothPlate(TENS_C.x, TENS_C.y), BZ1 + 0.002, BZ1 + 0.008, 0.0006, 12),
    place(cylZ(0.006, ZT - BZ1, 16), TENS_C.x - IN * 0.006, TENS_C.y + 0.004, (ZT + BZ1) / 2),
  ]), 'steelDark', { name: 'base excêntrica' });
  const tp = new THREE.Group(); tp.position.set(TENS_C.x, TENS_C.y, 0); ten.add(tp);
  cd.mesh(tp, latheZ([[0.009, ZT - 0.0105], [TENS_R - 0.002, ZT - 0.0105], [TENS_R, ZT - 0.009], [TENS_R, ZT + 0.009], [TENS_R - 0.002, ZT + 0.0105], [0.009, ZT + 0.0105]], 40), 'steel', { name: 'polia do tensor' });
  cd.mesh(tp, merge([ringZ(0.004, 0.0095, ZT - 0.011, ZT + 0.011, 20), place(cylZ(0.0065, 0.005, 6), 0, 0, ZT + 0.013)]), 'aluminium', { name: 'cubo e porca' });
  S.tensor = tp;

  // tampa da correia (envoltória das polias + 12 mm)
  const cov = cd.part('motor.tampa_correia', E, [0, 0, 0.25], 'distribuicao');
  const hull = (dr: number) => beltPath(TIMING_PULLEYS().map(p => ({ ...p, r: p.r + dr })), 120).map(p => [p.x, p.y] as [number, number]);
  const face = polyShape(hull(0.012)); face.holes.push(circlePath(0, 0, 0.021));
  const band = polyShape(hull(0.012)); band.holes.push(pathOf(hull(0.0095)));
  cd.mesh(cov, merge([extZ(face, ZT + 0.016, ZT + 0.019, 0, 8), extZ(band, BZ1 + 0.003, ZT + 0.016, 0, 8)]), 'blackPlastic', { name: 'tampa' });

  // válvulas, molas (com pratos) e tuchos
  const vI = cd.part('motor.valvulas_admissao', E, [0, 0.15, 0], 'distribuicao');
  const vE = cd.part('motor.valvulas_escape', E, [0, 0.17, 0], 'distribuicao');
  const sp = cd.part('motor.molas_valvulas', E, [0, 0.3, 0], 'distribuicao');
  const tu = cd.part('motor.tuchos', E, [0, 0.37, 0], 'distribuicao');
  const valveG = (rh: number) => lathe([[0, 0], [rh, 0], [rh, 0.0012], [rh - 0.0022, 0.0032], [0.0058, 0.009], [0.0037, 0.016], [0.0035, VLEN - 0.006], [0.0029, VLEN - 0.005], [0.0035, VLEN - 0.0035], [0.0035, VLEN], [0, VLEN]], 32);
  const gvI = valveG(0.0165), gvE = valveG(0.014);
  const SP_BASE = VFACE + 0.028, RET_Y = VFACE + VLEN - 0.0065, SP_LEN = RET_Y - SP_BASE;
  const springG = spring(0.0103, 0.0016, 3.5, SP_LEN, 120);
  const retG = merge([lathe([[0.0035, 0], [0.0098, 0], [0.0098, 0.0012], [0.006, 0.0032], [0.0035, 0.0032], [0.0035, 0]], 28), ringY(0.0035, 0.0045, 0.0005, 0.004, 16)]);
  const bucketG = lathe([[0, -0.002], [0.0125, -0.002], [0.0125, -0.0145], [0.0134, -0.0145], [0.0134, 0], [0, 0]], 36);
  const shimG = lathe([[0, 0], [0.011, 0], [0.011, SHIM], [0, SHIM]], 28);
  for (let n = 1; n <= 4; n++) for (const k of ['I', 'E'] as const) {
    const z = VALVE_Z(n, k);
    const vg = new THREE.Group(); vg.position.set(0, VFACE, z); (k === 'I' ? vI : vE).add(vg);
    cd.mesh(vg, (k === 'I' ? gvI : gvE).clone(), 'steel', { name: `válvula ${k === 'I' ? 'admissão' : 'escape'} ${n}` });
    S.valves.push({ g: vg, n, k, y0: VFACE });
    const sg = new THREE.Group(); sg.position.set(0, SP_BASE, z); sp.add(sg);
    cd.mesh(sg, springG.clone(), 'steelDark', { name: `mola ${n}${k}` });
    S.springs.push({ g: sg, n, k, len: SP_LEN });
    const rg = new THREE.Group(); rg.position.set(0, RET_Y, z); sp.add(rg);
    cd.mesh(rg, retG.clone(), 'steel', { name: 'prato e travas' });
    S.retainers.push({ g: rg, n, k, y0: RET_Y });
    const tg = new THREE.Group(); tg.position.set(0, TAP_TOP, z); tu.add(tg);
    cd.mesh(tg, bucketG.clone(), 'steel', { name: `tucho ${n}${k}` });
    cd.mesh(tg, shimG.clone(), 'steelDark', { name: 'pastilha' });
    S.tappets.push({ g: tg, n, k, y0: TAP_TOP });
  }

  // bomba d'água (acionamento pela correia dentada: DESCONHECIDO, desenho)
  const wp = cr.part('motor.bomba_agua', E, [IN * 0.12, 0, 0.08], 'arrefecimento');
  const wpH = latheZ([[0.006, BZ1 - 0.04], [0.04, BZ1 - 0.04], [0.042, BZ1 - 0.035], [0.042, BZ1 - 0.01], [0.03, BZ1 - 0.004], [0.014, BZ1 + 0.004], [0.01, ZT - 0.012]], 40);
  wpH.translate(PUMP_C.x, PUMP_C.y, 0);
  cr.mesh(wp, merge([wpH, bar(V(PUMP_C.x + IN * 0.03, PUMP_C.y - 0.012, BZ1 - 0.022), V(PUMP_C.x + IN * 0.075, PUMP_C.y - 0.022, BZ1 - 0.018), 0.012, 20)]), 'aluminiumCast', { name: 'carcaça' });
  const wr = new THREE.Group(); wr.position.set(PUMP_C.x, PUMP_C.y, 0); wp.add(wr);
  const g20 = gear({ teeth: T_PUMP, module: TM, width: 0.018, bore: 0.006 });
  g20.translate(0, 0, ZT);
  cr.mesh(wr, g20, 'steel', { name: 'polia dentada 20 dentes (ADOTADO)' });
  const imp = gear({ teeth: 6, module: 0.009, width: 0.008, bore: 0.004 });
  imp.translate(0, 0, BZ1 - 0.03);
  cr.mesh(wr, merge([imp, place(cylZ(0.006, ZT - BZ1 + 0.03, 16), 0, 0, (ZT + BZ1 - 0.03) / 2)]), 'steelDark', { name: 'rotor e eixo' });
  S.pump = wr;

  // bomba de óleo (engrenagens, acionada pelo virabrequim — ADOTADO)
  const op = cl.part('motor.bomba_oleo', E, [0, -0.06, 0.12], 'lubrificacao');
  const opS = smoothShapeLocal([[0.046, 0.022], [0.052, -0.012], [0.042, -0.056], [0, -0.07], [-0.042, -0.056], [-0.052, -0.012], [-0.046, 0.022], [-0.02, 0.046], [0.02, 0.046]]);
  opS.holes.push(circlePath(0, 0, 0.0175));
  cl.mesh(op, extZ(opS, BZ1, BZ1 + 0.012, 0.0008, 8), 'aluminiumCast', { name: 'carcaça' });
  const og = new THREE.Group(); op.add(og);
  const rotor = gear({ teeth: 12, module: 0.0045, width: 0.008, bore: 0.0165 });
  rotor.translate(0, 0, BZ1 + 0.006);
  cl.mesh(og, rotor, 'steel', { name: 'engrenagem motora' });
  S.crankRot.push(og);
}

/** Contorno suave local (Catmull-Rom). */
function smoothShapeLocal(pts: [number, number][]) {
  const cv = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const p = cv.getPoints(pts.length * 6);
  return new THREE.Shape(p);
}
function smoothPlate(cx: number, cy: number) {
  const s = new THREE.Shape();
  s.absarc(cx, cy, 0.016, 0, Math.PI * 2, false);
  return s;
}

// ---------- polia do virabrequim, correia auxiliar, alternador ----------
function grooved(r: number, zc: number, w: number, ribs: number, hubR: number) {
  const pr: [number, number][] = [[hubR, zc - w / 2 - 0.003], [r - 0.006, zc - w / 2 - 0.003], [r, zc - w / 2]];
  const p = w / ribs;
  for (let i = 0; i < ribs; i++) { const z = zc - w / 2 + i * p; pr.push([r - 0.0025, z + p * 0.5], [r, z + p]); }
  pr.push([r - 0.006, zc + w / 2 + 0.002], [hubR, zc + w / 2 + 0.002]);
  return latheZ(pr, 48);
}

function buildFrontAux(cm: Ctx, ce: Ctx, E: THREE.Object3D) {
  const pu = cm.part('motor.polia_virabrequim', E, [0, 0, 0.3], 'motor');
  S.crankRot.push(pu);
  cm.mesh(pu, grooved(CPUL_R, ZA, 0.016, 4, 0.016), 'castIron', { name: 'polia de 4 canais' });
  cm.mesh(pu, ringZ(0.036, 0.044, ZA - 0.008, ZA + 0.01, 40), 'rubber', { name: 'anel amortecedor' });
  cm.mesh(pu, merge([place(cylZ(0.011, 0.008, 6), 0, 0, ZA + 0.014), place(cylZ(0.02, 0.003, 24), 0, 0, ZA + 0.0095)]), 'steelDark', { name: 'parafuso e arruela' });

  const ab = ce.part('motor.correia_alternador', E, [0, 0, 0.35], 'eletrica');
  const ag = beltGeo([{ x: 0, y: 0, r: CPUL_R }, { x: ALT_C.x, y: ALT_C.y, r: ALT_R }], 0.0135, 0.0045, 0.04);
  ag.translate(0, 0, ZA);
  beltMesh(ce, ab, ag, 0.04, '#171717', '#2e2e2e', CPUL_R);

  const al = ce.part('motor.alternador', E, [IN * 0.15, -0.02, 0.1], 'eletrica');
  const body = latheZ([[0.014, BZ1 - 0.07], [0.05, BZ1 - 0.07], [0.058, BZ1 - 0.062], [0.058, BZ1 - 0.005], [0.062, BZ1], [0.062, BZ1 + 0.026], [0.055, BZ1 + 0.034], [0.02, BZ1 + 0.038]], 48);
  body.translate(ALT_C.x, ALT_C.y, 0);
  ce.mesh(al, body, 'aluminiumCast', { name: 'carcaça' });
  const slots: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) slots.push(place(ringZ(0.0575, 0.0592, BZ1 - 0.055 + i * 0.01, BZ1 - 0.052 + i * 0.01, 40), ALT_C.x, ALT_C.y, 0));
  ce.mesh(al, merge(slots), 'blackMetal', { name: 'aletas' });
  ce.mesh(al, merge([
    place(rbox(0.07, 0.018, 0.012, 0.003), IN * 0.105, ALT_C.y + 0.03, BZ1 - 0.06),
    place(rbox(0.07, 0.018, 0.012, 0.003), IN * 0.105, ALT_C.y + 0.03, BZ1 + 0.02),
    place(cylZ(0.006, 0.02, 12), ALT_C.x + IN * 0.03, ALT_C.y + 0.03, BZ1 - 0.078),
  ]), 'steelDark', { name: 'suportes e borne B+' });
  const rot = new THREE.Group(); rot.position.set(ALT_C.x, ALT_C.y, 0); al.add(rot);
  ce.mesh(rot, grooved(ALT_R, ZA, 0.016, 4, 0.008), 'steel', { name: 'polia (≈58 mm, ADOTADO)' });
  const fan = gear({ teeth: 12, module: 0.0085, width: 0.004, bore: 0.008 });
  fan.translate(0, 0, BZ1 + 0.043);
  ce.mesh(rot, fan, 'steelDark', { name: 'ventilador' });
  S.alt = rot;
}

// ---------- admissão e alimentação ----------
/** Orienta uma geometria construída ao longo de +Y para a direção `dir` e a posiciona em `at`. */
function orient(g: THREE.BufferGeometry, dir: V3, at: V3) {
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
  g.translate(at.x, at.y, at.z);
  return g;
}

function buildIntake(ca: Ctx, cf: Ctx, E: THREE.Object3D, root: THREE.Object3D) {
  // coletor: plenum + 4 dutos + flange (sensor ACT incluído)
  const cm = ca.part('motor.coletor_admissao', E, [IN * 0.2, 0.05, 0], 'admissao');
  const P = PLENUM;
  const plen = latheZ([[0.001, P.z0 - 0.012], [0.026, P.z0 - 0.009], [P.r, P.z0 + 0.008], [P.r, P.z1 - 0.012], [0.03, P.z1 - 0.002], [0.024, P.z1]], 40);
  plen.translate(P.x, P.y, 0);
  const geos: THREE.BufferGeometry[] = [plen, place(rbox(0.008, 0.036, ZMAX - ZMIN + 0.07, 0.003), IN * 0.069, DECK + 0.04, ZMID - 0.004)];
  for (const cz of CZ) {
    geos.push(tube([V(IN * 0.066, DECK + 0.04, cz - 0.008), V(IN * 0.1, DECK + 0.042, cz - 0.006), V(IN * 0.145, DECK + 0.05, cz - 0.003), V(IN * 0.175, DECK + 0.06, cz), V(P.x - IN * 0.012, P.y - 0.004, cz)], 0.015, 32, 14));
    geos.push(orient(cyl(0.0095, 0.014, 18), V(IN * 0.674, 0.739, 0), V(IN * 0.093, DECK + 0.058, cz - 0.006)));
  }
  geos.push(place(cyl(0.004, 0.012, 12), P.x, P.y + P.r + 0.004, ZMIN + 0.01), bar(V(P.x - IN * 0.02, P.y + 0.02, P.z0 - 0.004), V(P.x - IN * 0.02, P.y + 0.02, P.z0 - 0.03), 0.006, 14));
  ca.mesh(cm, merge(geos), 'aluminiumCast', { name: 'coletor de admissão' });
  ca.mesh(cm, merge([place(cyl(0.007, 0.018, 16), P.x + IN * 0.012, P.y + P.r + 0.006, ZMID), place(rbox(0.016, 0.012, 0.02, 0.002), P.x + IN * 0.012, P.y + P.r + 0.019, ZMID)]), 'blackPlastic', { name: 'sensor ACT' });

  // corpo de borboleta com borboleta, eixo e setor do cabo
  const T = THROTTLE_C;
  const tb = ca.part('motor.corpo_borboleta', E, [IN * 0.15, 0.05, 0.12], 'admissao');
  const tbG = latheZ([[0.0225, P.z1 - 0.002], [0.031, P.z1 - 0.002], [0.031, P.z1 + 0.004], [0.028, P.z1 + 0.008], [0.028, T.z + 0.018], [0.033, T.z + 0.02], [0.033, T.z + 0.025], [0.0225, T.z + 0.025], [0.0225, P.z1 - 0.002]], 40);
  tbG.translate(T.x, T.y, 0);
  ca.mesh(tb, merge([tbG, place(cylX(0.007, 0.07, 14), T.x, T.y, T.z)]), 'aluminium', { name: 'corpo' });
  const tp = new THREE.Group(); tp.position.copy(T); tb.add(tp);
  ca.mesh(tp, cylZ(0.0221, 0.0015, 36), 'steel', { name: 'borboleta' });
  ca.mesh(tp, cylX(0.003, 0.074, 10), 'steelDark', { name: 'eixo' });
  const sec = new THREE.Shape(); sec.moveTo(0, 0); sec.absarc(0, 0, 0.024, -0.3, 1.6, false); sec.closePath();
  const secG = extZ(sec, -0.002, 0.002, 0.0005, 10); secG.rotateY(Math.PI / 2); secG.translate(-IN * 0.04, 0, 0);
  ca.mesh(tp, secG, 'steelDark', { name: 'setor do cabo' });
  S.throttle = tp;

  // TPS (ponta do eixo, +X) e IAC (sob o corpo)
  const tps = ca.part('motor.tps', E, [IN * 0.2, 0.05, 0.16], 'admissao');
  ca.mesh(tps, merge([place(rbox(0.012, 0.036, 0.034, 0.004), T.x + IN * 0.041, T.y, T.z), place(rbox(0.012, 0.014, 0.018, 0.002), T.x + IN * 0.041, T.y + 0.024, T.z + 0.004)]), 'blackPlastic', { name: 'TPS' });
  const iac = ca.part('motor.iac', E, [IN * 0.18, -0.06, 0.15], 'admissao');
  ca.mesh(iac, merge([place(cyl(0.0135, 0.03, 28), T.x, T.y - 0.046, T.z - 0.004), place(cyl(0.017, 0.004, 28), T.x, T.y - 0.03, T.z - 0.004)]), 'greyPlastic', { name: 'motor de passo' });
  ca.mesh(iac, place(rbox(0.02, 0.012, 0.016, 0.002), T.x + IN * 0.016, T.y - 0.058, T.z - 0.004), 'blackPlastic', { name: 'conector' });

  // MAP com mangueira ao plenum
  const map = ca.part('motor.map', E, [IN * 0.15, 0.12, -0.05], 'admissao');
  const MP = V(P.x + IN * 0.012, P.y + 0.062, ZMIN + 0.03);
  ca.mesh(map, merge([place(rbox(0.032, 0.02, 0.042, 0.004), MP.x, MP.y, MP.z), place(rbox(0.014, 0.012, 0.016, 0.002), MP.x + IN * 0.02, MP.y, MP.z - 0.006)]), 'blackPlastic', { name: 'sensor MAP' });
  ca.mesh(map, tube([V(MP.x, MP.y - 0.01, MP.z + 0.012), V(MP.x - IN * 0.004, MP.y - 0.022, MP.z + 0.004), V(P.x, P.y + P.r + 0.012, ZMIN + 0.012), V(P.x, P.y + P.r + 0.008, ZMIN + 0.01)], 0.0032, 24, 8), 'hose', { name: 'mangueira de vácuo' });

  // flauta, regulador e eletroinjetores
  const R = RAIL;
  const rl = cf.part('motor.flauta', E, [IN * 0.13, 0.12, 0], 'alimentacao');
  const rGeos: THREE.BufferGeometry[] = [place(cylZ(0.009, ZMAX - ZMIN + 0.07, 24), R.x, R.y, ZMID), bar(V(R.x, R.y, ZMIN - 0.035), V(R.x, R.y + 0.004, ZMIN - 0.06), 0.004, 12)];
  for (const cz of CZ) rGeos.push(place(cyl(0.0105, 0.014, 20), R.x - IN * 0.003, R.y - 0.008, cz - 0.006));
  for (const z of [ZMIN + 0.04, ZMAX - 0.04]) rGeos.push(place(rbox(0.05, 0.006, 0.012, 0.002), (R.x + P.x) / 2, R.y - 0.004, z));
  cf.mesh(rl, merge(rGeos), 'zinc', { name: 'tubo distribuidor' });
  const rg = cf.part('motor.regulador_pressao', E, [IN * 0.12, 0.1, 0.12], 'alimentacao');
  cf.mesh(rg, merge([place(latheZ([[0.001, 0], [0.017, 0], [0.018, 0.004], [0.018, 0.018], [0.012, 0.028], [0.004, 0.03]], 32), R.x, R.y, ZMAX + 0.033), bar(V(R.x, R.y, ZMAX + 0.05), V(R.x - IN * 0.02, R.y - 0.004, ZMAX + 0.06), 0.004, 12), bar(V(R.x, R.y - 0.012, ZMAX + 0.045), V(R.x, R.y - 0.03, ZMAX + 0.045), 0.0035, 12)]), 'zinc', { name: 'regulador' });
  const injBody = merge([
    lathe([[0.0012, 0], [0.0032, 0], [0.0035, 0.006]], 16),
    place(ringY(0.0035, 0.0085, 0.006, 0.009, 20), 0, 0, 0),
    lathe([[0.0035, 0.009], [0.0088, 0.01], [0.0088, 0.032], [0.0068, 0.036], [0.006, 0.046], [0.001, 0.047]], 24),
  ]);
  const conn = place(rbox(0.012, 0.012, 0.014, 0.002), 0.0095, 0.027, 0);
  const dir = V(IN * 0.674, 0.739, 0).normalize();
  const sprayG = cyl(0.009, 0.03, 16, 0.0006);   // cone: fino no bico, largo junto à válvula
  for (let n = 1; n <= 4; n++) {
    const cz = CZ[n - 1];
    const tip = V(IN * 0.089, DECK + 0.052, cz - 0.006);
    const ij = cf.part(`motor.injetor_${n}`, E, [IN * 0.1, 0.09, 0], 'alimentacao');
    cf.mesh(ij, orient(injBody.clone(), dir, tip), 'blackPlastic', { name: 'corpo' });
    cf.mesh(ij, orient(conn.clone(), dir, tip), 'greyPlastic', { name: 'conector' });
    cf.mesh(ij, orient(place(ringY(0.0055, 0.0072, 0.038, 0.041, 16), 0, 0, 0), dir, tip), 'rubber', { name: 'anel' });
    const spray = fxMesh(ij, orient(place(sprayG.clone(), 0, -0.015, 0), dir, tip), 0xe8d060, 0.75);
    S.spray.push(spray);
  }

  // filtro de ar (caixa à direita do cofre, perto de L.airFilter) e duto
  const AF = V(L.airFilter.x - L.crank.x, L.airFilter.y - 0.03 - L.crank.y, L.airFilter.z);
  const fa = ca.part('motor.filtro_ar', E, [0, 0.25, 0.1], 'admissao');
  ca.mesh(fa, merge([
    place(rbox(0.2, 0.06, 0.18, 0.012), AF.x, AF.y - 0.022, AF.z),
    place(rbox(0.12, 0.05, 0.07, 0.01), AF.x + IN * 0.13, AF.y - 0.02, AF.z + 0.02),
    place(cyl(0.026, 0.02, 24), AF.x + IN * 0.06, AF.y - 0.06, AF.z - 0.04),
  ]), 'blackPlastic', { name: 'caixa e tomada de ar' });
  ca.mesh(fa, place(rbox(0.204, 0.04, 0.184, 0.012), AF.x, AF.y + 0.028, AF.z), 'greyPlastic', { name: 'tampa' });
  const pleats: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) pleats.push(place(rbox(0.004, 0.012, 0.16, 0.001), AF.x - 0.085 + i * 0.0113, AF.y + 0.008, AF.z));
  ca.mesh(fa, merge(pleats), 'paintDark', { name: 'elemento de papel', color: 0xd8c9a0 });
  const clips: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) clips.push(place(rbox(0.012, 0.03, 0.006, 0.002), AF.x + sx * 0.08, AF.y + 0.008, AF.z + sz * 0.093));
  ca.mesh(fa, merge(clips), 'steelDark', { name: 'presilhas' });

  const du = ca.part('motor.duto_ar', E, [IN * 0.05, 0.18, 0.08], 'admissao');
  const dPts = [V(AF.x + IN * 0.06, AF.y - 0.07, AF.z - 0.04), V(AF.x + IN * 0.075, AF.y - 0.12, AF.z - 0.06), V(T.x, T.y + 0.04, T.z + 0.09), V(T.x, T.y + 0.004, T.z + 0.06), V(T.x, T.y, T.z + 0.03)];
  ca.mesh(du, tube(dPts, 0.026, 64, 20), 'rubber', { name: 'duto' });
  const curve = new THREE.CatmullRomCurve3(dPts, false, 'centripetal');
  const bel: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const t = 0.3 + i * 0.06, p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const tor = new THREE.TorusGeometry(0.0262, 0.0035, 8, 32);
    tor.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), tg));
    tor.translate(p.x, p.y, p.z);
    bel.push(tor);
  }
  const clamps = [0.04, 0.97].map(t => { const p = curve.getPointAt(t), tg = curve.getTangentAt(t); const tor = new THREE.TorusGeometry(0.0275, 0.0022, 6, 32); tor.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), tg)); tor.translate(p.x, p.y, p.z); return tor; });
  ca.mesh(du, merge(bel), 'rubber', { name: 'sanfona' });
  ca.mesh(du, merge(clamps), 'steel', { name: 'abraçadeiras' });

  // pedal do acelerador (referencial do veículo) e cabo até o setor da borboleta
  const pd = ca.part('motor.pedal_acelerador', root, [-0.1, 0, 0.08], 'admissao');
  const piv = new THREE.Group();
  piv.position.set(L.pedals.x + 0.04, L.pedals.y + 0.2, -0.24);
  pd.add(piv);
  ca.mesh(piv, merge([tube([V(0, 0, 0), V(-0.008, -0.12, 0), V(-0.045, -0.265, 0)], 0.0055, 24, 8), cylZ(0.011, 0.03, 20)]), 'blackMetal', { name: 'haste e pivô' });
  ca.mesh(piv, place(rbox(0.012, 0.085, 0.05, 0.004), -0.05, -0.29, 0, 0, 0, -0.25), 'rubber', { name: 'sapata' });
  S.pedal = piv;
  ca.mesh(pd, place(rbox(0.04, 0.05, 0.05, 0.004), piv.position.x + 0.02, piv.position.y + 0.02, piv.position.z), 'blackMetal', { name: 'suporte' });
  const sect = V(L.crank.x + T.x - IN * 0.04, L.crank.y + T.y - 0.02, T.z);
  const cablePts = [V(piv.position.x + 0.02, piv.position.y + 0.035, -0.24), V(L.firewallX, 0.66, -0.2), V(1.0, 0.63, -0.13), V(1.27, 0.62, -0.12), V(1.4, 0.6, 0.0), V(sect.x - 0.004, sect.y - 0.04, 0.2), V(sect.x, sect.y - 0.012, T.z - 0.01), sect];
  ca.mesh(pd, tube(cablePts, 0.0028, 120, 8), 'steelDark', { name: 'cabo do acelerador' });
}

// ---------- escape (coletor), ignição, sensores ----------
function buildExhaust(ce: Ctx, E: THREE.Object3D) {
  const ex = ce.part('motor.coletor_escape', E, [-IN * 0.22, 0, 0], 'escape');
  const zc = ZMID + 0.01, xc = -IN * 0.152;
  const geos: THREE.BufferGeometry[] = [place(rbox(0.008, 0.036, ZMAX - ZMIN + 0.075, 0.003), -IN * 0.069, DECK + 0.035, ZMID + 0.016)];
  for (const cz of CZ) {
    const z0 = cz + 0.024;
    geos.push(tube([V(-IN * 0.066, DECK + 0.035, z0), V(-IN * 0.1, DECK + 0.028, z0 - 0.002), V(-IN * 0.135, 0.165, z0 + (zc - z0) * 0.5), V(-IN * 0.15, 0.128, z0 + (zc - z0) * 0.86), V(xc, 0.1, zc)], 0.0155, 40, 14));
  }
  geos.push(place(lathe([[0.034, 0.112], [0.031, 0.094], [0.025, 0.072], [0.024, 0.058]], 32), xc, 0, zc));
  geos.push(place(ringY(0.022, 0.042, 0.052, 0.06, 32), xc, 0, zc));
  ce.mesh(ex, merge(geos), 'castIron', { name: 'coletor 4-1' });
  ce.mesh(ex, merge([0, 1, 2].map(i => { const a = (i / 3) * Math.PI * 2; return place(cyl(0.0055, 0.006, 6), xc + Math.cos(a) * 0.034, 0.049, zc + Math.sin(a) * 0.034); })), 'steelDark', { name: 'porcas da flange' });
}

function plugGeos() {
  const thread: THREE.BufferGeometry[] = [lathe([[0.0062, 0.0015], [0.0065, 0.0015], [0.0065, 0.0205], [0.0062, 0.0205]], 20)];
  for (let i = 0; i < 9; i++) thread.push(ringY(0.0063, 0.0071, 0.0025 + i * 0.002, 0.0033 + i * 0.002, 20));
  thread.push(place(rbox(0.0016, 0.004, 0.0022, 0.0004), 0.0028, 0.0012, 0), place(cyl(0.0008, 0.0025, 8), 0, 0.0005, 0));
  const hex = merge([place(cyl(0.0094, 0.012, 6), 0, 0.0265, 0), ringY(0.0068, 0.0082, 0.0205, 0.022, 20)]);
  const ins: [number, number][] = [[0.0001, 0.032], [0.0062, 0.032]];
  for (let i = 0; i < 5; i++) ins.push([0.0058, 0.036 + i * 0.006], [0.0052, 0.039 + i * 0.006]);
  ins.push([0.0045, 0.068], [0.0001, 0.069]);
  const insul = lathe(ins, 24);
  const term = merge([place(cyl(0.0022, 0.009, 12), 0, 0.072, 0), place(cyl(0.0035, 0.003, 12), 0, 0.077, 0)]);
  return { thread: merge(thread), hex, insul, term };
}

function buildIgnition(ci: Ctx, cr: Ctx, E: THREE.Object3D) {
  const pg = plugGeos();
  const dir = V(-IN * Math.sin(PLUG_TILT), Math.cos(PLUG_TILT), 0);
  const plugTop: V3[] = [];
  for (let n = 1; n <= 4; n++) {
    const cz = CZ[n - 1];
    const pl = ci.part(`motor.vela_${n}`, E, [-IN * 0.06, 0.18, 0], 'ignicao');
    const at = V(PLUG_P0.x, PLUG_P0.y, cz);
    ci.mesh(pl, orient(pg.thread.clone(), dir, at), 'steel', { name: 'rosca e eletrodos' });
    ci.mesh(pl, orient(pg.hex.clone(), dir, at), 'zinc', { name: 'sextavado' });
    ci.mesh(pl, orient(pg.insul.clone(), dir, at), 'greyPlastic', { name: 'isolador cerâmico', color: 0xece8df });
    ci.mesh(pl, orient(pg.term.clone(), dir, at), 'steel', { name: 'terminal' });
    const sp = fxMesh(pl, new THREE.SphereGeometry(0.0055, 14, 10), 0xff8a1e, 1);
    sp.position.copy(at).addScaledVector(dir, 0.001);
    S.spark.push(sp);
    plugTop.push(at.clone().addScaledVector(dir, 0.075));
  }
  // bobinas (1-4 com o suporte) na extremidade esquerda do cabeçote
  const coilZ = BZ0 - 0.035, coilY = HTOP + 0.036;
  const towers: V3[][] = [];
  for (const [a, b, sx] of [[1, 4, -1], [2, 3, 1]] as const) {
    const co = ci.part(`motor.bobina_${a}${b}`, E, [0, 0.2, -0.1 - (sx > 0 ? 0.03 : 0)], 'ignicao');
    const x = sx * IN * 0.03;
    ci.mesh(co, merge([place(rbox(0.05, 0.045, 0.045, 0.006), x, coilY, coilZ), place(rbox(0.016, 0.014, 0.02, 0.002), x, coilY - 0.006, coilZ - 0.03)]), 'blackPlastic', { name: 'bobina dupla' });
    const tw = [-1, 1].map(s => V(x + s * 0.013, coilY + 0.0225, coilZ));
    ci.mesh(co, merge(tw.map(t => place(cyl(0.0068, 0.018, 16), t.x, t.y + 0.009, t.z))), 'blackPlastic', { name: 'torres de alta tensão' });
    if (a === 1) ci.mesh(co, merge([place(rbox(0.13, 0.004, 0.065, 0.001), 0, HTOP + 0.012, coilZ + 0.004), place(rbox(0.13, 0.04, 0.004, 0.001), 0, HTOP - 0.006, BZ0 - 0.002)]), 'steelDark', { name: 'suporte das bobinas' });
    const glow = fxMesh(co, place(rbox(0.054, 0.049, 0.049, 0.006), x, coilY, coilZ), 0xff9a3a, 0.35);
    S.coilFx.push(glow);
    towers.push(tw.map(t => t.clone().add(V(0, 0.018, 0))));
  }
  // cabos de vela: bobina 1-4 → velas 1 e 4; bobina 2-3 → velas 2 e 3
  const cb = ci.part('motor.cabos_velas', E, [-IN * 0.04, 0.24, 0], 'ignicao');
  const ends: [V3, number][] = [[towers[0][0], 1], [towers[0][1], 4], [towers[1][0], 2], [towers[1][1], 3]];
  const wires: THREE.BufferGeometry[] = [], boots: THREE.BufferGeometry[] = [];
  const glowG: THREE.BufferGeometry[] = [];
  for (const [t, n] of ends) {
    const top = plugTop[n - 1];
    const k = 0.012 * (n - 2.5);
    const pts = [t, t.clone().add(V(0, 0.018, 0.01)), V(-IN * (0.05 + k * 0.3), HTOP + 0.05 + k, BZ0 + 0.01), V(-IN * 0.054, HTOP + 0.035 + k * 0.5, (BZ0 + top.z) / 2 + 0.02), V(top.x - IN * 0.004, top.y + 0.035, top.z), top.clone().addScaledVector(dir, 0.02)];
    const w = tube(pts, 0.0035, 64, 8);
    wires.push(w);
    glowG.push(tube(pts, 0.0048, 48, 6));
    boots.push(orient(lathe([[0.0062, 0], [0.0078, 0.004], [0.0075, 0.03], [0.0045, 0.036]], 16), dir, top.clone().addScaledVector(dir, -0.006)));
  }
  ci.mesh(cb, merge(wires), 'wireBlack', { name: 'cabos' });
  ci.mesh(cb, merge(boots), 'rubber', { name: 'terminais (cachimbos)' });
  glowG.forEach((g, i) => S.cableFx[ends[i][1] - 1] = fxMesh(cb, g, 0xffb050, 0.6));

  // sensor de rotação (ESS) junto à roda fônica do volante
  const es = ci.part('motor.sensor_rotacao', E, [IN * 0.08, -0.05, -0.08], 'ignicao');
  const ed = V(IN * 0.819, -0.573, 0).normalize();
  const zR = FLY.back + 0.0017;
  ci.mesh(es, merge([bar(ed.clone().multiplyScalar(0.1095).setZ(zR), ed.clone().multiplyScalar(0.142).setZ(zR), 0.0085, 20), orient(place(rbox(0.03, 0.004, 0.022, 0.002), 0, 0, 0), ed, ed.clone().multiplyScalar(0.132).setZ(zR))]), 'blackMetal', { name: 'corpo e flange' });
  ci.mesh(es, merge([bar(ed.clone().multiplyScalar(0.142).setZ(zR), ed.clone().multiplyScalar(0.156).setZ(zR), 0.0068, 14)]), 'blackPlastic', { name: 'conector' });

  // sensor de detonação no bloco (entre cil. 2 e 3, ponto ADOTADO)
  const ks = ci.part('motor.sensor_detonacao', E, [IN * 0.12, 0, 0], 'ignicao');
  const kz = (CZ[1] + CZ[2]) / 2;
  ci.mesh(ks, merge([place(cylX(0.0145, 0.01, 28), IN * 0.076, 0.09, kz)]), 'zinc', { name: 'massa sísmica' });
  ci.mesh(ks, merge([place(cylX(0.0055, 0.006, 6), IN * 0.084, 0.09, kz), place(rbox(0.012, 0.016, 0.014, 0.002), IN * 0.076, 0.108, kz)]), 'blackPlastic', { name: 'conector e parafuso' });

  // sensor de temperatura (ECT) na extremidade esquerda do cabeçote
  const et = cr.part('motor.sensor_temperatura', E, [IN * 0.05, 0.05, -0.1], 'arrefecimento');
  const EX = IN * 0.05, EY = DECK + 0.078;
  cr.mesh(et, merge([place(cylZ(0.0075, 0.016, 16), EX, EY, BZ0 - 0.004), place(cylZ(0.0105, 0.006, 6), EX, EY, BZ0 - 0.012)]), 'brass', { name: 'corpo roscado (NTC)' });
  cr.mesh(et, place(rbox(0.018, 0.016, 0.02, 0.003), EX, EY, BZ0 - 0.025), 'blackPlastic', { name: 'conector' });
}

// ---------- lubrificação, partida, coxins ----------
function buildLubeStarterMounts(cl: Ctx, cel: Ctx, cm: Ctx, E: THREE.Object3D) {
  const pk = cl.part('motor.pescador', E, [0, -0.17, 0.05], 'lubrificacao');
  const sx = IN * 0.03, sz = 0.17;
  cl.mesh(pk, merge([
    tube([V(0, -0.062, BZ1 - 0.002), V(IN * 0.01, -0.09, BZ1 - 0.035), V(IN * 0.024, -0.112, 0.21), V(sx, -0.116, sz + 0.012), V(sx, -0.118, sz)], 0.0075, 40, 12),
    place(rbox(0.03, 0.004, 0.022, 0.001), 0, -0.064, BZ1 - 0.002),
  ]), 'steel', { name: 'tubo de sucção' });
  cl.mesh(pk, place(lathe([[0.03, 0], [0.03, 0.006], [0.012, 0.011], [0.0075, 0.012]], 32), sx, -0.13, sz), 'steelDark', { name: 'tela' });

  const of = cl.part('motor.filtro_oleo', E, [IN * 0.15, -0.05, 0], 'lubrificacao');
  const can = lathe([[0.012, 0], [0.035, 0], [0.0375, 0.004], [0.0375, 0.08], [0.034, 0.086], [0.0005, 0.087]], 40);
  can.rotateZ(-IN * Math.PI / 2);
  can.translate(IN * 0.093, -0.004, 0.17);
  cl.mesh(of, can, 'blueHose', { name: 'cartucho' });
  const base = ringY(0.012, 0.036, 0, 0.003, 32); base.rotateZ(-IN * Math.PI / 2); base.translate(IN * 0.092, -0.004, 0.17);
  cl.mesh(of, base, 'steel', { name: 'base com junta' });

  // motor de partida: corpo no lado do câmbio, pinhão na cremalheira do volante
  const st = cel.part('motor.motor_partida', E, [IN * 0.12, -0.05, -0.12], 'eletrica');
  const SC = STARTER_C;
  const body = latheZ([[0.01, -0.094], [0.036, -0.096], [0.038, -0.1], [0.038, -0.198], [0.033, -0.21], [0.012, -0.216]], 40);
  body.translate(SC.x, SC.y, 0);
  cel.mesh(st, body, 'blackMetal', { name: 'carcaça' });
  cel.mesh(st, merge([place(rbox(0.08, 0.07, 0.008, 0.004), SC.x, SC.y, -0.093), place(cylZ(0.005, 0.04, 12), SC.x, SC.y, -0.078)]), 'aluminiumCast', { name: 'flange e eixo' });
  const solC = V(SC.x + IN * 0.012, SC.y + 0.055, -0.14);
  cel.mesh(st, merge([place(cylZ(0.019, 0.075, 28), solC.x, solC.y, solC.z), place(cylZ(0.004, 0.014, 6), solC.x, solC.y + 0.008, solC.z - 0.044)]), 'zinc', { name: 'solenoide' });
  const pin = new THREE.Group(); pin.position.set(SC.x, SC.y, 0); st.add(pin);
  cel.mesh(pin, gear({ teeth: PIN_T, module: RING_M, width: 0.009, bore: 0.005 }), 'steel', { name: 'pinhão (9 dentes, ADOTADO)' });
  S.pinion = pin;
  S.pinionZ = [-0.087, FLY.face + 0.0055];
  pin.position.z = S.pinionZ[0];

  // coxins (quantidade e posição ADOTADAS)
  const cx = cm.part('motor.coxins', E, [0, 0.12, 0], 'motor');
  const rub: THREE.BufferGeometry[] = [], met: THREE.BufferGeometry[] = [];
  const RMX = -IN * 0.1;
  met.push(place(rbox(0.012, 0.05, BZ1 + 0.14 - (BZ1 - 0.012), 0.003), RMX, 0.15, (BZ1 + 0.14 + BZ1 - 0.012) / 2));
  met.push(place(ringZ(0.031, 0.036, -0.03, 0.03, 32), 0, 0, 0).rotateY(Math.PI / 2).translate(RMX, 0.15, 0.45));
  rub.push(place(cylX(0.031, 0.06, 28), RMX, 0.15, 0.45));
  met.push(place(rbox(0.05, 0.02, 0.1, 0.004), RMX, 0.15, 0.52));
  met.push(place(cylX(0.009, 0.08, 14), RMX, 0.15, 0.45));
  rub.push(place(cylX(0.03, 0.055, 28), 0, 0.17, -0.43));
  met.push(place(rbox(0.05, 0.06, 0.05, 0.004), 0, 0.125, -0.43), place(cylX(0.008, 0.08, 14), 0, 0.17, -0.43));
  met.push(bar(V(-IN * 0.12, -0.075, -0.12), V(-IN * 0.33, -0.1, -0.12), 0.011, 16));
  rub.push(place(cylZ(0.018, 0.03, 24), -IN * 0.12, -0.075, -0.12), place(cylZ(0.018, 0.03, 24), -IN * 0.33, -0.1, -0.12));
  cm.mesh(cx, merge(met), 'blackMetal', { name: 'suportes' });
  cm.mesh(cx, merge(rub), 'rubber', { name: 'borrachas' });
}

function resetState() {
  for (const k of ['crankRot', 'camRot', 'pistons', 'rods', 'valves', 'tappets', 'springs', 'retainers', 'belts', 'spark', 'burn', 'spray', 'cableFx', 'coilFx'] as const) (S[k] as unknown[]).length = 0;
  S.pump = S.tensor = S.alt = S.oilGear = S.pinion = S.throttle = S.pedal = null;
  S.ang = { pump: 0, tensor: 0, alt: 0, pinion: 0 };
  S.sparkHold = [0, 0, 0, 0];
  S.prevCrank = 0; S.totalCrank = 0; S.starter = 0; S.throttleAng = 0;
}

function buildEngine(ctxFor: (s: SystemId) => BuildCtx, root: THREE.Group) {
  resetState();
  const cm = ctxFor('motor');
  const E = new THREE.Group();
  E.name = 'motor-178A3011';
  E.position.set(L.crank.x, L.crank.y, 0);
  root.add(E);
  buildBlock(cm, E);
  buildHead(cm, E);
  buildGasket(cm, E);
  buildValveCover(cm, E);
  buildSump(cm, E);
  buildCrank(cm, E);
  buildBearings(cm, E);
  buildPistonsRods(cm, E);
  buildFlywheel(cm, ctxFor('ignicao'), E);
  buildTiming(ctxFor('distribuicao'), ctxFor('arrefecimento'), ctxFor('lubrificacao'), E);
  buildFrontAux(cm, ctxFor('eletrica'), E);
  buildIntake(ctxFor('admissao'), ctxFor('alimentacao'), E, root);
  buildExhaust(ctxFor('escape'), E);
  buildIgnition(ctxFor('ignicao'), ctxFor('arrefecimento'), E);
  buildLubeStarterMounts(ctxFor('lubrificacao'), ctxFor('eletrica'), cm, E);
  // pose inicial (antes da 1ª atualização): outros módulos medem as caixas das peças no build
  const snap = engineSnapshot(0, ENGINE, 0, false);
  applyPose(snap);
  S.prevCrank = snap.crankDeg;
}

// =====================================================================================
// Atualização por quadro: só poses e efeitos a partir do SimFrame
// =====================================================================================
const PAIR = [4, 3, 2, 1];   // centelha perdida: 1-4 e 2-3 (índice 0..3 → cilindro parceiro)
const TAU = Math.PI * 2;

/** Pose do conjunto biela-manivela, comando e válvulas a partir do snapshot da simulação. */
function applyPose(e: EngineSnapshot) {
  const crankRot = -e.crankDeg * D2R;
  for (const o of S.crankRot) o.rotation.z = crankRot;
  const camRot = -e.camDeg * D2R;
  for (const o of S.camRot) o.rotation.z = camRot;
  for (let i = 0; i < 4; i++) {
    const c = e.cyl[i];
    if (!c || !S.pistons[i]) continue;
    S.pistons[i].position.y = c.pinY;
    const r = S.rods[i];
    r.position.set(c.pinX, c.pinYc, 0);
    r.rotation.z = c.rodAngle;
  }
  const lift = (n: number, k: 'I' | 'E') => { const c = e.cyl[n - 1]; return c ? (k === 'I' ? c.intakeLift : c.exhaustLift) : 0; };
  for (const v of S.valves) v.g.position.y = v.y0 - lift(v.n, v.k);
  for (const t of S.tappets) t.g.position.y = t.y0 - lift(t.n, t.k);
  for (const t of S.retainers) t.g.position.y = t.y0 - lift(t.n, t.k);
  for (const s of S.springs) s.g.scale.y = (s.len - lift(s.n, s.k)) / s.len;
}

function updateEngine(f: SimFrame) {
  const e = f.engine;
  if (!e || !e.cyl) return;
  applyPose(e);
  // ângulo incremental do virabrequim (desdobrado) para polias, correias e pinhão
  const d = mod(e.crankDeg - S.prevCrank + 360, 720) - 360;
  S.prevCrank = e.crankDeg;
  const dth = d * D2R;
  S.ang.pump = (S.ang.pump - dth * (T_CRANK / T_PUMP)) % TAU;
  S.ang.tensor = (S.ang.tensor - dth * (rpOf(T_CRANK) / TENS_R)) % TAU;
  S.ang.alt = (S.ang.alt - dth * (CPUL_R / ALT_R)) % TAU;
  if (S.pump) S.pump.rotation.z = S.ang.pump;
  if (S.tensor) S.tensor.rotation.z = S.ang.tensor;
  if (S.alt) S.alt.rotation.z = S.ang.alt;
  for (const b of S.belts) b.tex.offset.x = (b.tex.offset.x + (dth * b.r) / b.rep) % 1;

  // combustão: brilho no topo do cilindro proporcional a cyl.burning
  for (let i = 0; i < 4; i++) {
    const c = e.cyl[i], fx = S.burn[i];
    if (!c || !fx) continue;
    const h = Math.max(0.001, DECK + 0.008 - (c.pinY + COMP_H));
    fx.position.y = COMP_H + h / 2;
    fx.scale.y = h;
    fx.visible = c.burning > 0.02;
    (fx.material as THREE.MeshBasicMaterial).opacity = Math.min(0.9, c.burning * 0.95);
  }
  // faísca (útil e perdida do par), cabos e bobinas
  for (let i = 0; i < 4; i++) {
    const c = e.cyl[i];
    if (c?.spark) S.sparkHold[i] = 3;
  }
  for (let i = 0; i < 4; i++) {
    const own = S.sparkHold[i] > 0, wasted = S.sparkHold[PAIR[i] - 1] > 0;
    const sp = S.spark[i];
    if (sp) {
      sp.visible = own || wasted;
      sp.scale.setScalar(own ? 1 : 0.55);
      (sp.material as THREE.MeshBasicMaterial).opacity = own ? 1 : 0.45;
    }
    const cf = S.cableFx[i];
    if (cf) { cf.visible = own || wasted; (cf.material as THREE.MeshBasicMaterial).opacity = own ? 0.6 : 0.3; }
  }
  if (S.coilFx[0]) S.coilFx[0].visible = S.sparkHold[0] > 0 || S.sparkHold[3] > 0;
  if (S.coilFx[1]) S.coilFx[1].visible = S.sparkHold[1] > 0 || S.sparkHold[2] > 0;
  if (f.dt > 0) for (let i = 0; i < 4; i++) S.sparkHold[i] = Math.max(0, S.sparkHold[i] - 1);

  // injeção semi-sequencial: bancos 1-4 e 2-3 pulsam no início da admissão de um cilindro do banco
  const firing = !!f.drive?.combustion;
  const bankOn = (a: number, b: number) => [a, b].some(n => { const c = e.cyl[n - 1]; return !!c && c.phase === 'admissao' && c.phaseT < 0.45; });
  const b14 = firing && bankOn(1, 4), b23 = firing && bankOn(2, 3);
  for (let i = 0; i < 4; i++) {
    const sp = S.spray[i];
    if (!sp) continue;
    sp.visible = i === 0 || i === 3 ? b14 : b23;
  }

  // motor de partida: pinhão avança e gira com a cremalheira
  const tgt = f.fluids?.starterOn ? 1 : 0;
  S.starter += (tgt - S.starter) * Math.min(1, f.dt * 14 + (f.dt > 0 ? 0.02 : 0));
  if (S.pinion) {
    S.pinion.position.z = S.pinionZ[0] + (S.pinionZ[1] - S.pinionZ[0]) * S.starter;
    if (S.starter > 0.85) S.ang.pinion = (S.ang.pinion + dth * (RING_T / PIN_T)) % TAU;
    S.pinion.rotation.z = S.ang.pinion;
  }

  // borboleta e pedal pelo comando do acelerador
  const thr = Math.min(1, Math.max(0, f.inputs?.throttle ?? 0));
  S.throttleAng = (7 + 73 * thr) * D2R;
  if (S.throttle) S.throttle.rotation.x = S.throttleAng;
  if (S.pedal) S.pedal.rotation.z = thr * 0.26;
}

export const engineModule: SystemModule = {
  id: 'engine',
  label: 'Motor 178A3011 1.0 mpi 8V',
  systems: ['motor', 'distribuicao', 'admissao', 'alimentacao', 'ignicao', 'escape', 'lubrificacao', 'arrefecimento', 'eletrica'],
  parts: ALL_PARTS,
  relations: RELATIONS,
  deps: DEPS,
  build: (ctxFor, root) => buildEngine(ctxFor, root),
  update: (f) => updateEngine(f),
};
