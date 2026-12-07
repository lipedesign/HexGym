# Fase 4 do HexGym (Apple Watch): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da fase 4. Cada Task é uma issue do milestone "Fase 4: Apple Watch", sub-issue do épico da fase, e um PR para `develop`: uma worktree e uma branch por Task, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** o founder faz um treino completo no Watch, com o iPhone no bolso ou longe: abre o HexGym no pulso, começa o treino de hoje, registra cada série com a coroa e o Double Tap, descansa com o anel e os hápticos, vê o batimento e as calorias da sessão de treino do HealthKit, termina com os recordes, e encontra o mesmo treino no histórico do iPhone. As complicações e o Smart Stack mostram o treino e o descanso no mostrador.

**Arquitetura:** o Watch não roda JavaScript (seção 8.5). A lógica do treino no pulso é o WatchCore do openGym, trazido para `apple/Packages/WatchCore` com acesso público e os testes dele, sem mudar uma regra. O protocolo entre os aparelhos é o do openGym, sem mudança: o iPhone manda um resumo (`Snapshot`, versão 1, até 48 KB) pelo `updateApplicationContext`, e o Watch devolve eventos (`start`, `setDone`, `finish`, `discard`, `setHr`, `healthDeleted`, `watchStatus`) pelo `transferUserInfo`. O lado do iPhone, que no openGym é JavaScript dentro da página (`frontend/src/lib/watch-sync.js`), vira duas partes: a montagem do resumo e a aplicação dos eventos entram no motor, num `watch.js` do HexEngine, porque são funções puras sobre o documento; o transporte, a fila de eventos e a espera de 400 ms ficam em Swift, em `apple/HexGym/Watch/`. Os eventos viram ações do controlador do treino da fase 3 (`session-controller.js`), então um toque no pulso e um toque no iPhone passam pela mesma regra. No Watch, um modelo `@Observable`, `WatchStore`, faz o que o `SessionStore` do openGym faz em volta do `SessionCore`, e as telas são refeitas no HexDesign. A sessão do HealthKit (`HKWorkoutSession` com `HKLiveWorkoutBuilder`) vem do `WorkoutManager` do openGym. As complicações leem um estado pequeno no App Group do Watch, guardado pelo HexStore.

**Tecnologias:** Swift (`swift-tools-version: 6.2` nos pacotes novos; o WatchCore no modo de linguagem 5, como veio), SwiftUI para watchOS, WatchConnectivity, HealthKit, WidgetKit, UserNotifications, Swift Testing e o XCTest do WatchCore; JavaScript do motor (Node 22, `node --test` e Vitest do frontend); Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`: a linha "4. Apple Watch" da tabela da seção 9, a parte do Watch na seção 7, e as seções 8.5, 8.6 e 8.10, mais as seções 4, 5, 8.8, 8.11, 8.12 e 9.1 que valem para toda fase. As decisões visuais da fase 1 valem como estão: página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/` (o Watch está nas seções "No Watch" do `componentes.md` e na tabela do `movimento-e-haptico.md`). O controlador do treino e as leituras do motor são os da fase 3 (`docs/superpowers/plans/2026-11-08-fase-3-treino-no-iphone.md`, Tasks 1 a 5, em `develop` desde o `e418529`). A paridade é com o Watch do openGym que está no fork: `frontend/ios/App/Watch`, `WatchCore`, `WatchWidgets`, `App/WatchBridgePlugin.swift` e `frontend/src/lib/watch-sync.js`, em `develop` no `9680fd2`.

## Escolhas desta fase

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da fase 4 (Artifact, publicada pela sessão da fase 4) mostra as telas propostas do Watch e, a cada merge, o PR, os prints do simulador e a escolha.

As escolhas recomendadas deste plano:
1. **O que vem do WatchCore:** `Model.swift`, `SessionCore.swift` e `SensorPlan.swift`, com os testes deles (50 funções de XCTest). O `ClipCodec.swift` (que transforma as animações em GIF de 160 px) e o `HealthReadCore.swift` (a leitura do Saúde no iPhone) ficam no openGym: o primeiro converte mídia, o que a seção 8.5 não quer, e as mídias nem entram no build dos amigos (seção 8.8); o segundo é da fase 5. A cópia muda só o que o pacote pede: `public` nos tipos e funções, inits públicos e as plataformas. Um teste confere que a cópia é o original com essas mudanças, para o PR de sync com o openGym (seção 8.11) achar a diferença (Task 1).
2. **O protocolo:** o do openGym, sem mudar um campo: o `Snapshot` versão 1, os eventos e o transporte. Assim o WatchCore e os testes dele valem como estão. Muda só o que é marca: o id do HealthKit é `hexgym-w-<id>` (seção 8.7), o esquema de URL do Watch é `hexgym-watch://`, e o tema do iPhone vai junto do resumo, na chave `theme` do contexto (Tasks 2 a 5).
3. **O Início do Watch:** o `HexWordmark` pequeno no alto; o cartão de hoje com o nome da rotina e "6 exercícios"; o botão principal "Começar" (`.hexPrimary`, compacto como a fase 1 decidiu para o Watch); embaixo, "Outros treinos", com as rotinas que o iPhone mandou. Sem nada marcado para hoje, o cartão diz "Nada marcado para hoje" e a lista vem primeiro. Antes do primeiro resumo, "Abra o HexGym no iPhone para trazer as suas rotinas." Tocar em "Começar" abre a contagem 3, 2, 1 em números grandes da Barlow, com o háptico de cada segundo, como o `CountdownView` do openGym (Task 6).
4. **A série no pulso:** uma página por exercício, em páginas verticais (`TabView` com `.verticalPage`), e a página "Terminar" por último, como o `ExercisePager` do openGym. Cada página: o nome, "Série 2 de 3", as entradas grandes do HexDesign (carga e repetições; segundos na série com tempo; o esforço quando o perfil usa), os pontos das séries (tocar num ponto volta a uma série pulada, como o `SetDots` e o `pick` do openGym) e o botão principal "Série feita". Com os ajustes ligados, o tempo do treino e as calorias no alto, como o `WorkoutExtras` de lá. A série com tempo conta no pulso: "Começar" abre a contagem da série, e "Parar" marca com os segundos contados, como o `HoldView` do openGym. A coroa só mexe numa entrada depois do toque nela (a fase 1 decidiu assim; sem toque, a coroa passa de página). O Double Tap aperta "Série feita". O toque longo em "Série feita" pergunta "Pular esta série?", como o openGym. Com séries por lado, o botão diz "Lado esquerdo feito" e depois "Lado direito feito". Sem conversa com o iPhone e com eventos esperando, um sinal pequeno de sem conexão no alto, como o `OfflineSign` de lá (Task 7).
5. **O descanso no pulso:** começa sozinho depois da série, pela regra do `SessionCore.next` (o superset só descansa no fim da volta; entre os lados, só a pausa de trocar de lado quando o exercício tem uma). A tela toda é o `RestRing` com o tempo grande, "Agora: Supino reto, série 2 de 3" embaixo, e os botões "+15 s" e "Pular". O Double Tap aperta "Pular". No fim, o háptico do fim do descanso, que repete em 5 s se ninguém mexer, como o `Haptics.restOver` do openGym, sempre que o app roda (na frente ou com o pulso abaixado, que a sessão de treino deixa rodando). A notificação "Descanso acabou" é só para quando o app não roda (o sistema o fechou); com o app rodando ela não aparece, porque o pulso já vibrou. No openGym ela aparece também com o app na frente (Task 8).
6. **O fim no pulso:** a página "Terminar" pergunta "Terminar o treino?", com "Terminar" e "Descartar", e "Descartar" pede confirmação num `.alert`. O resumo mostra a duração, as séries, o volume, os recordes com o `RecordStamp` (o háptico de recorde), o batimento médio e máximo e as calorias, e o botão "Pronto". Com 20 minutos sem série (e sem série com tempo contando), o Watch pergunta "Terminou?" com "Terminar" e "Continuar"; com 45 minutos, termina sozinho na hora da última série. São as regras do `Idle` do WatchCore (Task 9).
7. **Os hápticos do Watch:** os da tabela da fase 1 (`movimento-e-haptico.md`) na tela, pelo `.sensoryFeedback`; com o pulso abaixado e o app no fundo, que a sessão de treino deixa rodando, pelo `WKInterfaceDevice.play` com os tipos do `enum Haptics` do openGym (`done`, `side`, `restOver`, `start`, `finished`, `skip`, `count`, `ask`, `discarded`). O de recorde, que o openGym não tem, é escolha: `.success` duas vezes. A tabela ganha a coluna do fundo (Task 8).
8. **O HealthKit:** ligado por padrão. No openGym, o Watch segue a chave do Saúde do iPhone, que começa desligada; aqui a chave é do Watch e começa ligada. O Watch pede a permissão no primeiro "Começar". A sessão é de treino de força tradicional (`.traditionalStrengthTraining`), em lugar fechado, ou o tipo que o iPhone mandar no `healthType`. O batimento aparece na página do exercício, e o batimento e as calorias no resumo. O treino vai para o app Saúde com o id `hexgym-w-<id do treino>`. Desligado nos ajustes, o Watch não abre sessão do HealthKit e o treino funciona igual, como no openGym. Os ajustes do iPhone avisam que quem usar o openGym e o HexGym ao mesmo tempo verá treinos em dobro no Saúde (seção 8.12) (Tasks 4, 10 e 13).
9. **As complicações e o Smart Stack:** uma complicação com o treino, nas quatro famílias (`accessoryRectangular`, `accessoryCircular`, `accessoryInline`, `accessoryCorner`): no descanso, o tempo que conta e o anel; na série, o exercício e "Série 2 de 3"; fora do treino, o treino de hoje; sem nada, o "H" da marca. Uma segunda, só a marca, abre o app. No Smart Stack, a relevância sobe no descanso e na série, como a `TimelineEntryRelevance` do openGym (descanso 100, série 60, hoje 30, nada 0) (Task 11).
10. **A Live Activity do iPhone no Watch:** a Live Activity da fase 3 ganha a família pequena (`.supplementalActivityFamilies([.small])`), que o Smart Stack do Watch mostra quando o treino roda no iPhone. Com o app do Watch rodando o treino, o watchOS mostra o app no lugar dela (Task 12).
11. **O que o Watch muda no iPhone:** uma série marcada no pulso não toca háptico no iPhone e não agenda o aviso do descanso do iPhone, porque o pulso já avisa. A Live Activity acompanha. O iPhone não abre a tela do treino sozinho quando o treino começa no Watch: o Início mostra "Treino em andamento" (Task 5).
12. **O fim que vem do Watch:** o treino terminado no Watch é gravado no iPhone com a hora do fim que o Watch mandou (o `at` do evento), e não com a hora em que o iPhone ouviu, que pode ser horas depois. No openGym, o `finishWorkoutNow` usa a hora do iPhone; a regra do `sessionEnd` corta o fim na última série, então a diferença só aparece quando o iPhone ouve antes de 20 minutos depois da última série (Task 3).
13. **Os ajustes do Watch no iPhone:** em "Ajustes", a seção "Apple Watch", que só aparece com um Watch pareado: "Mandar o treino para o Watch", "Abrir no Watch ao começar no iPhone", "Gravar no app Saúde", "Vibrar no fim do descanso", e "No Watch, mostrar": batimento, a última vez, o tempo do treino, as calorias e o próximo exercício no descanso, e o descanso em anel ou só o número. Os padrões são os do openGym (`watch-settings.js`), sem a animação. Ficam no aparelho, no App Group do iPhone, nunca no documento, como no openGym (Task 13).
14. **Abrir no Watch:** ao começar um treino no iPhone, o app do Watch abre sozinho (`HKHealthStore.startWatchApp`), com a regra do `shouldOpenOnWatch` do openGym (Task 13).
15. **O tema:** o tema do iPhone vai para o Watch junto do resumo e é gravado no App Group do Watch, onde a fase 1 já guarda o tema dele. A galeria do Watch continua podendo trocar o tema para os prints (Tasks 4 e 5).
16. **O que fica para depois:** a pesagem no Watch antes do treino (fase 5, como no iPhone; o Watch nunca pergunta, porque o iPhone manda `weighIn: false`); as animações no Watch (seção 8.8; sem clipe, a página do exercício não tem imagem); o corpo muscular no Watch; adicionar, trocar ou tirar exercício pelo pulso (o openGym também não tem); o app do Watch sem o iPhone desde a instalação (`WKRunsIndependentlyOfCompanionApp` continua `NO`: o Watch precisa das rotinas do iPhone uma vez, e depois treina longe dele).
17. **A série vinda do Watch escreve só o número:** como o `setDone` do openGym (`Workout.jsx:1941`), uma série marcada no pulso grava a carga dela e não passa a carga para as séries seguintes (o `cascadeWeight` do iPhone). O Watch já manda, série a série, a carga que a pessoa pôs (Task 3).

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3 e do levantamento de 07/12/2026.

- **Plataforma e Xcode:** iOS 26 e watchOS 26 como mínimos (`IPHONEOS_DEPLOYMENT_TARGET` e `WATCHOS_DEPLOYMENT_TARGET` 26.0, que o `project-format.test.mjs` cobra); nada só do iOS 27 ou do watchOS 27. Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido, nem num comando que só imprime o caminho. Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`, e cada parte só passa se rodou pelo menos um teste, contado por um arquivo (regra da #44). Em `develop` no `9680fd2`, pelo PR #160, ela dá `scripts 106, engine 2688, load 7, packages 115, app 94`. Toda Task diz quanto cada parte cresce, contando os testes que ela lista (um por função no XUnit do `swift test`, no XCTest e na parte `app`; um por `test` ou `it` no Vitest e no `node --test`); a conta de partida é a de `develop` no começo da Task, e o PR diz a de antes e a de depois e, se o número for outro, por quê. O QA confere a conta, não só o código de saída. A partir da Task 4, a parte `app` roda também os testes do Watch, num simulador de Watch. O `sync-merge.property.test.js` cai de vez em quando (a #159): rodar de novo, e o PR diz se caiu.
- **O código do openGym:** nesta fase, em `frontend/`, mudam só o `frontend/src/lib/session-controller.js` e o teste dele (Task 3: a série por lado e os campos dela no `set.mark` e no `set.update`), e entra um arquivo novo, `frontend/src/lib/watch-snapshot.parity.test.js` (Task 2). Os dois primeiros são do HexGym desde a fase 3. Nenhum arquivo do openGym muda, `frontend/ios/` inteiro inclusive, e `cd frontend && npm test` continua verde. O cabeçalho do `watch.js` lista as linhas do `watch-sync.js` e do `views/Workout.jsx` que ele reproduz, para o PR de sync comparar (seção 8.11).
- **O WatchCore:** a cópia em `apple/Packages/WatchCore` só muda pelo que a escolha 1 diz, e o teste da Task 1 cobra. Uma regra nova do treino no pulso não entra no WatchCore: vai para o `WatchStore` do app do Watch. O PR de sync com o openGym compara `frontend/ios/App/WatchCore` com a cópia (seção 8.11).
- **O Watch não roda o motor:** nenhum alvo do Watch liga o HexEngine nem o JavaScriptCore. Os textos que o motor faz (os nomes dos exercícios no idioma, as linhas das séries) chegam prontos no resumo.
- **O script do motor:** toda mudança no lib e em `apple/Packages/HexEngine/JS/` muda o script gerado. A Task roda `node scripts/build-hexgym-engine.mjs` e commita o `hexengine.js.deflate` e o `hexengine.js.sha256` juntos. Como os dois são binários, duas Tasks que mexem no motor nunca correm juntas, nem entre fases: aqui a ordem é 2, 3, 14; antes de gerar o pacote, a sessão da fase 4 combina pelo SendMessage com a da fase 3 e com a da fase 2, e só uma sessão gera o pacote de cada vez. Quem entra depois faz `git merge origin/develop` e gera o script de novo antes do QA.
- **Arquivos que mais de uma Task mexe:** o `apple/HexGym.xcodeproj/project.pbxproj`, o `scripts/hexgym/project-format.test.mjs`, o `scripts/hexgym/check.mjs` e o `check.test.mjs` (Tasks 1, 4, 10 e 11 daqui, e a Task 13 da fase 3, #142); o `apple/HexGym/Localizable.xcstrings` (Tasks 5 e 13 daqui e as Tasks de tela da fase 3); o `apple/HexGymWatch/Localizable.xcstrings` (Tasks 6 a 11); o `apple/HexGym/Workout/SessionEffects.swift` (Task 5 daqui e a Task 9 da fase 3, #138). Quem abre o PR depois do merge de outro que mexeu nesses arquivos faz `git merge origin/develop` antes do QA; com um PR da fase 3 aberto nesses arquivos, a Task daqui espera o merge dele ou combina pela sessão da fase 3.
- **O motor:** um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal. O Swift troca só texto JSON e modelos `Codable` pequenos; o documento fica dentro do JS. O resumo do Watch sai do motor como texto JSON pronto e vai como está.
- **O documento:** toda mudança passa pelo motor, com `draftOf` e `stampChange`, e o app grava pelo `DocumentStore` do HexStore. O `active` é do aparelho (seção 8.12). As preferências do Watch e o estado da conversa (a fila de eventos, os ids já aplicados, os treinos descartados) são do aparelho e nunca entram no documento, como no openGym.
- **Desempenho:** marcar uma série no pulso reflete na tela em menos de 100 ms (o `WatchStore` aplica no próprio Watch, sem esperar o iPhone); o resumo de um treino em andamento sai do motor dentro da meta `TICK_MS` do `engine-load.mjs` (30 ms) e o resumo inteiro, com as rotinas prontas, em até 150 ms, no `jsc` sem JIT com 1.040 treinos (Task 2); o tempo e o descanso contam por `TimelineView` e pelo `endsAt`, sem timer que acorda a tela inteira; nada calculado no `body`.
- **Design system no Watch:** toda tela usa o HexDesign como a fase 1 deixou para o Watch: `.hexFont`, `.buttonStyle(.hexPrimary)` (compacto, 44 pt), `hexSecondaryButton`, `HexGlassCard`, `HexSpacing`, `@Environment(\.hexPalette)` (a superfície `.watch`, com o accent #9D8CFF no Ultravioleta), `LoadInput`, `RepsInput`, `EffortInput` (com a coroa e o foco só depois do toque), `WorkoutInputLayout`, `RollingNumber`, `SlantedSegments`, `RecordStamp`, `RestRing`, `HexHaptic`, `HexWordmark`, `BreathingGlow` (parado no Watch) e o `WatchRootTint`. Componentes da Apple como vêm no watchOS: `NavigationStack`, `TabView` com `.verticalPage`, `List`, `.sheet`, `.alert`, `.handGestureShortcut(.primaryAction)`, `.containerBackground`.
- **Acessibilidade no Watch:** toda tela funciona com o maior tamanho de texto do Watch (nada cortado; o texto quebra ou a tela rola), VoiceOver (rótulo, valor e ação em cada controle; a série atual, o descanso e o fim do descanso são anunciados), Reduzir Movimento, Aumentar Contraste, Reduzir Transparência e Texto em Negrito; alvo de toque de pelo menos 44 pt (`HexTarget.minimum`). No Always On (`isLuminanceReduced`), as telas do treino e do descanso ficam legíveis com o brilho baixo, sem o segundo correndo, como o openGym faz. As pegadinhas da fase 2 valem: `.alert` em vez de `confirmationDialog`; nada de `.accessibilityElement(children: .ignore)` por fora de um `Button`.
- **Mídias da Gym visual:** nenhuma entra no Watch, nos prints ou nos vídeos desta fase (seção 8.8). Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações; nada maior que 180 px delas em lugar nenhum; nada novo em `catalogue/media/`. O resumo não leva clipe, e o iPhone não manda arquivo nenhum ao Watch (o `sendClips` do openGym não entra).
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova.
- **Texto para o usuário:** simples e humano, sem travessão; português do Brasil e inglês nos catálogos (`apple/HexGymWatch/Localizable.xcstrings` no Watch, `apple/HexGym/Localizable.xcstrings` no iPhone, `apple/HexGymWatchWidgets/Localizable.xcstrings` nas complicações); os nomes dos exercícios e as linhas das séries vêm do motor do iPhone, no idioma dele. Os nomes da Apple na grafia da Apple em cada idioma: no catálogo pt-BR, "toque duplo", "Pilha Inteligente", "Coroa Digital", "Saúde", "Atividade ao Vivo"; no inglês, "Double Tap", "Smart Stack", "Digital Crown", "Health", "Live Activity" (este plano usa os nomes em inglês no texto técnico). Os textos que o openGym já tem no Watch (`frontend/ios/App/Watch/*.lproj`) servem de referência para o inglês.
- **Prints e vídeo dos PRs:** em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, mostrados no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`. Os prints do Watch saem do simulador de Watch que o `pickSimulator(json, 'Apple Watch')` escolhe (Task 4), com `xcrun simctl io <udid> screenshot`; os do iPhone, como na fase 3. O vídeo, com `xcrun simctl io <udid> recordVideo --codec h264`, até 15 s e menos de 5 MB. Toda Task de tela tem print em tamanho padrão e no maior tamanho de texto (`-UIPreferredContentSizeCategoryName UICTContentSizeCategoryAccessibilityExtraExtraExtraLarge`). Nunca um aparelho físico.
- **Abrir o Watch num estado, para prints e testes:** argumentos de lançamento, como no iPhone. A Task 4 cria `-HexGymWatchFixture <nome>` (só no build Debug): o `WatchStore` abre com um resumo e um estado preparados, num `UserDefaults` de suíte própria, nunca no padrão. Os nomes: `sem-iphone`, `pronto`, `nada-hoje`, `treino`, `descanso`, `descanso-numero`, `lados`, `resumo` e `terminou`. O `WorkoutHealth` dos estados preparados dá sempre 128 bpm e 310 kcal, para os prints mostrarem o batimento e as calorias. As Tasks de tela criam os argumentos delas (`-HexGymWatchPage <n>`, `-HexGymWatchFocus carga|reps|esforco`, `-HexGymWatchAsk pular|descartar`, `-HexGymWatchHold YES`, `-HexGymWatchShow elapsed,kcal`, `-HexGymWatchOffline YES`, `-HexGymWatchDimmed YES`, `-HexGymRestSeconds <n>`), também só no Debug. O QA não toca no simulador: confere por esses argumentos e pelos documentos preparados.
- **O que só um Watch de verdade prova:** os hápticos no pulso, com o app na frente e com o pulso abaixado; o Double Tap; a coroa; a sessão do HealthKit com batimento e calorias de verdade, e o treino no app Saúde; o app vivo no fundo durante o treino; a conversa com o iPhone no bolso, longe dele e de volta; as complicações num mostrador e o Smart Stack; a Live Activity do iPhone no Watch; o iPhone abrindo o app do Watch; o Always On. Cada Task diz o que ficou para o aparelho, e a Task 15 junta a lista para conferir com o founder. Instalar no iPhone ou no Watch do founder é só com o ok dele, pedido pela sessão principal.
- **Os testes do Watch:** a Task 4 cria o alvo `HexGymWatchTests` (Swift Testing, hospedado no `HexGymWatch`). Lógica de tela do Watch que dá para provar sem tela (textos, ordem, decisões, o que um evento faz) vai num tipo pequeno testado ali; o lado do iPhone vai no `HexGymTests`; o que só a tela prova vai nos prints.
- **Duas fases ao mesmo tempo:** a fase 3 ainda tem as Tasks 9 a 16 (#138 a #145) e os follow-ups #161 e #163, na sessão "Fase 3". Só a Task 12 daqui depende de uma delas (a #142), e a Task 15 da versão 0.4.0 (#145). A #159 (sem milestone) é da sessão da fase 2, que também espera o `/decide 10`. A fase 0 ainda tem a #8, a #23, a #24 e a #25: nenhuma Task daqui mexe em `README.md`, `CONTRIBUTING.md`, `SECURITY.md` nem em `scripts/hexgym/testflight.mjs`. Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`. Todo `gh issue list` desta fase leva `--milestone "Fase 4: Apple Watch"`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`). IDs da seção 8.7: `app.hexgym.watchkitapp` e `app.hexgym.watchkitapp.widgets`, App Group `group.app.hexgym`. Todo `gh` leva `-R lipedesign/HexGym`. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem treina. Cada linha ganhou um teste na Task dona do código.

1. **Longe do iPhone e de volta:** o Watch começa, registra as séries e termina sem o iPhone por perto; os eventos chegam horas depois, em ordem, alguns repetidos (o Watch tenta de novo até 3 vezes) e o iPhone pode ter sido fechado no meio. No fim, o iPhone tem o mesmo treino do Watch, uma vez só, com as horas do Watch, e um resumo velho do iPhone não desfaz no Watch o que ele já fez. Testes nas Tasks 3, 4 e 5.
2. **Os dois aparelhos na mesma série:** a série marcada no iPhone e no pulso, ou mudada num depois de marcada no outro: o `at` mais novo vence nos dois lados, e o batimento do Watch entra mesmo quando a série do iPhone vence, como no openGym. Testes nas Tasks 3 e 4.
3. **App morto no meio:** o watchOS fecha o app do Watch, ou ele reinicia, com o descanso contando e a sessão do HealthKit aberta; o iPhone fecha com eventos na fila. Ao voltar, o Watch está no mesmo treino e no mesmo descanso, a sessão do HealthKit é recuperada, e nenhum evento se perde nem é aplicado duas vezes (o iPhone só tira um evento da fila depois de gravar o documento). Testes nas Tasks 4, 5 e 10.
4. **O documento grande e o treino estranho:** 1.040 treinos, oito rotinas prontas, nomes de 70 letras: o resumo cabe em 48 KB cortando na ordem do `fitSnapshot` do openGym, sem nunca cortar as séries do treino em andamento, e dentro da meta de tempo. Um treino vindo do openGym com aquecimento, drop set, lados, série com tempo e cardio aparece no Watch, e cada série pode ser marcada. Testes nas Tasks 2, 3 e 7.
5. **Descartar e apagar:** um treino descartado no iPhone com o Watch rodando ele fecha a sessão do HealthKit sem gravar; um treino apagado do histórico do iPhone tira a cópia do Watch do app Saúde; um treino terminado no iPhone fecha o treino no Watch; um treino começado no Watch com outro já rodando no iPhone deixa o do iPhone, como no openGym. Testes nas Tasks 2, 3, 4 e 10.

## Mapa dos arquivos

```
apple/Packages/WatchCore/                        a cópia do WatchCore do openGym (Task 1)
  Package.swift, README.md                       o que veio, o que mudou e como comparar
  Sources/WatchCore/Model.swift, SessionCore.swift, SensorPlan.swift
  Tests/WatchCoreTests/                          os 8 arquivos de teste que vêm com eles
scripts/hexgym/watchcore-copy.test.mjs           a cópia é o original com o `public` (Task 1)
apple/Packages/HexEngine/JS/
  watch.js, watch.test.mjs                       o resumo para o Watch e os eventos dele (Tasks 2 e 3)
apple/Packages/HexEngine/Sources/HexEngine/Watch.swift   o resumo e os eventos em Swift (Tasks 2 e 3)
frontend/src/lib/watch-snapshot.parity.test.js   o resumo do motor contra o buildSnapshot do openGym (Task 2)
apple/HexGym/Watch/                              o lado do iPhone (Tasks 5 e 13)
  WatchLink.swift                                o WCSession do iPhone
  WatchInbox.swift                               a fila de eventos e os ids já aplicados
  WatchSync.swift                                manda o resumo e aplica os eventos
  WatchPrefs.swift                               as preferências e o estado que o Watch conta
  WatchOpen.swift                                abrir o app no Watch (Task 13)
apple/HexGym/Settings/WatchSettingsView.swift    a seção Apple Watch dos Ajustes (Task 13)
apple/HexGymWatch/
  Model/WatchStore.swift                         o SessionStore do openGym, no HexGym (Task 4)
  Model/WatchSessionLink.swift                   o WCSession do Watch (Task 4)
  Model/WatchFixtures.swift                      os estados preparados, dentro de #if DEBUG (Task 4)
  Model/WatchHaptics.swift, WatchAlerts.swift    os hápticos do fundo e o aviso do descanso (Task 8)
  Health/WorkoutManager.swift                    a sessão do HealthKit (Task 10)
  Screens/                                       as telas (Tasks 6 a 10), com a HoldView, os SetDots,
                                                 o WorkoutExtrasBar e o OfflineSign (Task 7)
apple/HexGymWatchTests/                          os testes do Watch (Task 4 em diante)
apple/HexGymWatchWidgets/WorkoutComplication.swift  as complicações (Task 11)
apple/Packages/HexStore/Sources/HexStore/WatchWidgetState.swift  o estado das complicações (Task 11)
apple/Config/HexGymWatch-Info.plist              o plist do Watch, com o fundo e o HealthKit (Task 10)
apple/Packages/HexDesign/Sources/HexDesign/Components/SecondsInput.swift  os segundos no pulso (Task 7)
docs/decisions/adr/<NNNN>-id-do-exercicio-da-rotina.md  o ADR proposto da #125 (Task 14)
docs/hexgym/prints/<issue>/                      os prints e os vídeos dos PRs
```

Arquivos de antes que mudam: `frontend/src/lib/session-controller.js` e o teste dele (Task 3); `apple/Packages/HexEngine/JS/runtime.js`, `scripts/hexgym/engine-load.mjs` e o script do motor gerado (Tasks 2, 3 e 14); `apple/HexGym/AppModel.swift`, `HexGymApp.swift`, `Workout/SessionEffects.swift` e `Workout/WorkoutSession.swift` (Task 5); `apple/HexGym/Settings/SettingsView.swift` (Task 13); `apple/HexGymWatch/HexGymWatchApp.swift` (Tasks 4, 6 e 10); `apple/HexGymWatchWidgets/HexGymWatchWidgets.swift` (Task 11); `apple/HexGymWidgets/WorkoutLiveActivity.swift` (Task 12, depois da #142); `apple/Config/HexGym-Info.plist`, `HexGym.entitlements` e `HexGymWatch.entitlements` (Task 10); `apple/HexGym.xcodeproj/project.pbxproj` e o esquema `HexGymWatch.xcscheme` (Tasks 1, 4, 10 e 11); `scripts/hexgym/project-format.test.mjs`, `check.mjs`, `check.test.mjs`, `xcode.mjs` e `xcode.test.mjs` (Tasks 1, 4 e 10); `docs/hexgym/design-system/cores.md`, `componentes.md` e `movimento-e-haptico.md` (Tasks 4, 7 e 8); o `docs/decisions/README.md` (Task 14, o índice do ADR); os catálogos de texto em toda Task de tela.

## Ordem e dependências

| Task | O que entrega | Depende de |
|---|---|---|
| 1 | O WatchCore em `apple/` | nenhuma |
| 2 | O resumo para o Watch no motor | nenhuma |
| 3 | Os eventos do Watch no motor | 2 |
| 4 | O modelo do Watch, a conversa do lado dele e os testes do Watch | 1 |
| 5 | A conversa do lado do iPhone | 3 |
| 6 | O Início do Watch e começar o treino | 4 |
| 7 | A série no pulso: a página do exercício, a coroa e o Double Tap | 6 |
| 8 | O descanso no Watch | 7 |
| 9 | O fim do treino no Watch e a pergunta de inatividade | 7 |
| 10 | A sessão de treino do HealthKit | 7, 9 |
| 11 | As complicações e o Smart Stack | 8, 10 |
| 12 | A Live Activity do iPhone no Watch | a Task 13 da fase 3 (#142) |
| 13 | Os ajustes do Watch no iPhone e abrir o treino no Watch | 5, 10 |
| 14 | Um id próprio para cada exercício da rotina (#125) | 3, e o `/decide` do ADR da Task |
| 15 | A versão 0.5.0 | todas as outras, #145, #159 |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-4-apple-watch.md, Task N`. As issues saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`watch`, `motor`, `sync`, `design-system`, `widgets`, `acessibilidade`) e `state:todo`, o critério de aceite de cada Task copiado no corpo (o revisor isolado só lê o corpo) e a marca das escolhas recomendadas; cada uma vira sub-issue do épico da fase e entra no Project 6. A #125 já existe e vira a Task 14: o corpo dela ganha o bloco "Da Task 14 do plano" logo abaixo do "Como saber que está pronto". Nas linhas `Depende de:`, o número da Task vira o da issue.

As Tasks de motor e do modelo (1 a 5) vêm primeiro, e as de tela depois: assim a página da fase mostra as telas propostas antes do código delas. A 1 e a 2 não dependem de nada e podem ser as primeiras. As Tasks de motor (2, 3 e 14) vão uma de cada vez e combinam o pacote do motor com as fases 2 e 3. Um implementador por vez, cada um na sua worktree; a próxima pega a primeira da tabela cuja dependência já entrou.

**O que depende da fase 3:** só a Task 12, que muda a Live Activity da Task 13 da fase 3 (#142), e a Task 15, que espera a versão 0.4.0 (#145). As outras usam o que a fase 3 já pôs em `develop` (o controlador, o `session.js`, o `WorkoutSession` e a tela do treino) e andam ao mesmo tempo que ela.

**A #125 (Task 14):** a conversa com o Watch não precisa dela. O protocolo do openGym acha a série pelo exercício e pela posição dentro do treino em andamento (`exId`, `entryIdx` e `setIdx`, o `entryIndexOf` do `watch-sync.js`), e o Watch nunca edita rotina; o `start` do Watch manda só os ids das rotinas, e o iPhone monta o treino delas. O que a #125 conserta é a edição de rotina com dois aparelhos que gravam o documento (o iPhone e um servidor, ou dois iPhones), e ela fica no milestone da fase 4 porque a sessão da fase 2 a pôs ali. Ela entra depois da Task 3 só porque também mexe no pacote do motor. Como ela grava um campo novo no documento que o openGym também lê, e a própria #125 diz que o conserto pede uma decisão sobre o documento, a Task 14 começa com um ADR proposto (`docs/decisions/README.md`: mudar o contrato do documento tem o portão humano), e o código só entra depois do `/decide` do founder.

**A #159:** nenhuma Task depende do resultado dela para funcionar, porque o Watch não grava o documento: ele manda eventos, e quem aplica é o motor do iPhone. O que depende: (1) se a #159 mudar a regra do merge (`sync-merge.js` e `api/sync-stamps.js`), o pacote do motor muda, e a Task 2, a 3 ou a 14 que vier depois faz o merge de `develop` e gera o script de novo; (2) a Task 15 espera a #159 fechada, porque o `check.mjs` da versão tem que passar sem rodada repetida, e porque o nome do teste ("watch, phone and server end up the same") é a promessa que a fase 4 passa a usar quando o iPhone sincronizar com um servidor.

Ficam fora desta fase, de propósito: o que a escolha 16 lista; a pesagem, o Saúde no iPhone e a sincronização com servidor (fase 5); as mídias da Gym visual (seção 8.8); o modo claro.

---

### Task 1: O WatchCore em `apple/`

**Depende de:** nenhuma.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 1.

**Files:**
- Create: `apple/Packages/WatchCore/Package.swift`, `README.md`, `Sources/WatchCore/Model.swift`, `SessionCore.swift`, `SensorPlan.swift`
- Create: `apple/Packages/WatchCore/Tests/WatchCoreTests/` com `SessionCoreTests.swift`, `SetTypesTests.swift`, `SensorPlanTests.swift`, `EffortTests.swift`, `IdleTests.swift`, `TouchLockTests.swift`, `WeighInTests.swift`, `CountdownTests.swift`, copiados de `frontend/ios/App/WatchCore/Tests/WatchCoreTests/`
- Create: `scripts/hexgym/watchcore-copy.test.mjs`
- Modify: `apple/HexGym.xcodeproj/project.pbxproj` (o pacote local e o produto `WatchCore` no alvo `HexGymWatch`), `scripts/hexgym/project-format.test.mjs` (`PACKAGES.WatchCore = ['HexGymWatch']`), `scripts/hexgym/check.mjs` e `check.test.mjs` (a rodada `WatchCore` na parte `packages`, depois da `HexBody`)

**Interfaces:**
- Consumes: `frontend/ios/App/WatchCore/Sources/WatchCore/{Model,SessionCore,SensorPlan}.swift` e os testes deles.
- Produces:
  - O pacote `WatchCore`: `swift-tools-version: 6.2`, `platforms: [.watchOS(.v26), .macOS(.v26)]`, produto `.library(name: "WatchCore")`, alvo com `swiftSettings: [.swiftLanguageMode(.v5)]` e o de testes também, para o código vir como está. Sem `resources`: os `Fixtures` do openGym são só do `ClipCodecTests`, que não vem.
  - Tudo o que o app do Watch usa fica `public`: os tipos do `Model.swift` (`Snapshot`, `Ready`, `ReadySession`, `ActiveWorkout`, `RestInfo`, `Entry` com as propriedades calculadas, `BestSet`, `SideRow`, `Sides` com o `subscript`, `SetRow` com o `sideUp`, `WatchSettings`, `WatchShow` com os `show…`), o `PendingTick`, o `SessionState`, o `typealias Event`, o `enum SessionCore` com todas as funções e o `PhoneTick`, o `WorkoutSummary`, o `TouchLock`, o `Countdown`, o `Idle`, o `Effort` com o `Effort.Rating`, o `WeighIn` e o `SensorPlan`. Todo tipo que o app do Watch constrói ganha um init público: os memberwise que o `SessionStore` do openGym usa (`WorkoutSummary`, `ReadySession`, `WatchShow`, `ActiveWorkout`, `SessionState`, `Snapshot`, `Entry`, `SetRow`, `WatchSettings`, `SessionCore.PhoneTick`) e os que ele chama sem argumento ou com rótulo (`TouchLock()`, `Effort.Rating(kind:value:)`) ganham um `public init` com os mesmos parâmetros, numa `extension` no fim do arquivo, entre as linhas `// HexGym: inits públicos` e `// HexGym: fim`.
  - `README.md`: de onde veio cada arquivo (caminho e o commit de `develop` da cópia), as três mudanças permitidas (o `public`, o bloco dos inits e o `Package.swift`), os dois arquivos que ficaram no openGym e por quê (escolha 1), e o comando que compara a cópia no PR de sync.
  - `watchcore-copy.test.mjs`: para cada um dos três fontes e dos oito testes, lê o original e a cópia, tira da cópia o bloco entre `// HexGym: inits públicos` e `// HexGym: fim`, tira `public ` de cada linha das duas, e confere que ficaram iguais. Uma diferença aparece com o arquivo e a primeira linha que difere.

- [ ] **Step 1: Write the failing test** `scripts/hexgym/watchcore-copy.test.mjs`, 1 teste ("a cópia do WatchCore é o original com o public e os inits"), que falha porque a pasta não existe.
- [ ] **Step 2: Run** `node --test scripts/hexgym/watchcore-copy.test.mjs`. Expected: falha.
- [ ] **Step 3: Implement** a cópia, o `public`, os inits, o `Package.swift` e o `README.md`.
- [ ] **Step 4: Run** `node --test scripts/hexgym/watchcore-copy.test.mjs` e o comando do pacote com `--package-path apple/Packages/WatchCore`. Expected: o teste passa, e os 50 testes do XCTest passam no Mac.
- [ ] **Step 5: Link the package and count it**: o pacote no `project.pbxproj` (o `XCLocalSwiftPackageReference`, o `XCSwiftPackageProductDependency` e o `PBXBuildFile` no `Frameworks` do `HexGymWatch`), `PACKAGES.WatchCore = ['HexGymWatch']` no `project-format.test.mjs`, e a rodada no `check.mjs` com o mesmo `swiftTestFlags` das outras. O `check.test.mjs` passa a esperar a rodada (`[…, 'hexbody', 'watchcore']` e a ordem HexStore, HexDesign, HexBody, WatchCore). A parte `packages` conta pelo XUnit do `swift test`, e o `check.mjs` já soma o arquivo do `--xunit-output` (que leva o XCTest) e o `-swift-testing` (`check.mjs:273-286`), então os 50 entram sem mudar a leitura; se não entrarem, o PR diz por quê. Run: `node --test scripts/hexgym/*.test.mjs && node scripts/hexgym/check.mjs scripts packages app`. Expected: passa; a parte `packages` cresce 50 e a `scripts` 1; o build do Watch, na parte `app`, compila com o pacote ligado.
- [ ] **Step 6: Commit** "O WatchCore do openGym em apple/, com acesso público e os testes".

---

### Task 2: O resumo para o Watch no motor

**Depende de:** nenhuma. Combina o pacote do motor com as fases 2 e 3 antes de gerar.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 2, na parte do resumo.

**Files:**
- Create: `apple/Packages/HexEngine/JS/watch.js`, `watch.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Watch.swift`, `Tests/HexEngineTests/WatchTests.swift`
- Create: `frontend/src/lib/watch-snapshot.parity.test.js`
- Modify: `apple/Packages/HexEngine/JS/runtime.js` (as exportações), `scripts/hexgym/engine-load.mjs` (as duas metas do resumo), o script do motor gerado

**Interfaces:**
- Consumes: `buildCombinedEntries`, `deriveSessionName` (`session-merge.js`); `modeOf`, `setLabel`, `lastEntryFor`, `effectiveRoutineIds`, `isBw`, `isPerSide`, `EFFORT`, `effortOf` (`history.js`); `isWarmupRow`, `isSideSet`, `syncSideAggregate` (`workout-model.js`); `bestSetFor` (`exercise-history.js`); `weightIncrement` (`progression.js`); `sessionHistory` (`backfill.js`); `EXIDX`, `isAssisted` (`exercises.js`); `exerciseNameText` (`format.js:60`, com o `capWords`, o mesmo nome que o openGym manda); `restRunning` (`session-controller.js`); `liveBytes` (`session.js`), ou a mesma conta de bytes em UTF-8 sem `TextEncoder`. O `plannedType` do `health-connect.js` entra se o módulo for limpo para o motor; senão, a regra dele vai copiada para o `watch.js`, com as linhas citadas.
- Produces:
  - JS, em `watch.js`, cada função pura e sem relógio:
    - `watchReady(S, today)` → `{ today: ReadySession | null, others: ReadySession[] }`, o `buildReady` do `watch-sync.js:131-155`, com o `READY_MAX = 8`.
    - `watchSnapshot(S, extras, now)` → o objeto `Snapshot` do openGym, campo a campo: `{ v: 1, unit, restSec, ready, active, settings, healthGone, discarded }`. O `active` é o do `buildSnapshot` (`watch-sync.js:157-185`), com cada entrada pelo `watchEntry` de lá sem os campos de clipe, e o `rest: { endsAt }` quando o `restRunning(A.rest, now)` (o descanso do openGym mora no `useUI`, o do HexGym no `active.rest`, escolha 13 da fase 3; a pausa de trocar de lado também vai, como o `timer` de lá). O `settings` é o `settingsForWatch` do `watch-settings.js:72` feito com as preferências que vêm no `extras`, mais o que o `watchExtras` de lá acrescenta (o `lang`, o `effort` do `effortOf(S)`, `weighIn: false` e nenhum `lastBw`, escolha 16). O `healthGone` é o `healthGoneFor` de lá com o prefixo `hexgym-w-`. O `discarded` vem do `extras`. O `ready` é guardado: um segundo `watchSnapshot` com os mesmos objetos `S.routines`, `S.workouts`, `S.week`, `S.dayPlan`, `S.unit` e `S.exWeights` (a mesma identidade, que o `draftOf` mantém quando a parte não muda), o mesmo dia e o mesmo idioma reusa o `ready` de antes. O `last` e o `best` de cada exercício do treino também ficam guardados, como o `bestCache` do `watch-sync.js:64-75`: pela identidade do `S.workouts`, então um resumo depois de um `set.mark` (que não muda o histórico) reusa os dois, e é isso que deixa a meta de 30 ms de pé.
    - `fitSnapshot(snap, max = WATCH_SNAPSHOT_MAX)`, com `WATCH_SNAPSHOT_MAX = 48 * 1024`, na ordem do `watch-sync.js:408-428`.
    - O cabeçalho lista as linhas do `watch-sync.js` e do `watch-settings.js` que cada função reproduz.
  - JS, no `runtime.js`: `watchSnapshot(extrasJson, now)` → o texto JSON do resumo já cortado.
  - Swift, em `Watch.swift`:

```swift
public struct WatchShowPrefs: Codable, Equatable, Sendable {
  public var hr = true, last = true, elapsed = false, kcal = false, next = true
  public var rest = "ring"                       // "ring" | "plain"
}
public struct WatchExtras: Encodable, Sendable {
  public var health: Bool, restHaptics: Bool
  public var show: WatchShowPrefs
  public var discarded: [String]                 // os ids dos treinos descartados há menos de 12 h (Task 5)
}
extension HexEngine {
  public func watchSnapshot(_ extras: WatchExtras, now: Date = .now) throws -> String
}
```

  - `engine-load.mjs`: duas metas novas com o documento de 1.040 treinos: `SNAPSHOT_TICK_MS = 30` (o resumo de um treino em andamento, com o `ready` guardado, depois de marcar uma série) e `SNAPSHOT_FULL_MS = 150` (o primeiro, sem nada guardado).

- [ ] **Step 1: Write the failing tests** em `watch.test.mjs`, 8 testes:
  1. sem treino, `active: null`, o `unit` e o `restSec` do perfil, e o `ready` com o treino de hoje do PPL e as outras rotinas;
  2. com o treino em andamento, cada entrada tem o `id`, o nome no idioma, o `mode`, as séries com `w`, `r`, `done`, `warmup` e `at`, o `group` do superset, o `last` e o `best`, e o `cur`;
  3. o descanso contando no `active.rest` vai como `rest: { endsAt }`; acabado (`now ≥ endsAt`), `rest: null`;
  4. um `active` vindo do openGym, com aquecimento, drop set, lados, série com tempo, cardio e `noProg`, vira um `active` com as `sides` e o `sideUp` da série por lado, os `sec` da série com tempo e o `mode: 'cardio'` (Foco da revisão 4);
  5. o `settings` traz o que veio no `extras`, o `effort` do perfil, o `lang` do motor e `weighIn: false`; o `healthGone` traz `hexgym-w-<id>` de um treino apagado pelo `workout.delete` (Foco da revisão 5); o `discarded` vem como veio;
  6. com 1.040 treinos, oito rotinas e nomes de 70 letras, o JSON fica com 48 KB ou menos, as séries do treino em andamento ficam todas, e o corte segue a ordem do `fitSnapshot` (Foco da revisão 4);
  7. um segundo resumo depois de um `set.mark` reusa o `ready` e o `last` e o `best` das entradas (os mesmos objetos), um depois de mudar uma rotina faz um `ready` novo, e um depois de gravar um treino faz um `best` novo;
  8. com o `Date.now` trocado por uma função que lança, o `watchSnapshot` roda.
- [ ] **Step 2: Write the failing parity test** em `frontend/src/lib/watch-snapshot.parity.test.js`, 3 testes, com os mesmos `vi.mock` do `watch-sync.test.js` para os módulos do navegador: para três documentos (sem treino, o PPL em andamento com descanso, o `active` do openGym do teste 4), o `buildSnapshot(S, { timer, ready: buildReady(S, hoje) })` do openGym, sem os campos de clipe, é igual ao `watchSnapshot` do motor, sem o `settings`, o `healthGone` e o `discarded`, com o mesmo idioma e o `timer` montado do `active.rest`.
- [ ] **Step 3: Write the failing Swift tests** em `WatchTests.swift`, 2 testes: o `WatchExtras` vira o JSON que o `watch.js` espera; o `watchSnapshot` no JavaScriptCore de um documento com treino decodifica como um objeto com `v: 1` e o `active.entries` com os nomes em pt-BR.
- [ ] **Step 4: Run** `node --test apple/Packages/HexEngine/JS/watch.test.mjs`, `cd frontend && npx vitest run src/lib/watch-snapshot.parity.test.js` e o comando do pacote do HexEngine com `--filter WatchTests`. Expected: falham.
- [ ] **Step 5: Implement** o `watch.js`, as exportações do `runtime.js`, o `Watch.swift` e as metas do `engine-load.mjs`.
- [ ] **Step 6: Combine and generate**: a sessão da fase 4 combina pelo SendMessage com a da fase 3 e com a da fase 2 que ninguém está gerando o pacote; depois, `git merge origin/develop` se `develop` andou. Run: `node scripts/build-hexgym-engine.mjs && cd frontend && npm test && cd .. && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 8, a `packages` 2 e a `load` 2 (de 7 para 9); o PR diz o tempo das duas metas novas.
- [ ] **Step 7: Commit** "O resumo do treino para o Watch, no motor".

---

### Task 3: Os eventos do Watch no motor

**Depende de:** Task 2. Combina o pacote do motor com as fases 2 e 3 antes de gerar.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 12.

**Files:**
- Modify: `frontend/src/lib/session-controller.js` e `session-controller.test.js` (o lado no `set.mark` e no `set.update`)
- Modify: `apple/Packages/HexEngine/JS/watch.js`, `watch.test.mjs`, `runtime.js`, `Sources/HexEngine/Watch.swift`, `Tests/HexEngineTests/WatchTests.swift`, o script do motor gerado

**Interfaces:**
- Consumes: `step`, o `columnsOf` e o `SET_LIMITS` (o controlador; exportados, se ainda não forem), `apply` e `keyOf` (`session.js`), `sanitizeHr` (`heart-rate.js`), `setSideField`, `toggleSide`, `syncSideAggregate`, `isSideSet` (`workout-model.js`), `sideRestFor` (`supersetFlow.js:172`), `workoutVolume` (`history.js`), `stampChange`, `stampWorkout` (`sync-merge.js`), `draftOf`.
- Produces:
  - No controlador: `set.mark { entry, set, done, side? }` e `set.update { entry, set, fields, side?, cascade? }`. O `side`, `'L'` ou `'R'`, só vale numa série por lado (`isSideSet`); noutra, `TypeError` (o `watchEvents` filtra antes, como o `oneSide` do `Workout.jsx:1921`). Com `side`, o `set.mark` marca só aquele lado pelo `toggleSide` e grava o `at: now` na linha a cada lado feito, como o `toggle` do `Workout.jsx:1793` e o `markSide` do WatchCore (`SessionCore.swift:149`); com um lado feito e o outro faltando, começa a pausa `switch` do `sideRestFor(target, { timed: false })` quando ela é maior que 0 (`Workout.jsx:1819-1826`); com os dois feitos, a linha fica feita e começa o descanso da série. O `set.update` com `side` grava os campos daquele lado pelo `setSideField`, como o `setDone` do `Workout.jsx:1935-1940`. O `cascade: false` grava o `w` só naquela série, sem o `cascadeWeight` e sem marcar a série como mexida à mão, como o `setDone` do openGym (`if (w != null) set.w = w`, `Workout.jsx:1941`); o padrão continua a cascata (escolha 17). Sem `side` e sem `cascade`, as duas ações ficam como a fase 3 fez.
  - JS, em `watch.js`: `watchEvents(S, events, now)` → `{ doc, changed, applied, ignored, effects, finished, healthDeleted }`. Cada evento roda na ordem e cai em `applied` (fez efeito) ou `ignored` (sem efeito agora: outro treino, uma série que não existe mais, um tipo desconhecido, ou um `TypeError` do controlador), e nenhum para a fila, porque o motor está sempre pronto (no openGym, um evento esperava a tela do treino montar). Um `TypeError` do controlador num evento deixa o documento como estava antes daquele evento e manda o evento para o `ignored`, sem segurar os outros, como o `liveEvents` da fase 3 (`session.js:514-522`); outro erro sobe. Os eventos, com o `now` de cada um igual ao `at` dele arredondado para o ms inteiro (o Watch manda fração, e o `liveEvents` arredonda, `session.js:512`):
    - `start { wid, routineIds, at }`: sem treino em andamento, o `start` do controlador com `id: wid` e `now: at`, como o `appHandlers.start` do `App.jsx:396`. Com um treino em andamento, nada (o do iPhone fica, como o `applyEvents` do `watch-sync.js:259-266`), e o evento vai para o `ignored`. Um `start` com um `wid` que já está em `S.workouts` (uma tentativa de novo que chega depois do `finish`) também vai para o `ignored`. O `bw` não entra (escolha 16).
    - `setDone { wid, exId, entryIdx, setIdx, w?, r?, sec?, side?, hr?, rpe?, rir?, at }`, no treino em andamento com `id === wid`: a entrada pelo `entryIndexOf` do `watch-sync.js` (o `exId` e o `entryIdx`), e a regra do `setDone` do `Workout.jsx:1916-1950`: se a série (ou o lado) já está feita com um `at` mais novo que o do evento, só o batimento entra, e o esforço só preenche uma série sem esforço; senão, só os campos que a série aceita entram: os do `columnsOf` dela (no cardio nenhum, na série com tempo o `w` e o `sec`, e o esforço só na escala do perfil, pelo `effortFrom`), cada um dentro do `SET_LIMITS` (um valor fora do limite é largado, e a série é marcada mesmo assim). Eles vão num `set.update` com `cascade: false` (escolha 17), e o `side` só se a série é por lado, como o `oneSide`; sem campo sobrando, não há `set.update`. Depois, `set.mark` com `done: true` (e o `side`) se ainda não estava feita, e o `at` do evento e o `hr` do `sanitizeHr` na série. Num treino já salvo com `id === wid`, o `patchSetIn` do `watch-sync.js:600`, copiado para o `watch.js` com as linhas citadas, com o `ifNewer: at` e o `recount` do volume, carimbado pelo `stampWorkout(w, now)` com o `now` do escoamento (o padrão de lá é o `Date.now()`, `sync-merge.js:214`).
    - `finish { wid, at }` e `discard { wid }`, no treino em andamento com `id === wid`: o `finish` do controlador com `now: at` (escolha 12) ou o `discard`. O `finished` é o resultado do `finish`, o mesmo da fase 3.
    - `setHr { wid, exId, entryIdx, setIdx, hr?, restHr? }`: o `hr` e o `restHr` do `sanitizeHr` na série, no treino em andamento ou no salvo, como lá; sem leitura que preste, `ignored`.
    - `healthDeleted { ids }`: vai para o `healthDeleted` do resultado, sem mudar o documento (o Saúde do iPhone é da fase 5).
    - `weighIn` e `watchStatus`: `ignored` no motor (o `watchStatus` é do Swift, Task 5).
    - Os efeitos são os do controlador, na ordem, e o documento é carimbado com o `now` do escoamento, não com o `at`.
  - JS, no `runtime.js`: `watchEvents(eventsJson, now)` → `{ applied, ignored, effects, finished, healthDeleted }`.
  - Swift, em `Watch.swift`:

```swift
public struct WatchEventsOutcome: Decodable, Equatable, Sendable {
  public let applied: [String], ignored: [String]
  public let effects: [SessionEffect]
  public let finished: FinishSummary?
  public let healthDeleted: [String]
}
extension HexEngine {
  public func watchEvents(_ events: [String], now: Date = .now) throws -> WatchEventsOutcome   // cada evento é o texto JSON que chegou do Watch
}
```

  O motor não guarda quais ids já aplicou: quem não manda de novo é a fila do iPhone (Task 5), como o `gym_watch_applied` do openGym. Por isso o mesmo `setDone` duas vezes não pode marcar duas vezes nem estragar a série, e o teste cobra.

- [ ] **Step 1: Write the failing controller tests** em `session-controller.test.js`, 3 testes:
  1. numa série por lado, `set.mark` com `side: 'L'` marca só o esquerdo e grava o `at` da linha; sem `sideRestSec` não começa descanso, e com `sideRestSec: 15` começa a pausa `switch` de 15 s; o `R` depois deixa a linha feita, com o `at` novo e o descanso da série;
  2. `set.update` com `side` grava o `w` e o `r` do lado, e `side` numa série que não é por lado lança;
  3. `set.update` com `w` e `cascade: false` grava a carga só naquela série e não mexe nas seguintes; sem o `cascade`, a cascata da fase 3 segue.
- [ ] **Step 2: Write the failing tests** em `watch.test.mjs`, 10 testes:
  1. `start` sem treino abre o treino das rotinas com o `id` do Watch e o `start` do `at`; com um treino do iPhone rodando, nada muda e o evento vai para o `ignored` (Foco da revisão 5); um `start` com o `wid` de um treino já salvo vai para o `ignored`;
  2. `setDone` marca a série com o `w`, o `r`, o esforço, o `at` (arredondado, vindo com fração) e o `hr` do evento, sem mexer na carga das séries seguintes, e dá os efeitos do controlador (o `rest.started` conta do `at`);
  3. o mesmo `setDone` duas vezes deixa a série como uma vez só (Foco da revisão 1);
  4. a série marcada no iPhone com um `at` mais novo fica com os números do iPhone, e o `hr` do Watch entra; com um `at` mais velho, os números do Watch vencem (Foco da revisão 2);
  5. `setDone` de um lado, e depois do outro, numa série por lado, como no Watch;
  6. `setDone` de um treino já salvo muda a série dele, refaz o volume e carimba o treino com o `now` do escoamento; de um treino que não existe, `ignored`;
  7. `finish` com o `at` de três horas antes grava o treino com o fim da última série, dá o `finished` e o `activity.end`; `discard` tira o treino sem gravar; os dois de outro `wid` vão para o `ignored`;
  8. uma volta inteira longe do iPhone: `start`, seis `setDone` e `finish`, chegando todos de uma vez horas depois, gravam o treino com as horas do Watch (Foco da revisão 1);
  9. `setHr` põe o `restHr` numa série de um treino salvo; `healthDeleted` volta no resultado sem mudar o documento; um tipo desconhecido vai para o `ignored`;
  10. o que o Watch manda e a série não aceita não trava nada: um `setDone` de cardio sem número marca a série sem `set.update`; um de série com tempo grava o `sec`; um com `rir` num perfil `rpe` marca a série sem o esforço; um com carga de 1.400 marca a série sem a carga; um com `side` numa série que não é por lado marca a série inteira; e o `setDone` que vem depois de cada um é aplicado (Foco da revisão 4).
- [ ] **Step 3: Write the failing Swift test** em `WatchTests.swift`, 1 teste: `watchEvents` com um `start` e um `setDone` no JavaScriptCore dá o `WatchEventsOutcome` com os dois ids no `applied` e o `activeWorkout` com a série feita.
- [ ] **Step 4: Run** `cd frontend && npx vitest run src/lib/session-controller.test.js`, `node --test apple/Packages/HexEngine/JS/watch.test.mjs` e o comando do pacote com `--filter WatchTests`. Expected: os novos falham.
- [ ] **Step 5: Implement** o lado no controlador, o `watchEvents` e o Swift.
- [ ] **Step 6: Combine and generate**, como na Task 2. Run: `node scripts/build-hexgym-engine.mjs && cd frontend && npm test && cd .. && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 13 (os 3 do controlador caem no `vitest.hexengine.config.js` como os da fase 3) e a `packages` 1.
- [ ] **Step 7: Commit** "Os eventos do Watch no motor, pelo controlador do treino".

---

### Task 4: O modelo do Watch, a conversa do lado dele e os testes do Watch

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2 e 15, no lado do Watch.

**Files:**
- Create: `apple/HexGymWatch/Model/WatchStore.swift`, `WatchSessionLink.swift`, `WatchContext.swift`, `WatchFixtures.swift` (inteiro dentro de `#if DEBUG`)
- Create: o alvo `HexGymWatchTests` (pasta `apple/HexGymWatchTests/`, grupo sincronizado, `WATCHOS_DEPLOYMENT_TARGET = 26.0`, `TEST_HOST` no `HexGymWatch`) com `WatchStoreTests.swift` e `WatchFixturesTests.swift`
- Modify: `apple/HexGymWatch/HexGymWatchApp.swift` (o `WatchStore` no ambiente; o tema que chega do iPhone), `apple/HexGym.xcodeproj/project.pbxproj` e `xcshareddata/xcschemes/HexGymWatch.xcscheme` (o alvo de teste no `Testables`), `scripts/hexgym/xcode.mjs` e `xcode.test.mjs` (o `pickSimulator` do Watch), `scripts/hexgym/check.mjs` e `check.test.mjs` (a rodada "testes do Watch"), `scripts/hexgym/project-format.test.mjs` (um teste próprio do alvo `HexGymWatchTests`: o `TEST_HOST` no `HexGymWatch` e o `WATCHOS_DEPLOYMENT_TARGET = 26.0`; ele fica fora do `TARGETS`, que é a lista dos alvos com o HexDesign ligado), `docs/hexgym/design-system/cores.md:136` (a frase "A ida do tema do iPhone para o Watch é da fase 4" passa a dizer como ele vai)

**Interfaces:**
- Consumes: o `WatchCore` (Task 1), o `ThemeModel` e o `ThemeStore` do HexDesign.
- Produces:

```swift
struct WatchContext: Equatable, Sendable {          // o que o iPhone manda no applicationContext
  let snapshot: String, at: Double, theme: String?  // as chaves "snapshot", "at" e "theme"
  init?(_ dictionary: [String: Any])
}
@MainActor protocol PhoneLink: AnyObject {
  var queued: Int { get }                            // outstandingUserInfoTransfers
  var reachable: Bool { get }
  func send(event json: String, tries: Int)          // transferUserInfo(["event": json, "tries": tries])
}
@MainActor protocol WorkoutHealth: AnyObject {       // o de verdade é da Task 10
  var heartRate: Double? { get }                     // o batimento de agora, para o HeartRateBadge
  var calories: Double? { get }                      // as calorias ativas do treino até agora
  func prepare(type: String?) ; func start(workoutID: String, type: String?, at: Date)
  func recover(workoutID: String) async -> Bool      // recoverActiveWorkoutSession, depois de o app morrer
  func stats(from: Date, to: Date) -> [String: Double]?   // "hr" e "hrMax" do trecho, como o health.stats do openGym
  func pause() ; func resume()                       // o SensorPlan do WatchCore
  func end(save: Bool, at: Date) async -> HealthTotals?
  func delete(syncIDs: [String]) async -> [String]   // os que saíram do Saúde
}
struct HealthTotals: Equatable, Sendable { var hrAvg: Double?, hrMax: Double?, calories: Double? }
@MainActor protocol WatchAlerts: AnyObject { func scheduleRest(at: Date, next: String?) ; func cancelRest() }   // o de verdade é da Task 8

@Observable @MainActor final class WatchStore {
  init(defaults: UserDefaults, link: any PhoneLink, health: any WorkoutHealth, alerts: any WatchAlerts, theme: ThemeModel?)
  private(set) var state: SessionState              // gravado em "hexgym.sessionState" a cada mudança
  private(set) var heardFromPhone: Bool             // "hexgym.heardFromPhone"
  private(set) var rest: WatchRest?                 // { endsAt: Date, total: Int, entry: Int, set: Int }
  private(set) var countdownStart: Date?            // o 3, 2, 1 (Task 6 desenha)
  private(set) var summary: WorkoutSummary?
  private(set) var offline: Bool                    // queued > 0 && !reachable, como o updateLink do openGym
  func receive(_ context: WatchContext)             // SessionCore.applySnapshot, o tema, o healthGone, o discarded e os phoneTicks
  func start(_ session: ReadySession, now: Date)    // a contagem; depois begin
  func begin(now: Date)                             // SessionCore.start, o evento start, a sessão do HealthKit
  func tick(entry: Int, set: Int, side: String?, w: Double?, r: Double?, sec: Double?, effort: Effort.Rating?, now: Date)
  func skip(entry: Int, set: Int)
  func adjustRest(by seconds: Int, now: Date) ; func skipRest()
  func finish(discard: Bool, now: Date) async
  func dismissSummary()
}
```

  - O `WatchStore` é o `SessionStore` do openGym (`frontend/ios/App/Watch/SessionStore.swift`) sem os clipes, a pesagem e a `DebugView`, no `@Observable` do HexGym e com as dependências atrás de protocolos. O que ele reproduz, com as linhas de lá no cabeçalho: guardar o `SessionState` a cada mudança e voltar a ele ao abrir; aplicar o resumo pelo `SessionCore.applySnapshot` (um resumo sem o treino começado aqui não o encerra antes de confirmado, o `startedHere`; um treino terminado aqui não volta, o `finishedHere`); o treino que o iPhone terminou encerra aqui, e um que está no `discarded` fecha a sessão do HealthKit sem gravar; o `tick` pelo `SessionCore.tick`, com o evento `setDone` mandado na hora e o `hr` do `WorkoutHealth.stats(from:to:)` do trecho da série (`SessionStore.swift:421`); o `setHr` com o `restHr` quando o descanso fecha (`closeRest`, `:798-809`), e o das séries que o iPhone marcou, pelo `SessionCore.phoneTicks` (`:460-476`); o descanso pelo `SessionCore.next` (o `restSec` da entrada, ou o do resumo), e o descanso que o iPhone manda no `active.rest`; os eventos pelo `PhoneLink`, com a fila de antes da ativação em `"hexgym.outbox"` (até 500) e as três tentativas com 5 s entre elas do `didFinish userInfoTransfer`; o `healthGone` pelo `WorkoutHealth.delete`, com o evento `healthDeleted` depois, escolhidos por uma função própria do `WatchStore` (`healthToDelete(_ gone: [String]?, recent: [String]) -> [String]`, com o prefixo `hexgym-w-`), porque o `SessionCore.healthToDelete` da cópia só aceita o `opengym-w-` (`SessionCore.swift:269`) e a cópia não muda; o `watchStatus` ao ativar. O `wid` de um treino começado no pulso é `"watch-" + UUID`.
  - `WatchSessionLink: NSObject, WCSessionDelegate, PhoneLink` é o lado do WatchConnectivity: lê o contexto na ativação (`receivedApplicationContext`), no `didReceiveApplicationContext` e no `didReceiveMessage`, e entrega ao `WatchStore` na thread principal.
  - O tema: a chave `theme` do contexto, quando é um dos quatro temas, vai para o `ThemeModel` do Watch (o `ThemeStore.appGroupStore()`, que a galeria da fase 1 já usa).
  - `WatchFixtures`: `-HexGymWatchFixture <nome>` abre o `WatchStore` com um `UserDefaults(suiteName: "hexgym.fixture.<nome>")` limpo, um `PhoneLink` e um `WatchAlerts` que não fazem nada, um `WorkoutHealth` que dá sempre 128 bpm e 310 kcal (para os prints mostrarem o batimento e as calorias), e o estado do nome, com as horas levadas para agora como o `FixtureLoader` do iPhone faz: `sem-iphone` (nada recebido), `pronto` (o PPL com hoje Push e três outras rotinas), `nada-hoje` (as rotinas sem nada hoje), `treino` (o Push em andamento, 5 séries feitas, um superset), `descanso` (o mesmo, com 75 s pela frente), `descanso-numero` (o mesmo, com o `show.rest` "plain"), `lados` (uma série por lado e uma com tempo), `resumo` (o resumo de um treino com recorde, batimento e calorias) e `terminou` (25 minutos sem série). Os resumos preparados são JSON escritos à mão no formato do `Snapshot`, conferidos contra o `watchSnapshot` do motor por um teste do `HexEngine` só se a Task 2 já tiver entrado (senão, o PR diz).
  - `pickSimulator(json, 'Apple Watch')`: o Watch do runtime `watchOS-26` ou mais novo, o de maior tela entre os da versão mais nova. A parte `app` do `check.mjs` ganha a rodada "testes do Watch" depois de "testes do app": `xcodebuild -scheme HexGymWatch -destination id=<udid> -parallel-testing-enabled NO test`, contada pelo `xcresulttool` como a do iPhone.

- [ ] **Step 1: Write the failing tests**: `WatchStoreTests`, 9 testes, com um `UserDefaults` de suíte nova e um `PhoneLink`, um `WorkoutHealth` e um `WatchAlerts` falsos que guardam as chamadas: um resumo do iPhone vira o `state.ready` e o `state.workout`, e o tema vai para o `ThemeModel`; `begin` manda o evento `start` com o `wid` "watch-…" e chama o `start` do HealthKit; `tick` manda o `setDone` com os números e começa o descanso que o `SessionCore.next` diz; um resumo velho, sem a série que o pulso marcou, não a desmarca, e um resumo sem o treino começado aqui não o encerra (Foco da revisão 1); um resumo sem o treino que o iPhone terminou encerra aqui, e um com o id no `discarded` chama o `end(save: false)` (Foco da revisão 5); um `WatchStore` novo com o mesmo `UserDefaults` volta no mesmo treino e no mesmo descanso (Foco da revisão 3); com o `queued` acima de 0 e sem alcance, `offline` é verdadeiro; um resumo com `healthGone: ["hexgym-w-a", "opengym-w-b"]` chama o `delete(syncIDs: ["hexgym-w-a"])` uma vez e depois manda o `healthDeleted` (Foco da revisão 5); um `tick` manda o `hr` do `WorkoutHealth` falso, e um resumo com uma série que o iPhone marcou manda um `setHr` com o batimento dele (Foco da revisão 2). `WatchFixturesTests`, 1: os nove estados abrem e o `descanso` deixa 75 s pela frente. No `xcode.test.mjs`, 1: o `pickSimulator` do Watch pega o watchOS 26 mais novo e recusa o 11. No `project-format.test.mjs`, 1: o alvo `HexGymWatchTests` tem o `TEST_HOST` no `HexGymWatch` e o `WATCHOS_DEPLOYMENT_TARGET = 26.0`.
- [ ] **Step 2: Run** `node --test scripts/hexgym/xcode.test.mjs scripts/hexgym/project-format.test.mjs` e `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o alvo de teste, o `WatchStore`, o link, o contexto, os estados preparados, o `pickSimulator` e a rodada nova.
- [ ] **Step 4: Run** `node --test scripts/hexgym/*.test.mjs && node scripts/hexgym/check.mjs scripts app`. Expected: passa; a parte `scripts` cresce 2 e a `app` 10 (a rodada nova conta os testes do Watch). O `check.test.mjs` espera os nomes `['build do app', 'build do Watch', 'testes do app', 'testes do Watch']`.
- [ ] **Step 5: Commit** "O modelo do treino no Watch e o alvo de testes do Watch".

---

### Task 5: A conversa do lado do iPhone

**Depende de:** Task 3.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 11 e 15, no lado do iPhone.

**Files:**
- Create: `apple/HexGym/Watch/WatchLink.swift`, `WatchInbox.swift`, `WatchSync.swift`, `WatchPrefs.swift`
- Create: `apple/HexGymTests/WatchInboxTests.swift`, `WatchSyncTests.swift`
- Modify: `apple/HexGym/AppModel.swift` (`applyWatchEvents`), `apple/HexGym/HexGymApp.swift` (ligar o `WatchSync` e escoar ao abrir e ao voltar para a frente), `apple/HexGym/Workout/SessionEffects.swift` e `WorkoutSession.swift` (a origem dos efeitos)

**Interfaces:**
- Consumes: `HexEngine.watchSnapshot`, `watchEvents`, `WatchExtras`, `WatchEventsOutcome` (Tasks 2 e 3), `AppModel.revision`, `AppModel.flush()`, `WorkoutSession.refresh()`, `ThemeModel`.
- Produces:

```swift
@MainActor protocol WatchTransport: AnyObject {
  var isReady: Bool { get }                         // ativada, isPaired e isWatchAppInstalled
  var isReachable: Bool { get }
  func updateContext(_ payload: WatchPayload) throws // ["snapshot": String, "at": Double, "theme": String]
  func sendMessage(_ payload: WatchPayload)          // só com isReachable, sem resposta
  var onEvent: ((String) -> Void)? { get set }       // o texto JSON de um evento, na ordem
  var onReady: (() -> Void)? { get set }
}
struct WatchPayload: Equatable, Sendable { let snapshot: String; let at: Double; let theme: String }
final class WatchInbox: Sendable {                   // Application Support do iPhone, fora do App Group
  init(directory: URL)                               // a trava é um Mutex do Synchronization; tudo síncrono
  func add(_ json: String) -> Bool                   // falso para id sem texto, já na fila ou já aplicado; grava no disco antes de voltar
  func pending() -> [String]                         // na ordem de chegada, até 500
  func ack(_ ids: [String])                          // sai da fila e entra nos aplicados (os últimos 300)
}
struct WatchPrefs: Codable, Equatable, Sendable {    // os padrões do watch-settings.js, sem o clipe
  var enabled = true, autoShow = true, restHaptics = true, health = true
  var show = WatchShowPrefs()
}
struct WatchStatus: Codable, Equatable, Sendable { var health: String?, version: String?, at: Date }
@MainActor final class WatchPrefsStore {             // UserDefaults do App Group, chaves "hexgym.watch" e "hexgym.watch.status"
  init(defaults: UserDefaults)
  var prefs: WatchPrefs ; var status: WatchStatus?
  func discarded(now: Date) -> [String]              // os descartados há menos de 12 h, até 5, como o DISCARDED_FOR_MS
  func markDiscarded(_ wid: String, now: Date)
  var watchRestEndsAt: Date?                         // o fim do último descanso que veio de um evento do Watch
}
@Observable @MainActor final class WatchSync {
  init(model: AppModel, transport: any WatchTransport, inbox: WatchInbox, prefs: WatchPrefsStore, theme: ThemeModel)
  func start()                                       // passa a olhar o revision, o tema e o WatchPrefsStore, com 400 ms de espera
  func sendNow(now: Date) async                      // monta e manda, se mudou desde o último
  func drain(now: Date) async                        // escoa a fila
  private(set) var lastSent: String?
  private(set) var fromWatch: Set<String>            // os wid dos start aplicados, para o shouldOpen da Task 13
}
```

  - `WatchLink` é o `WCSessionDelegate` do iPhone, o `WatchBridgePlugin.swift` do openGym em Swift puro: o `didReceiveUserInfo` lê a chave `"event"`, grava na `WatchInbox` pelo `add` síncrono antes de devolver (o `queue.sync` de lá, `WatchBridgePlugin.swift:265-281`: depois que o método volta, o WatchConnectivity dá a transferência por entregue e o app acordado no fundo pode ser suspenso, então um `actor` ou um `Task` perderia o evento) e avisa o `WatchSync`.
  - `WatchSync.sendNow`: com as preferências `enabled` e o `isReady`, monta o resumo pelo `watchSnapshot` com o `WatchExtras` das preferências e dos descartados, e manda pelo `updateContext` e, com alcance, pelo `sendMessage`, como o `sendSnapshot` do openGym (`WatchBridgePlugin.swift:106-131`), com o `at` em segundos para o iOS não engolir um contexto igual. Um resumo igual ao último não vai de novo. Sem treino em andamento, o resumo vai também, para o Watch ter o `ready`. Com "Mandar o treino para o Watch" (`enabled`) desligado, vai um resumo vazio, sem `ready` nem `active`, para o Watch largar o que tinha, como o openGym (`watch-sync.js:530-532`).
  - `WatchSync.drain`: pega a `pending()`, tira o `watchStatus` (vai para o `WatchPrefsStore.status`), põe no `fromWatch` o `wid` de cada `start`, manda o resto ao `AppModel.applyWatchEvents`, espera o `flush()` gravar o documento, e só então `ack` dos `applied` e dos `ignored` (Foco da revisão 3). Depois, o `WorkoutSession.refresh()` e os efeitos com a origem `.watch`. Um erro do motor deixa tudo na fila para a próxima vez.
  - `AppModel.applyWatchEvents(_ events: [String], now: Date) async throws -> WatchEventsOutcome`: o motor e a mesma gravação de 0,5 s do `perform`.
  - A origem dos efeitos: `SessionEffects.run(_:origin:)`, com `enum EffectOrigin { case phone, watch }`. Com `.watch`, o `haptic` não toca e o `rest.started` não agenda o aviso do iPhone (e cancela um que estivesse agendado) e guarda o `endsAt` dele no `WatchPrefsStore.watchRestEndsAt`; o `resume` do `SessionEffects` (o que o `WorkoutSession.refresh()` chama a cada volta para a frente, `SessionEffects.swift:73-79`) não agenda um descanso com esse `endsAt`, senão o iPhone bloqueado espelharia o aviso no pulso e o pulso vibraria duas vezes; o resto (a Live Activity, o `lastFinish`) fica igual (escolha 11). O descarte no iPhone de um treino começado no Watch chama o `WatchPrefsStore.markDiscarded` antes do `discard`.
  - O tema: o `theme` do `ThemeModel` do iPhone vai no `WatchPayload`, e trocar o tema manda um resumo novo.

- [ ] **Step 1: Write the failing tests**: `WatchInboxTests`, 4 testes, numa pasta temporária: o mesmo id duas vezes entra uma vez; o `ack` tira da fila e um id aplicado que chega de novo não entra (Foco da revisão 1); uma `WatchInbox` nova na mesma pasta tem a mesma fila (Foco da revisão 3); o arquivo lido logo depois do `add`, sem `await`, já tem o evento (Foco da revisão 3). `WatchSyncTests`, 6 testes, com o motor de verdade, um `DocumentStore` numa pasta temporária e um `WatchTransport` falso: depois de começar um treino no iPhone, o resumo vai em 400 ms, uma vez, com o tema; um resumo igual não vai de novo; um `start` e dois `setDone` na fila viram o treino com as duas séries, e o `ack` vem depois do documento gravado (o `DocumentStore` lido de novo tem as séries); com o motor falhando, nada sai da fila; uma série vinda do Watch não agenda o aviso do iPhone nem muda o `haptic` do `WorkoutSession`, e um `refresh()` do `WorkoutSession` depois dela também não chama o `schedule` do `RestAlerts` falso (escolha 11); com `enabled` desligado vai um resumo vazio, e o `drain` de um `start` põe o `wid` no `fromWatch`.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o link, a fila, a conversa, as preferências e a origem dos efeitos.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 10.
- [ ] **Step 5: The pair in the simulator**: com a Task 4 em `develop`, o PR tenta a conversa num par de simuladores (`xcrun simctl pair <watch> <iphone>`, os dois apps com os documentos preparados `semana-ppl` e `sem-iphone`): o Watch recebe o resumo, e um treino começado no iPhone aparece nele. Print das duas telas. Se o WatchConnectivity não entregar no simulador, o PR diz, e o caso vai para a lista do aparelho.
- [ ] **Step 6: Commit** "A conversa com o Watch do lado do iPhone".

---

### Task 6: O Início do Watch e começar o treino

**Depende de:** Task 4.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 3, e o texto abaixo.

**Files:**
- Create: `apple/HexGymWatch/Screens/WatchRootView.swift`, `ReadyView.swift`, `CountdownView.swift`, `ReadyModel.swift`
- Create: `apple/HexGymWatchTests/ReadyModelTests.swift`
- Modify: `apple/HexGymWatch/HexGymWatchApp.swift` (o `WatchRootView` no lugar do `WatchHomeView`; a galeria continua pelo `-HexGymGallery`), `apple/HexGymWatch/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WatchStore` (`state.ready`, `heardFromPhone`, `countdownStart`, `start`, `begin`), `Countdown` (WatchCore), `HexWordmark`, `HexGlassCard`, `.hexPrimary`, `RollingNumber`, `HexHaptic`.
- Produces:
  - `WatchRootView`: o roteador, na ordem de prioridade do `RootView` do openGym sem a pesagem: o resumo (Task 9), a contagem, a pergunta de inatividade (Task 9), o descanso (Task 8), as páginas do treino (Task 7), e o Início. Até as Tasks 7 a 9, as telas que ainda não existem mostram um `Text` com o nome do exercício atual.
  - `ReadyView`: o Início da escolha 3. Cada rotina da lista mostra o nome e "6 exercícios"; tocar começa ela.
  - `CountdownView`: 3, 2, 1 em `.hexFont(.display)` pelo `RollingNumber`, contados pelo `Countdown.number(at:)` do WatchCore num `TimelineView`, com o `HexHaptic.increase` a cada número (o `.click` do openGym no Watch); no fim, o `WatchStore.begin`. Com Reduzir Movimento, o número troca sem rolar.
  - `struct ReadyModel`: os textos e as decisões do Início a partir do `Ready` e do `heardFromPhone`: o título do cartão, "1 exercício" e "6 exercícios", "Nada marcado para hoje", o texto de antes do primeiro resumo, e a fala do VoiceOver do cartão ("Hoje: Push, 6 exercícios. Começar.").

- [ ] **Step 1: Write the failing tests** em `ReadyModelTests.swift`, 3 testes: os textos com o treino de hoje, sem nada hoje e antes do primeiro resumo; o singular e o plural dos exercícios nos dois idiomas; a fala do cartão.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o roteador, o Início, a contagem e o modelo.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: o Início com `pronto` no Ultravioleta e no Cobre, com `nada-hoje`, com `sem-iphone`, e o Início no maior tamanho de texto; a contagem parada no 2 (`-HexGymWatchFixture pronto -HexGymWatchCountdown YES`, que a Task cria, só no Debug). O toque e o háptico ficam para o aparelho.
- [ ] **Step 6: Commit** "O Início do Watch e a contagem para começar".

---

### Task 7: A série no pulso: a página do exercício, a coroa e o Double Tap

**Depende de:** Task 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 4, e o texto abaixo.

**Files:**
- Create: `apple/HexGymWatch/Screens/ExercisePager.swift`, `ExercisePage.swift`, `ExercisePageModel.swift`, `HoldView.swift`, `SetDots.swift`, `WorkoutExtrasBar.swift`, `OfflineSign.swift`
- Create: `apple/Packages/HexDesign/Sources/HexDesign/Components/SecondsInput.swift`, `apple/Packages/HexDesign/Tests/HexDesignTests/SecondsInputTests.swift`
- Create: `apple/HexGymWatchTests/ExercisePageModelTests.swift`
- Modify: `apple/HexGymWatch/Model/WatchStore.swift` (o `pick` e a série com tempo), `WatchFixtures.swift` (os argumentos desta Task), `apple/HexGymWatch/Screens/WatchRootView.swift`, `apple/HexGymWatch/Localizable.xcstrings`, `docs/hexgym/design-system/componentes.md` (a frase "a tela do treino do Watch é da fase 3" vira o que esta Task fez, e o `SecondsInput` entra na lista)

**Interfaces:**
- Consumes: `WatchStore` (`state.workout`, `state.entryIndex`, `state.pending`, `offline`, `tick`, `skip`), `WorkoutHealth.calories` (Task 4), `WatchShow.elapsed` e `kcal`, `SessionCore.setIndex`, `SessionCore.progress`, `TouchLock`, `Effort` (WatchCore), `LoadInput`, `RepsInput`, `EffortInput`, `WorkoutInputLayout`, `SlantedSegments`, `.hexPrimary`, `HexHaptic.setLogged`.
- Produces:
  - `ExercisePager`: `TabView` com `.tabViewStyle(.verticalPage)`, uma `ExercisePage` por entrada e a página "Terminar" por último (a Task 9 desenha; até lá, um botão "Terminar" que chama `finish(discard: false)`). Depois de uma série, a página anda sozinha para a próxima que o `SessionCore.next` diz, com o `TouchLock` de 1 s contra o toque que vinha para a página de antes, como o openGym.
  - `ExercisePage`: o nome em `.hexFont(.headline)` (até duas linhas, depois rola), "Série 2 de 3" (o aquecimento diz "Aquecimento"), as entradas da série atual (no modo `reps`, `LoadInput` e `RepsInput`, sem carga no peso do corpo; no modo `time`, a carga quando há e o `SecondsInput` novo, de 5 em 5; o `EffortInput` quando o `settings.effort` não é nulo), "Da última vez: 60 kg × 8" (o `last`, quando o `show.last`), os `SetDots` das séries, e o botão "Série feita" com `.handGestureShortcut(.primaryAction)`. Na série com tempo, o botão diz "Começar" e abre a `HoldView`. O passo da carga é o `step` da entrada (o do iPhone) ou o padrão do openGym (2,5 kg, 5 lb). O toque longo de 0,8 s em "Série feita" abre o `.alert` "Pular esta série?" com "Pular" e "Cancelar" (`WatchStore.skip`). Numa série por lado, o botão diz "Lado esquerdo feito" e depois "Lado direito feito", pelo `sideUp`. Numa entrada de cardio, só "Feito". A marca de um treino vindo do openGym que o pulso não edita (drop set, rest-pause) aparece como texto, e a série é marcada inteira (Foco da revisão 4).
  - O háptico: `.sensoryFeedback(HexHaptic.setLogged.feedback(on: .watch), trigger:)` a cada série; a coroa já toca o dela pelo HexDesign.
  - `SecondsInput(value: Int, onStep:)`, no HexDesign: o `RepsInput` com o rótulo "s" e o valor falado em segundos ("45 segundos"), porque o `RepsInput` tem o rótulo "reps" fixo (`WorkoutInput.swift:57-73`).
  - `HoldView`: a série com tempo contada no pulso, como o `HoldView` do openGym (`OpenGymWatchApp.swift:1043`): o tempo que conta, grande, pelo `TimelineView`, e "Parar" (`.hexPrimary`, com `.handGestureShortcut(.primaryAction)`), que marca a série com os segundos contados. No `WatchStore`: `startHold(now:)`, `endHold(now:)` e o `holdStart: Date?` guardado no estado, como o `SessionStore.swift:496-526`; o `endHold` chama o `tick` com o `sec` arredondado.
  - `SetDots`: um botão por série, desenhado como os segmentos do `SlantedSegments`; tocar numa série pulada chama o `WatchStore.pick(entry:set:)`, que a faz a próxima, como o `SetDots` e o `pick` do openGym (`OpenGymWatchApp.swift:882`, `SessionStore.swift:255`).
  - `WorkoutExtrasBar`: no alto da página, o tempo do treino (do `start` do treino, pelo `TimelineView`) quando o `show.elapsed`, e as calorias do `WorkoutHealth.calories` quando o `show.kcal` e houver número, como o `WorkoutExtras` do openGym (`OpenGymWatchApp.swift:538-556`).
  - `OfflineSign`: com o `WatchStore.offline`, um sinal pequeno no alto, com a fala "Sem conexão com o iPhone. As séries vão quando ele voltar.", como o `OfflineSign` do openGym (`OpenGymWatchApp.swift:150`).
  - O Always On: com o `isLuminanceReduced` do ambiente, os `TimelineView` da página e da `HoldView` passam a contar de minuto em minuto e o tempo aparece sem os segundos, como o openGym.
  - `struct ExercisePageModel`: os textos e as decisões da página a partir da `Entry`, do índice da série e do `pending`: o título da série, as entradas que aparecem por `mode` e por esforço, o rótulo do botão (série, lado, cardio), os números que o `tick` manda (o valor das entradas, ou o do `pending` quando o pulso já mexeu), a linha "Da última vez", o texto do tempo do treino e das calorias, e as falas do VoiceOver ("Supino reto, série 2 de 3, 60 quilos, 8 repetições").

- [ ] **Step 1: Write the failing tests** em `ExercisePageModelTests.swift`, 6 testes: o título e o rótulo para série normal, aquecimento, lado esquerdo, lado direito e cardio; as entradas por modo e esforço; os números do `tick` com e sem `pending`, em kg e em lb; com o estado `lados` e um `active` do openGym com drop set, toda série tem texto e botão (Foco da revisão 4); o tempo do treino ("12:34", e "12 min" no Always On) e as calorias ("310 kcal") só com o `show.elapsed` e o `show.kcal`, e sem calorias quando o número não vem; o rótulo da série com tempo ("Começar", "Parar") e os segundos contados. No `WatchStoreTests`, 2: o `pick` de uma série pulada a faz a próxima, e o `tick` seguinte marca ela; o `startHold` e o `endHold` mandam o `setDone` com os segundos contados, e um `WatchStore` novo no meio da contagem volta com o `holdStart`. No `SecondsInputTests`, 1: o rótulo "s", o passo de 5 e a fala em segundos nos dois idiomas.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs packages app`. Expected: falham.
- [ ] **Step 3: Implement** as páginas, o modelo, a série com tempo, os pontos, o tempo do treino, o sinal de sem conexão, o `SecondsInput` e o Double Tap.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs packages app`. Expected: passa; a parte `app` cresce 8 e a `packages` 1.
- [ ] **Step 5: Prints e vídeo**: a página com `treino` no Ultravioleta e no Ciano, a série por lado e a com tempo (`lados`), a carga com o foco da coroa (`-HexGymWatchFocus carga`), o esforço em RIR e em RPE, o alerta de pular (`-HexGymWatchAsk pular`), a série com tempo contando (`-HexGymWatchHold YES`), o tempo do treino e as calorias ligados (`-HexGymWatchShow elapsed,kcal`), o sinal de sem conexão (`-HexGymWatchOffline YES`), a página no Always On (`-HexGymWatchDimmed YES`, que põe o `isLuminanceReduced`, como o openGym), e a página no maior tamanho de texto; um vídeo marcando uma série e a página andando sozinha (`-HexGymWatchPage <n>` e uma marcação por argumento, `-HexGymWatchTick YES`). Todos esses argumentos são só do Debug. A coroa, o Double Tap e o háptico ficam para o aparelho.
- [ ] **Step 6: Commit** "A série no pulso: as páginas do treino, a coroa e o Double Tap".

---

### Task 8: O descanso no Watch

**Depende de:** Task 7.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 5 e 7.

**Files:**
- Create: `apple/HexGymWatch/Screens/RestView.swift`, `RestModel.swift`, `apple/HexGymWatch/Model/WatchHaptics.swift`, `WatchAlerts.swift` (o `SystemWatchAlerts`)
- Create: `apple/HexGymWatchTests/RestModelTests.swift`
- Modify: `apple/HexGymWatch/Screens/WatchRootView.swift`, `apple/HexGymWatch/Model/WatchStore.swift` (o háptico do fim e a repetição em 5 s, e o `inFront`), `WatchFixtures.swift` (o `-HexGymRestSeconds <n>`, só no Debug), `apple/HexGymWatch/HexGymWatchApp.swift` (o aviso de verdade e o `scenePhase` no `inFront`), `apple/HexGymWatch/Localizable.xcstrings`, `docs/hexgym/design-system/movimento-e-haptico.md` (a coluna do fundo)

**Interfaces:**
- Consumes: `WatchStore.rest`, `adjustRest(by:now:)`, `skipRest()`, `RestRing(total:remaining:)`, `RestRingModel`, `WatchShow.rest`, `WatchSettings.restHaptics`.
- Produces:
  - `RestView`: o `RestRing` com o `remaining` do `endsAt` por `TimelineView(.periodic(from:by: 1))` (com o `show.rest == "plain"`, só o número grande, como o openGym), "Agora: Supino reto, série 2 de 3" (quando o `show.next`), "+15 s" (`hexSecondaryButton`) e "Pular" (`.hexPrimary`, com `.handGestureShortcut(.primaryAction)`). No zero, com o app na frente, o `RestRing` toca o `restDone` dele (o `.start` do Watch na tabela da fase 1) e o VoiceOver anuncia "Descanso acabou"; a tela volta para a página da próxima série. No Always On, o tempo conta de minuto em minuto.
  - `WatchHaptics`: os do `enum Haptics` do openGym (`SessionStore.swift:1045-1053`), pelo `WKInterfaceDevice.current().play`, para o app no fundo: `done` → `.success`; `side` → `.click`; `restOver` → `.notification`, `.notification` em 0,45 s, `.directionUp` em 0,9 s; `start` → `.start`; `finished` → `.stop`, `.success` em 0,5 s, `.success` em 0,9 s; `skip` → `.directionDown`; `count` → `.click`; `ask` → `.notification`, `.notification` em 0,6 s; `discarded` → `.stop`; e o `record` (escolha 7) → `.success`, `.success` em 0,4 s. O `WatchStore` sabe se o app está na frente (`inFront`, do `scenePhase`): na frente, o háptico é o da tela; no fundo, o do `WatchHaptics`. No fim do descanso: na frente toca o do `RestRing`, no fundo o `restOver`, e nos dois casos o `restOver` de novo em 5 s se nada mudou, como o `restOver` do openGym, só com o `restHaptics` ligado.
  - `SystemWatchAlerts: WatchAlerts`: um aviso só, `hexgym.rest`, `.timeSensitive`, por `UNTimeIntervalNotificationTrigger` até 2 s depois do `endsAt`, título "Descanso acabou" e corpo "Agora: <exercício>, série <n> de <total>."; agendar de novo troca o anterior. O aviso é para o app que o sistema fechou: com o app rodando, o `WatchStore` toca o háptico no `endsAt` e cancela o aviso antes dos 2 s, e o `willPresent` devolve `[]` (escolha 5; o openGym devolve `[.banner, .sound]`, `SessionStore.swift:826-829`). A permissão é pedida no primeiro `begin`.
  - `struct RestModel`: o `remaining` (nunca negativo), o texto do tempo ("1:15"), a fala ("1 minuto e 15 segundos de descanso"), o "Agora: ..." da próxima série, e o título e o corpo do aviso.

- [ ] **Step 1: Write the failing tests** em `RestModelTests.swift`, 3 testes: o `remaining` antes, no e depois do `endsAt`; o tempo e a fala nos dois idiomas; o "Agora: ..." num superset e o aviso, com a hora 2 s depois do `endsAt`. E no `WatchStoreTests`, 1: o descanso acabado com o app no fundo chama o `restOver` duas vezes, com 5 s entre elas, e uma só se a pessoa mexer antes; com o app na frente, chama só o de 5 s; e nos dois casos o aviso agendado é cancelado.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela, os hápticos do fundo e o aviso.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints e vídeo**: o descanso com `descanso` no Ultravioleta e no Cobre, o descanso em número (`descanso-numero`), o descanso no Always On (`-HexGymWatchDimmed YES`), e no maior tamanho de texto; um vídeo com `-HexGymWatchFixture treino -HexGymRestSeconds 5` (todo descanso dura 5 s; só no Debug) do descanso até a próxima série. Os hápticos, o aviso com o pulso abaixado e o Double Tap ficam para o aparelho.
- [ ] **Step 6: Commit** "O descanso no Watch: o anel, os hápticos e o aviso".

---

### Task 9: O fim do treino no Watch e a pergunta de inatividade

**Depende de:** Task 7.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 6.

**Files:**
- Create: `apple/HexGymWatch/Screens/FinishPage.swift`, `SummaryView.swift`, `IdleAskView.swift`, `SummaryModel.swift`
- Create: `apple/HexGymWatchTests/SummaryModelTests.swift`
- Modify: `apple/HexGymWatch/Screens/ExercisePager.swift`, `WatchRootView.swift`, `apple/HexGymWatch/Model/WatchStore.swift` (a inatividade), `apple/HexGymWatch/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WatchStore.finish(discard:now:)`, `summary`, `dismissSummary()`, `Idle` (WatchCore: `askAfter` de 20 min, `endAfter` de 45 min, `lastSet`, `since`, `state`), `SessionCore.summary`, `WorkoutSummary`, `RecordStamp(isShown:)`, `RollingNumber`, `HexGlassCard`.
- Produces:
  - `FinishPage`: a última página do pager, "Terminar o treino?", com "Terminar" (`.hexPrimary`) e "Descartar" (`hexSecondaryButton`), e o `.alert` "Descartar este treino? As séries feitas não vão para o histórico." com "Descartar" (destrutivo) e "Cancelar".
  - `SummaryView`: "Treino feito", o nome, a duração, as séries e o volume em números grandes, os recordes (um `RecordStamp` que passa a `isShown: true` no `onAppear`, a única fonte do háptico de recorde, como no iPhone), o batimento médio e máximo e as calorias quando vierem (Task 10), e "Pronto".
  - A inatividade no `WatchStore`: um `Timer` de 30 s com 10 s de tolerância, como o `watchIdle` do openGym, que não conta com descanso em andamento nem com uma série com tempo contando (o `holdStart`, como o `SessionStore.swift:689`); no `ask`, a `IdleAskView` com "Terminou?", "Terminar" e "Continuar" (o `ask` dos hápticos); no `end`, o `finish(discard: false, now:)` com a hora da última série (`Idle.lastSet`).
  - `struct SummaryModel`: os textos do resumo a partir do `WorkoutSummary` (a duração "48 min" e "1 h 12 min", o volume na unidade, "1 série" e "18 séries", a linha de cada recorde, o batimento "Média 128 bpm, máximo 162", as calorias "310 kcal", e a fala do VoiceOver).

- [ ] **Step 1: Write the failing tests** em `SummaryModelTests.swift`, 3 testes: a duração abaixo e acima de uma hora e o volume em kg e em lb; o singular e o plural das séries nos dois idiomas, e o resumo sem batimento; as linhas dos recordes. E no `WatchStoreTests`, 1: com 20 minutos sem série vem o `ask`, "Continuar" zera a conta, com uma série com tempo contando não vem o `ask`, e com 45 minutos o treino termina com o fim da última série e o evento `finish` com esse `at`.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a página de terminar, o resumo, a pergunta e a inatividade.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a página "Terminar o treino?", o alerta de descartar (`-HexGymWatchAsk descartar`), o resumo com recorde (`resumo`) no Ultravioleta e no Cobre, a pergunta (`terminou`), e o resumo no maior tamanho de texto.
- [ ] **Step 6: Commit** "O fim do treino no Watch, o resumo e a pergunta de inatividade".

---

### Task 10: A sessão de treino do HealthKit

**Depende de:** Tasks 7 e 9.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 8, no Watch.

**Files:**
- Create: `apple/HexGymWatch/Health/WorkoutManager.swift`, `HeartRateBadge.swift`, `HealthModel.swift`
- Create: `apple/HexGymWatchTests/HealthModelTests.swift`
- Create: `apple/Config/HexGymWatch-Info.plist` (`WKBackgroundModes` com `workout-processing`; o `INFOPLIST_FILE` do alvo passa a apontar para ele, e as chaves `INFOPLIST_KEY_*` de hoje continuam)
- Modify: `apple/Config/HexGymWatch.entitlements` e `HexGym.entitlements` (`com.apple.developer.healthkit` e `com.apple.developer.healthkit.access` vazio), o `project.pbxproj` (o `INFOPLIST_FILE` do Watch, as chaves `INFOPLIST_KEY_NSHealthShareUsageDescription` e `INFOPLIST_KEY_NSHealthUpdateUsageDescription` no iPhone e no Watch), `apple/HexGymWatch/HexGymWatchApp.swift` (o `WKApplicationDelegateAdaptor` com o `handleActiveWorkoutRecovery` e o `handle(_ workoutConfiguration:)`; o `WorkoutManager` no lugar do `WorkoutHealth` vazio), `apple/HexGymWatch/Model/WatchStore.swift` (o `recover` ao abrir com um treino em andamento, e a pausa e a volta do `SensorPlan`), `apple/HexGymWatch/Screens/ExercisePage.swift` (o batimento), `SummaryView.swift` (o batimento e as calorias), `scripts/hexgym/project-format.test.mjs`, os catálogos de texto

**Interfaces:**
- Consumes: `WorkoutHealth` e `HealthTotals` (Task 4), `SensorPlan` (WatchCore), `WatchSettings.health`, `ReadySession.healthType`, `ActiveWorkout.healthType`.
- Produces:
  - `WorkoutManager: WorkoutHealth`, o protocolo inteiro da Task 4 (`heartRate`, `calories`, `prepare`, `start`, `recover`, `stats(from:to:)`, `pause`, `resume`, `end`, `delete`), o `WorkoutManager.swift` do openGym com as linhas citadas no cabeçalho: as permissões (compartilha `workoutType` e `activeEnergyBurned`; lê `workoutType`, `heartRate` e `activeEnergyBurned`), pedidas no primeiro `begin` com o `health` ligado; a sessão `HKWorkoutSession` com o `HKLiveWorkoutBuilder` e o `HKLiveWorkoutDataSource`, o `activityType` pela tabela `activityTypes` de lá (padrão `.traditionalStrengthTraining`) e `.indoor`; o `prepare` na contagem; a pausa depois de 3 h parada pelo `SensorPlan`; a recuperação pelo `recoverActiveWorkoutSession`; o batimento pelo `workoutBuilder(_:didCollectDataOf:)` e pela `HKAnchoredObjectQuery`, com a média e o máximo de cada série e de cada descanso (o `setHr` com o `restHr`); as calorias; o fim com `endCollection` e `finishWorkout` ou `discardWorkout`; os metadados `HKMetadataKeySyncIdentifier: "hexgym-w-<wid>"` e `HKMetadataKeySyncVersion: 1`; e o `delete(syncIDs:)` que apaga do Saúde os treinos do próprio app com aqueles ids, e as calorias junto.
  - `HeartRateBadge`: o batimento na página do exercício, com o `show.hr`, redesenhado a cada 4 s ou quando muda 5 bpm, e a fala "128 batimentos por minuto".
  - `struct HealthModel`: as decisões sem o HealthKit: o `activityType` de cada `healthType`, quando pedir a permissão, quando redesenhar o batimento, o `syncIdentifier` de um `wid`, e o que o `watchStatus` diz (`on`, `off` ou `denied`).
  - `project-format.test.mjs`: o `HexGymWatch.entitlements` e o `HexGym.entitlements` têm o HealthKit, e o `HexGymWatch-Info.plist` tem o `workout-processing`.

- [ ] **Step 1: Write the failing tests** em `HealthModelTests.swift`, 4 testes: o `activityType` de cada `healthType` e o padrão; o `syncIdentifier` `hexgym-w-<wid>`; o redesenho do batimento a cada 4 s ou 5 bpm; o `watchStatus` para permissão dada, negada e desligada. No `WatchStoreTests`, 1: um `WatchStore` que abre com um treino em andamento pede a recuperação da sessão, e um treino descartado chama o `end(save: false)` (Foco da revisão 3 e 5). No `project-format.test.mjs`, 1 teste.
- [ ] **Step 2: Run** `node --test scripts/hexgym/project-format.test.mjs` e `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a sessão, o batimento, as permissões, o plist e os entitlements.
- [ ] **Step 4: Run** `node --test scripts/hexgym/*.test.mjs && node scripts/hexgym/check.mjs scripts app`. Expected: passa; a parte `app` cresce 5 e a `scripts` 1. O PR roda uma vez o `xcodebuild -configuration Release build` do `HexGymWatch` e diz o resultado.
- [ ] **Step 5: Prints**: a página do exercício com o batimento e o resumo com o batimento e as calorias (pelos estados preparados `treino` e `resumo`, com o `WorkoutHealth` fixo em 128 bpm e 310 kcal da Task 4), e o pedido de permissão do HealthKit no simulador, se ele mostrar. O batimento de verdade, as calorias, o treino no app Saúde, o app vivo com o pulso abaixado e a recuperação depois de o watchOS fechar o app ficam para o aparelho. Ligar o HealthKit no App ID para o build interno é da conta do founder (Task 15).
- [ ] **Step 6: Commit** "A sessão de treino do HealthKit no Watch".

---

### Task 11: As complicações e o Smart Stack

**Depende de:** Tasks 8 e 10 (a 10 cria o `HexGymWatch-Info.plist`, onde esta põe o esquema de URL).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 9.

**Files:**
- Create: `apple/Packages/HexStore/Sources/HexStore/WatchWidgetState.swift`, `Tests/HexStoreTests/WatchWidgetStateTests.swift`
- Create: `apple/HexGymWatchWidgets/WorkoutComplication.swift`, `apple/HexGymWatchWidgets/Localizable.xcstrings`
- Modify: `apple/HexGymWatchWidgets/HexGymWatchWidgets.swift` (um `@main struct HexGymWatchWidgetBundle: WidgetBundle` com a complicação do treino e a da marca, o `WordmarkWidget` de hoje, que perde o `@main` e ganha as quatro famílias), `apple/HexGymWatch/Model/WatchStore.swift` (gravar o estado e recarregar as timelines), `apple/Config/HexGymWatch-Info.plist` (o esquema `hexgym-watch`), `apple/HexGymWatch/Screens/WatchRootView.swift` (o `onOpenURL`), o `project.pbxproj` (o HexStore no `HexGymWatch` e no `HexGymWatchWidgets`), `scripts/hexgym/project-format.test.mjs` (`PACKAGES.HexStore`)

**Interfaces:**
- Consumes: `WatchStore` (o treino, a série, o descanso, o `ready`), `HexWordmark`, `RestRing`, `@Environment(\.hexPalette)`.
- Produces:

```swift
public struct WatchWidgetState: Codable, Equatable, Sendable {
  public enum Mode: String, Codable, Sendable { case rest, set, today, idle }
  public var mode: Mode
  public var title: String, detail: String?           // "Supino reto", "Série 2 de 3"
  public var restEndsAt: Date?, restTotal: Int?
  public var done: Int, total: Int
  public var updatedAt: Date
  public static let key = "hexgym.watchWidget"
  public static func read(from defaults: UserDefaults, now: Date) -> WatchWidgetState   // idle depois de 45 min sem mudar, como o openGym
  public func write(to defaults: UserDefaults)
  public var relevance: Float                           // rest 100, set 60, today 30, idle 0
}
```

  - `WorkoutComplication` (kind `"HexGymWorkout"`), nas quatro famílias, a partir do `WatchWidgetState` do App Group do Watch: retangular com o exercício, a série e, no descanso, o tempo que conta (`Text(timerInterval:countsDown:)`) e a barra; circular com o anel do descanso, ou "2/3", ou o "H"; inline com "Descanso 1:15" ou "Supino reto 2/3"; canto com o tempo do descanso. A timeline põe uma entrada no fim do descanso e uma "idle" 45 min depois do `updatedAt`, com `.never`, como o openGym; o `widgetURL` é `hexgym-watch://start` no modo `today` e `hexgym-watch://open` nos outros, como o openGym (`OpenGymWidgets.swift:172`). O `WordmarkWidget` (kind `"HexGymWordmark"`) é a complicação só da marca.
  - O `WatchStore` grava o estado a cada mudança do treino, da série ou do descanso e chama o `WidgetCenter.shared.reloadAllTimelines()`.

- [ ] **Step 1: Write the failing tests**: `WatchWidgetStateTests`, 3 testes no HexStore (ida e volta pelo `UserDefaults`; o `idle` depois de 45 min; a relevância de cada modo). No `WatchStoreTests`, 1: uma série e um descanso gravam o estado com o modo, a série e o `restEndsAt` certos.
- [ ] **Step 2: Run** o comando do pacote do HexStore e `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o estado, as complicações, o `WidgetBundle`, o esquema de URL e a ligação dos pacotes.
- [ ] **Step 4: Run** `node --test scripts/hexgym/*.test.mjs && node scripts/hexgym/check.mjs`. Expected: tudo passa; a parte `packages` cresce 3 e a `app` 1.
- [ ] **Step 5: Prints**: as quatro famílias no descanso, na série e fora do treino, pelas prévias do WidgetKit num mostrador do simulador do Watch, se o simulador deixar trocar a complicação; senão, um print de uma tela de prévias do próprio alvo, só no Debug (`-HexGymWatchComplications YES`). O mostrador de verdade e o Smart Stack ficam para o aparelho.
- [ ] **Step 6: Commit** "As complicações do treino e o Smart Stack".

---

### Task 12: A Live Activity do iPhone no Watch

**Depende de:** a Task 13 da fase 3 (#142), que cria a Live Activity.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 10.

**Files:**
- Modify: `apple/HexGymWidgets/WorkoutLiveActivity.swift` (`.supplementalActivityFamilies([.small])` e a tela pequena, pelo `@Environment(\.activityFamily)`)
- Modify: `apple/Packages/HexLive/Sources/HexLive/` (um `WorkoutActivitySmall`, os textos curtos da tela pequena)
- Create: `apple/Packages/HexLive/Tests/HexLiveTests/WorkoutActivitySmallTests.swift`

**Interfaces:**
- Consumes: `WorkoutActivityContent` e `WorkoutActivityAttributes` (Task 13 da fase 3).
- Produces:
  - A tela pequena, a mesma que o watchOS põe no Smart Stack: o exercício numa linha, "2/3" e, no descanso, o tempo que conta; os botões da Task 14 da fase 3 aparecem nela quando a #143 tiver entrado. As cores são as da superfície `.island`.
  - `struct WorkoutActivitySmall`: as linhas da tela pequena a partir do `WorkoutActivityContent` (o exercício cortado em 24 letras, "2/3", "Descanso" ou "Série feita").

- [ ] **Step 1: Write the failing tests** em `WorkoutActivitySmallTests.swift`, 2 testes: as linhas no descanso e fora dele; o corte do nome.
- [ ] **Step 2: Run** o comando do pacote do HexLive. Expected: falham.
- [ ] **Step 3: Implement** a família pequena e a tela.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: tudo passa, e a parte `packages` cresce 2.
- [ ] **Step 5: Prints**: a tela pequena pela prévia do WidgetKit no simulador do iPhone (`-HexGymLivePreview small`, só no Debug, se a #142 não tiver uma), no descanso e fora dele. A Live Activity no Smart Stack do Watch de verdade fica para o aparelho.
- [ ] **Step 6: Commit** "A Live Activity do treino no Smart Stack do Watch".

---

### Task 13: Os ajustes do Watch no iPhone e abrir o treino no Watch

**Depende de:** Tasks 5 e 10.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8 (o aviso do Saúde), 13 e 14, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Settings/WatchSettingsView.swift`, `WatchSettingsModel.swift`, `apple/HexGym/Watch/WatchOpen.swift`
- Create: `apple/HexGymTests/WatchSettingsModelTests.swift`, `WatchOpenTests.swift`
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a seção nova), `apple/HexGym/Watch/WatchSync.swift` (abrir no Watch depois do `start` do iPhone, com o `fromWatch` da Task 5), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WatchPrefsStore`, `WatchStatus`, `WatchSync.fromWatch` (Task 5), `WatchTransport.isReady`, `HKHealthStore.startWatchApp(with:completion:)`.
- Produces:
  - `WatchSettingsView`: a seção "Apple Watch" da escolha 13, numa `List` da Apple com `Toggle`s, só com um Watch pareado e com o app instalado (`isReady`); embaixo, o que o Watch disse por último ("Saúde: permitido", "Saúde: não permitido, mude em Ajustes do iPhone, Saúde, Acesso", ou "O Watch ainda não respondeu") e o aviso da seção 8.12: "Se você também usa o openGym com o Watch, os dois apps gravam o mesmo treino no Saúde, e ele aparece duas vezes." Mudar qualquer chave grava no `WatchPrefsStore`, que o `WatchSync` da Task 5 já olha, e um resumo novo vai; desligar "Mandar o treino para o Watch" manda o resumo vazio da Task 5.
  - `struct WatchOpen`: `func shouldOpen(prev: ActiveWorkout?, next: ActiveWorkout?, prefs: WatchPrefs, now: Date, fromWatch: Set<String>) -> Bool`, o `shouldOpenOnWatch` do `watch-sync.js:390` com o `OPEN_ON_WATCH_WINDOW_MS` de lá: abre quando um treino começa no iPhone (o `wid` não está no `fromWatch` que o `drain` da Task 5 preenche), com o `enabled` e o `autoShow` ligados, dentro da janela. Quem abre é o `HKHealthStore.startWatchApp`, com o `activityType` do treino e `.indoor`.
  - `struct WatchSettingsModel`: os textos da seção, o que cada chave muda no `WatchPrefs`, e o texto do estado do Watch.

- [ ] **Step 1: Write the failing tests**: `WatchOpenTests`, 2 testes (os casos do `watch-sync.open.test.js` que valem sem o navegador: começar no iPhone abre; vindo do Watch, fora da janela ou com o `autoShow` desligado, não abre). `WatchSettingsModelTests`, 2 testes (cada chave muda o `WatchPrefs` e manda um resumo novo; o texto do estado para `on`, `denied`, `off` e sem resposta).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a seção, o modelo e o abrir no Watch.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a seção no Ultravioleta e no maior tamanho de texto (`-HexGymSettingsOpen watch` e um `WatchTransport` falso pareado, só no Debug). O app do Watch abrindo sozinho fica para o aparelho.
- [ ] **Step 6: Commit** "Os ajustes do Watch no iPhone e abrir o treino no Watch".

---

### Task 14: Um id próprio para cada exercício da rotina (#125)

**Depende de:** Task 3 (a ordem do pacote do motor) e do `/decide` do Lipe no ADR do Step 1. Combina o pacote do motor com as fases 2 e 3 antes de gerar.

**Portão humano:** o campo novo muda o contrato do documento, que o openGym também lê, e pelo `docs/decisions/README.md` isso é caso de ADR com o `/decide` do Lipe (a própria #125 diz que o conserto pede uma decisão sobre o documento). A delegação de 03/11/2026 não cobre um `/decide`: o Step 1 propõe, e o código só começa depois da decisão. A opção recomendada é a 1, que o resto desta Task descreve; se a decisão for outra, a Task é reescrita pelo ADR antes do Step 2.

A conta da #125: hoje o id da linha da rotina é o id do exercício mais quantas vezes ele já apareceu antes ("0025#1"), porque o documento do openGym não tem um id por exercício da rotina. Com o mesmo exercício duas vezes, se outro aparelho tira ou põe uma cópia, a edição de um exercício perde a mudança, e o editor de rotina acha a linha pelo id da tela, não pelo motor. Ela não pesa na conversa com o Watch (veja "Ordem e dependências").

**Files:**
- Modify: `apple/Packages/HexEngine/JS/actions.js` e `actions.test.mjs` (as ações `slot.*` pelo `slotId`), `runtime.js` (o `routines()` devolve o `slotId`), o script do motor gerado
- Modify: `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift` (o `slotId` nas ações e no resumo da rotina), `Tests/HexEngineTests/`
- Modify: `apple/HexGym/Routines/` (o editor de rotina e a edição de um exercício mandam o `slotId`), `apple/HexGymTests/`

**Interfaces:**
- Consumes: as ações `slot.*` da fase 2, o `routines()` e o `SlotSummary`.
- Produces:
  - O campo `slotId` (texto) em cada item de `routine.ex`. O `slot.add` grava o `slotId` que vem na ação (um UUID do Swift, como o `id` do `start`). O primeiro `slot.*` numa rotina dá um `slotId` a cada item dela que não tem (um UUID que vem na ação, `slotIds: [String]`, na ordem), dentro da mesma mudança carimbada.
  - As ações `slot.update`, `slot.remove`, `slot.move`, `slot.replace`, `slot.superset` e `slot.unsuperset` aceitam `slotId` no lugar do `index`. Com um `slotId` que não existe mais, lançam `TypeError` e nada muda: a edição não cai noutra cópia.
  - O `routines()` devolve, para cada item, o `slotId` gravado, ou a chave antiga ("0025#1") quando não há, e as ações aceitam a chave antiga só enquanto o item não tem `slotId`.
  - O documento do openGym: um item com `slotId` passa pelas funções do openGym que mexem em rotina (o `lib` que o editor de rotina de lá usa) sem perder o campo, ou o perde sem quebrar nada; o teste de ida e volta diz qual dos dois acontece, e, se perder, o HexGym dá um novo na próxima edição.

- [ ] **Step 1: Propose the ADR**: o `new-adr.sh` cria `docs/decisions/adr/<NNNN>-id-do-exercicio-da-rotina.md` (o primeiro ADR do repositório leva o 0001; se outro entrar antes, o número seguinte), com **Status: proposed**, a conta da #125 e três opções com prós e contras: 1. o `slotId` no documento, como esta Task descreve (recomendada: a edição acha a linha certa em qualquer aparelho, e o campo passa pelo openGym ou some sem quebrar nada); 2. o id só no aparelho, num mapa fora do documento (o documento não muda, mas dois aparelhos não concordam sobre o id); 3. manter a chave "0025#1" com a trava do PR #122 (nada muda, e o caso da #125 continua). O PR do ADR entra em `develop` pelo laço, com o índice do `docs/decisions/README.md`, e o `request-decision.sh` pede a decisão na #125 (`human:pending`, `state:blocked`). Nenhum agente roda o `/decide` nem o `decide.sh`.
- [ ] **Step 2: Write the failing tests**, depois do `/decide`, em `actions.test.mjs`, 5 testes: o `slot.add` grava o `slotId`; o primeiro `slot.update` dá `slotId` a toda a rotina; com o mesmo exercício duas vezes, tirar a primeira cópia e depois editar a segunda pelo `slotId` muda a segunda (o critério da #125); um `slotId` que sumiu lança e não muda nada; a ida e volta pelo lib do openGym. Em Swift, 1 teste no HexEngine (as ações com `slotId` no JavaScriptCore) e 2 no `HexGymTests` (o editor e a edição de um exercício mandam o `slotId`).
- [ ] **Step 3: Run** `node --test apple/Packages/HexEngine/JS/actions.test.mjs`. Expected: falham.
- [ ] **Step 4: Implement** o campo, as ações e as telas, com o caminho do ADR no corpo do PR.
- [ ] **Step 5: Combine and generate**, como na Task 2. Run: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs`. Expected: tudo passa; a parte `engine` cresce 5, a `packages` 1 e a `app` 2. O corpo da #125 ganha, num comentário, o que o teste de ida e volta mostrou.
- [ ] **Step 6: Commit** "Um id próprio para cada exercício da rotina".

---

### Task 15: A versão 0.5.0

**Depende de:** todas as outras, da fase 4 e as que entrarem nela depois, a versão 0.4.0 (#145) e a #159. É a Task da versão: segue os passos da Task 16 da fase 0, na mesma ordem e com um comentário na issue por passo, retomando pelo último comentado, com estas trocas:

- **Os nomes:** versão `0.5.0`, branch `release/0.5.0`, worktree `.claude/worktrees/release-0.5.0`, milestone "Fase 4: Apple Watch" (número 5), resumo `docs/status/m5-apple-watch-status.md` (`--milestone 5`), PR "Versão 0.5.0: o Apple Watch", tag `v0.5.0` com o título "HexGym 0.5.0", e o PR de volta "Versão 0.5.0 de volta para develop".
- **Passo 1:** o que sobrar aberto sai do épico da fase 4 e vai para o milestone "Primeiro TestFlight externo", com `orphan:ok`.
- **Passo 2:** na branch da release, um commit "Versão 0.5.0" com `MARKETING_VERSION = 0.5.0` nos quatro alvos e no `HexGymWatchTests`. O número do build não muda no projeto: o `testflight.mjs` (#24) põe a data e a hora em UTC no passo 5.
- **Passo 3:** prints do Início do Watch, da página da série, do descanso, do resumo, de uma complicação e da seção Apple Watch dos Ajustes, e o vídeo de um treino completo no simulador do Watch, do Início ao resumo (é o "o founder vê" da fase, no que o simulador mostra).
- **Passo 5:** o build interno no TestFlight, com `node scripts/hexgym/testflight.mjs` (#24), levando o app do Watch dentro do do iPhone. Se a assinatura pedir o HealthKit no App ID e a conta não deixar a assinatura automática ligar, o passo para e pede ao founder pela sessão principal.
- **Passo 7:** o pedido de decisão vai nesta issue: 1. Aprovar a versão 0.5.0 (recomendada); 2. Pedir mudanças. Ele traz a lista do que só o Watch de verdade prova, para o founder conferir no build interno, cada item com uma caixa:
  - um treino inteiro no Watch com o iPhone no bolso: começar, as séries pela coroa e pelo Double Tap, o descanso, terminar, e o treino no histórico do iPhone;
  - o mesmo com o iPhone longe (em casa, por exemplo): o Watch treina sozinho, e o treino aparece no iPhone quando os dois se encontram;
  - os hápticos no pulso: a série feita, os lados, o fim do descanso (com a repetição em 5 s), o recorde, com o app na frente e com o pulso abaixado;
  - a série com tempo contada no pulso, voltar a uma série pulada pelos pontos, e o sinal de sem conexão longe do iPhone;
  - as telas do treino e do descanso no Always On, com o pulso abaixado;
  - o aviso do fim do descanso no Watch quando o sistema fechou o app, e sem aviso duplicado do iPhone nem do próprio Watch com o app rodando;
  - a permissão do Saúde, o batimento e as calorias durante o treino e no resumo, e o treino no app Saúde, uma vez só;
  - o app do Watch fechado pelo sistema no meio do treino: ao abrir, o mesmo treino e o mesmo descanso;
  - as complicações num mostrador e o treino no Smart Stack, no descanso e na série;
  - a Live Activity do iPhone no Smart Stack do Watch, com o treino rodando no iPhone;
  - começar no iPhone e o app do Watch abrir sozinho;
  - os ajustes da seção Apple Watch mudando o que o Watch mostra;
  - o tema do iPhone no Watch;
  - marcar uma série no pulso em menos de 100 ms.
  É a parada de fim de fase da seção 9.1, que a delegação de 03/11 não tira do founder.
- **Passo 12:** `check-milestone-outcomes.sh --milestone 5`.
- **Passo 13:** fecha o milestone 5, e o filtro da visão "Fase atual" vira `milestone:"Primeiro TestFlight externo"`. A sessão da fase 4 põe o resultado da fase na página da fase 4.
