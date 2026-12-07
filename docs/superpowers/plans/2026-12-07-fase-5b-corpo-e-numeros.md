# Fase 5, frente B do HexGym (corpo e números): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da frente B da fase 5. Cada Task é uma issue do milestone "Fase 5: O resto do openGym" (número 7), sub-issue do épico da frente, e um PR para `develop`: uma worktree e uma branch por Task, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** o founder acompanha o corpo e os números no iPhone: registra o peso e as medidas, vê os gráficos do peso, das medidas e de cada exercício, o resumo dos treinos, a atividade do ano, o esforço, o volume da semana e o equilíbrio estrutural, sabe quais músculos estão prontos, recuperando ou cansados, guarda fotos de progresso, gera o relatório, liga o Apple Health e registra o peso pela Siri.

**Arquitetura:** as contas já existem no lib do openGym e já estão no script do motor (`bodyweight.js`, `measurements.js`, `onerm.js`, `recovery.js`, `recovery-view.js`, `muscles.js`, `effort.js`, `per-set.js`, `relative-strength.js`, `structuralBalance.js`, `strength-exercises.js`, `report.js`, `exercise-history.js`, `health-read.js`, `health-connect.js`, `day-photos.js`). O que o app web calcula dentro das telas (`views/Stats.jsx`, `views/Measurements.jsx`, `sheets.jsx`, `components/Heatmap.jsx`) vira leitura pura do HexEngine, em módulos novos de `apple/Packages/HexEngine/JS/` (`body.js`, `numbers.js`, `readiness.js`, `outside.js`), com as ações novas no `actions.js` e o par Swift de cada um. O app ganha a aba Progresso, com uma pasta por assunto, e os gráficos no Swift Charts da Apple, num componente só do app. As leituras pesadas rodam no ator do motor e ficam guardadas pela `revision` do `AppModel` e pelo dia (seção 8.13). O Apple Health entra pelo HealthKit no app, com as decisões de dados no motor.

**Tecnologias:** Swift (`swift-tools-version: 6.2`), SwiftUI, Swift Charts, HealthKit, PhotosUI, App Intents e Swift Testing; JavaScript do motor (Node 22, `node --test` e Vitest do frontend); Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`, seções 5, 6, 7 (o HealthKit e o "registrar peso"), 8.2, 8.3, 8.7 (o prefixo `hexgym-` no HealthKit), 8.12 (o Apple Health), 8.13 (recuperação e gráficos em cache) e 9 (a linha "5. O resto do openGym"). As decisões visuais da fase 1 valem como estão (página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/`), e as das fases 2 e 3 também, menos a troca da escolha 1 abaixo. A paridade é com o openGym que está no script do motor em `develop` no começo de cada Task: hoje o 1.4.3, e o 1.4.6 quando a #166 (o sync de 07/12/2026) entrar. As linhas do openGym citadas aqui são as do 1.4.3; a Task confere se o sync as mudou.

## Escolhas desta frente

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da frente B (Artifact, publicada pela sessão da frente) mostra as telas propostas e, a cada merge, o PR, os prints do simulador e a escolha.

1. **A aba Progresso:** no openGym, "Stats" é uma aba. No HexGym, ela vira a quinta aba, "Progresso" (`chart.xyaxis.line`), no lugar de "Ajustes"; os Ajustes passam a abrir pelo botão de engrenagem no topo do Início, como no openGym, em que os ajustes saem do Home. As abas ficam "Início", "Rotinas", "Exercícios", "Histórico" e "Progresso". Isso troca a escolha 1 da fase 3, porque a barra de abas do iPhone mostra cinco sem esconder nenhuma em "Mais" (Task 6).
2. **O Progresso, de cima para baixo:** os números (Treinos, Este mês, Sequência, Peso em 30 dias, Volume total), a recuperação (quantos músculos prontos, recuperando e cansados), o peso (o gráfico e o ritmo), a atividade dos últimos 12 meses, o progresso dos exercícios, o volume da semana, o esforço (só quando há esforço registrado ou estimável, como no openGym), as medidas, o equilíbrio estrutural, as fotos de progresso e o relatório. Cada cartão é um `HexGlassCard` que abre a tela dele numa `NavigationStack` (Tasks 6 a 14).
3. **Os gráficos:** Swift Charts, num componente só, o `TrendChart`: a linha no accent do tema, a meta tracejada (`RuleMark`), tocar e arrastar mostra o valor e a data (`chartXSelection`), e o eixo Y invertido para o RIR. O intervalo é um `Picker` segmentado da Apple: "1M", "3M", "1A" e "Tudo". Todo gráfico tem o Audio Graph do VoiceOver (`AXChartDescriptorRepresentable`), recurso nativo que o openGym não tem (Task 6).
4. **O peso:** a tela tem o último peso grande (`RollingNumber`), a diferença de 30 dias, o gráfico com a meta, o ritmo semanal com o corredor do openGym ("No ritmo", "Rápido demais", "Devagar"), e as pesagens agrupadas por semana com a média e a diferença. Registrar abre uma folha com a data (`DatePicker`), a entrada de carga do HexDesign (`LoadInput`, de 0,1 em 0,1) e as três últimas pesagens. Apagar é pelo deslizar da linha, com "Desfazer" por 5 segundos, como o Undo do openGym. A meta (`targetW`) e o ritmo (`rateGoal`) ficam num menu da tela (Task 6).
5. **As medidas:** uma tela com a medida escolhida (`Picker`), o último valor, a diferença para o anterior, o gráfico e o histórico; registrar abre uma folha com um campo decimal por medida ligada, na unidade de cada uma; "Gerenciar medidas" liga e desliga as medidas do openGym e cria as próprias, com a unidade. As regras de unidade são as da seção "Body measurements" do `CLAUDE.md`, iguais às do openGym (Task 7).
6. **A atividade:** a grade de 53 semanas por 7 dias em Swift Charts (`RectangleMark`), com quatro tons do accent pelos quartis do próprio período, como o openGym, e a troca "Tempo" e "Volume" gravada no documento (`heatmapMetric`). Tocar num dia com treino abre o detalhe do treino da fase 3 (Task 8).
7. **O progresso de um exercício:** a tela abre pelo cartão do Progresso (com a busca de exercícios que já têm histórico) e pelo detalhe do exercício da fase 2 (o botão "Progresso"). Ela tem as métricas do openGym ("Melhor série", "Por série", "1RM estimado", "Esforço", "Máximo de repetições", "Relativo ao peso"), o gráfico, o melhor do período todo, as últimas cinco sessões e a calculadora de 1RM. A fórmula do 1RM fica nos Ajustes (`oneRmFormula`) (Task 9).
8. **A recuperação sem o corpo:** enquanto a arte do corpo (#100 e #101) espera o `/decide 10`, a recuperação é uma lista em três grupos, "Cansados", "Recuperando" e "Prontos", cada músculo com a barra de fadiga e "Pronto em 18 h"; tocar abre o músculo, com a força estimada e os exercícios dele. A aba "Força" lista os músculos destreinados. Quando a #101 entrar, a Task 16 põe o corpo em cima da lista (Tasks 11 e 16).
9. **O mapa muscular:** a arte do corpo da fase 2 (a base e as máscaras por região da #100, a `BodyFigureView` da #101), tingida pelo nível de cada músculo, e não os desenhos SVG do MuscleMap que o openGym usa (`body-paths.js`): o app tem um corpo só, o mesmo do detalhe do exercício e da primeira abertura. Os 18 músculos do openGym viram regiões pelo `group` do `RegionCatalog` (Task 16).
10. **O Apple Health:** uma seção "Apple Health" nos Ajustes. Ligada, grava os treinos (como `HKWorkout` de fortalecimento tradicional), as pesagens e, além do openGym, a gordura corporal e a cintura das medidas, que o HealthKit tem; os registros levam o prefixo `hexgym-` (seção 8.7). Só vai o que foi registrado a partir do dia em que o Apple Health foi ligado no HexGym: o histórico de antes, o importado e o que o openGym já pode ter gravado não voltam ao Health (seção 8.12). Ler o peso e os batimentos são dois interruptores próprios, desligados por padrão, como no openGym 1.4.3. A tela avisa que quem usa o openGym gravando no Health também vê os treinos em dobro (Task 12).
11. **As fotos de progresso:** o `PhotosPicker` da Apple, até 20 de uma vez, com a data da foto (o EXIF que a Apple já lê); uma grade por data; tocar abre a foto, e "Comparar" põe duas lado a lado com um deslizador. Os arquivos ficam no App Group, fora do documento, que guarda só a referência, como o openGym. Mandar as fotos para o servidor é da frente A (sincronização) (Task 13).
12. **O relatório:** os intervalos do openGym (7 dias, 4 semanas, 3 meses e um período escolhido), montado numa página do app e exportado em PDF pelo `ImageRenderer`, com o `ShareLink` da Apple para salvar ou mandar (Task 14).
13. **A pesagem antes do treino e a Siri:** o ajuste "Pesar antes do treino" é o `weighIn` do openGym (um perfil novo começa desligado; um perfil vindo do openGym sem a chave começa ligado). Ligado, "Começar treino" abre a folha da pesagem, com "Pular". E o atalho "Registrar peso no HexGym", com o valor, pela Siri e pelos Atalhos, no mesmo provedor de atalhos da Siri da fase 3 (Task 15). É o que a escolha 12 da fase 3 deixou para a fase 5.
14. **O que fica fora desta frente:** exportar o CSV do corpo e mandar as fotos ao servidor (frente A); pesar pelo Watch e a sessão de treino do HealthKit no Watch (fase 4); widgets do peso e da recuperação (fase 6); compartilhar o treino como imagem com o mapa muscular (frente C, se ela pegar o compartilhamento; senão, uma Task nova depois da Task 16); o "explorador de músculos" do openGym (`/muscles`), que entra com o corpo, depois da Task 16.

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3 e do levantamento de 07/12/2026.

- **Plataforma e Xcode:** iOS 26 como mínimo, nada só do iOS 27; Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido, nem num comando que só imprime o caminho. Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`, e cada parte só passa se rodou pelo menos um teste, contado por um arquivo (regra da #44). Toda Task diz quanto cada parte cresce, contando os testes que ela lista (um por função no XUnit do `swift test` e na parte `app`; um por `test` ou `it` no Vitest e no `node --test`; um por meta no `engine-load.mjs`). A conta de partida é a de `develop` no começo da Task, e o PR diz a de antes e a de depois e, se o número for outro, por quê. O QA confere a conta, não só o código de saída. Um teste de propriedade do openGym (`sync-merge.property.test.js`, `plates.property.test.js`) que cai de vez em quando roda de novo, e o PR diz se caiu; o `HexEngineTests.timersFireOnceAndCanBeCancelled` também, com a máquina carregada.
- **O código do openGym:** nesta frente, só a Task 4 muda `frontend/`: o `frontend/src/lib/import-csv.js` e o teste dele, o que a #27 pede. Nenhum outro arquivo de `frontend/` muda. As contas que hoje vivem dentro das telas do openGym são copiadas para os módulos do HexEngine, cada uma com o arquivo e as linhas de onde veio num comentário, para o PR de sync com o openGym comparar (seção 8.11). `cd frontend && npm test` continua verde.
- **O script do motor e a trava:** toda mudança em `apple/Packages/HexEngine/JS/` ou no lib muda o script gerado. A Task roda `node scripts/build-hexgym-engine.mjs` e commita o `hexengine.js.deflate` e o `hexengine.js.sha256` juntos. Só gera o script quem tem a trava única das sessões, a ref `refs/hexgym/trava-motor`: pegar com `git update-ref refs/hexgym/trava-motor "$(printf '%s\n' 'fase-5b: #<issue>, PR #<n>' | git hash-object -w --stdin)" ""` (um erro quer dizer que outra sessão tem a trava), ver o dono com `git cat-file -p refs/hexgym/trava-motor`, e soltar com `git update-ref -d refs/hexgym/trava-motor` só depois do merge. Com a trava ocupada, a sessão segue numa Task de tela e tenta de novo no próximo passo natural, sem laço de espera. Por isso as Tasks 1 a 5 vão uma de cada vez, e quem entra depois de outra sessão mexer no motor faz `git merge origin/develop` e gera o script de novo antes do QA.
- **Arquivos de todo mundo:** o `Localizable.xcstrings` (toda Task de tela), o `RootView.swift` (Task 6), o `SettingsView.swift` (Tasks 9, 12 e 15), o `ProgressDestination.swift` (uma linha por Task de tela), o `actions.js` e o `Actions.swift` (Tasks 1, 2 e 5), o `project.pbxproj` e o `apple/Config/HexGym-Info.plist` (Tasks 12, 13 e 15) e o `engine-load.mjs` (Tasks 2 e 3) também mudam nas outras frentes e na fase 3. PRs pequenos, e `git merge origin/develop` antes do QA; se o merge mudar o head, a revisão isolada roda de novo nele.
- **O motor:** um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal. O Swift troca só texto JSON e modelos `Codable` pequenos; o documento fica dentro do JS. As leituras novas seguem o padrão do `workouts.js`: a função pura recebe o documento, o `runtime.js` ganha o invólucro que devolve texto JSON, e o par Swift numa `extension HexEngine` do seu arquivo. Toda leitura que depende do dia recebe o `now` de fora. Um valor fora do que a ação aceita lança `TypeError` e não muda nada.
- **O documento:** toda mudança passa pelo motor, com `draftOf` e `stampChange`, como o `update()` do `store/useStore.js`; as exclusões ficam em `S.deleted` pelo `stampDeletions`, como no openGym, para não voltarem num sync. Nenhuma chave do documento se perde ao ler e gravar. O HexGym não escreve `theme`, `accent` nem `lang`. As fotos e o estado do Apple Health ficam fora do documento, como no openGym.
- **Unidades:** o peso do corpo fica na unidade do perfil, com 0,1; as cargas como no openGym; as medidas guardadas em cm, kg (com 0,001 kg), por cento (0 a 100) ou número puro, mostradas em cm ou in pelo perfil, e os campos próprios na unidade que eles escolheram, que não muda com o perfil. Trocar a unidade do perfil converte o peso, a meta e o ritmo pelo `convertStateUnit` (o `settings.set unit` que o motor já tem).
- **Desempenho (seção 8.13):** nenhuma leitura no `body` de uma `View`; a tela pede ao motor numa `Task`, guarda o resultado pela `revision` do `AppModel` e pelo dia, e mostra o último valor enquanto recalcula. No `jsc` sem JIT, com os 1.040 treinos do `engine-load.mjs`, as metas novas são: o resumo do Progresso em 150 ms, a recuperação em 100 ms e o progresso de um exercício em 100 ms (Tasks 2 e 3). O que só um iPhone de verdade mede vai para a lista do fim da fase.
- **Design system:** toda tela usa o HexDesign (`.hexFont`, `.buttonStyle(.hexPrimary)`, `HexGlassCard`, `hexSecondaryButton`, `HexSpacing`, `@Environment(\.hexPalette)`, `LoadInput`, `RollingNumber`, `SlantedSegments`, `RecordStamp`, `HexHaptic`). Componentes da Apple como vêm: `TabView`, `NavigationStack`, `List`, `Menu`, `Picker`, `DatePicker`, `Toggle`, `.sheet`, `.swipeActions`, `.alert`, `PhotosPicker`, `ShareLink`, `ContentUnavailableView`, Swift Charts. Números em Barlow pelo `.hexFont`, com algarismos tabulares nos eixos e nos valores que mudam.
- **As pegadinhas do iOS 27 (fase 2):** o `confirmationDialog` esconde o Cancelar: usar `.alert`; o `.badge` toma o valor de acessibilidade do botão: usar um selo desenhado; `.accessibilityElement(children: .ignore)` por fora de um `Button` tira a ativação pelo VoiceOver; os traços de acessibilidade não chegam aos botões da barra do UIKit: usar o rótulo.
- **Acessibilidade:** toda tela funciona com Dynamic Type até AX5 (nada cortado; os cartões e os números empilham), VoiceOver (rótulo, valor e ação em cada controle; cada gráfico com o Audio Graph e um resumo falado, por exemplo "Peso, 82,4 kg, 1,2 kg a menos em 30 dias"), Reduzir Movimento, Aumentar Contraste, Reduzir Transparência e Texto em Negrito; alvo de toque de pelo menos 44 pt. A cor nunca é a única pista: o estado da recuperação também vai em texto.
- **Mídias da Gym visual:** nenhuma entra no app, nos prints ou nos vídeos desta frente (seção 8.8). Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações; nada maior que 180 px delas em lugar nenhum; nada novo em `catalogue/media/`. As fotos de progresso dos prints são imagens geradas pelo teste (formas e cores lisas), nunca foto de pessoa.
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova. Swift Charts, HealthKit e PhotosUI são da Apple.
- **Texto para o usuário:** simples e humano, sem travessão; português do Brasil e inglês no catálogo do app (`apple/HexGym/Localizable.xcstrings`); os nomes dos músculos, das medidas, das fórmulas e os textos que o openGym já tem vêm do motor, nos 20 idiomas; os nomes da Apple na grafia da Apple (iPhone, Apple Watch, Apple Health, Saúde, Siri, Atalhos, VoiceOver, Dynamic Type).
- **Prints e vídeo dos PRs:** em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, mostrados no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`. Cada implementador e cada QA cria o seu simulador (`xcrun simctl create "HexGym-<issue>" <tipo do iPhone 18 Pro> <runtime do iOS 27>`) e apaga no fim, sem usar nem desligar o de outra sessão. Prints com `xcrun simctl io <udid> screenshot`; vídeo com `xcrun simctl io <udid> recordVideo --codec h264`, até 15 s e menos de 5 MB. Toda Task de tela tem print em tamanho padrão e em AX5. Nunca um aparelho físico.
- **Abrir o app num estado, para prints e testes:** argumentos de lançamento, como os das fases 1 a 3. A Task 6 cria `-HexGymTab progresso`, `-HexGymProgress <rota>` (abre a tela da rota dentro da aba: `peso`, `medidas`, `exercicio:<id>`, `recuperacao`, `musculo:<slug>`, `esforco`, `volume`, `equilibrio`, `fotos`, `relatorio`), `-HexGymSheet <nome>` (abre uma folha: `pesar`, `medir`, `gerenciar-medidas`) e o documento preparado `corpo` (Task 6). O QA não toca no simulador: ele confere por esses argumentos e pelos documentos preparados.
- **O que só um iPhone de verdade prova:** o Apple Health (a permissão, os treinos e as pesagens no app Saúde, a leitura do peso e dos batimentos), a Siri por voz, as fotos da biblioteca do aparelho, o Audio Graph falado, o desempenho com um histórico grande e o gráfico a 120 Hz. Cada Task diz o que ficou para o aparelho; a lista vai para a versão da fase 5, que junta as três frentes e fica com a sessão principal.
- **Os testes do app:** a parte `app` do `check.mjs` roda o alvo `HexGymTests` (Swift Testing). Lógica de tela que dá para provar sem tela (textos, ordem, decisões, a fala do VoiceOver) vai num tipo pequeno testado ali; o que só a tela prova vai nos prints.
- **Frentes e fases ao mesmo tempo:** a fase 3 ainda tem Tasks abertas (as de tela da #138 à #145), a fase 4 está no plano, e as frentes A e C da fase 5 correm junto, cada uma com a sua sessão. Uma Task que precise mexer num arquivo que um PR aberto de outra sessão mexe espera o merge dele ou faz o merge de `develop` antes do QA. Todo `gh issue list` desta frente leva `--milestone "Fase 5: O resto do openGym"` e a etiqueta da frente, `frente-b`. Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`). Todo `gh` leva `-R lipedesign/HexGym`. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem acompanha o corpo e os números. Cada linha ganhou um teste na Task dona do código.

1. **A unidade trocada no meio:** um perfil em kg com pesagens, meta, ritmo em kg, medidas em cm e um campo próprio em kg passa para lb. O peso, a meta e o ritmo aparecem em lb, as medidas do openGym em in, e o campo próprio continua em kg; um valor de 0,1 lb vai e volta sem perder (os 0,001 kg). Testes nas Tasks 1 e 7.
2. **O dia e o fuso:** uma pesagem lançada para ontem fica no dia de ontem e ao meio-dia no gráfico (`weighInAt`); uma medida registrada às 23h50 fica no dia certo; a semana começa no dia do perfil (`weekStart`); a data do Apple Health no formato "2024-01-15 07:30:00 +0100" é lida igual no Node e no JavaScriptCore; os casos gravados rodam nos três fusos do `check.mjs`. Testes nas Tasks 1, 2, 4 e 5.
3. **O pouco e o nada:** nenhuma pesagem (o ritmo diz que faltam pesagens), uma pesagem só (o gráfico com um ponto), um exercício com uma sessão só (o intervalo curto do openGym), nenhum esforço registrado (o cartão some), nenhum treino (todos os músculos prontos e a força em "sem dados"), todas as medidas desligadas, um campo próprio sem valor, o relatório de um período vazio. Testes nas Tasks 1, 2, 3, 6 a 11 e 14.
4. **Apagar e não voltar:** apagar uma pesagem, uma medida ou um campo próprio deixa a marca em `S.deleted`, e o sync não traz de volta; o "Desfazer" devolve o mesmo registro; o Apple Health tira só o registro `hexgym-` apagado, nunca o que o openGym ou o Watch gravaram, e nunca lê de volta o que o próprio app gravou. Testes nas Tasks 1, 5, 6 e 12.
5. **O histórico grande:** com os 1.040 treinos do `engine-load.mjs`, o resumo, a recuperação e o progresso de um exercício ficam nas metas, e o app não chama o motor de novo a cada redesenho (o cache pela `revision` e pelo dia); abrir o Progresso depois de um treino mostra os números novos. Testes nas Tasks 2, 3, 6 e 8.

## Mapa dos arquivos

```
apple/Packages/HexEngine/JS/
  body.js, body.test.mjs                 o peso e as medidas (Task 1)
  numbers.js, numbers.test.mjs           o resumo, a atividade, os exercícios, o esforço, o volume,
                                         o equilíbrio estrutural e o relatório (Task 2)
  readiness.js, readiness.test.mjs       a recuperação e a força por músculo (Task 3)
  outside.js, outside.test.mjs           o Apple Health e as fotos de progresso (Task 5)
apple/Packages/HexEngine/Sources/HexEngine/
  Body.swift, Numbers.swift, Readiness.swift, Outside.swift
apple/HexGym/
  Progress/                              a aba, o resumo, o cache, as rotas e os gráficos (Tasks 6 e 8)
  Progress/Charts/                       TrendChart, RangePicker, ActivityHeatmap (Tasks 6 e 8)
  Body/                                  o peso (Task 6), as medidas (Task 7), as fotos (Task 13)
  Numbers/                               o exercício (Task 9), o esforço, o volume e o equilíbrio (Task 10)
  Recovery/                              a recuperação (Task 11) e o corpo (Task 16)
  Health/                                o Apple Health (Task 12)
  Report/                                o relatório (Task 14)
  Intents/LogWeightIntent.swift          registrar o peso pela Siri (Task 15)
apple/HexGymTests/                       um arquivo por assunto
docs/hexgym/prints/<issue>/              os prints e os vídeos dos PRs
```

Arquivos de antes que mudam: `apple/Packages/HexEngine/JS/runtime.js` e `actions.js` (Tasks 1, 2, 3 e 5); `Actions.swift` (Tasks 1, 2 e 5); `scripts/hexgym/engine-load.mjs` (Tasks 2 e 3) e `scripts/hexgym/engine-cases.mjs` (Tasks 1 e 4); `frontend/src/lib/import-csv.js` e o teste dele (Task 4); `apple/HexGym/RootView.swift` e `Home/HomeView.swift` (Task 6); `Fixtures/FixtureDocuments.swift` (Task 6); `Library/ExerciseDetailView.swift` (Task 9); `Settings/SettingsView.swift` (Tasks 9, 12 e 15); `History/WorkoutDetailView.swift` da fase 3 (Task 8 abre ele pela atividade); `Workout/` da fase 3, onde o "Começar treino" chama o motor (Task 15); `Intents/` da fase 3 (Task 15); `apple/Config/HexGym-Info.plist`, `apple/Config/HexGym.entitlements` e `apple/HexGym.xcodeproj/project.pbxproj` (Tasks 12, 13 e 15); `apple/HexGym/Localizable.xcstrings` em toda Task de tela.

## Ordem, trilhas e dependências

| Task | O que entrega | Trilha | Depende de |
|---|---|---|---|
| 1 | O peso e as medidas no motor | motor | nenhuma |
| 2 | Os números no motor | motor | 1 |
| 3 | A recuperação no motor | motor | 2 |
| 4 | As datas do Apple Health no motor (#27) | motor | nenhuma |
| 5 | O Apple Health e as fotos no motor | motor | 1 |
| 6 | A aba Progresso e o peso | telas | 1 |
| 7 | As medidas | telas | 6 |
| 8 | O resumo e a atividade | telas | 2, 6 |
| 9 | O progresso de um exercício | telas | 2, 6 |
| 10 | O esforço, o volume da semana e o equilíbrio estrutural | telas | 2, 6 |
| 11 | A recuperação, sem o corpo | telas | 3, 6 |
| 12 | O Apple Health | telas | 5, 6 |
| 13 | As fotos de progresso | telas | 5, 6 |
| 14 | O relatório | telas | 8 |
| 15 | Pesar antes do treino e registrar o peso pela Siri | telas | 6, #144 |
| 16 | O mapa muscular | telas | 10, 11, #101 |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-5b-corpo-e-numeros.md, Task N`. As issues saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`motor`, `dados`, `design-system`, `acessibilidade`), a `frente-b` e `state:todo`, o critério de aceite de cada Task copiado no corpo (o revisor isolado só lê o corpo) e a marca das escolhas recomendadas; cada uma vira sub-issue do épico da frente e entra no Project 6. A #27, que já existe, vira a issue da Task 4. Nas linhas `Depende de:`, o número da Task vira o da issue.

**Duas trilhas, dois implementadores.** A trilha do motor (Tasks 1 a 5) muda `apple/Packages/HexEngine/` e, na 4, o `import-csv.js`; vai uma de cada vez, com a trava. A trilha das telas (Tasks 6 a 16) muda `apple/HexGym/` e começa assim que a Task 1 entrar. As duas nunca mexem nos mesmos arquivos, menos o `Localizable.xcstrings`, que só as telas mexem. A ordem de partida: 1; depois 2 e 6 juntas; 3 e 7; 4 e 8; 5 e 9; quando a trilha do motor acabar, o segundo implementador passa às telas, duas de cada vez entre 10, 11, 12, 13, 14 e 15, com o merge de `develop` antes do QA. A Task 15 espera a #144 da fase 3 (o provedor de atalhos é um só no app). A Task 16 espera a #101, que espera o `/decide 10` do founder.

Ficam fora desta frente, de propósito: o que a escolha 14 lista; a versão da fase 5, que junta as três frentes e fica com a sessão principal; as mídias da Gym visual (seção 8.8); o modo claro.

---

### Task 1: O peso e as medidas no motor

**Depende de:** nenhuma.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 4 e 5, e o `weighIn` da escolha 13.

**Files:**
- Create: `apple/Packages/HexEngine/JS/body.js`, `body.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Body.swift`, `Tests/HexEngineTests/BodyTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas e o `weighIn` no `SETTINGS`), `Actions.swift`, `scripts/hexgym/engine-cases.mjs` (dois casos), o script do motor gerado e os casos gravados

**Interfaces:**
- Consumes (do lib, nenhuma muda): `weeklyWeights`, `weighInAt`, `weightRate`, `rateCorridor`, `rateStatus` (`bodyweight.js`); `MEASUREMENT_FIELDS`, `measurementUnit`, `toMeasurementDisplay`, `fromMeasurementDisplay`, `customMeasurementUnits`, `normalizeMeasurementEntry`, `normalizeMeasurementsState`, `measurementValue`, `enabledMeasurementFields`, `measurementSeries`, `latestMeasurement`, `measurementEntryHasValues`, `sameMeasurementKind`, `zeroIsReading`, `measurementUnitLabel` (`measurements.js`); `convertBodyWeight` (`units.js`); `weekStartOf` e `isoOf` (`format.js`) e o `t` do `i18n-core.js`.
- Produces:
  - JS, em `body.js` e pelo `runtime.js`:
    - `bodyweight(S, { range, now })` → `{ unit, max, latest: { d, w, t } | null, delta30, points: [{ t, d, y }], weeks: [{ key, avg, n, delta, entries: [{ d, w, t, src }] }], goal, goalText: { kind: 'gain' | 'lose' | 'reached', by } | null, rate: { enough, n, perWeek, pct, status }, rateGoal, corridor: { lo, hi } | null }`. `range` em dias (0 é tudo); os pontos pelo `weighInAt`; as semanas pelo `weeklyWeights` com o `weekStartOf(S)`; o `delta30` e o `goalText` como o `Stats.jsx:499-502` e o `Home.jsx:44` e `:216-219`; o `max` é o `bwMax` do `sheets.jsx:272` (700 kg ou 1.500 lb).
    - `measurements(S, { key, range, now })` → `{ unit, fields: [{ key, name, unit, unitLabel, custom, enabled, hasData }], available, key, latest: { d, y } | null, previous: { d, y } | null, delta, points: [{ t, d, y }], entries: [{ d, count, preview: [{ key, name, text }] }] }`. O `available` é o `Measurements.jsx:185-195` (as ligadas mais as que têm dado); sem `key`, a primeira do `available`; o `delta` e o `count` como o `Measurements.jsx:202-205` e `:250`; o `preview` com três campos, como lá.
    - `measurementEntry(S, d)` → `null` ou `{ d, values: { [key]: número na unidade de mostrar | null } }`, para a folha de editar.
  - Ações novas no `actions.js`:
    - `bodyweight.log { d, w, t }`: como o `BwSheet` (`sheets.jsx:313-324`), com data: `w` na unidade do perfil, maior que 0 e até o `max`, arredondado a 0,1; uma pesagem por dia (o mesmo dia troca); o `t` é o da ação. Também serve ao "Desfazer".
    - `bodyweight.delete { d }`: tira a pesagem do dia; um dia sem pesagem lança.
    - `goal.set { targetW }`: número na unidade do perfil, ou `null`.
    - `rateGoal.set { rateGoal }`: `{ dir: 'lose' | 'gain' | 'hold', by: '%' | 'w', lo, hi }` com `lo <= hi`, ou `null`, como o `RateGoalSheet` (`components/WeightRate.jsx:39`).
    - `measurement.save { d, values }`: como o `MeasurementLog` (`Measurements.jsx:33-76`): uma data válida, um registro por data (a mesma data troca), o por cento de 0 a 100, cada valor da unidade de mostrar para a guardada pelo `fromMeasurementDisplay` (os campos próprios com a unidade deles, e o kg com 0,001), `null` tira o campo, e o `normalizeMeasurementsState` no fim. Sem nenhum valor, lança.
    - `measurement.delete { d }`.
    - `measurementField.set { key, enabled }`: liga ou desliga uma medida do openGym em `S.measurementEnabled` (o `null` vira a lista padrão antes), como o `ManageMeasurements` (`Measurements.jsx:116`).
    - `customMeasurement.save { id, name, unit, enabled }`: cria (o `id` vem do Swift) ou muda um campo próprio; o nome sem espaço nas pontas e não vazio; com valores gravados, a unidade só troca dentro do mesmo tipo (`customMeasurementUnits`), e os valores guardados não mudam.
    - `customMeasurement.delete { id }`: tira o campo e os valores dele.
    - `settings.set` passa a aceitar `weighIn` (booleano).
  - Swift, em `Body.swift`: `BodyweightSummary`, `WeighIn`, `WeightWeek`, `WeightRate`, `RateGoal`, `MeasurementsSummary`, `MeasurementField`, `MeasurementEntrySummary`, `MeasurementForm` (`Codable`, `Sendable`); `func bodyweight(range: Int, now: Date) throws -> BodyweightSummary`, `func measurements(key: String?, range: Int, now: Date) throws -> MeasurementsSummary`, `func measurementEntry(day: String) throws -> MeasurementForm?`; os casos `EngineAction.logWeight(day:weight:at:)`, `.deleteWeight(day:)`, `.setWeightGoal(Double?)`, `.setRateGoal(RateGoal?)`, `.saveMeasurement(day:values:)`, `.deleteMeasurement(day:)`, `.setMeasurementField(key:enabled:)`, `.saveCustomMeasurement(id:name:unit:enabled:)`, `.deleteCustomMeasurement(id:)`.

- [ ] **Step 1: Write the failing tests** em `body.test.mjs`, 12 testes, com documentos montados no teste:
  1. `bodyweight` sem pesagem dá `latest: null`, `points: []`, `weeks: []` e `rate.enough: false`;
  2. com pesagens de 60 dias, os pontos do intervalo de 30 dias estão no meio-dia de cada dia (uma pesagem com `t` de outro dia), as semanas começam no `weekStart` do perfil e o `delta30` é o do openGym;
  3. o ritmo com 6 pesagens em 10 dias tem `enough: true` e o `status` do corredor da meta;
  4. `bodyweight.log` troca a pesagem do mesmo dia, arredonda a 0,1 e lança com 0, com mais que o `max` e com data inválida; uma pesagem para ontem fica no dia de ontem;
  5. `bodyweight.delete` deixa a marca em `S.deleted.bodyweight`, e um `bodyweight.log` com o mesmo `d`, `w` e `t` devolve o registro (o "Desfazer");
  6. `goal.set` e `rateGoal.set` gravam e lançam com `lo > hi` e com `dir` desconhecido;
  7. `measurements` sem nada dá as medidas padrão em `fields`, `available` igual às ligadas e nenhum ponto;
  8. num perfil em lb, a cintura gravada em cm aparece em in, o campo próprio em kg continua em kg, e o `measurement.save` de 0,1 lb num campo em lb volta 0,1 lb (Foco da revisão 1);
  9. `measurement.save` troca o registro da mesma data, lança com 101 % e com nenhum valor, e `null` tira o campo;
  10. `measurementField.set` desliga uma medida padrão, e ela continua em `available` quando tem dado;
  11. `customMeasurement.save` cria e muda o nome; com valores, troca cm por in e recusa cm por kg; `customMeasurement.delete` tira o campo e os valores, com a marca em `S.deleted`;
  12. trocar a unidade do perfil de kg para lb pelo `settings.set unit` converte as pesagens, a meta e o ritmo em kg (Foco da revisão 1).
  Em `BodyTests.swift`, 2 testes: o resumo do peso e o das medidas decodificam no JavaScriptCore; `logWeight` e `deleteWeight` mudam o documento.
  Em `engine-cases.mjs`, 2 casos novos: o `weighInAt` de uma pesagem com `t` de outro dia e o `measurementSeries` de 30 dias, nos três fusos (Foco da revisão 2).
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/body.test.mjs` e o comando do pacote do HexEngine com `--filter BodyTests`. Expected: falham.
- [ ] **Step 3: Implement** `body.js`, os invólucros do `runtime.js`, as ações e o `Body.swift`. Cada conta copiada de uma tela do openGym leva o arquivo e as linhas num comentário.
- [ ] **Step 4: Generate and check** Run, com a trava: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/record-engine-cases.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 12 mais os 2 casos, e a `packages` cresce 2 mais os 2 casos em cada fuso do `RecordedCasesTests`, se ele conta um por caso (o PR diz a conta).
- [ ] **Step 5: Commit** "O peso e as medidas no motor".

---

### Task 2: Os números no motor

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 6, 7 e 12.

**Files:**
- Create: `apple/Packages/HexEngine/JS/numbers.js`, `numbers.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Numbers.swift`, `Tests/HexEngineTests/NumbersTests.swift`
- Modify: `runtime.js`, `actions.js` (`balance.override` e os ajustes `heatmapMetric`, `oneRmFormula` e `balanceTemplate`), `Actions.swift`, `scripts/hexgym/engine-load.mjs` (duas metas), o script do motor gerado

**Interfaces:**
- Consumes: `streakWeeks`, `lifetimeVolume`, `sessionVolume`, `workoutDay`, `workoutDuration`, `metricEntriesForExercise`, `bestWeightForEntry`, `completedRepsOf` (`history.js`); `betterWeight`, `isAssisted` (`exercises.js`); `currentDbLoad`, `workoutAs` (`dumbbells.js`); `weekStartOf`, `isoOf`, `weekKey` (`format.js`); `formulaOf`, `FORMULAS`, `FORMULA_NAMES`, `estimate1RM`, `e1rmSeries`, `best1RM` (`onerm.js`); `perSetSessions`, `perSetLines`, `dropOffSet` (`per-set.js`); `maxRepsSeries` (`pyramid.js`); `relativeSeries` (`relative-strength.js`); `exerciseHistory`, `bestSetFor` (`exercise-history.js`); `effortSummary`, `effortWeeks`, `effortHistogram`, `displayScale`, `toScale`, `scaleName`, `HARD_RIR` (`effort.js`); `anchorsByWorkout`, `resolveSetRir` (`recovery.js`); `muscleBalanceWindow`, `loadOfWorkouts`, `loadOfWeeklyPlan`, `rankOf`, `MUSCLE_NAME` (`muscles.js`); `isHardSet` (`effort.js`); `computeBalance`, `classify`, `overrideKey`, `withOverride` (`structuralBalance.js`), `balanceStatusView` (`structuralBalance-view.js`), os modelos de `structuralBalanceTemplates.js`; `reportData` (`report.js`); `weeklyWeights` (`bodyweight.js`); `exerciseNameFor`, `keyOf` (`session.js`).
- Produces:
  - JS, em `numbers.js`:
    - `progressSummary(S, { now })` → `{ unit, tiles: { workouts, thisMonth, streakWeeks, weight30: { delta, tone } | null, lifetimeVolume }, readiness: null, hasEffort, lastMeasurement: { d, count } | null, weightCard: { latest, points } }`, os números do `Stats.jsx:730-738` (o "Este mês" do `:504`, a cor do peso pela meta, como o `bwDeltaColor`). O `readiness` fica `null` aqui e a Task 3 preenche.
    - `activity(S, { metric, now })` → `{ metric, from, to, weeks: [[{ d, level, value, keys }]] }`, 53 colunas de 7 dias até hoje, o `level` de 0 a 4 pelos quartis do período e os dias de folga com nota marcados, como o `components/Heatmap.jsx:35-38`; `keys` são as chaves dos treinos do dia (as do `workouts.js`).
    - `exercisesWithHistory(S, { query })` → `[{ id, name, sessions, last }]`, do mais recente para o mais antigo, com a busca pelo nome no idioma do motor.
    - `exerciseProgress(S, { exId, metric, range, now })` → `{ metrics: [ ... ], metric, unit, points: [{ t, d, y, m }], series: [{ label, points }], best: { y, d, text } | null, current, rangeTooShort, sessions: [{ key, d, lines: [texto] }] }`. As métricas são `top`, `perSet`, `e1rm`, `effort`, `maxReps` e `relative`, só as que o exercício tem dados para mostrar; as contas são as do `Stats.jsx:509-722` (o `metricDataOf`, o `currentOf`, a base relativa, o `rangeTooShort` e o `m` do esforço no ponto); o `best` olha o período todo; as sessões são as cinco últimas do `exerciseHistory`, com o recorde marcado.
    - `oneRepMax({ w, r, rir, formula })` → `{ estimate, formulas: [{ key, name, estimate }] }`, a calculadora do `sheets.jsx:1074`.
    - `effort(S, { days, now })` → `{ scale, summary, weeks, histogram, show }`, o `EffortCard` (`Stats.jsx:370`), com o cache do `resolve` por série dentro de uma chamada, como lá.
    - `weeklyVolume(S, { window, weekOffset, hard, now })` → `{ window, label, rows: [{ slug, name, done, planned, pct, fill }], untrained: [{ slug, name }] }`, o "Muscle balance" e o "Weekly muscle volume" (`Stats.jsx:165-362` e `:452`).
    - `structuralBalance(S, { template })` → `{ template, templates: [{ key, name }], roles: [{ roleId, name, exerciseName, current, actualPct, targetPct, status, statusText, needsBodyweight, needsAnchor, isOverridden }] }`, o `StructuralBalance.jsx`.
    - `report(S, { range, from, to, now })` → o `reportData` com os nomes resolvidos e os números já em texto onde o `ReportSheet.jsx` monta texto.
  - Ações: `balance.override { roleId, exerciseId }` (com `null` volta ao do modelo), e o `settings.set` aceita `heatmapMetric` (`'time'` ou `'vol'`), `oneRmFormula` (uma chave de `FORMULAS` ou `'weighted'`) e `balanceTemplate` (um modelo de `structuralBalanceTemplates.js`).
  - Swift, em `Numbers.swift`: os tipos `Codable` de cada leitura (`ProgressSummary`, `ActivityGrid`, `ExerciseWithHistory`, `ExerciseProgress`, `OneRepMax`, `EffortSummary`, `WeeklyVolume`, `StructuralBalance`, `ProgressReport`) e uma função por leitura, com o `now: Date`; o caso `EngineAction.overrideBalance(roleId:exerciseId:)`.
  - `engine-load.mjs`: as metas `PROGRESS_MS = 150` (o `progressSummary` mais o `activity`) e `EXERCISE_MS = 100` (o `exerciseProgress` do exercício com mais sessões, na métrica `e1rm`, intervalo "Tudo"), com os 1.040 treinos (Foco da revisão 5).

- [ ] **Step 1: Write the failing tests** em `numbers.test.mjs`, 12 testes:
  1. `progressSummary` sem treino dá zeros, `weight30: null` e `hasEffort: false`;
  2. com o documento de demonstração, os números batem com as funções do lib (`streakWeeks`, `lifetimeVolume`) e o "Este mês" conta só o mês de `now`;
  3. `activity` tem 53 colunas de 7 dias, termina em hoje, começa no `weekStart` do perfil, e os níveis são os quartis do período nas duas métricas;
  4. um treino que passa da meia-noite conta no dia em que começou (Foco da revisão 2);
  5. `exercisesWithHistory` vem do mais recente para o mais antigo e acha pelo nome em pt-BR;
  6. `exerciseProgress` do supino: `top` e `e1rm` dão um ponto por sessão, o `best` olha o período todo e o `rangeTooShort` vale com uma sessão só (Foco da revisão 3);
  7. num exercício assistido, a carga menor é a melhor; num cardio, a métrica oferecida é a de velocidade e não a de 1RM;
  8. `oneRepMax` dá o `estimate1RM` da fórmula do perfil e a lista das oito fórmulas;
  9. `effort` sem esforço registrado nem estimável dá `show: false`; com RIR, a semana e o histograma batem com o `effort.js`;
  10. `weeklyVolume` da semana atual compara feito com planejado, deixa de fora o 0 de 0 e lista os músculos não treinados;
  11. `structuralBalance` dá o status de cada papel, e `balance.override` troca o exercício de um papel e volta com `null`;
  12. `report` de um período sem treino dá os totais em zero e as listas vazias.
  Em `NumbersTests.swift`, 2 testes: o resumo, a atividade e o progresso de um exercício decodificam no JavaScriptCore; `overrideBalance` muda o documento.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/numbers.test.mjs` e o comando do pacote com `--filter NumbersTests`. Expected: falham.
- [ ] **Step 3: Implement** `numbers.js`, os invólucros, a ação, os ajustes, o `Numbers.swift` e as duas metas do `engine-load.mjs`.
- [ ] **Step 4: Generate and check** Run, com a trava: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 12, a `load` cresce 2 e a `packages` cresce 2. O PR traz a tabela do `engine-load.mjs`.
- [ ] **Step 5: Commit** "Os números no motor: o resumo, a atividade, os exercícios, o esforço, o volume e o equilíbrio".

---

### Task 3: A recuperação no motor

**Depende de:** Task 2.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 8.

**Files:**
- Create: `apple/Packages/HexEngine/JS/readiness.js`, `readiness.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Readiness.swift`, `Tests/HexEngineTests/ReadinessTests.swift`
- Modify: `runtime.js`, `numbers.js` (o `readiness` do `progressSummary`), `scripts/hexgym/engine-load.mjs` (a meta), o script do motor gerado

**Interfaces:**
- Consumes: `fatigueOf`, `strengthOf`, `FATIGUE_STATES`, `LB_TO_KG` (`recovery.js`); `fatigueStateOf`, `fatigueRecoveryMs`, `fmtRecoveryIn`, `FATIGUE_READY_BELOW`, `FATIGUE_RECOVERING_BELOW` (`recovery-view.js`); `MUSCLES`, `MUSCLE_NAME`, `levelsOf` (`muscles.js`); `strengthExerciseRowsForMuscle` (`strength-exercises.js`); `bodyweightKgOf` (`structuralBalance.js`); o `t`.
- Produces:
  - JS, em `readiness.js`:
    - `readiness(S, { now })` → `{ counts: { ready, recovering, fatigued }, muscles: [{ slug, name, fatigue, state, stateText, recoveryIn, toReadyMs, strength, detrained, sets90, weeksSince }], fatigueLevels, strengthLevels }`. A fadiga pelo `fatigueOf` com o `bodyweightKg` e a `unit` do perfil, como o `Stats.jsx:157`; o estado pelo `fatigueStateOf`; o "Pronto em 18 h" pelo `fatigueRecoveryMs` e o `fmtRecoveryIn`; a força pelo `strengthOf`; o `sets90` e o `weeksSince` como o `Stats.jsx:49` e `:104`; os níveis para o mapa (os `FATIGUE_LEVELS` e `STRENGTH_LEVELS` do `Stats.jsx:65-79`, copiados) pelo `levelsOf`. A lista vem em grupos: cansados, recuperando e prontos, e dentro de cada um pela fadiga, da maior para a menor.
    - `muscleDetail(S, slug, { now })` → `{ slug, name, fatigue, state, stateText, recoveryIn, strength, exercises: [{ id, name, est, estDate, primary, decay, current }] }`, com as linhas do `strengthExerciseRowsForMuscle`; um `slug` desconhecido lança.
    - O `progressSummary` da Task 2 passa a trazer `readiness: { ready, recovering, fatigued }`.
  - Swift, em `Readiness.swift`: `Readiness`, `MuscleReadiness`, `MuscleDetail`, `MuscleStrengthRow` (`Codable`); `func readiness(now: Date) throws -> Readiness`, `func muscleDetail(_ slug: String, now: Date) throws -> MuscleDetail`.
  - `engine-load.mjs`: a meta `READINESS_MS = 100` (o `readiness` com os 1.040 treinos), que troca a linha "fatigue (só para registro)".

- [ ] **Step 1: Write the failing tests** em `readiness.test.mjs`, 6 testes:
  1. sem treino, os 18 músculos estão prontos, com fadiga 0, e a força está "sem dados" (Foco da revisão 3);
  2. 36 horas depois de um treino de pernas, o quadríceps está cansado ou recuperando com o "Pronto em" do `fatigueRecoveryMs`, e o bíceps está pronto;
  3. a ordem: os cansados primeiro, depois recuperando e prontos, e cada grupo pela fadiga;
  4. num perfil em lb, a fadiga é a mesma do perfil em kg com os mesmos treinos convertidos;
  5. `muscleDetail` do peitoral traz as linhas de força do supino e lança com um `slug` desconhecido;
  6. o `progressSummary` traz as três contas da recuperação.
  Em `ReadinessTests.swift`, 1 teste: a recuperação e o detalhe decodificam no JavaScriptCore.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/readiness.test.mjs` e o comando do pacote com `--filter ReadinessTests`. Expected: falham.
- [ ] **Step 3: Implement** `readiness.js`, os invólucros, o `Readiness.swift` e a meta.
- [ ] **Step 4: Generate and check** Run, com a trava: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 6, a `load` cresce 1 e a `packages` cresce 1.
- [ ] **Step 5: Commit** "A recuperação e a força por músculo no motor".

---

### Task 4: As datas do Apple Health no motor (#27)

**Depende de:** nenhuma. Combinar com a frente A, que toca a importação: esta Task muda só a leitura da data.

**Files:**
- Modify: `frontend/src/lib/import-csv.js` (a leitura da data do `parseBodyweight` e do XML do Apple Health, perto da linha 866), `frontend/src/lib/import-csv.test.js`
- Modify: `scripts/hexgym/engine-cases.mjs` (um caso), o script do motor gerado e os casos gravados

**Interfaces:**
- Produces: a data "2024-01-15 07:30:00 +0100" do Apple Health lida por partes (ano, mês, dia, hora, minuto, segundo e o deslocamento do fuso) num número em ms, sem o `new Date(texto)` que o JavaScriptCore não entende. O resultado é o mesmo que o V8 dá hoje para toda data nesse formato; uma data fora do formato cai no mesmo caminho de antes. É uma mudança pequena, escrita para poder ser proposta ao openGym.

- [ ] **Step 1: Write the failing tests:** em `import-csv.test.js`, 1 teste que lê um XML com três registros de peso nesse formato (fuso +0100, -0300 e +1300) e confere os dias e os ms, e que falha quando o `Date` não entende o formato (o teste troca o `Date.parse` por um que devolve `NaN` para esse texto, como o JavaScriptCore); em `engine-cases.mjs`, 1 caso com o `parseBodyweight` desse XML, nos três fusos (Foco da revisão 2).
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/import-csv.test.js`. Expected: o teste novo falha.
- [ ] **Step 3: Implement** a leitura por partes.
- [ ] **Step 4: Generate and check** Run, com a trava: `cd frontend && npm test && cd .. && node scripts/build-hexgym-engine.mjs && node scripts/hexgym/record-engine-cases.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 1 (o teste do lib roda contra o script) mais o caso, e a `packages` cresce o caso em cada fuso. O `webGlobalsTheEngineDoesNotHaveYet` (`HexEngineTests.swift:98`) não muda: ele prende o `URL`, o `fetch` e companhia, que são a #26.
- [ ] **Step 5: Commit** "A importação lê as datas do Apple Health também no JavaScriptCore".

---

### Task 5: O Apple Health e as fotos no motor

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 10 e 11.

**Files:**
- Create: `apple/Packages/HexEngine/JS/outside.js`, `outside.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Outside.swift`, `Tests/HexEngineTests/OutsideTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas), `Actions.swift`, o script do motor gerado

**Interfaces:**
- Consumes: `healthRecords`, `planSync`, `recordKey`, `goneIds` (`health-connect.js`); `mergeWeighIns`, `mergeHeartRate`, `isOwnRecord` (`health-read.js`); `MEASUREMENT_FIELDS`, `measurementValue` (`measurements.js`); `dayPhotosOf`, `addDayPhoto`, `removeDayPhoto`, `restoreDayPhoto`, `workoutOn`, `fileProgressPhoto` (`day-photos.js`); o `MediaRef` de `media-refs.js`; `exerciseNameFor`.
- Produces:
  - JS, em `outside.js`:
    - `healthPlan(S, { written, since, now })` → `{ sessions: [...], weights: [...], body: [...], remove: { sessions: [id], weights: [id], body: [id] }, written }`, os nomes do `planSync` do openGym. Os registros saem do `healthRecords` do openGym (`health-connect.js:139`), com os ids trocados de `opengym-` para `hexgym-` (`hexgym-w-<id>`, `hexgym-bw-<dia>`) e mais um tipo, `body`: a gordura corporal e a cintura das medidas (`hexgym-bf-<dia>` em por cento, `hexgym-wc-<dia>` em cm, às 08:00 do dia, como o `weightRecord`). Só entra o que tem o dia igual ou depois de `since` (o dia em que o Apple Health foi ligado), e nunca uma pesagem com `src` (escolha 10). O `planSync` (`:193`) decide o que gravar e o que tirar das sessões e das pesagens, com o `goneIds` (`:172`) trocado para o prefixo `hexgym-`: só sai do Health o que o documento marca como apagado (Foco da revisão 4). O `planSync` só conhece `session` e `weight`, então o `body` passa por uma passada própria no mesmo molde, com o `recordKey` e o `k: 'body'`, e sai do Health quando a medição do dia está marcada como apagada em `S.deleted`. `written` é o mapa que o app guarda fora do documento.
    - `photos(S)` → `[{ d, items: [{ hash, ext, where: 'workout' | 'day', key? }] }]`, do mais novo para o mais antigo, como o `progressPhotosOf` e o `groupByDate` do `ProgressPhotos.jsx:43-59` (copiados, com a fonte no comentário).
  - Ações novas:
    - `health.weighIns { records, src: 'ah', seen }` → `result: { seen, added }`: o `mergeWeighIns` (no máximo uma por dia, de 20 a 400 kg, a digitada vence), depois de tirar os registros do próprio app pelo `isOwnRecord` ampliado ao prefixo `hexgym-` e ao `app.hexgym`.
    - `health.heartRate { key, samples, src: 'ah' }`: o `mergeHeartRate` no treino da chave.
    - `photo.add { d, ref }` → `result: { where }`, o `fileProgressPhoto` com o `canDay` verdadeiro (`'workout'`, `'day'`, `'no-room'`, `'dup'` ou `'invalid'`); `photo.remove { hash }`; `photo.restore { hash, d }`, para o "Desfazer".
  - Swift, em `Outside.swift`: `HealthPlan`, `HealthRecord` (com `kind`, `id`, `start`, `end`, `title`, `notes`, `kg`, `percent`, `cm`), `PhotoDay`, `PhotoItem`, `MediaRef` (`Codable`); `func healthPlan(written: [String: HealthWritten], since: String, now: Date) throws -> HealthPlan`, `func photos() throws -> [PhotoDay]`; os casos `EngineAction.healthWeighIns(records:seen:)`, `.healthHeartRate(key:samples:)`, `.addPhoto(day:ref:)`, `.removePhoto(hash:)`, `.restorePhoto(hash:day:)`.

- [ ] **Step 1: Write the failing tests** em `outside.test.mjs`, 9 testes:
  1. `healthPlan` com `since` de hoje não manda o treino de ontem nem a pesagem de ontem, e manda os de hoje com o prefixo `hexgym-`;
  2. uma pesagem com `src: 'ah'` nunca vai;
  3. a gordura corporal e a cintura de uma medida de hoje vão como `body`, em por cento e em cm, também num perfil em lb;
  4. um treino apagado (em `S.deleted.workouts`) e já gravado sai em `remove`; um treino só ausente do documento não sai (Foco da revisão 4);
  5. um treino mudado depois de gravado volta a ser gravado (o `recordKey` mudou);
  6. `health.weighIns` junta uma por dia, recusa 15 kg e 450 kg, deixa a digitada no lugar e descarta os registros `hexgym-` e `opengym-`;
  7. `health.heartRate` grava os batimentos no treino da chave;
  8. `photo.add` num dia com treino vai para o treino; no sétimo do mesmo treino, vai para o dia; a mesma foto de novo dá `'dup'`;
  9. `photos` agrupa por dia, do mais novo para o mais antigo, e `photo.remove` seguido de `photo.restore` devolve a foto.
  Em `OutsideTests.swift`, 2 testes: o plano do Health e as fotos decodificam no JavaScriptCore; `addPhoto` e `healthWeighIns` mudam o documento.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/outside.test.mjs` e o comando do pacote com `--filter OutsideTests`. Expected: falham.
- [ ] **Step 3: Implement** `outside.js`, os invólucros, as ações e o `Outside.swift`.
- [ ] **Step 4: Generate and check** Run, com a trava: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 9 e a `packages` cresce 2.
- [ ] **Step 5: Commit** "O Apple Health e as fotos de progresso no motor".

---

### Task 6: A aba Progresso e o peso

**Depende de:** Task 1. Faz o merge de `develop` depois da #141 da fase 3, que muda a aba Histórico no mesmo `RootView.swift`.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 1, 2, 3 e 4.

**Files:**
- Create: `apple/HexGym/Progress/ProgressView.swift` (a aba, com os cartões que já têm dados: o peso e o das medidas, que abre o lugar da Task 7), `ProgressRoute.swift` (o `enum` das rotas: `weight`, `measurements`, `exercise(String)`, `recovery`, `muscle(String)`, `effort`, `volume`, `balance`, `photos`, `report`), `ProgressDestination.swift` (uma linha por rota; as rotas das Tasks seguintes abrem um `ContentUnavailableView` "Em breve" até a Task delas trocar a linha), `ProgressCache.swift`
- Create: `apple/HexGym/Progress/Charts/TrendChart.swift`, `RangePicker.swift`
- Create: `apple/HexGym/Body/WeightView.swift`, `WeighInSheet.swift`, `WeightGoalSheet.swift`, `WeightModel.swift`
- Create: `apple/HexGymTests/WeightModelTests.swift`, `ProgressCacheTests.swift`
- Modify: `apple/HexGym/RootView.swift` (a aba Progresso no lugar de Ajustes, o `RootTab.progress = "progresso"`, `-HexGymTab progresso`, `-HexGymProgress`, `-HexGymSheet`), `apple/HexGym/Home/HomeView.swift` (o botão de engrenagem que abre os Ajustes numa folha), `apple/HexGym/Fixtures/FixtureDocuments.swift` (o documento `corpo`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.bodyweight(range:now:)`, `engine.measurements(key:range:now:)`, `AppModel.perform(.logWeight(…))` e as outras ações do peso, `AppModel.revision`, `engine.settings()`.
- Produces:
  - `struct TrendPoint: Identifiable, Equatable { let date: Date; let value: Double; let mark: Double? }`, `struct TrendSeries { let label: String; let points: [TrendPoint] }` e `struct TrendChart: View`, com `init(points: [TrendPoint], series: [TrendSeries] = [], goal: Double? = nil, invert: Bool = false, unit: String, summary: String, format: @escaping (Double) -> String)`: a linha e os pontos no accent, a meta tracejada, a seleção por toque e arraste com o valor e a data num balão de vidro, o eixo Y invertido quando `invert`, e o `AXChartDescriptorRepresentable` com o `summary`. Um ponto só aparece como um ponto com o valor; nenhum ponto não desenha o gráfico (quem chama mostra o vazio).
  - `enum ProgressRange: Int, CaseIterable { case month = 30, quarter = 90, year = 365, all = 0 }` e `struct RangePicker: View` (o `Picker` segmentado "1M", "3M", "1A", "Tudo").
  - `@MainActor final class ProgressCache`: `func value<T>(_ key: String, revision: Int, day: String, load: @Sendable () async throws -> T) async rethrows -> T`, que guarda o último resultado por chave e só chama o motor de novo quando a `revision` ou o dia mudam (Foco da revisão 5). Fica no ambiente, criado no `RootTabs`.
  - `WeightView`: o último peso (`RollingNumber`), a diferença de 30 dias com a cor da meta e o texto ("Faltam 2,4 kg para a meta"), o `RangePicker`, o `TrendChart` com a meta, o ritmo ("Perdendo 0,4 kg por semana, no ritmo", ou "Registre mais pesagens para ver o ritmo"), e a `List` das semanas, cada uma com a média e a diferença, com as pesagens dentro; deslizar apaga, com o "Desfazer" num aviso de 5 s; na barra, "Registrar" (`plus`) e o menu "Meta" e "Ritmo". Sem pesagem, o `ContentUnavailableView` "Nenhuma pesagem ainda" com "Registrar peso".
  - `WeighInSheet`: a data (`DatePicker`, até hoje), o `LoadInput` de 0,1 em 0,1 na unidade do perfil, começando no último peso, as três últimas pesagens e "Salvar". Lida também pela Task 15.
  - `WeightGoalSheet`: a meta em kg ou lb (com "Sem meta") e o ritmo do openGym (perder, ganhar ou manter; por cento ou peso; de e até).
  - `struct WeightModel`: os textos da tela, da diferença, da meta, do ritmo, das semanas e a fala do VoiceOver ("Peso, 82,4 quilos, 1,2 quilo a menos em 30 dias"), no idioma do aparelho.
  - O `ProgressView` mostra, nesta Task, o cartão do peso (o último peso, a diferença e um `TrendChart` pequeno de 30 dias, sem eixos) e o das medidas (a última medição e quantas medidas ela tem); as outras Tasks põem os seus cartões nele.
  - O documento `corpo`: o `semana-ppl` mais 180 dias de pesagens (uma a cada dois ou três dias, descendo devagar), uma meta e um ritmo, e 8 medições com cintura, quadril, braço, gordura corporal e dois campos próprios ("Massa muscular", em kg, e "Passos", sem unidade).

- [ ] **Step 1: Write the failing tests** em `WeightModelTests.swift`, 5 testes: os textos da diferença e da meta nos dois idiomas e nas duas unidades; o texto do ritmo nos quatro estados e no "faltam pesagens"; a fala do VoiceOver; com o motor de verdade e o `corpo`, registrar e apagar uma pesagem mudam a lista, e o "Desfazer" devolve; sem pesagem, o estado vazio. Em `ProgressCacheTests.swift`, 2 testes: a mesma `revision` e o mesmo dia não chamam o `load` de novo; uma `revision` nova ou o dia seguinte chamam.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a aba, o cache, os gráficos, as rotas e o peso. Os Ajustes continuam iguais, só abrem de outro lugar.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 7.
- [ ] **Step 5: Prints e vídeo**: o Progresso com o `corpo`; o peso no intervalo de 3 meses e de 1 ano, com a seleção num ponto; a folha de registrar; a meta e o ritmo; o peso vazio (`vazio`); o Início com a engrenagem e os Ajustes abertos por ela; o peso e o Progresso em AX5; o peso no Ultravioleta e no Cobre. Um vídeo registrando uma pesagem e apagando com "Desfazer".
- [ ] **Step 6: Commit** "A aba Progresso e o peso".

Fica para o aparelho: o arraste no gráfico a 120 Hz e o Audio Graph falado.

---

### Task 7: As medidas

**Depende de:** Task 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 5.

**Files:**
- Create: `apple/HexGym/Body/MeasurementsView.swift`, `MeasurementSheet.swift`, `ManageMeasurementsView.swift`, `MeasurementsModel.swift`
- Create: `apple/HexGymTests/MeasurementsModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `measurements`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.measurements(key:range:now:)`, `engine.measurementEntry(day:)`, as ações das medidas, `TrendChart`, `RangePicker`, `ProgressCache`.
- Produces:
  - `MeasurementsView`: o `Picker` da medida (do `available`), o último valor com a unidade, a diferença para o anterior ("−1,5 cm desde 12 de nov."), o `RangePicker` (o padrão é "3M", como o openGym), o `TrendChart` e a `List` das medições, cada uma com a data, quantas medidas e as três primeiras; tocar abre a folha de editar; deslizar apaga, com o "Desfazer". Na barra, "Registrar" (`plus`) e "Gerenciar medidas". Sem medição, o `ContentUnavailableView` "Nenhuma medida ainda".
  - `MeasurementSheet`: a data e um campo decimal (`TextField` com o teclado decimal, no idioma do aparelho) por medida ligada, com a unidade ao lado; o por cento recusa mais que 100; "Salvar" fica desligado sem nenhum valor.
  - `ManageMeasurementsView`: as medidas do openGym com um `Toggle` cada, e "Suas medidas", os campos próprios, com "Adicionar medida" (o nome e a unidade num `Picker`: cm, in, %, kg, lb ou "Sem unidade"); com valores gravados, o `Picker` só mostra as unidades do mesmo tipo e explica "Para outro tipo de medida, crie uma nova." Apagar um campo próprio pede um `.alert` ("Apagar Massa muscular? Os valores dela saem de todas as medições.").
  - `struct MeasurementsModel`: os textos, a conversão do texto digitado para número no idioma do aparelho e a fala do VoiceOver.

- [ ] **Step 1: Write the failing tests** em `MeasurementsModelTests.swift`, 5 testes: o texto digitado "82,5" em pt-BR e "82.5" em inglês viram 82,5, e "abc" não vira número; a diferença e a data nos dois idiomas; num perfil em lb, a cintura aparece em in e a "Massa muscular" continua em kg (Foco da revisão 1); com o motor de verdade e o `corpo`, salvar e apagar uma medição mudam a lista; com todas as medidas desligadas e sem campo próprio, a folha diz para ligar uma medida em "Gerenciar medidas" (Foco da revisão 3).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela, a folha e o gerenciar.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints**: as medidas com a cintura e com a "Massa muscular"; a folha de registrar; o gerenciar com um campo próprio; o alerta de apagar o campo; o vazio; a tela e a folha em AX5.
- [ ] **Step 6: Commit** "As medidas: registrar, ver e gerenciar".

---

### Task 8: O resumo e a atividade

**Depende de:** Tasks 2 e 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2 e 6.

**Files:**
- Create: `apple/HexGym/Progress/SummaryTiles.swift`, `apple/HexGym/Progress/Charts/ActivityHeatmap.swift`, `apple/HexGym/Progress/SummaryModel.swift`
- Create: `apple/HexGymTests/SummaryModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressView.swift` (os números no topo e a atividade, na ordem da escolha 2), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.progressSummary(now:)`, `engine.activity(metric:now:)`, `AppModel.perform(.setSetting(key: "heatmapMetric", …))` (o caso dos ajustes que o `Actions.swift` já tem), o `WorkoutDetailView` da fase 3 (#141), `ProgressCache`.
- Produces:
  - `SummaryTiles`: cinco números em `RollingNumber` (Treinos, Este mês, Sequência em semanas, Peso em 30 dias com a cor da meta, Volume total com a unidade), numa grade que vira uma coluna em AX3 ou maior.
  - `ActivityHeatmap`: a grade de 53 por 7 em Swift Charts (`RectangleMark`), com quatro tons do accent e um quinto vazio, os meses no eixo de cima, o `Picker` "Tempo" e "Volume" gravado no documento, e a legenda "Menos" e "Mais". Tocar num dia com um treino abre o detalhe dele; com mais de um, um `Menu` com os treinos do dia. O VoiceOver lê por semana ("Semana de 3 de nov., 3 treinos").
  - `struct SummaryModel`: os textos dos números (o volume em t ou em mil lb a partir de 10.000), a fala de cada um e a da semana da atividade.

- [ ] **Step 1: Write the failing tests** em `SummaryModelTests.swift`, 4 testes: os textos dos números nos dois idiomas e nas duas unidades; a fala da semana; o resumo sem treino dá zeros e "Sem pesagem" (Foco da revisão 3); com o motor de verdade e o `semana-ppl`, a atividade termina em hoje e o dia de um treino tem a chave dele.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** os números, a atividade e a ordem do Progresso.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: o Progresso inteiro com o `corpo` (em duas ou três telas), a atividade em "Tempo" e em "Volume", o vazio, e o Progresso em AX5.
- [ ] **Step 6: Commit** "O resumo e a atividade do ano no Progresso".

Fica para o aparelho: o Progresso abrindo com um histórico grande (a meta da seção 8.13).

---

### Task 9: O progresso de um exercício

**Depende de:** Tasks 2 e 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 7.

**Files:**
- Create: `apple/HexGym/Numbers/ExerciseProgressView.swift`, `ExercisePickerView.swift`, `OneRepMaxSheet.swift`, `ExerciseProgressModel.swift`
- Create: `apple/HexGymTests/ExerciseProgressModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `exercise`), `apple/HexGym/Progress/ProgressView.swift` (o cartão "Exercícios", com os três de sessão mais recente), `apple/HexGym/Library/ExerciseDetailView.swift` (o botão "Progresso", quando há histórico), `apple/HexGym/Settings/SettingsView.swift` (a linha "Fórmula do 1RM"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.exercisesWithHistory(query:)`, `engine.exerciseProgress(exId:metric:range:now:)`, `engine.oneRepMax(…)`, `AppModel.perform(.setSetting(key: "oneRmFormula", …))`, `TrendChart`, `RangePicker`, `ProgressCache`.
- Produces:
  - `ExercisePickerView`: a lista com busca (`.searchable`) dos exercícios com histórico, cada um com o número de sessões e a última data.
  - `ExerciseProgressView`: o nome, o `Picker` das métricas que o exercício tem, o `RangePicker` (o padrão é "Tudo", como o openGym), o "Melhor" do período todo com o `RecordStamp`, o `TrendChart` (com as linhas por série na métrica "Por série", até cinco, e o esforço como intensidade do ponto), o aviso do intervalo curto, as cinco últimas sessões (tocar abre o detalhe do treino) e o botão "Calcular 1RM".
  - `OneRepMaxSheet`: a carga (`LoadInput`), as repetições (`RepsInput`) e, quando o perfil usa, o esforço (`EffortInput`), e o 1RM estimado grande, com as oito fórmulas embaixo e a do perfil marcada.
  - A linha "Fórmula do 1RM" nos Ajustes, um `Picker` com os nomes do motor.
  - `struct ExerciseProgressModel`: os textos, o nome de cada métrica e a fala do gráfico ("1RM estimado do supino reto, de 80 para 92,5 kg em 6 meses, melhor 95 kg em 2 de out.").

- [ ] **Step 1: Write the failing tests** em `ExerciseProgressModelTests.swift`, 4 testes: os nomes das métricas e a fala do gráfico nos dois idiomas; com uma sessão só, o aviso do intervalo curto (Foco da revisão 3); com o motor de verdade e o `semana-ppl`, a lista de exercícios vem do mais recente e o supino tem as métricas `top`, `perSet` e `e1rm`; a calculadora com 100 kg e 5 repetições dá o valor do Epley.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a busca, a tela, a calculadora, o botão no detalhe e a linha dos Ajustes.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a busca; o supino em "1RM estimado" e em "Por série"; um exercício com uma sessão; a calculadora; o detalhe do exercício com o botão; a tela em AX5.
- [ ] **Step 6: Commit** "O progresso de cada exercício e a calculadora de 1RM".

---

### Task 10: O esforço, o volume da semana e o equilíbrio estrutural

**Depende de:** Tasks 2 e 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 2.

**Files:**
- Create: `apple/HexGym/Numbers/EffortView.swift`, `WeeklyVolumeView.swift`, `StructuralBalanceView.swift`, `NumbersModel.swift`
- Create: `apple/HexGymTests/NumbersModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (as rotas `effort`, `volume` e `balance`), `apple/HexGym/Progress/ProgressView.swift` (os três cartões), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.effort(days:now:)`, `engine.weeklyVolume(window:weekOffset:hard:now:)`, `engine.structuralBalance(template:)`, `AppModel.perform(.overrideBalance(…))`, `AppModel.perform(.setSetting(key: "balanceTemplate", …))`, `TrendChart`, `ProgressCache`.
- Produces:
  - `EffortView`: o intervalo (30 dias, 90 dias, 1 ano, tudo), o resumo do openGym, o `TrendChart` das semanas (invertido para o RIR) e o histograma em barras (Swift Charts, `BarMark`). O cartão só aparece no Progresso quando o `hasEffort` do resumo é verdadeiro.
  - `WeeklyVolumeView`: a janela (semana, 30 dias, 90 dias, tudo), as setas de semana, "Séries difíceis" ou "Todas", e uma linha por músculo com o feito, o planejado e a barra (feito sobre planejado, cheia até 100 %), em ordem; os não treinados embaixo, e tocar num deles abre a biblioteca filtrada pelo músculo (o filtro da fase 2).
  - `StructuralBalanceView`: o `Picker` do modelo, e uma linha por papel com o exercício, o atual, a meta, o status em texto e cor, e o menu "Trocar exercício", que abre a biblioteca para escolher um; os avisos "Precisa do peso do corpo" e "Precisa do exercício de base" como no openGym.
  - `struct NumbersModel`: os textos e as falas das três telas.

- [ ] **Step 1: Write the failing tests** em `NumbersModelTests.swift`, 4 testes: os textos do esforço nas duas escalas; a linha do volume com 120 % mostra a barra cheia e o texto "120 %"; o status do equilíbrio em texto nos dois idiomas; com o motor de verdade e o `vazio`, o esforço não aparece no Progresso e o volume diz "Nenhum treino nesta semana" (Foco da revisão 3).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** as três telas e os cartões.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: as três telas com o `corpo`, o volume da semana passada, o equilíbrio com um exercício trocado, e as três em AX5.
- [ ] **Step 6: Commit** "O esforço, o volume da semana e o equilíbrio estrutural".

---

### Task 11: A recuperação, sem o corpo

**Depende de:** Tasks 3 e 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 8.

**Files:**
- Create: `apple/HexGym/Recovery/RecoveryView.swift`, `MuscleDetailView.swift`, `RecoveryModel.swift`
- Create: `apple/HexGymTests/RecoveryModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (as rotas `recovery` e `muscle`), `apple/HexGym/Progress/ProgressView.swift` (o cartão da recuperação, com as três contas em `SlantedSegments`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.readiness(now:)`, `engine.muscleDetail(_:now:)`, `ProgressCache` (com o relógio de um minuto do openGym, `Stats.jsx:86`, por `TimelineView(.everyMinute)`, sem chamar o motor fora do minuto).
- Produces:
  - `RecoveryView`: o `Picker` "Fadiga" e "Força"; na fadiga, três seções ("Cansados", "Recuperando", "Prontos") com uma linha por músculo: o nome, a barra de fadiga em três zonas e o texto ("Pronto em 18 h", "Pronto"); na força, os músculos com a força estimada e os destreinados ("6 semanas sem treinar"). Tocar abre o músculo.
  - `MuscleDetailView`: o nome, o estado em texto, a fadiga, a força, e os exercícios do músculo com a força estimada de cada um e a data; tocar abre o progresso do exercício (Task 9, pela rota `exercise`).
  - `struct RecoveryModel`: os textos, a fala de cada linha ("Quadríceps, cansado, pronto em 18 horas") e o agrupamento.

- [ ] **Step 1: Write the failing tests** em `RecoveryModelTests.swift`, 4 testes: a fala das linhas nos três estados e nos dois idiomas; o agrupamento e a ordem; sem treino, todos prontos e a força "Sem dados ainda" (Foco da revisão 3); com o motor de verdade e o `semana-ppl`, a recuperação tem os 18 músculos.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a lista, o detalhe e o cartão.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a fadiga e a força com o `semana-ppl`, o detalhe do peitoral, o vazio, com Aumentar Contraste, e a lista em AX5.
- [ ] **Step 6: Commit** "A recuperação e a força por músculo, em lista".

---

### Task 12: O Apple Health

**Depende de:** Tasks 5 e 6. Combinar com a sessão da fase 4, que liga o HealthKit no Watch: os dois alvos mudam o `project.pbxproj`, e o treino que o Watch grava não é gravado de novo pelo iPhone.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 10.

**Files:**
- Create: `apple/HexGym/Health/HealthSync.swift` (o `HKHealthStore`, gravar, tirar e ler), `HealthState.swift` (o arquivo `health.json` no App Group: `on`, `since`, `written`, `readWeight`, `readHeartRate`, `seen`, `at`, `error`), `HealthSettingsView.swift`, `HealthModel.swift`
- Create: `apple/HexGymTests/HealthModelTests.swift`
- Modify: `apple/Config/HexGym.entitlements` (`com.apple.developer.healthkit`), `apple/Config/HexGym-Info.plist` (`NSHealthShareUsageDescription` e `NSHealthUpdateUsageDescription`, em pt-BR e inglês no `InfoPlist.xcstrings`), `apple/HexGym.xcodeproj/project.pbxproj` (a capacidade do HealthKit no alvo `HexGym`), `apple/HexGym/Settings/SettingsView.swift` (a seção "Apple Health"), `apple/HexGym/AppModel.swift` (depois de cada gravação do documento, um `HealthSync.sync` sem esperar), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.healthPlan(written:since:now:)`, `AppModel.perform(.healthWeighIns(…))`, `.healthHeartRate(…)`.
- Produces:
  - `actor HealthSync`: `func enable() async -> HealthEnableResult` (pede a permissão de gravar treinos, peso, gordura corporal e cintura; grava o `since` de hoje); `func disable(removeWritten: Bool) async`; `func sync(plan: HealthPlan) async` (grava os treinos com o `HKWorkoutBuilder`, `.traditionalStrengthTraining`, e as amostras com `HKMetadataKeySyncIdentifier` igual ao id `hexgym-…` e o `HKMetadataKeySyncVersion`; tira os de `remove`; guarda o `written`); `func readWeights(since: Date) async -> [HealthWeight]` e `func readHeartRate(from: Date, to: Date) async -> [HealthHeartRate]`, com as janelas do openGym (30 dias na primeira vez, 24 h dos batimentos, de novo a cada 10 min e ao voltar para a frente). O que o Watch já gravou para o mesmo treino (o mesmo id) não é gravado de novo.
  - `HealthSettingsView`: o `Toggle` "Apple Health" com a explicação do que vai, o "desde" ("Grava o que você registrar a partir de hoje"), os `Toggle` "Ler peso" e "Ler batimentos", o aviso dos treinos em dobro com o openGym, o erro em texto ("O HexGym não tem permissão. Abra os Ajustes do iPhone para dar."), e "Desligar e tirar o que o HexGym gravou" num `.alert`.
  - `struct HealthModel`: os textos e a decisão de quando ler de novo (a janela e o intervalo), testável sem o HealthKit.

- [ ] **Step 1: Write the failing tests** em `HealthModelTests.swift`, 4 testes: os textos dos estados (desligado, ligado, sem permissão, erro) nos dois idiomas; a decisão de ler de novo (10 min, a volta para a frente, a primeira vez com 30 dias); o `HealthState` grava e lê o `health.json` numa pasta temporária, sem chave perdida; com o motor de verdade e o `corpo`, o plano com o `since` de hoje só tem os registros de hoje (Foco da revisão 4).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o `HealthSync`, o estado, a seção dos Ajustes e a capacidade do HealthKit.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4. O build do alvo `HexGym` com a capacidade nova passa sem assinatura, como o `check.mjs` faz.
- [ ] **Step 5: Prints**: a seção "Apple Health" desligada, ligada e com o erro de permissão (pelo `-HexGymHealthState <estado>`, só no Debug), o alerta de desligar, e a seção em AX5.
- [ ] **Step 6: Commit** "O Apple Health: treinos, pesagens e medidas, e ler o peso e os batimentos".

Fica para o aparelho: a permissão do Health, os treinos, as pesagens, a gordura e a cintura no app Saúde, ler o peso e os batimentos, e o treino do Watch sem cópia. Se a conta da Apple precisar da capacidade do HealthKit ligada no App ID (`app.hexgym`), é um passo do founder no portal, pedido na issue.

---

### Task 13: As fotos de progresso

**Depende de:** Tasks 5 e 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 11.

**Files:**
- Create: `apple/HexGym/Body/PhotosView.swift`, `PhotoCompareView.swift`, `PhotoStore.swift` (os arquivos em `<App Group>/media/<hash>.<ext>`, o hash SHA-256 do CryptoKit), `PhotosModel.swift`
- Create: `apple/HexGymTests/PhotoStoreTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `photos`), `apple/HexGym/Progress/ProgressView.swift` (o cartão com as três últimas), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.photos()`, `AppModel.perform(.addPhoto(…))`, `.removePhoto(…)`, `.restorePhoto(…)`, `PhotosPicker`.
- Produces:
  - `actor PhotoStore`: `func save(_ data: Data, mime: String) throws -> MediaRef` (grava uma vez por hash, reduz para no máximo 2.048 px no lado maior e HEIC ou JPEG, e devolve a referência com o tamanho e as dimensões), `func url(for hash: String) -> URL?`, `func thumbnail(for hash: String, side: CGFloat) async -> CGImage?` (guardada em memória).
  - `PhotosView`: o `PhotosPicker` (até 20), a data de cada foto pela data dela na biblioteca ou, sem data, hoje; a grade por data, do mais novo para o mais antigo; tocar abre a foto inteira, com "Apagar" e o "Desfazer"; "Comparar" escolhe duas. Sem foto, o `ContentUnavailableView` "Nenhuma foto ainda" com "Adicionar fotos". O aviso de "não coube" quando o treino e o dia já têm o máximo.
  - `PhotoCompareView`: as duas fotos uma sobre a outra, com um deslizador que mostra a antes e a depois, e as duas datas.

- [ ] **Step 1: Write the failing tests** em `PhotoStoreTests.swift`, 4 testes: salvar a mesma imagem duas vezes grava um arquivo só, com o hash certo; uma imagem de 4.000 px sai com 2.048 px no lado maior; com o motor de verdade e o `corpo`, adicionar uma foto num dia com treino põe ela no treino, e apagar e desfazer devolve; a fala da grade ("3 fotos, 12 de nov.").
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o armazenamento, a grade, a foto, o comparar e o cartão.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a grade com imagens geradas pelo teste (formas e cores lisas), a foto aberta, o comparar no meio do deslizador, o vazio e a grade em AX5. Nunca foto de pessoa.
- [ ] **Step 6: Commit** "As fotos de progresso".

Fica para o aparelho: o `PhotosPicker` com a biblioteca de verdade e a data das fotos.

---

### Task 14: O relatório

**Depende de:** Task 8.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 12.

**Files:**
- Create: `apple/HexGym/Report/ReportView.swift` (a página na tela), `ReportPage.swift` (a mesma página em tamanho A4 para o PDF), `ReportPDF.swift`, `ReportModel.swift`
- Create: `apple/HexGymTests/ReportPDFTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `report`), `apple/HexGym/Progress/ProgressView.swift` (o cartão), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.report(range:from:to:now:)`, `ActivityHeatmap`, `TrendChart`.
- Produces:
  - `ReportView`: o `Picker` do intervalo ("7 dias", "4 semanas", "3 meses", "Escolher"), as datas quando é escolhido, a página (os totais, a semana em barras, o calendário, os principais exercícios, os músculos e os recordes, como o `ReportSheet.jsx` do openGym) e o `ShareLink` "Exportar PDF".
  - `enum ReportPDF { static func make(_ report: ProgressReport, palette: HexPalette) throws -> URL }`: o `ImageRenderer` da `ReportPage` num PDF de páginas A4 numa pasta temporária, com o nome "HexGym relatório <de> a <até>.pdf".

- [ ] **Step 1: Write the failing tests** em `ReportPDFTests.swift`, 3 testes: com o motor de verdade e o `semana-ppl`, o PDF de 4 semanas existe, tem pelo menos uma página e o texto dele (pelo PDFKit) traz o total de treinos; o nome do arquivo nos dois idiomas; um período sem treino dá o PDF com "Nenhum treino neste período" (Foco da revisão 3).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a página, o PDF e o compartilhar.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: o relatório de 4 semanas na tela, a primeira página do PDF (convertida em PNG), o vazio e a tela em AX5.
- [ ] **Step 6: Commit** "O relatório em PDF".

---

### Task 15: Pesar antes do treino e registrar o peso pela Siri

**Depende de:** Task 6 e a #144 da fase 3 (o provedor de atalhos do app).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 13.

**Files:**
- Create: `apple/HexGym/Intents/LogWeightIntent.swift`
- Create: `apple/HexGymTests/LogWeightIntentTests.swift`
- Modify: o provedor de atalhos da #144 (o atalho novo), o lugar da fase 3 onde o "Começar treino" chama o motor (a folha da pesagem antes, quando o `weighIn` está ligado), `apple/HexGym/Settings/SettingsView.swift` (o `Toggle` "Pesar antes do treino"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WeighInSheet` (Task 6), `AppModel.perform(.logWeight(…))`, `AppModel.perform(.setSetting(key: "weighIn", …))`, `engine.settings()` (passa a trazer o `weighIn`, lido como o openGym: ausente é ligado).
- Produces:
  - Com o `weighIn` ligado, "Começar treino" (no Início, em "Outro treino" e no editor de rotina) abre a `WeighInSheet` com "Pular" e "Começar"; o peso salvo entra antes do `start`, e o `bw` do treino vem dele, como o `startFlow` do openGym (`sheets.jsx:3117` e `:3165`). A Siri e a Live Activity da fase 3 começam sem a folha.
  - `struct LogWeightIntent: AppIntent`: "Registrar peso", com o parâmetro do peso (`Measurement<UnitMass>`, na unidade do perfil), grava a pesagem de hoje e responde "Peso de hoje: 82,4 kg." sem abrir o app; e a frase "Registrar peso no HexGym" no provedor, em pt-BR e inglês.

- [ ] **Step 1: Write the failing tests** em `LogWeightIntentTests.swift`, 3 testes: com o motor de verdade e o `corpo`, o intent com 82,4 kg grava a pesagem de hoje e devolve o texto; num perfil em lb, 180 lb grava 180; um peso fora do limite devolve o erro em texto, sem gravar.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a folha antes do treino, o ajuste e o intent.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints e vídeo**: a folha antes do treino (pelo `-HexGymSheet pesar-antes`), o ajuste nos Ajustes, o atalho no app Atalhos do simulador; um vídeo do "Começar treino" com a pesagem e o zoom para o treino.
- [ ] **Step 6: Commit** "Pesar antes do treino e registrar o peso pela Siri".

Fica para o aparelho: a Siri por voz em pt-BR e inglês.

---

### Task 16: O mapa muscular

**Depende de:** Tasks 10 e 11, e a #101 da fase 2 (a `BodyFigureView`), que espera a #100 e o `/decide 10` do founder. Sem a #101 em `develop`, a Task não começa.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 9.

**Files:**
- Create: `apple/HexGym/Recovery/MuscleMapView.swift`, `MuscleMapModel.swift`
- Create: `apple/HexGymTests/MuscleMapModelTests.swift`
- Modify: `apple/HexGym/Recovery/RecoveryView.swift` (o corpo em cima da lista, frente e costas), `apple/HexGym/Numbers/WeeklyVolumeView.swift` (o corpo do volume da semana), `apple/HexGym/Progress/ProgressView.swift` (o corpo pequeno no cartão da recuperação), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: a `BodyFigureView` e o `BodyArt` da #101, `RegionCatalog` (o `group` de cada região), `engine.readiness(now:)` (os `fatigueLevels` e `strengthLevels`), `engine.weeklyVolume(…)`, `engine.settings().body`.
- Produces:
  - `struct MuscleMapModel`: de um mapa `slug → nível` (0 a 4) para as regiões do `RegionCatalog` pelo `group`, com a opacidade de cada nível (0, 25, 50, 75 e 100 % do accent; com Aumentar Contraste, a escala da #101).
  - `MuscleMapView`: frente e costas lado a lado, com a legenda dos níveis; tocar numa região abre o músculo (a rota `muscle`); o VoiceOver lê o mapa como a lista da Task 11 (o desenho é decorativo).

- [ ] **Step 1: Write the failing tests** em `MuscleMapModelTests.swift`, 3 testes: os 18 músculos do openGym caem em pelo menos uma região cada, e nenhuma região fica com dois músculos; o nível 4 do quadríceps acende só as regiões do quadríceps; com Aumentar Contraste, a escala muda.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o mapa e os três lugares.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: a recuperação com o corpo nos dois corpos, a força, o volume da semana com o corpo, e com Aumentar Contraste.
- [ ] **Step 6: Commit** "O mapa muscular da recuperação, da força e do volume".
