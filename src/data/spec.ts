// Especificações rastreáveis usadas pela simulação e pela geometria.
// Fonte primária: base técnica (kb.json) gerada na Fase 0 a partir dos documentos.
// MAN = Manual do Proprietário Fiat Palio (ED/EDX/EL/16V), INJ = EasyCar Palio 1000 IAW-1G7,
// CAT = catálogo de peças família 178 (mercado não brasileiro), DIS = dissertação Dal Bem (EESC/USP 2003),
// ENG = parâmetro de engenharia adotado pelo projeto (sem documento) — sempre APROXIMADA.
import type { DocInfo, Spec } from '../core/types';

export const DOCS: DocInfo[] = [
  { id: 'MAN', title: 'Manual do Proprietário Fiat Palio (ED, EDX, EL, 16V)', maker: 'Fiat Automóveis S.A.', year: 'Ano não impresso; arquivo rotulado 1996/97/98/99', applies: 'Palio ED/EDX 1.0 mpi (178A3011), EL 1.5 mpi (178A5011), 16V 1.6', pages: '276 (escaneado)', level: 1, kind: 'Documentação oficial Fiat do modelo', notes: 'Fonte prioritária. Dados técnicos no capítulo F (PDF 231–262). Várias versões no mesmo manual: só vale para o EDX o que está na coluna 1.0 mpi/EDX ou é comum a todas.' },
  { id: 'CAT', title: 'AllParts_PY_pt — catálogo de peças família 178', maker: 'Fiat (exportação de catálogo ePER)', year: 'Sem data; cortes por modificação C/D', applies: 'Família Palio 178 de mercado NÃO brasileiro (padrões M1…M45, V1–V3)', pages: '8276 linhas', level: 2, kind: 'Catálogo oficial de peças', notes: 'Diverge do EDX brasileiro (diferencial 15/61 e 5ª 0,946 no padrão M4; aro 14). Códigos daqui ficam INFERIDA. Não há como mapear modificação → ano 1997.' },
  { id: 'INJ', title: 'Manual Injeção Eletrônica Palio 1000 (Fiasa) — IAW-1G7', maker: 'EasyCar (independente, não Fiat)', year: 'Sem data', applies: 'Palio 1000 com Magneti Marelli IAW-1G7', pages: '40 (duas cópias idênticas, mesmo SHA-256)', level: 3, kind: 'Manual técnico de reparação', notes: 'Pinagem 35 vias, testes, códigos de falha. Vale condicionado à ECU IAW-1G7 (corroborada pela ficha MY98 na DIS).' },
  { id: 'DIS', title: 'Dal Bem, A. J. — Adaptabilidade de sistemas de malha fechada (sonda lambda) ao álcool hidratado', maker: 'EESC/USP — dissertação de mestrado', year: '2003', applies: 'Teoria geral; anexo com ficha Fiat MY98 do Palio EX/ED/EDX 994 cm³ mpi', pages: '162 (escaneado)', level: 5, kind: 'Literatura acadêmica', notes: 'Ficha MY98 é de ano-modelo posterior; usada só para corroborar ou como INFERIDA.' },
  { id: 'ENG', title: 'Parâmetros de engenharia do projeto', maker: 'Este gêmeo digital', year: '2026', applies: 'Somente representação', pages: '—', level: 6, kind: 'Aproximação declarada', notes: 'Valores sem documento, necessários para desenhar ou simular. Sempre APROXIMADA.' },
];

const S = (s: Spec) => s;

export const SPECS: Spec[] = [
  // identificação
  S({ id: 'veic.codigo_carroceria', system: 'veiculo', label: 'Código de carroceria EDX 4 portas', value: '178226', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 236 (F-6)' }] }),
  S({ id: 'veic.codigo_motor', system: 'veiculo', label: 'Código do motor', value: '178A3011 (1.0 mpi)', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 236–237 (F-6/F-7)' }] }),
  S({ id: 'veic.ano', system: 'veiculo', label: 'Ano-modelo', value: '1997 (informado pelo proprietário)', status: 'DESCONHECIDA', src: [], compat: 'Nenhum documento imprime o ano; conferir 10º caractere do VIN.' }),
  S({ id: 'veic.cor', system: 'veiculo', label: 'Cor', value: 'Cinza (código Fiat não documentado)', status: 'DESCONHECIDA', src: [{ doc: 'MAN', page: 'PDF 235', note: 'etiqueta de tinta na porta dianteira direita' }] }),
  // motor
  S({ id: 'motor.arquitetura', system: 'motor', label: 'Arquitetura', value: '4 cilindros em linha, ciclo Otto, 2 válvulas por cilindro (8V)', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.montagem', system: 'motor', label: 'Montagem', value: 'Transversal dianteira', status: 'INFERIDA', src: [{ doc: 'DIS', page: 'PDF 124 (ficha MY98)' }, { doc: 'MAN', page: 'PDF 242', note: 'tração dianteira, diferencial incorporado' }] }),
  S({ id: 'motor.cilindrada', system: 'motor', label: 'Cilindrada', value: '994', unit: 'cm³', num: 994, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.diametro', system: 'motor', label: 'Diâmetro do cilindro', value: '76', unit: 'mm', num: 76, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.curso', system: 'motor', label: 'Curso do pistão', value: '54,8', unit: 'mm', num: 54.8, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.taxa', system: 'motor', label: 'Taxa de compressão', value: '9,35 ± 0,15 : 1', num: 9.35, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.potencia', system: 'motor', label: 'Potência máxima (ABNT)', value: '61,0 CV (44,9 kW) a 6000 rpm', num: 44900, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'motor.torque', system: 'motor', label: 'Torque máximo (ABNT)', value: '8,1 kgfm (7,9 daNm) a 3000 rpm', num: 79, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }], compat: 'Curva de bancada da DIS (p151) mostra 69,2 N·m a 3500 rpm; priorizado o MAN.' }),
  S({ id: 'motor.lenta', system: 'motor', label: 'Marcha lenta', value: '850 ± 50 rpm (CO < 0,5%)', num: 850, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }], compat: 'INJ p30 indica 900 ± 50 quente / 1200 ± 50 frio; priorizado o MAN.' }),
  S({ id: 'motor.ordem', system: 'ignicao', label: 'Ordem de ignição', value: '1-3-4-2', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 238 (F-8)' }] }),
  S({ id: 'motor.construcao', system: 'motor', label: 'Construção', value: 'Bloco de ferro fundido, cabeçote de liga leve', status: 'INFERIDA', src: [{ doc: 'DIS', page: 'PDF 124 (ficha MY98)' }] }),
  S({ id: 'motor.biela', system: 'motor', label: 'Comprimento da biela (entre centros)', value: '≈110 (adotado)', unit: 'mm', num: 110, status: 'APROXIMADA', src: [{ doc: 'ENG' }], compat: 'Não documentado; afeta só a forma da curva de posição do pistão.' }),
  S({ id: 'motor.passo_cilindros', system: 'motor', label: 'Distância entre cilindros', value: '≈84 (adotado)', unit: 'mm', num: 84, status: 'APROXIMADA', src: [{ doc: 'ENG' }] }),
  // distribuição
  S({ id: 'dist.comando', system: 'distribuicao', label: 'Comando de válvulas', value: '1 árvore no cabeçote (SOHC), acionada por correia dentada', status: 'CORROBORADA', src: [{ doc: 'DIS', page: 'PDF 124' }, { doc: 'MAN', page: 'PDF 195–197', note: 'troca da correia dentada a cada 60 mil km' }] }),
  S({ id: 'dist.fases', system: 'distribuicao', label: 'Diagrama de distribuição', value: 'Admissão abre 9° APMS, fecha 29,5° DPMI; escape abre 38,5° APMI, fecha 0° DPMS', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'dist.folgas', system: 'distribuicao', label: 'Folga de válvulas a frio', value: 'Admissão 0,30 ± 0,03 mm; escape 0,40 ± 0,03 mm', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 237 (F-7)' }] }),
  S({ id: 'dist.tuchos', system: 'distribuicao', label: 'Tuchos', value: 'Mecânicos, folga regulável (não hidráulicos)', status: 'INFERIDA', src: [{ doc: 'MAN', page: 'PDF 237', note: 'deduzido da existência de folga especificada' }], compat: 'Tipo exato (copo com pastilha x balancim) não documentado.' }),
  S({ id: 'dist.levante', system: 'distribuicao', label: 'Levantamento máximo das válvulas', value: '≈8 (adotado)', unit: 'mm', num: 8, status: 'APROXIMADA', src: [{ doc: 'ENG' }] }),
  // alimentação / ignição
  S({ id: 'alim.sistema', system: 'alimentacao', label: 'Injeção', value: 'Multiponto integrada à ignição, Magneti Marelli IAW-1G7', status: 'CORROBORADA', src: [{ doc: 'MAN', page: 'PDF 238 (F-8)' }, { doc: 'INJ', page: 'PDF 1' }, { doc: 'DIS', page: 'PDF 125' }] }),
  S({ id: 'alim.pressao', system: 'alimentacao', label: 'Pressão de combustível', value: '3', unit: 'bar', num: 3, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 238 (F-8)' }] }),
  S({ id: 'alim.bomba', system: 'alimentacao', label: 'Bomba de combustível', value: 'Elétrica, imersa no tanque', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 238 (F-8)' }] }),
  S({ id: 'alim.injetores', system: 'alimentacao', label: 'Eletroinjetores', value: '4, semi-sequenciais em dois bancos: 1-4 (pino 18) e 2-3 (pino 25)', status: 'CORROBORADA', src: [{ doc: 'INJ', page: 'PDF 38' }] }),
  S({ id: 'alim.dosagem', system: 'alimentacao', label: 'Cálculo da massa de ar', value: 'MAN: ângulo da borboleta + rotação · INJ: speed-density (MAP + ACT + rotação)', status: 'INFERIDA', src: [{ doc: 'MAN', page: 'PDF 238' }, { doc: 'INJ', page: 'PDF 32' }], compat: 'Divergência registrada; o sensor MAP é mantido no modelo (pino 32, código 042).' }),
  S({ id: 'alim.tanque', system: 'capacidades', label: 'Tanque de combustível', value: '48 L (reserva 5 a 7 L)', num: 48, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 253 (F-23)' }] }),
  S({ id: 'alim.emissoes', system: 'escape', label: 'Controle de emissões', value: 'Catalisador de 3 vias, sonda lambda aquecida e canister', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 136' }, { doc: 'INJ', page: 'PDF 22' }] }),
  S({ id: 'ign.sistema', system: 'ignicao', label: 'Ignição', value: 'Eletrônica digital integrada à injeção, sem distribuidor; velas NGK BKR6E', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 238 (F-8)' }] }),
  S({ id: 'ign.bobinas', system: 'ignicao', label: 'Bobinas', value: '2 bobinas duplas (centelha perdida, pares 1-4 e 2-3)', status: 'CORROBORADA', src: [{ doc: 'INJ', page: 'PDF 10, 49' }, { doc: 'DIS', page: 'PDF 139', note: 'pares 1-4 / 2-3: INFERIDA' }] }),
  S({ id: 'ign.avanco', system: 'ignicao', label: 'Avanço inicial', value: '3° ± 3° a 850 rpm', num: 3, status: 'INFERIDA', src: [{ doc: 'DIS', page: 'PDF 124 (ficha MY98)' }] }),
  // transmissão
  S({ id: 'trans.r1', system: 'cambio', label: '1ª marcha', value: '4,091', num: 4.091, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'trans.r2', system: 'cambio', label: '2ª marcha', value: '2,238', num: 2.238, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'trans.r3', system: 'cambio', label: '3ª marcha', value: '1,520', num: 1.52, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'trans.r4', system: 'cambio', label: '4ª marcha', value: '1,156', num: 1.156, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'trans.r5', system: 'cambio', label: '5ª marcha', value: '0,971', num: 0.971, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }], compat: 'CAT (padrão M4, outro mercado) traz 37/35 = 0,946.' }),
  S({ id: 'trans.rr', system: 'cambio', label: 'Ré', value: '3,909', num: 3.909, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'trans.final', system: 'diferencial', label: 'Redução final (pinhão/coroa)', value: '4,357 (14/61 dentes)', num: 4.357, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 242 (F-12)' }], compat: 'CAT (M4) traz 15/61 = 4,067 — outro mercado.' }),
  S({ id: 'trans.tipo', system: 'cambio', label: 'Caixa de mudanças', value: 'Manual, 5 marchas à frente + ré, diferencial incorporado', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241–242 (F-11/F-12)' }] }),
  S({ id: 'trans.semieixos', system: 'semieixos', label: 'Semieixos', value: 'Com juntas homocinéticas; tração dianteira', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 242 (F-12)' }] }),
  S({ id: 'trans.oleo', system: 'cambio', label: 'Óleo da caixa/diferencial', value: 'Tutela ZC 80/S, SAE 80W EP, API GL4 — 2,0 L', num: 2.0, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 253, 255' }] }),
  S({ id: 'trans.dentes', system: 'cambio', label: 'Número de dentes das marchas', value: 'Não documentado para o EDX; pares escolhidos para reproduzir as relações do MAN', status: 'APROXIMADA', src: [{ doc: 'ENG' }] }),
  // embreagem
  S({ id: 'emb.tipo', system: 'embreagem', label: 'Embreagem', value: 'Auto-regulável, pedal sem curso morto', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 241 (F-11)' }] }),
  S({ id: 'emb.construcao', system: 'embreagem', label: 'Construção', value: 'Monodisco a seco, platô com mola diafragma, rolamento de encosto', status: 'INFERIDA', src: [{ doc: 'CAT', page: 'tab. 18109/00' }] }),
  S({ id: 'emb.acionamento', system: 'embreagem', label: 'Acionamento', value: 'Por cabo', status: 'INFERIDA', src: [{ doc: 'CAT', page: 'tab. 18101/05' }], compat: 'Catálogo de outro mercado. Conferir no carro (cabo x hidráulico).' }),
  S({ id: 'emb.diametro', system: 'embreagem', label: 'Diâmetro do disco', value: '≈180 (adotado)', unit: 'mm', num: 180, status: 'APROXIMADA', src: [{ doc: 'ENG' }], compat: 'Lacuna documental.' }),
  // chassi
  S({ id: 'susp.dianteira', system: 'suspensao', label: 'Suspensão dianteira', value: 'Independente McPherson, braços oscilantes fixados a uma travessa, molas helicoidais', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 244 (F-14)' }] }),
  S({ id: 'susp.barra', system: 'suspensao', label: 'Barra estabilizadora dianteira no EDX', value: 'Ausente (só EL/16V ou com direção hidráulica)', status: 'INFERIDA', src: [{ doc: 'MAN', page: 'PDF 244 (F-14)' }] }),
  S({ id: 'susp.traseira', system: 'suspensao', label: 'Suspensão traseira', value: 'Eixo de torção, molas helicoidais, amortecedores telescópicos', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 244 (F-14)' }], compat: 'O texto também usa "rodas independentes"; priorizado "eixo de torção".' }),
  S({ id: 'susp.alinhamento', system: 'suspensao', label: 'Alinhamento ED/EDX (dianteira)', value: "Câmber −18′ ± 30′; cáster 1°40′ ± 30′ (direção mecânica)", status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 245 (F-15)' }] }),
  S({ id: 'dir.sistema', system: 'direcao', label: 'Direção', value: 'Pinhão e cremalheira; diâmetro de curva 10,4 m', num: 10.4, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 245 (F-15)' }] }),
  S({ id: 'dir.esterco', system: 'direcao', label: 'Ângulo máximo da roda externa', value: '≈27° (calculado do diâmetro de curva e entre-eixos)', num: 27, status: 'INFERIDA', src: [{ doc: 'MAN', page: 'PDF 245, 251' }] }),
  S({ id: 'frei.sistema', system: 'freios', label: 'Freios', value: 'Disco com pinça flutuante na frente; tambor com sapatas autocentrantes atrás; circuitos cruzados; servofreio a vácuo 8"', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 243 (F-13)' }] }),
  S({ id: 'frei.abs', system: 'freios', label: 'ABS', value: 'Não disponível no ED/EDX', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 253 (F-23)' }] }),
  S({ id: 'frei.dimensoes', system: 'freios', label: 'Diâmetro de discos e tambores', value: 'Não documentado (desenho: disco ≈240 mm, tambor ≈185 mm)', status: 'DESCONHECIDA', src: [] }),
  S({ id: 'frei.fluido', system: 'freios', label: 'Fluido de freio', value: 'DOT 4', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 255 (F-25)' }], compat: 'E-19 (PDF 211) cita DOT 3; priorizada a tabela F-25.' }),
  S({ id: 'rodas.pneu', system: 'rodas', label: 'Pneus EDX', value: '155/80 R13 79T (opção 175/70 R13 82T)', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 2, 246 (F-16)' }] }),
  S({ id: 'rodas.aro', system: 'rodas', label: 'Rodas EDX', value: '5,0 x 13" aço estampado (liga opcional)', num: 13, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 246 (F-16)' }] }),
  S({ id: 'rodas.raio_pneu', system: 'rodas', label: 'Raio do pneu (nominal)', value: '289', unit: 'mm', num: 289, status: 'INFERIDA', src: [{ doc: 'MAN', page: 'PDF 246', note: 'calculado de 155/80 R13: Ø 578,2 mm' }] }),
  S({ id: 'rodas.largura_pneu', system: 'rodas', label: 'Largura do pneu', value: '155', unit: 'mm', num: 155, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 246 (F-16)' }] }),
  S({ id: 'rodas.pressao', system: 'rodas', label: 'Pressão a frio', value: '1,9 kgf/cm² (27 psi) carga média; 2,2 kgf/cm² (31 psi) carga completa e estepe', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 2, 257' }] }),
  // dimensões e pesos
  S({ id: 'dim.comprimento', system: 'dimensoes', label: 'Comprimento', value: '3735', unit: 'mm', num: 3735, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.entre_eixos', system: 'dimensoes', label: 'Entre-eixos', value: '2360', unit: 'mm', num: 2360, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.balanco_dianteiro', system: 'dimensoes', label: 'Balanço dianteiro', value: '772', unit: 'mm', num: 772, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.balanco_traseiro', system: 'dimensoes', label: 'Balanço traseiro', value: '603', unit: 'mm', num: 603, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.altura', system: 'dimensoes', label: 'Altura', value: '1445', unit: 'mm', num: 1445, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.largura', system: 'dimensoes', label: 'Largura', value: '1614', unit: 'mm', num: 1614, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.bitola_dianteira', system: 'dimensoes', label: 'Bitola dianteira', value: '1388', unit: 'mm', num: 1388, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'dim.bitola_traseira', system: 'dimensoes', label: 'Bitola traseira', value: '1378', unit: 'mm', num: 1378, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 251 (F-21)' }] }),
  S({ id: 'peso.ordem_marcha', system: 'dimensoes', label: 'Peso em ordem de marcha (EDX 4p)', value: '925', unit: 'kg', num: 925, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 252 (F-22)' }] }),
  S({ id: 'peso.carga', system: 'dimensoes', label: 'Carga útil (com motorista)', value: '400', unit: 'kg', num: 400, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 252 (F-22)' }] }),
  S({ id: 'desemp.vmax', system: 'desempenho', label: 'Velocidade máxima', value: '152 km/h (por marcha: 36 / 69 / 102 / 134 / 152; ré 40)', num: 152, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 249 (F-19)' }] }),
  // fluidos / auxiliares
  S({ id: 'arref.sistema', system: 'arrefecimento', label: 'Arrefecimento', value: 'Radiador, bomba centrífuga, válvula termostática, eletroventilador, reservatório de expansão separado', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 240 (F-10), 206 (E-14)' }] }),
  S({ id: 'arref.capacidade', system: 'capacidades', label: 'Líquido de arrefecimento', value: '6,6 L (6,3 L com A/C)', num: 6.6, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 253 (F-23)' }] }),
  S({ id: 'arref.radiador', system: 'arrefecimento', label: 'Radiador (ficha MY98)', value: 'Alumínio 14,4 dm² (18,7 com A/C)', status: 'INFERIDA', src: [{ doc: 'DIS', page: 'PDF 125' }] }),
  S({ id: 'arref.termostato', system: 'arrefecimento', label: 'Abertura da válvula termostática', value: 'Não documentada (simulação usa ≈87 °C)', num: 87, status: 'DESCONHECIDA', src: [] }),
  S({ id: 'arref.bomba_acionamento', system: 'arrefecimento', label: 'Acionamento da bomba d\'água', value: 'Não documentado (desenho: pela correia dentada)', status: 'DESCONHECIDA', src: [] }),
  S({ id: 'lub.sistema', system: 'lubrificacao', label: 'Lubrificação', value: 'Forçada, bomba de engrenagens com válvula limitadora, filtro de cartucho', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 240 (F-10)' }] }),
  S({ id: 'lub.oleo', system: 'capacidades', label: 'Óleo do motor', value: 'SELENIA 20W50 API SH — 3,2 L (3,5 L com filtro)', num: 3.2, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 2, 253, 255' }] }),
  S({ id: 'lub.pressao', system: 'lubrificacao', label: 'Pressão de óleo', value: '> 4,5 bar a 4000 rpm e 100 °C', status: 'INFERIDA', src: [{ doc: 'DIS', page: 'PDF 125 (ficha MY98)' }] }),
  S({ id: 'elet.sistema', system: 'eletrica', label: 'Sistema elétrico', value: '12 V, negativo à massa', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 247 (F-17)' }] }),
  S({ id: 'elet.bateria', system: 'eletrica', label: 'Bateria EDX', value: '32 Ah / 160 A (40 Ah com A/C; 50 Ah com alarme)', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 247 (F-17)' }] }),
  S({ id: 'elet.alternador', system: 'eletrica', label: 'Alternador EDX', value: '65 A', num: 65, status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 248 (F-18)' }], compat: 'Ficha MY98 (DIS) cita 85 A com A/C; priorizado o MAN.' }),
  S({ id: 'elet.partida', system: 'eletrica', label: 'Motor de partida EDX', value: '0,8 / 0,9 kW', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 248 (F-18)' }] }),
  S({ id: 'elet.ecu', system: 'eletrica', label: 'Central de injeção/ignição', value: 'IAW-1G7, conector de 35 vias (código 46530990 EasyCar; 1G7SD/10 ficha MY98)', status: 'INFERIDA', src: [{ doc: 'INJ', page: 'PDF 8, 17' }, { doc: 'DIS', page: 'PDF 125' }] }),
  S({ id: 'elet.fusiveis', system: 'eletrica', label: 'Central de fusíveis do cofre', value: '30 A injeção/Fiat CODE; 40 A ignição; demais conforme MAN', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 181' }] }),
  S({ id: 'carr.cofre', system: 'carroceria', label: 'Layout do cofre ED/EDX', value: 'Bateria à esquerda, reservatório de freio atrás dela junto ao corta-fogo, filtro de ar à direita', status: 'APROXIMADA', src: [{ doc: 'MAN', page: 'PDF 201 (E-9)' }] }),
  // manutenção
  S({ id: 'man.oleo', system: 'manutencao', label: 'Troca de óleo e filtro', value: '20.000 km ou 18 meses', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 195–197' }] }),
  S({ id: 'man.correia', system: 'manutencao', label: 'Troca da correia dentada', value: '60, 120 e 180 mil km', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 195–197' }] }),
  S({ id: 'man.velas', system: 'manutencao', label: 'Velas, filtros de ar e combustível', value: 'A cada 40 mil km', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 195–197' }] }),
  S({ id: 'man.pastilhas', system: 'manutencao', label: 'Pastilhas dianteiras', value: 'Verificar a cada 20.000 km', status: 'CONFIRMADA', src: [{ doc: 'MAN', page: 'PDF 195–197' }] }),
  // parâmetros de simulação sem documento
  S({ id: 'sim.inercia', system: 'motor', label: 'Inércia virabrequim + volante + embreagem', value: '≈0,09 kg·m² (adotado)', num: 0.09, status: 'APROXIMADA', src: [{ doc: 'ENG' }] }),
  S({ id: 'sim.resistencias', system: 'desempenho', label: 'Resistências ao movimento', value: 'Crr 0,012; Cd·A 0,62 m² (adotados)', status: 'APROXIMADA', src: [{ doc: 'ENG' }] }),
];

const byId = new Map(SPECS.map(s => [s.id, s]));
export function spec(id: string) { return byId.get(id); }
export function num(id: string, fallback: number) { const s = byId.get(id); return s && typeof s.num === 'number' ? s.num : fallback; }
