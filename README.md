# Palio 1997 · Gêmeo Mecânico Digital

Aplicação 3D interativa do **Fiat Palio 1997 1.0 EDX, 4 portas (Brasil)**, feita em Three.js e TypeScript. O mesmo modelo serve a dez modos de estudo (motor, transmissão, suspensão, freios, fluidos, oficina e outros), e **cada dado exibido carrega o status da sua fonte**: o que o manual confirma, o que é dedução e o que ainda é lacuna.

![Visão geral do veículo](docs/img/veiculo.png)

## Princípio do projeto

Um gêmeo digital só serve se você souber o quanto confiar nele. Por isso:

- Nada de especificação inventada para preencher lacuna. Quando não há documento, o status é `DESCONHECIDA` e o app diz isso na tela.
- Peça de outra versão do carro (outro motor, outro mercado) é sinalizada.
- Geometria apenas aproximada é rotulada como **aproximada**. A carroceria, por exemplo, é uma reconstrução paramétrica; só as cotas externas, as bitolas e os pneus vêm do manual.
- A simulação é um **modelo simplificado, não validado fisicamente**. O app não afirma precisão que não tem.

Todo dado, peça e relação recebe um destes status:

| Status | Significado |
| --- | --- |
| **CONFIRMADA** | Documento aplicável ao 1.0 EDX diz isso |
| **CORROBORADA** | Duas ou mais fontes concordam |
| **INFERIDA** | Dedução técnica, ou fonte de outra versão/mercado |
| **APROXIMADA** | Leitura visual ou dimensional |
| **DESCONHECIDA** | Sem documento; fica registrada como lacuna |

Quando duas fontes discordam, vale a de nível mais alto e mais específica para o 1.0 EDX, e a divergência fica registrada com a decisão tomada (16 delas, na aba **Divergências** do app).

## Modos

Todos operam sobre o mesmo modelo, e o modo ativo vai no hash da URL (`#motor`, `#transmissao`, …).

| Modo | O que mostra |
| --- | --- |
| **Veículo** | Carroceria, vistas predefinidas, capô removível, ficha técnica |
| **Motor** | 178A3011 (1.0 mpi 8V): ciclo de 4 tempos sincronizado, ordem 1-3-4-2, curso das válvulas por cilindro |
| **Transmissão** | Embreagem, câmbio de 5 marchas + ré, diferencial; seletor H, pedais, caminho do torque |
| **Suspensão** | Dianteira independente e traseira por eixo de torção, com a direção |
| **Freios** | Discos, tambores, atuação, servo e freio de mão |
| **Fluidos** | Circuitos animados: arrefecimento, lubrificação, combustível, ar, escape, energia |
| **Funcionamento** | Estados do veículo (partida, lenta, arrancada) com a simulação ligada |
| **Oficina** | Remoção de peças com dependências em cascata, em modo guiado ou livre |
| **Componentes** | Biblioteca de peças em 7 níveis, com grafo de relações |
| **Aprendizado** | Roteiros guiados que combinam texto técnico, destaques 3D e simulação |

Em todos: câmera orbital, seleção de peça com ficha e fontes, busca global por peças e por perguntas ("onde fica a bobina", "o que o pedal da embreagem aciona"), explosão por escopo, corte técnico, modo vidro por sistema e isolamento de conjuntos.

|  |  |
| --- | --- |
| ![Motor](docs/img/motor.png) | ![Transmissão](docs/img/transmissao.png) |
| ![Fluidos](docs/img/fluidos.png) | ![Base técnica](docs/img/base-tecnica.png) |

## O que a simulação faz

- **Motor:** cinemática de biela-manivela exata, com diagrama de distribuição do manual (admissão abre 9° antes do PMS e fecha 29,5° depois do PMI; escape abre 38,5° antes do PMI e fecha no PMS). A combustão é animação visual.
- **Trem de força:** embreagem com capacidade de torque e travamento/patinação, câmbio com as relações do manual (4,091 / 2,238 / 1,520 / 1,156 / 0,971 / ré 3,909), redução final 14/61 = 4,357 e diferencial aberto. Dá para apagar o motor soltando a embreagem de uma vez, como no carro de verdade.
- **Direção e suspensão:** geometria de Ackermann e curso das molas e amortecedores.
- Passo de integração fixo de 4 ms, desacoplado do desenho.

Nenhuma dessas simulações foi validada contra medições. Servem para entender o funcionamento, não para prever desempenho.

## Fontes

O gêmeo parte de quatro documentos, ordenados por aplicabilidade ao 1.0 EDX brasileiro:

1. **Manual do Proprietário Fiat Palio** (ED/EDX/EL/16V), fonte principal.
2. **Manual de injeção eletrônica Palio 1000 (IAW-1G7)**: sensores, pinagem, códigos de falha.
3. **Dissertação sobre o Palio** (Dal Bem), com fichas de ano-modelo 1998 que sozinhas valem só como `INFERIDA` para o 1997.
4. **Catálogo de peças** de outro mercado, usado só como `INFERIDA`.

Os PDFs originais **não estão neste repositório** (são materiais com direitos de terceiros). O que está aqui é o conteúdo extraído e estruturado em `src/data/kb.json`, com a página de origem de cada item. A aba **Base técnica e fontes**, dentro do app, mostra o inventário, as 51 especificações, as 16 divergências, as 18 lacunas e a manutenção programada.

## Rodando localmente

Precisa de Node 18+ e de um navegador com WebGL.

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm run typecheck  # TypeScript estrito
npm run build      # gera dist/index.html, um único arquivo autocontido (~1 MB)
```

O build em arquivo único abre direto no navegador, sem servidor. O layout funciona de telas de 400 px a desktop, mas as cenas com muitas peças em modo vidro pedem uma GPU de verdade; em renderização por software a taxa de quadros cai bastante.

## Estrutura

```
src/
  core/      tipos, registro de peças (grafo de relações e dependências), store
  data/      kb.json (base documental), especificações, layout, conteúdo didático
  sim/       cinemática do motor e trem de força, sem dependência de render
  render/    cena, materiais, índice de peças e estados visuais
  systems/   um módulo por sistema (carroceria, motor, transmissão, chassi, fluidos)
  ui/        painéis por modo, busca, ficha da peça, base técnica
```

Cada módulo em `src/systems/` segue o mesmo contrato (`contract.ts`): declara suas peças com ficha e fonte, suas relações e dependências, constrói a geometria e anima a cada quadro. O app descobre os módulos sozinho e sobe mesmo se um estiver ausente.

Convenções: metros; X para a frente, Y para cima, Z para a direita (lado do motorista é Z negativo); origem no solo, no meio do entre-eixos.

## Estado atual

Funcionando: carroceria, motor completo, transmissão completa, fluidos, busca, base técnica e a simulação do trem de força.

Pendências conhecidas:

- As **53 peças do chassi** (suspensão, direção, freios, rodas) já aparecem e se movem, mas ainda **sem ficha técnica** nem relações no registro. Clicar nelas não abre ficha.
- Os modos Oficina e Aprendizado ainda não passaram por uma revisão completa com todos os módulos juntos.
- O motor de partida invade um pouco a região da carcaça da embreagem, e o cabo do acelerador é roteado sem conhecer o chassi.
- A roda fônica 60-2 é ilustrativa.
- **Lacunas a conferir no carro real:** VIN e ano-modelo, cor, versão com ou sem ar-condicionado e direção hidráulica, embreagem por cabo ou hidráulica, e as medidas de discos, tambores e embreagem.

## Aviso

Projeto de estudo, sem vínculo com a Fiat. Fiat e Palio são marcas de seus titulares. A reconstrução 3D é aproximada e não substitui o manual de oficina ou a conferência no veículo.

## Licença

O código é distribuído sob a [licença MIT](LICENSE). Ela cobre o código deste repositório; o conteúdo técnico extraído dos manuais e do catálogo continua pertencendo aos seus titulares e serve aqui como referência de estudo.
