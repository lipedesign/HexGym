# Fase 4 do HexGym (Apple Watch): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da fase 4. Cada Task é uma issue do milestone "Fase 4: Apple Watch", sub-issue do épico da fase, e um PR para `develop` (a Task 14 tem dois, o do ADR e o do código, na mesma issue): uma worktree e uma branch por PR, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** o founder faz um treino completo no Watch, com o iPhone no bolso ou longe: abre o HexGym no pulso, começa o treino de hoje, registra cada série com a coroa e o Double Tap, descansa com o anel e os hápticos, vê o batimento e as calorias da sessão de treino do HealthKit, termina com os recordes, e encontra o mesmo treino no histórico do iPhone. As complicações e o Smart Stack mostram o treino e o descanso no mostrador.

**Arquitetura:** o Watch não roda JavaScript (seção 8.5). A lógica do treino no pulso é o WatchCore do openGym 1.4.6, trazido para `apple/Packages/WatchCore` com acesso público e os testes dele, sem mudar uma regra. O protocolo entre os aparelhos é o do openGym 1.4.6, o "protocolo 2" do `docs/WATCH_SYNC.md` de lá, sem mudança: o iPhone manda um resumo (`Snapshot`, versão 1, até 48 KB, com o `now`, o `acked` e o `restAt`) pelo `updateApplicationContext`, carimbado com um `at` sempre crescente, e o Watch só aplica um resumo mais novo que o último (`SnapshotOrder`); o Watch guarda cada evento (`start`, `setDone`, `setHr`, `rest`, `finish`, `discard`, `stillHere`, `healthDeleted`, `watchStatus`), cada um com `id`, `seq` e o desvio do relógio (`off`), numa fila (`Outbox`) até ver o id dele no `acked` de um resumo, e o manda por mensagem em lotes de 40, com a resposta `got`, quando o iPhone está ao alcance, ou pelo `transferUserInfo`. O lado do iPhone, que no openGym é JavaScript dentro da página (`frontend/src/lib/watch-sync.js`), vira duas partes: a montagem do resumo e a aplicação dos eventos entram no motor, num `watch.js` do HexEngine, porque são funções puras sobre o documento; o transporte, a fila de eventos, os ids aplicados e o envio na hora (ou depois de 400 ms do último) ficam em Swift, em `apple/HexGym/Watch/`. Os eventos viram ações do controlador do treino da fase 3 (`session-controller.js`), então um toque no pulso e um toque no iPhone passam pela mesma regra. No Watch, um modelo `@Observable`, `WatchStore`, faz o que o `SessionStore` do openGym faz em volta do `SessionCore`, e as telas são refeitas no HexDesign. A sessão do HealthKit (`HKWorkoutSession` com `HKLiveWorkoutBuilder`) vem do `WorkoutManager` do openGym. As complicações leem um estado pequeno no App Group do Watch, guardado pelo HexStore.

**Tecnologias:** Swift (`swift-tools-version: 6.2` nos pacotes novos; o WatchCore no modo de linguagem 5, como veio), SwiftUI para watchOS, WatchConnectivity, HealthKit, WidgetKit, UserNotifications, Swift Testing e o XCTest do WatchCore; JavaScript do motor (Node 22, `node --test` e Vitest do frontend); Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`: a linha "4. Apple Watch" da tabela da seção 9, a parte do Watch na seção 7, e as seções 8.5, 8.6, 8.10 e 8.11, mais as seções 4, 5, 8.8, 8.12 e 9.1 que valem para toda fase. As decisões visuais da fase 1 valem como estão: página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/` (o Watch está nas seções "No Watch" do `componentes.md` e na tabela do `movimento-e-haptico.md`). O controlador do treino e as leituras do motor são os da fase 3 (`docs/superpowers/plans/2026-11-08-fase-3-treino-no-iphone.md`, Tasks 1 a 5, em `develop` desde o `e418529`). A paridade é com o Watch do openGym 1.4.6 (`upstream/main` no `97f0c91`; leia com `git show upstream/main:<caminho>`): `frontend/ios/App/Watch`, `WatchCore`, `WatchWidgets`, `App/WatchBridgePlugin.swift`, `frontend/src/lib/watch-sync.js`, `watch-settings.js` e `docs/WATCH_SYNC.md`. A #166 (o sync com o openGym 1.4.6, frente 5C, branch `sync/166-opengym-2026-12-07`) traz esses arquivos inteiros para `develop`, sem mudar nada; até ela entrar, o `develop` tem o 1.4.3. Toda linha do openGym citada neste plano é do `97f0c91`.

## Escolhas desta fase

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da fase 4 (Artifact, publicada pela sessão da fase 4) mostra as telas propostas do Watch e, a cada merge, o PR, os prints do simulador e a escolha.

As escolhas recomendadas deste plano:
1. **O que vem do WatchCore:** as 15 fontes do WatchCore 1.4.6 que não são o `ClipCodec.swift` e o `HealthReadCore.swift` (`DailyForm`, `Debounce`, `HealthWriteCore`, `Medal`, `Metrics`, `Model`, `Outbox`, `Overview`, `PhoneRestAlarm`, `Plan`, `RestMath`, `SensorPlan`, `SessionCore`, `SetNav`, `SnapshotOrder`), com os 24 arquivos de teste delas (204 funções de XCTest). Menos não compila: o `SessionCore` precisa do `Medal` e do `SafeNum` (`HealthWriteCore.swift`), o `SetTypesTests` do `Metrics`, e o protocolo 2 pede o `Outbox`, o `RestMath`, o `SnapshotOrder` e o `SetNav`; as fontes que só servem ao que fica para depois (o `DailyForm`, o `Plan`, o `Overview`) vêm assim mesmo, sem tela, porque são pequenas e puras e assim o PR de sync compara a pasta inteira. O `ClipCodec.swift` (que transforma as animações em GIF) e o `HealthReadCore.swift` (a leitura do Saúde no iPhone) ficam no openGym: o primeiro converte mídia, o que a seção 8.5 não quer, e as mídias nem entram no build dos amigos (seção 8.8); o segundo é da fase 5. Com eles ficam o `ClipCodecTests` (5 testes e a pasta `Fixtures`) e o `HealthReadCoreTests` (4). O `PhoneRestAlarm` vem com o teste dele, mas não é ligado no iPhone (escolha 11). A cópia muda só o que o pacote pede: `public` nos tipos e funções, inits públicos e as plataformas. A regra do prefixo `hexgym-w-` não entra na cópia: o `SessionCore.healthToDelete` da 1.4.6 ainda só aceita o `opengym-w-` (`SessionCore.swift:429-434`) e não tem ponto de troca, então o `WatchStore` tem a função própria. Um teste confere que a cópia é o original com essas mudanças, para o PR de sync com o openGym (seção 8.11) achar a diferença (Task 1).
2. **O protocolo:** o protocolo 2 do openGym 1.4.6, sem mudar um campo: o `Snapshot` versão 1 com o `now`, o `acked` (os últimos 80 ids aplicados), o `restAt` e o `activeAt`; os eventos com `id`, `seq` e `off`, e o `sid` e o `restEnd` no `setDone`; o evento `rest` (o +15 s e o Pular do pulso); o `stillHere`; o `finish` com `idle` e `kcal`; a fila do Watch que esvazia pelo `acked`; a pergunta `idleCheck`; e o transporte por mensagem com `got` ou por `transferUserInfo`. Assim o WatchCore e os testes dele valem como estão. O iPhone aceita todo evento da 1.4.6 e deixa no `ignored` os do que fica para depois (escolha 16). Muda só o que é marca: o id do HealthKit é `hexgym-w-<id>` (seção 8.7), o esquema de URL do Watch é `hexgym-watch://`, e o tema do iPhone vai junto do resumo, na chave `theme` do contexto (Tasks 2 a 5).
3. **O Início do Watch:** o `HexWordmark` pequeno no alto; o cartão de hoje com o nome da rotina e "6 exercícios"; o botão principal "Começar" (`.hexPrimary`, compacto como a fase 1 decidiu para o Watch); embaixo, "Outros treinos", com todas as rotinas que o iPhone mandou, numa lista só, sem as pastas (escolha 16). Sem nada marcado para hoje, o cartão diz "Nada marcado para hoje" e a lista vem primeiro. Antes do primeiro resumo, "Abra o HexGym no iPhone para trazer as suas rotinas." Tocar em "Começar" abre a contagem 3, 2, 1 em números grandes da Barlow, com o háptico de cada segundo, como o `CountdownView` do openGym (`Motion.swift:31`); lá ela só roda com o Saúde ligado (`SessionStore.swift:1135`), aqui sempre (Task 6).
4. **A série no pulso:** uma página por exercício, em páginas verticais (`TabView` com `.verticalPage`), e a página "Terminar" por último. É desenho do HexGym: o openGym 1.4.6 faz o treino em quatro páginas horizontais (Visão geral, série, métricas e música, `SessionView.swift:18`), e daqui vêm só as regras. Cada página: o nome, "Série 2 de 3", as entradas grandes do HexDesign (carga e repetições; segundos na série com tempo; o esforço quando o perfil usa), os pontos das séries (tocar num ponto volta a uma série pulada, pelo `pick` do openGym, `SessionStore.swift:353`) e o botão principal "Série feita". Com as calorias ligadas (`show.kcal`, que vem ligado), as calorias da sessão no alto; o tempo do treino não aparece, porque a 1.4.6 tirou o `elapsed` do protocolo. A série com tempo é a contagem regressiva do openGym (`HoldView`, `RestHold.swift:380`, e `startHold`, `endHold` e `stopHold`, `SessionStore.swift:941-997`): "Começar" conta para trás a partir dos segundos da página, com um toque em cada um dos três últimos, e no zero a série é marcada sozinha com os segundos planejados; "Parar" marca antes, com os segundos que durou (menos de 1 s não marca). A coroa só mexe numa entrada depois do toque nela (a fase 1 decidiu assim; sem toque, a coroa passa de página). O Double Tap aperta "Série feita". O toque longo em "Série feita" pergunta "Pular esta série?", como o openGym. Com séries por lado, o botão diz "Lado esquerdo feito" e depois "Lado direito feito". Com séries que ainda não chegaram ao iPhone e sem alcance, um sinal pequeno no alto, "2 séries esperando o iPhone", como o `SyncPill` de lá (`SessionView.swift:83`, pelo `OutboxCore.waitingSets`) (Task 7).
5. **O descanso no pulso:** começa sozinho depois da série, pela regra do `SessionCore.next` (o superset só descansa no fim da volta; entre os lados, só a pausa de trocar de lado quando o exercício tem uma). A tela toda é o `RestRing` com o tempo grande, "Agora: Supino reto, série 2 de 3" embaixo, e os botões "+15 s" e "Pular", que mandam o evento `rest` ao iPhone, como o `addRest` e o `sendRest` de lá (`SessionStore.swift:1420` e `:892`); o -15 s do openGym não entra (desenho do HexGym, a tela tem dois botões). O Double Tap aperta "Pular". Nos três últimos segundos, um toque por segundo (o `restCount`), e no fim o háptico do fim do descanso, que repete em 5 s se ninguém mexer, como o `restOver` do openGym (`SessionStore.swift:1496`), sempre que o app roda (na frente ou com o pulso abaixado, que a sessão de treino deixa rodando), e só com "Vibrar no fim do descanso" ligado. Com a chave desligada, nenhum desses hápticos, e o aviso sai sem som, como o openGym (`content.sound = restHaptics ? .default : nil`, `:1473`). O aviso "Descanso acabou" com o app na frente não aparece, porque o `willPresent` devolve `[]` para ele, como o openGym (`SessionStore.swift:1511-1516`). A mais do que o openGym: o aviso é agendado para 2 s depois do fim, e o `WatchStore` o cancela quando toca o háptico, para o pulso abaixado (o app rodando no fundo) não vibrar duas vezes; ele só aparece quando o sistema fechou o app (Task 8).
6. **O fim no pulso:** a página "Terminar" pergunta "Terminar o treino?", com "Terminar" e "Descartar", e "Descartar" pede confirmação num `.alert`. O resumo mostra a duração, as séries, o volume, os recordes com o `RecordStamp` (o háptico de recorde), o batimento médio e máximo e as calorias, e o botão "Pronto". A inatividade é a do `Idle` do WatchCore 1.4.6 sem os ajustes de treino esquecido do iPhone (escolha 16), que é o `Idle.Rules.older` (`SessionCore.swift:707`): com 20 minutos sem série, o Watch pergunta "Terminou?", com "Terminar" e "Continuar" ("Continuar" manda o `stillHere`); com 45 minutos, antes de terminar, ele pergunta ao iPhone (a mensagem `idleCheck`) e segue o `Idle.verdict` (`:787`): sem resposta, só pergunta, nunca termina; com o iPhone rodando outro treino ou nenhum, termina na hora do `Idle.endAt` (a última série mais o descanso dela), com o `finish` marcado `idle`; com o treino usado no iPhone depois, conta de lá. Um descanso ou uma série com tempo contando seguram a conta, e uma série com tempo acaba sozinha (escolha 4), então nenhuma fica esquecida (Task 9).
7. **Os hápticos do Watch:** os da tabela da fase 1 (`movimento-e-haptico.md`) na tela, pelo `.sensoryFeedback`; com o pulso abaixado e o app no fundo, que a sessão de treino deixa rodando, pelo `WKInterfaceDevice.play` com os tipos do `enum Haptics` do openGym (`SessionStore.swift:1996-2026`: `done`, `side`, `restOver`, `start`, `finished(records:)`, `skip`, `count`, `restCount`, `ask`, `discarded`). O `restCount` toca também com o app na frente, porque a tabela da fase 1 não tem um equivalente na tela. O fim do treino no fundo é o `finished(records:)` de lá, pelos tempos do `Medal.beats` (o `Medal.swift` vem na cópia), que já leva os recordes. A tabela ganha a coluna do fundo (Tasks 8 e 9).
8. **O HealthKit:** ligado por padrão. No openGym, o Watch segue a chave do Saúde do iPhone, que começa desligada; aqui a chave é do Watch e começa ligada. O Watch pede a permissão no primeiro "Começar". A sessão é de treino de força tradicional (`.traditionalStrengthTraining`), em lugar fechado, ou o tipo que o iPhone mandar no `healthType`. O batimento aparece na página do exercício, e o batimento e as calorias no resumo. O treino vai para o app Saúde com o id `hexgym-w-<id do treino>`, o mesmo id que o iPhone usa (a Task 14 da frente 5B (O Apple Health), com o `watchSaved` do `AppleHealthPlugin.swift` da 1.4.6, faz o iPhone não gravar de novo o treino que o Watch salvou). Desligado nos ajustes, o Watch não abre sessão do HealthKit e o treino funciona igual, como no openGym. Os ajustes do iPhone avisam que quem usar o openGym e o HexGym ao mesmo tempo verá treinos em dobro no Saúde (seção 8.12). O HealthKit no alvo do iPhone (o entitlement, as chaves de uso e o `project.pbxproj` do HexGym) é da Task 14 da frente 5B (O Apple Health); esta fase mexe só no alvo do Watch (Tasks 4, 5, 10 e 13).
9. **As complicações e o Smart Stack:** uma complicação com o treino, nas quatro famílias (`accessoryRectangular`, `accessoryCircular`, `accessoryInline`, `accessoryCorner`): no descanso, o tempo que conta e o anel; na série, o exercício e "Série 2 de 3"; fora do treino, o treino de hoje; sem nada, o "H" da marca. Uma segunda, só a marca, abre o app. No Smart Stack, a relevância sobe no descanso e na série, como a `TimelineEntryRelevance` do openGym (`OpenGymWidgets.swift:17-25`: descanso 100, série 60, hoje 30 ou 40 com séries esperando o iPhone, nada 0 ou 20 com séries esperando) (Task 11).
10. **A Live Activity do iPhone no Watch:** a Live Activity da fase 3 ganha a família pequena (`.supplementalActivityFamilies([.small])`), que o Smart Stack do Watch mostra quando o treino roda no iPhone. Com o app do Watch rodando o treino, o watchOS mostra o app no lugar dela (Task 12).
11. **O que o Watch muda no iPhone:** como no openGym 1.4.6, o descanso do iPhone segue o do Watch: o `active.rest` termina no `restEnd` da série marcada no pulso e muda com o +15 s e o Pular de lá (o `watchTickRest` e o `applyRestStep`, `watch-sync.js:147` e `:160`), e a Live Activity acompanha. A diferença: uma série marcada no pulso não toca háptico no iPhone e não agenda o aviso do descanso do iPhone, porque o pulso já avisa (no openGym 1.4.6, o aviso do iPhone segue o do Watch, o #1406 do `RestAlertPlugin.swift`; o `PhoneRestAlarm` vem na cópia e não é ligado). O iPhone não abre a tela do treino sozinho quando o treino começa no Watch: o Início mostra "Treino em andamento" (Tasks 3 e 5).
12. **O fim que vem do Watch:** o treino terminado no Watch é gravado no iPhone com a hora do fim que o Watch mandou (o `at` do evento), e não com a hora em que o iPhone ouviu, como o openGym 1.4.6 (`watch-sync.js:902-907`), e com as calorias do `kcal` dele (Task 3).
13. **Os ajustes do Watch no iPhone:** em "Ajustes", a seção "Apple Watch", que só aparece com um Watch pareado: "Mandar o treino para o Watch", "Abrir no Watch ao começar no iPhone", "Gravar no app Saúde", "Vibrar no fim do descanso", e "No Watch, mostrar": batimento, a última vez, as calorias e o próximo exercício no descanso, e o descanso em anel ou só o número. Os padrões são os do openGym 1.4.6 (`SHOW_DEFAULTS` e `WATCH_DEFAULTS`, `watch-settings.js:25-26`: as calorias ligadas), sem a animação e sem as zonas (escolha 16); o tempo do treino saiu do protocolo na 1.4.6. Ficam no aparelho, no App Group do iPhone, nunca no documento, como no openGym (Tasks 2 e 13).
14. **Abrir no Watch:** ao começar um treino no iPhone, o app do Watch abre sozinho (`HKHealthStore.startWatchApp`), com a regra do `shouldOpenOnWatch` do openGym (`watch-sync.js:1044`) (Task 13).
15. **O tema:** o tema do iPhone vai para o Watch junto do resumo e é gravado no App Group do Watch, onde a fase 1 já guarda o tema dele. A galeria do Watch continua podendo trocar o tema para os prints (Tasks 4 e 5).
16. **O que fica para depois:** cada item, com o motivo. O que o openGym liga por um ajuste que o iPhone manda vai desligado (o Watch não oferece), e o evento dele que chegar vai para o `ignored` (Tasks 2 e 3); o Watch também deixa fora as telas e as regras deles (Tasks 4, 9 e 10).
    - A pesagem antes do treino: é da fase 5, como no iPhone; o iPhone manda `weighIn: false`.
    - O check-in diário (o `dailyForm` e o `CheckinView`): o check-in do iPhone também é da fase 5; o `checkin` não vai, e o `DailyForm.swift` vem na cópia sem tela.
    - A nota do treino (o `workoutNote` e o `NoteField`): o iPhone do HexGym ainda não tem a nota do treino; o `workoutNote` não vai.
    - A medalha do resumo (`SummaryMedal.swift`, 1.124 linhas): o resumo usa o `RecordStamp` do HexDesign, que a fase 1 já decidiu; o `Medal.swift` vem na cópia porque o `SessionCore` precisa, e serve aos hápticos do fim (escolha 7).
    - As páginas de métricas além do batimento e das calorias (as zonas, os músculos, o esforço): pedem a data de nascimento no Saúde e o mapa muscular, que é da fase 5; o `show.zones` vai `false`, o `birthYear` não vai, e o resumo não leva os campos de músculo.
    - A página de música: não é treino, e o Agora Tocando do watchOS já existe.
    - Consertar uma série feita pelo teclado (o `SetFix`, o `KeypadView` e o `saveFix`): a página do HexGym edita pela coroa; o `SetNav.swift` vem na cópia.
    - As fichas de esforço no descanso (`EffortChips`): o esforço vai na página da série, pelo `EffortInput`.
    - As séries com tempo que começam sozinhas depois do descanso: dependem do ajuste do iPhone, que o HexGym ainda não tem; o `autoHolds` não vai.
    - As pastas no Início e o arquivo de rotinas (o `transferFile` e o `routinesHash`): o HexGym ainda não tem pastas de rotina; o Watch lê o `ready` do resumo, cortado pelo `fitSnapshot`, que é o caminho de um Watch sem arquivo.
    - O treino esquecido configurável e a saída da academia (o `forgotten`, o `leftGymAt` e o `leaveGym`): o iPhone do HexGym ainda não tem esses ajustes; sem o `forgotten`, o `Idle` usa os 20 e 45 minutos (escolha 6), e o aviso no iPhone de um fim por inatividade recusado (o `idleKept`) também fica.
    - O `addSet` e o `removeSet` pelo pulso: o Watch da Apple do openGym 1.4.6 não os manda; o motor os deixa no `ignored`.
    - As animações no Watch (seção 8.8; sem clipe, a página do exercício não tem imagem); o corpo muscular no Watch; adicionar, trocar ou tirar exercício pelo pulso (o openGym também não tem); o accent, o `streak` e o Garmin; e as línguas novas da 1.4.6 (o plano fica no pt-BR e no inglês).
    - O app do Watch sem o iPhone desde a instalação (`WKRunsIndependentlyOfCompanionApp` continua `NO`): o Watch precisa das rotinas do iPhone uma vez, e depois treina longe dele.
17. **A série vinda do Watch escreve só o número:** como o `setDone` do openGym (`Workout.jsx:2530`, `if (w != null) set.w = w`), uma série marcada no pulso grava a carga dela e não passa a carga para as séries seguintes (o `cascadeWeight` do iPhone). O Watch já manda, série a série, a carga que a pessoa pôs. Diferente do openGym: um esforço numa escala que não é a do perfil (um `rir` num perfil `rpe`) não entra, nem no treino em andamento nem num treino salvo; o openGym grava o que vier (`effortFrom`, `watch-sync.js:287`), mas o controlador do HexGym recusa o campo, e os dois caminhos fazem o mesmo (Task 3).
18. **O Always On:** com o `isLuminanceReduced`, como o openGym: os botões somem e o texto fica a 75% (`RestHold.swift:47` e `:65`), e o tempo do descanso e da série com tempo continua com os segundos, por `Text(timerInterval:countsDown:)`, que o sistema atualiza sem acordar o app. A mais: no descanso, o `RestRing` dá lugar a esse texto grande, porque o anel conta por `TimelineView`, que no Always On muda só de minuto em minuto (Tasks 7 e 8).

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3, do levantamento de 07/12/2026 e do levantamento do openGym 1.4.6 (`.relentless/review/165/opengym-146.md`).

- **Plataforma e Xcode:** iOS 26 e watchOS 26 como mínimos (`IPHONEOS_DEPLOYMENT_TARGET` e `WATCHOS_DEPLOYMENT_TARGET` 26.0, que o `project-format.test.mjs` cobra); nada só do iOS 27 ou do watchOS 27. Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido, nem num comando que só imprime o caminho. Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`, e cada parte só passa se rodou pelo menos um teste, contado por um arquivo (regra da #44). Em `develop` no `16fa8ea` (o último merge que mexeu em código; o `d661b16`, o #173, depois dele, só trouxe o plano da 5B), ela dá `scripts 110, engine 2698, load 7, packages 116, app 104`: o `scripts 110` é do corpo do PR #175 (`0ec0f59`); o `engine 2697`, o `load 7`, o `packages 116` e o `app 98` são do PR #162 (`55c65ac`), que o #175 não mudou; o PR #178 (`e07a636`) somou 1 no `engine` e 1 no `app`, e o PR #177 (`16fa8ea`) somou 5 no `app`. Toda Task diz quanto cada parte cresce, contando os testes que ela lista (um por função no XUnit do `swift test`, no XCTest e na parte `app`; um por `test` ou `it` no Vitest e no `node --test`); a conta de partida é a de `develop` no começo da Task, e o PR diz a de antes e a de depois e, se o número for outro, por quê. A #166 muda a conta (o lib da 1.4.6 traz testes que o motor roda), e as outras fases também: o que vale é a partida de cada PR. O QA confere a conta, não só o código de saída. A partir da Task 4, a parte `app` roda também os testes do Watch, num simulador de Watch. O `sync-merge.property.test.js` cai de vez em quando (a #159, que se resolve com a #166): rodar de novo, e o PR diz se caiu.
- **A máquina:** no máximo dois builds pesados ao mesmo tempo na máquina (`xcodebuild`, `swift build` e `swift test`, e as partes `packages` e `app` do `check.mjs`), por duas vagas, `refs/hexgym/vaga-build-1` e `refs/hexgym/vaga-build-2`: antes do build, pegar uma (`git update-ref refs/hexgym/vaga-build-1 <blob com o dono> ""`, que falha se ela já tem dono; então tentar a outra, ou esperar), e soltar logo depois (`git update-ref -d`). Cada implementador e cada QA tem o próprio simulador, criado para a Task e apagado no fim; para o Watch, um par de iPhone e Watch (`xcrun simctl pair`). O simulador fica ligado só durante o teste ou os prints e é desligado logo depois. A parte `app` roda com `HEXGYM_SIMULATOR=<udid do seu iPhone> node scripts/hexgym/check.mjs app` (a #168, PR #175) e, depois da Task 4, também com `HEXGYM_WATCH_SIMULATOR=<udid do seu Watch>`; um UDID que não serve dá erro com o motivo e não cai em outro aparelho.
- **O GitHub:** todo comando que escreve no GitHub (`gh pr create`, `gh issue edit`, `gh issue comment`, `git push` pelo `gh`) começa com `export GH_TOKEN="$(gh auth token --user lipedesign)";`. Todo `gh` leva `-R lipedesign/HexGym`.
- **O código do openGym:** este plano parte do openGym 1.4.6 (`upstream/main`, `97f0c91`), que a #166 traz para `develop`. Nesta fase, em `frontend/`, mudam só o `frontend/src/lib/session-controller.js` e o teste dele (Task 3: a série por lado e os campos dela no `set.mark` e no `set.update`, o `rest.set` e o `kcal` do `finish`), e entra um arquivo novo, `frontend/src/lib/watch-snapshot.parity.test.js` (Task 2). Os dois primeiros são do HexGym desde a fase 3. Nenhum arquivo do openGym muda, `frontend/ios/` inteiro inclusive, e `cd frontend && npm test` continua verde. O cabeçalho do `watch.js` lista as linhas do `watch-sync.js`, do `watch-settings.js` e do `views/Workout.jsx` que ele reproduz, para o PR de sync comparar (seção 8.11).
- **O WatchCore:** a cópia em `apple/Packages/WatchCore` só muda pelo que a escolha 1 diz, e o teste da Task 1 cobra. Uma regra nova do treino no pulso não entra no WatchCore: vai para o `WatchStore` do app do Watch. O PR de sync com o openGym compara `frontend/ios/App/WatchCore` com a cópia (seção 8.11).
- **O Watch não roda o motor:** nenhum alvo do Watch liga o HexEngine nem o JavaScriptCore. Os textos que o motor faz (os nomes dos exercícios no idioma, as linhas das séries) chegam prontos no resumo.
- **O script do motor e a trava:** toda mudança no lib e em `apple/Packages/HexEngine/JS/` muda o script gerado. A Task roda `node scripts/build-hexgym-engine.mjs` e commita o `hexengine.js.deflate` e o `hexengine.js.sha256` juntos. Como os dois são binários, duas Tasks que mexem no motor nunca correm juntas, nem entre fases: aqui a ordem é 2, 3, 14, e cada uma passa pela trava única do motor, a ref `refs/hexgym/trava-motor`, que todas as worktrees enxergam. Pegar antes de gerar: `git update-ref refs/hexgym/trava-motor <blob com o dono> ""` (falha se já tem dono; `git cat-file -p refs/hexgym/trava-motor` diz quem é). Gerar, abrir o PR, e soltar depois do merge: `git update-ref -d refs/hexgym/trava-motor`. Com a `refs/hexgym/reserva-sync` existindo, só a frente 5C pega a trava, e quem soltar avisa a 5C. Quem entra depois de um merge que mexeu no motor faz `git merge origin/develop` e gera o script de novo antes do QA.
- **Arquivos que mais de uma Task mexe:** o `apple/HexGym.xcodeproj/project.pbxproj`, o `scripts/hexgym/project-format.test.mjs` (Tasks 1, 4, 10, 11 e 13 daqui; a 13 é da trilha do motor e do iPhone, e só põe um arquivo na lista do teste do `#if DEBUG`; a Task 13 da fase 3, #142, e a Task 14 da frente 5B (O Apple Health)), o `scripts/hexgym/check.mjs` e o `check.test.mjs` (Tasks 1 e 4 daqui, a Task 13 da fase 3, #142, que põe a rodada do HexLive, e a #179 da fase 3); o `apple/HexGym/Localizable.xcstrings` (Task 13 daqui, as Tasks de tela da fase 3 e a Task 14 da frente 5B); o `apple/HexGym/AppModel.swift` (Task 5 daqui e a Task 14 da frente 5B); o `apple/HexGym/Settings/SettingsView.swift` (Task 13 daqui e a Task 14 da frente 5B); o `apple/HexGymWatch/Localizable.xcstrings` (Tasks 6 a 11); o `apple/HexGym/Workout/SessionEffects.swift` (Task 5 daqui e a Task 9 da fase 3, #138); os pacotes HexDesign (Tasks 7 e 8) e HexLive (Task 12) com as Tasks da fase 3 que mexem neles. A regra: PR pequeno, e quem abre o PR depois do merge de outro que mexeu nesses arquivos faz `git merge origin/develop` antes do QA.
- **O motor:** um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal. O Swift troca só texto JSON e modelos `Codable` pequenos; o documento fica dentro do JS. O resumo do Watch sai do motor como texto JSON pronto e vai como está.
- **O documento:** toda mudança passa pelo motor, com `draftOf` e `stampChange`, e o app grava pelo `DocumentStore` do HexStore. O `active` é do aparelho (seção 8.12); o `sid` de cada série do treino em andamento fica nele, como o openGym 1.4.6 guarda (`watch-sync.js:196-233`). As preferências do Watch e o estado da conversa (a fila de eventos, os ids já aplicados, os treinos vistos e descartados, o `restAt`, o `activeAt` e o carimbo do último resumo) são do aparelho e nunca entram no documento, como no openGym.
- **Desempenho:** marcar uma série no pulso reflete na tela em menos de 100 ms (o `WatchStore` aplica no próprio Watch, sem esperar o iPhone); o resumo de um treino em andamento sai do motor dentro da meta `TICK_MS` do `engine-load.mjs` (30 ms) e o resumo inteiro, com todas as rotinas, em até 150 ms, no `jsc` sem JIT com 1.040 treinos (Task 2); o tempo e o descanso contam por `TimelineView` e pelo `endsAt`, sem timer que acorda a tela inteira; nada calculado no `body`.
- **Design system no Watch:** toda tela usa o HexDesign como a fase 1 deixou para o Watch: `.hexFont`, `.buttonStyle(.hexPrimary)` (compacto, 44 pt), `hexSecondaryButton`, `HexGlassCard`, `HexSpacing`, `@Environment(\.hexPalette)` (a superfície `.watch`, com o accent #9D8CFF no Ultravioleta), `LoadInput`, `RepsInput`, `EffortInput` (com a coroa e o foco só depois do toque), `WorkoutInputLayout`, `RollingNumber`, `SlantedSegments`, `RecordStamp`, `RestRing`, `HexHaptic`, `HexWordmark`, `BreathingGlow` (parado no Watch) e o `WatchRootTint`. Componentes da Apple como vêm no watchOS: `NavigationStack`, `TabView` com `.verticalPage`, `List`, `.sheet`, `.alert`, `.handGestureShortcut(.primaryAction)`, `.containerBackground`.
- **Acessibilidade no Watch:** toda tela funciona com o maior tamanho de texto do Watch (nada cortado; o texto quebra ou a tela rola), VoiceOver (rótulo, valor e ação em cada controle; a série atual, o descanso e o fim do descanso são anunciados), Reduzir Movimento, Aumentar Contraste, Reduzir Transparência e Texto em Negrito; alvo de toque de pelo menos 44 pt (`HexTarget.minimum`). No Always On (`isLuminanceReduced`), as telas do treino e do descanso seguem a escolha 18. As pegadinhas da fase 2 valem: `.alert` em vez de `confirmationDialog`; nada de `.accessibilityElement(children: .ignore)` por fora de um `Button`.
- **Mídias da Gym visual:** nenhuma entra no Watch, nos prints ou nos vídeos desta fase (seção 8.8). Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações; nada maior que 180 px delas em lugar nenhum; nada novo em `catalogue/media/`. O resumo não leva clipe, e o iPhone não manda arquivo nenhum ao Watch (o `sendClips` e o `sendRoutines` do openGym não entram).
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova.
- **Texto para o usuário:** simples e humano, sem travessão; português do Brasil e inglês nos catálogos (`apple/HexGymWatch/Localizable.xcstrings` no Watch, `apple/HexGym/Localizable.xcstrings` no iPhone, `apple/HexGymWatchWidgets/Localizable.xcstrings` nas complicações); os nomes dos exercícios e as linhas das séries vêm do motor do iPhone, no idioma dele. Os nomes da Apple na grafia da Apple em cada idioma: no catálogo pt-BR, "toque duplo", "Pilha Inteligente", "Coroa Digital", "Saúde", "Atividade ao Vivo"; no inglês, "Double Tap", "Smart Stack", "Digital Crown", "Health", "Live Activity" (este plano usa os nomes em inglês no texto técnico). Os textos que o openGym já tem no Watch (`frontend/ios/App/Watch/*.lproj`) servem de referência para o inglês.
- **Prints e vídeo dos PRs:** em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, mostrados no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`. Os prints do Watch saem do simulador de Watch do próprio implementador (o do `HEXGYM_WATCH_SIMULATOR`), com `xcrun simctl io <udid> screenshot`; os do iPhone, como na fase 3. O vídeo, com `xcrun simctl io <udid> recordVideo --codec h264`, até 15 s e menos de 5 MB. Toda Task de tela tem print em tamanho padrão e no maior tamanho de texto (`-UIPreferredContentSizeCategoryName UICTContentSizeCategoryAccessibilityExtraExtraExtraLarge`). Nunca um aparelho físico.
- **Abrir o Watch num estado, para prints e testes:** argumentos de lançamento, como no iPhone, todos só no build Debug. A Task 4 cria `-HexGymWatchFixture <nome>`: o `WatchStore` abre com um resumo e um estado preparados, num `UserDefaults` de suíte própria, nunca no padrão. Os nomes: `sem-iphone`, `pronto`, `nada-hoje`, `treino`, `descanso`, `descanso-numero`, `lados`, `resumo` e `terminou`. O `WorkoutHealth` dos estados preparados dá sempre 128 bpm e 310 kcal, para os prints mostrarem o batimento e as calorias. As Tasks de tela criam os argumentos delas: `-HexGymWatchCountdown YES` (Task 6); `-HexGymWatchPage <n>`, `-HexGymWatchFocus carga|reps|esforco`, `-HexGymWatchAsk pular`, `-HexGymWatchHold YES`, `-HexGymWatchShow <lista>` (os itens do "No Watch, mostrar" ligados, como `hr,last,kcal`), `-HexGymWatchOffline YES`, `-HexGymWatchDimmed YES` e `-HexGymWatchTick YES` (Task 7); `-HexGymRestSeconds <n>` (Task 8); `-HexGymWatchAsk descartar` (Task 9); `-HexGymWatchComplications YES` (Task 11). O QA não toca no simulador: confere por esses argumentos e pelos documentos preparados.
- **O que só um Watch de verdade prova:** os hápticos no pulso, com o app na frente e com o pulso abaixado; o Double Tap; a coroa; a sessão do HealthKit com batimento e calorias de verdade, e o treino no app Saúde; o app vivo no fundo durante o treino; a conversa com o iPhone no bolso, longe dele e de volta; as complicações num mostrador e o Smart Stack; a Live Activity do iPhone no Watch; o iPhone abrindo o app do Watch; o Always On. Cada Task diz o que ficou para o aparelho, e a Task 15 junta a lista para conferir com o founder. Instalar no iPhone ou no Watch do founder é só com o ok dele, pedido pela sessão principal.
- **Os testes do Watch:** a Task 4 cria o alvo `HexGymWatchTests` (Swift Testing, hospedado no `HexGymWatch`). Lógica de tela do Watch que dá para provar sem tela (textos, ordem, decisões, o que um evento faz) vai num tipo pequeno testado ali; o lado do iPhone vai no `HexGymTests`; o que só a tela prova vai nos prints.
- **As outras fases ao mesmo tempo:** a fase 3 ainda tem as Tasks 9 a 16 (#138 a #145) e os follow-ups #163, #167 e #179. Só a Task 12 daqui depende de uma delas (a #142), e a Task 15 da versão 0.4.0 (#145). A fase 5 corre em três frentes: a 5C faz a #166, de que quase toda Task daqui depende (veja "Ordem e dependências"), e a 5B faz o HealthKit no iPhone (a Task 14 dela, O Apple Health), de que a Task 13 daqui depende. A #159 (sem milestone) se resolve com a #166. A #176, no milestone da fase 4, espera o `/decide` do Lipe e não é Task deste plano: nenhuma Task daqui depende dela, e a Task 15 a leva para o milestone seguinte se ela ainda estiver aberta. A fase 0 ainda tem a #3, a #8, a #9, a #10, a #11, a #23, a #24, a #25 e a #36: nenhuma Task daqui mexe em `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, nos workflows nem em `scripts/hexgym/testflight.mjs`. Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`. Todo `gh issue list` desta fase leva `--milestone "Fase 4: Apple Watch"`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`). IDs da seção 8.7: `app.hexgym.watchkitapp` e `app.hexgym.watchkitapp.widgets`, App Group `group.app.hexgym`. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem treina. Cada linha ganhou um teste na Task dona do código.

1. **Longe do iPhone e de volta:** o Watch começa, registra as séries e termina sem o iPhone por perto, com o relógio dele uns minutos fora do do iPhone; os eventos chegam horas depois, fora de ordem (uma mensagem passa na frente de uma transferência), alguns repetidos (a fila do Watch manda de novo o que venceu, 20 s sem entrega ou 10 min entregue e sem `acked`, até ver o id no `acked`; como o Watch da Apple não tem timer, `docs/WATCH_SYNC.md` do openGym, o que venceu sai quando chega um resumo, quando o app abre, quando o iPhone volta ao alcance e quando uma transferência falha), e o iPhone pode ter sido fechado no meio. No fim, o iPhone tem o mesmo treino do Watch, uma vez só, com as horas do Watch postas no relógio do iPhone (o `off`, medido só pelos resumos que chegam por mensagem) e na ordem do `seq`, a fila do Watch esvazia pelo `acked` (o iPhone manda um resumo depois de cada escoamento que reconheceu algum id, mesmo sem mudar o documento), e um resumo velho do iPhone não desfaz no Watch o que ele já fez. Testes nas Tasks 3, 4 e 5.
2. **Os dois aparelhos na mesma série:** a série marcada no iPhone e no pulso, ou mudada num depois de marcada no outro: o carimbo mais novo (o `at` ou a edição) vence nos dois lados, e o batimento do Watch entra mesmo quando a série do iPhone vence, como no openGym. A série é achada pelo `sid` mesmo depois de o iPhone pôr outra série antes dela. O descanso segue o mais novo dos dois (`restAt`, `RestMath.follow`). Testes nas Tasks 3 e 4.
3. **App morto no meio:** o watchOS fecha o app do Watch, ou ele reinicia, com o descanso contando e a sessão do HealthKit aberta; o iPhone fecha com eventos na fila. Ao voltar, o Watch está no mesmo treino e no mesmo descanso, a sessão do HealthKit é recuperada, e nenhum evento se perde nem é aplicado duas vezes (o iPhone só tira um evento da fila depois de gravar o documento, e o Watch só tira um evento da fila dele quando o vê no `acked`). Testes nas Tasks 4, 5 e 10.
4. **O documento grande e o treino estranho:** 1.040 treinos, 30 rotinas, nomes de 70 letras: o resumo cabe em 48 KB contados como o iOS conta (o `iosBytes`), cortando na ordem do `fitSnapshot` do openGym 1.4.6, sem nunca cortar as séries do treino em andamento, e dentro da meta de tempo. Um treino vindo do openGym com aquecimento, drop set, lados, série com tempo e cardio aparece no Watch, e cada série pode ser marcada. Testes nas Tasks 2, 3 e 7.
5. **Descartar e apagar:** um treino descartado no iPhone com o Watch rodando ele fecha a sessão do HealthKit sem gravar; um treino apagado do histórico do iPhone tira a cópia do Watch do app Saúde; um treino terminado no iPhone fecha o treino no Watch; um treino começado no Watch com outro já rodando no iPhone espera o do iPhone acabar e então começa, como no openGym 1.4.6. Testes nas Tasks 2, 3, 4 e 10.

## Mapa dos arquivos

```
apple/Packages/WatchCore/                        a cópia do WatchCore do openGym 1.4.6 (Task 1)
  Package.swift, README.md                       o que veio, o que mudou e como comparar
  Sources/WatchCore/                             as 15 fontes da escolha 1
  Tests/WatchCoreTests/                          os 24 arquivos de teste que vêm com elas
scripts/hexgym/watchcore-copy.test.mjs           a cópia é o original com o `public` (Task 1)
apple/Packages/HexEngine/JS/
  watch.js, watch.test.mjs                       o resumo para o Watch e os eventos dele (Tasks 2 e 3)
apple/Packages/HexEngine/Sources/HexEngine/Watch.swift   o resumo e os eventos em Swift (Tasks 2 e 3)
frontend/src/lib/watch-snapshot.parity.test.js   o resumo do motor contra o buildSnapshot do openGym (Task 2)
apple/HexGym/Watch/                              o lado do iPhone (Tasks 5 e 13)
  WatchLink.swift                                o WCSession do iPhone, o got e o idleCheck
  WatchInbox.swift                               a fila de eventos, os ids aplicados e os treinos vistos
  WatchSync.swift                                manda o resumo e aplica os eventos
  WatchPrefs.swift                               as preferências e o estado da conversa
  WatchOpen.swift                                abrir o app no Watch (Task 13)
  WatchPreviewTransport.swift                    o par falso dos prints, dentro de #if DEBUG (Task 13)
apple/HexGym/Settings/WatchSettingsView.swift    a seção Apple Watch dos Ajustes (Task 13)
apple/HexGymWatch/
  Model/WatchStore.swift                         o SessionStore do openGym, no HexGym (Task 4)
  Model/WatchSessionLink.swift                   o WCSession do Watch (Task 4)
  Model/WatchContext.swift                       o contexto que o iPhone manda (Task 4)
  Model/WatchFixtures.swift                      os estados preparados, dentro de #if DEBUG (Task 4)
  Model/WatchHaptics.swift, WatchAlerts.swift    os hápticos do fundo e o aviso do descanso (Task 8)
  Health/WorkoutManager.swift                    a sessão do HealthKit (Task 10)
  InfoPlist.xcstrings                            os textos do pedido do HealthKit (Task 10)
  Screens/                                       as telas (Tasks 6 a 10), com a HoldView, os SetDots,
                                                 o WorkoutExtrasBar e o UnsentSign (Task 7)
apple/HexGymWatchTests/                          os testes do Watch (Task 4 em diante)
apple/HexGymWatchWidgets/WorkoutComplication.swift  as complicações (Task 11)
apple/Packages/HexStore/Sources/HexStore/WatchWidgetState.swift  o estado das complicações (Task 11)
apple/Config/HexGymWatch-Info.plist              o plist do Watch, com o fundo e o esquema de URL (Tasks 10 e 11)
apple/Packages/HexDesign/Sources/HexDesign/Components/SecondsInput.swift  os segundos no pulso (Task 7)
docs/decisions/adr/<NNNN>-id-do-exercicio-da-rotina.md  o ADR proposto da #125 (Task 14)
docs/hexgym/prints/<issue>/                      os prints e os vídeos dos PRs
```

Arquivos de antes que mudam: `frontend/src/lib/session-controller.js` e o teste dele (Task 3); `apple/Packages/HexEngine/JS/runtime.js`, `scripts/hexgym/engine-load.mjs` e o script do motor gerado (Tasks 2, 3 e 14); `apple/HexGym/AppModel.swift`, `HexGymApp.swift`, `Workout/SessionEffects.swift` e `Workout/WorkoutSession.swift` (Task 5); `apple/HexGym/Settings/SettingsView.swift` (Task 13); `apple/HexGymWatch/HexGymWatchApp.swift` (Tasks 4, 6, 8 e 10); `apple/HexGymWatchWidgets/HexGymWatchWidgets.swift` (Task 11); `apple/HexGymWidgets/WorkoutLiveActivity.swift` e `apple/Packages/HexLive/Sources/HexLive/` (Task 12, depois da #142); `apple/Config/HexGymWatch.entitlements` (Task 10); `apple/Packages/HexDesign/` (Task 7: o `WorkoutFormat.swift` e as tabelas `Workout` de texto; Task 8: o `RestRing.swift` e o `ProgressTests.swift`); `apple/HexGym.xcodeproj/project.pbxproj` e o esquema `HexGymWatch.xcscheme` (Tasks 1, 4, 10 e 11); `scripts/hexgym/project-format.test.mjs` (Tasks 1, 4, 10 e 11), `check.mjs` e `check.test.mjs` (Tasks 1 e 4), `xcode.mjs` e `xcode.test.mjs` (Task 4); `docs/hexgym/design-system/cores.md`, `componentes.md` e `movimento-e-haptico.md` (Tasks 4, 7 e 8); o `docs/decisions/README.md` (Task 14, o índice do ADR); os catálogos de texto em toda Task de tela.

## Ordem e dependências

| Task | O que entrega | Trilha | Depende de |
|---|---|---|---|
| 1 | O WatchCore em `apple/` | Watch | #166 |
| 2 | O resumo para o Watch no motor | motor e iPhone | #166 |
| 3 | Os eventos do Watch no motor | motor e iPhone | 2 |
| 4 | O modelo do Watch, a conversa do lado dele e os testes do Watch | Watch | 1 |
| 5 | A conversa do lado do iPhone | motor e iPhone | 3 |
| 6 | O Início do Watch e começar o treino | Watch | 4 |
| 7 | A série no pulso: a página do exercício, a coroa e o Double Tap | Watch | 6 |
| 8 | O descanso no Watch | Watch | 7 |
| 9 | O fim do treino no Watch e a pergunta de inatividade | Watch | 7 |
| 10 | A sessão de treino do HealthKit | Watch | 7, 9 |
| 11 | As complicações e o Smart Stack | Watch | 8, 10 |
| 12 | A Live Activity do iPhone no Watch | à parte | a Task 13 da fase 3 (#142) |
| 13 | Os ajustes do Watch no iPhone e abrir o treino no Watch | motor e iPhone | 5, 10, a Task 14 da frente 5B (O Apple Health) |
| 14 | Um id próprio para cada exercício da rotina (#125) | motor e iPhone | o PR do ADR: nenhuma; o PR do código: 3 e o `/decide` do ADR |
| 15 | A versão 0.5.0 | à parte | todas as outras, #145, #159, #166 |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-4-apple-watch.md, Task N`. As issues saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`watch`, `motor`, `sync`, `design-system`, `widgets`, `acessibilidade`) e `state:todo`, o critério de aceite de cada Task copiado no corpo (o revisor isolado só lê o corpo) e a marca das escolhas recomendadas; cada uma vira sub-issue do épico da fase e entra no Project 6. A #125 já existe e vira a Task 14: o corpo dela ganha o bloco "Da Task 14 do plano" logo abaixo do "Como saber que está pronto". Nas linhas `Depende de:`, o número da Task vira o da issue, e a #166 entra como "#166 (o sync com o openGym 1.4.6)".

**O que depende do sync com o openGym 1.4.6 (a #166):** toda Task cujo teste lê o código do openGym do repositório, e as que dependem delas. A Task 1 confere a cópia contra `frontend/ios/App/WatchCore`; a Task 2 compara o resumo com o `buildSnapshot` do `frontend/src/lib/watch-sync.js` e usa o lib da 1.4.6; a Task 3 usa o controlador e o lib sobre a 1.4.6. Por consequência, a 4 (pela 1), a 5 (pela 3), a 6 a 11 (pela 4), a 13 (pela 5 e pela 10) e o PR do código da 14 (pela 3) esperam a #166. Andam antes dela: a Task 12, depois da #142, e o PR do ADR da Task 14. Enquanto a #166 não entra, a sessão da fase 4 abre as issues, publica a página com as telas propostas e faz esses dois.

**Duas trilhas, dois implementadores:** o Lipe liberou dois implementadores ao mesmo tempo nesta fase, um por trilha, cada um na sua worktree. As trilhas não mexem nos mesmos arquivos:
- **Trilha do motor e do iPhone (Tasks 2, 3, 5, 14 e 13):** `apple/Packages/HexEngine/` (o `watch.js`, o `runtime.js`, o `actions.js`, o Swift e os testes dele, e o script gerado), `frontend/src/lib/session-controller.js` e o teste dele, `frontend/src/lib/watch-snapshot.parity.test.js`, `scripts/hexgym/engine-load.mjs`, `apple/HexGym/` (a pasta `Watch/`, o `AppModel.swift`, o `HexGymApp.swift`, a pasta `Workout/`, a pasta `Settings/`, a pasta `Routines/` e o `Localizable.xcstrings`), `apple/HexGymTests/`, e `docs/decisions/` (Task 14). Ordem: 2, 3, 5; depois a 14 (o PR do código, quando o `/decide` chegar) e a 13 (quando a Task 10 e a Task 14 da frente 5B (O Apple Health) tiverem entrado), na ordem em que as dependências chegarem. A 13 é a única desta trilha que toca num arquivo da outra: uma linha na lista do teste do `#if DEBUG` do `scripts/hexgym/project-format.test.mjs`, depois da Task 10, com o `git merge origin/develop` antes do QA. As Tasks de motor (2, 3 e 14) vão uma de cada vez, pela trava do motor.
- **Trilha do Watch (Tasks 1, 4, 6, 7, 8, 9, 10 e 11):** `apple/Packages/WatchCore/`, `scripts/hexgym/watchcore-copy.test.mjs`, `apple/HexGymWatch/`, `apple/HexGymWatchTests/`, `apple/HexGymWatchWidgets/`, `apple/Config/HexGymWatch-Info.plist` e `HexGymWatch.entitlements`, `apple/Packages/HexStore/` (o `WatchWidgetState`), `apple/Packages/HexDesign/` (o `SecondsInput` e o `RestRing`), `scripts/hexgym/xcode.mjs`, `check.mjs`, `project-format.test.mjs` e os testes deles, o `project.pbxproj` e o esquema do Watch, e `docs/hexgym/design-system/`. Ordem: 1, 4, 6, 7; depois a 8 e a 9 (as duas mexem no `WatchStore.swift` e no `WatchRootView.swift`, então uma depois da outra); depois a 10 e a 11.
- **À parte:** a Task 12 (o `HexGymWidgets` e o pacote HexLive, que a fase 3 também mexe), a qualquer hora depois da #142, por quem estiver livre; a Task 15, no fim.

A única espera entre as trilhas é a Task 13, que precisa da Task 10. O que é comum a todos (os catálogos de texto do iPhone, o `project.pbxproj`, os scripts do `check.mjs`, o HexDesign) também é mexido por outras fases: PR pequeno, e `git merge origin/develop` antes do QA. A trilha do motor e do iPhone não toca no `project.pbxproj` (as pastas do app são grupos sincronizados).

**O que depende da fase 3:** só a Task 12, que muda a Live Activity da Task 13 da fase 3 (#142), e a Task 15, que espera a versão 0.4.0 (#145). As outras usam o que a fase 3 já pôs em `develop` (o controlador, o `session.js`, o `WorkoutSession` e a tela do treino) e andam ao mesmo tempo que ela.

**A #125 (Task 14):** a conversa com o Watch não precisa dela. O protocolo do openGym acha a série pelo `sid` dela (o id da série no treino em andamento, `watch-sync.js:196-262`) ou pelo exercício e pela posição (`exId`, `entryIdx` e `setIdx`, o `entryIndexOf` e o `rowOf`, `:632-648`), e o Watch nunca edita rotina; o `start` do Watch manda só os ids das rotinas, e o iPhone monta o treino delas. O que a #125 conserta é a edição de rotina com dois aparelhos que gravam o documento (o iPhone e um servidor, ou dois iPhones), e ela fica no milestone da fase 4 porque a sessão da fase 2 a pôs ali. O PR do código dela entra depois da Task 3 só porque também mexe no pacote do motor. Como ela grava um campo novo no documento que o openGym também lê, e a própria #125 diz que o conserto pede uma decisão sobre o documento, a Task 14 começa com um ADR proposto (`docs/decisions/README.md`: mudar o contrato do documento tem o portão humano), e o código só entra depois do `/decide` do founder.

**A #159:** nenhuma Task depende do resultado dela para funcionar, porque o Watch não grava o documento: ele manda eventos, e quem aplica é o motor do iPhone. O conserto dela chega com a #166, que muda o pacote do motor; a Task 2, a 3 ou a 14 que vier depois faz o merge de `develop` e gera o script de novo. A Task 15 espera a #159 fechada, porque o `check.mjs` da versão tem que passar sem rodada repetida, e porque o nome do teste ("watch, phone and server end up the same") é a promessa que a fase 4 passa a usar quando o iPhone sincronizar com um servidor.

Ficam fora desta fase, de propósito: o que a escolha 16 lista; a pesagem, o Saúde no iPhone (frente 5B) e a sincronização com servidor (fase 5); as mídias da Gym visual (seção 8.8); o modo claro.

---

### Task 1: O WatchCore em `apple/`

**Depende de:** #166 (o sync com o openGym 1.4.6), que põe o WatchCore 1.4.6 em `frontend/ios/App/WatchCore`.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 1.

**Files:**
- Create: `apple/Packages/WatchCore/Package.swift`, `README.md`, e em `Sources/WatchCore/` as 15 fontes da escolha 1
- Create: `apple/Packages/WatchCore/Tests/WatchCoreTests/` com os 24 arquivos de teste, copiados de `frontend/ios/App/WatchCore/Tests/WatchCoreTests/`: `CountdownTests` (1), `DailyFormTests` (3), `DebounceTests` (2), `EffortTests` (5), `ExUnitTests` (2), `HealthWriteCoreTests` (17), `IdleTests` (20), `MedalTests` (10), `MetricsTests` (10), `OutboxTests` (11), `OverviewTests` (3), `PhoneRestAlarmTests` (8), `PlanTests` (6), `ProtocolTwoTests` (22), `RestMathTests` (6), `RoutinesFileTests` (6), `SensorPlanTests` (6), `SessionCoreTests` (23), `SetNavTests` (7), `SetTypesTests` (18), `SnapshotOrderTests` (5), `TouchLockTests` (2), `WeighInTests` (2) e `WorkoutNoteTests` (9): 204 funções. Ficam fora o `ClipCodecTests` (5, e a pasta `Fixtures`) e o `HealthReadCoreTests` (4), que dependem das duas fontes que não vêm; nenhum dos 24 usa as duas.
- Create: `scripts/hexgym/watchcore-copy.test.mjs`
- Modify: `apple/HexGym.xcodeproj/project.pbxproj` (o pacote local e o produto `WatchCore` no alvo `HexGymWatch`), `scripts/hexgym/project-format.test.mjs` (`PACKAGES.WatchCore = ['HexGymWatch']`), `scripts/hexgym/check.mjs` e `check.test.mjs` (a rodada `WatchCore` na parte `packages`, depois da `HexBody`)

**Interfaces:**
- Consumes: `frontend/ios/App/WatchCore/Sources/WatchCore/*.swift` (menos as duas da escolha 1) e os testes delas, no `develop` depois da #166.
- Produces:
  - O pacote `WatchCore`: `swift-tools-version: 6.2`, `platforms: [.watchOS(.v26), .macOS(.v26)]`, produto `.library(name: "WatchCore")`, alvo com `swiftSettings: [.swiftLanguageMode(.v5)]` e o de testes também, para o código vir como está. Sem `resources`: os `Fixtures` do openGym são só do `ClipCodecTests`, que não vem.
  - Tudo o que o app do Watch usa fica `public`: os tipos do `Model.swift` (`Snapshot`, `RoutinesFile`, `Ready`, `ReadySession`, `ActiveWorkout`, `RestInfo`, `Entry` com as propriedades calculadas e o `weightUnit()`, `BestSet`, `SideRow`, `Sides` com o `subscript`, `SetRow` com o `sideUp`, `WatchSettings`, `ForgottenSettings`, `WatchShow` com os `show…`), o `PendingTick`, o `SessionState`, o `NoteDraft`, o `typealias Event`, o `enum SessionCore` com todas as funções, o `PhoneTick`, o `WorkoutSummary` e o `RecordLine`, o `TouchLock`, o `Countdown`, o `Idle` com o `Rules` e o `PhoneReply`, o `Effort` com o `Effort.Rating`, o `WeighIn`, o `SensorPlan`, e as outras fontes inteiras (`Outbox`, `OutItem`, `OutboxCore`, `SyncState`, `RestMath` com o `Follow`, `ClockSample`, `ClockOffset`, `SnapshotOrder`, `SetRef`, `SetNav`, `SetFix`, `CrownWheel`, `Keypad`, `Overview`, `Metrics`, `Medal`, `DailyForm`, `Plan`, `Hex`, `Debounce`, `PhoneRestAlarm`). O `HealthWriteCore.swift` já vem com `public` (o `HealthWriteCore`, o `SafeNum` e o `SafeJSON`). Todo tipo que o app do Watch constrói ganha um init público: os memberwise que o `SessionStore` do openGym usa ganham um `public init` com os mesmos parâmetros, e os que ele chama sem argumento ou com rótulo (`TouchLock()`, `Outbox()`, `ClockOffset()`, `Effort.Rating(kind:value:)`) também, numa `extension` no fim de cada arquivo, entre as linhas `// HexGym: inits públicos` e `// HexGym: fim`.
  - `README.md`: de onde veio cada arquivo (caminho e o commit de `develop` da cópia, depois da #166), as três mudanças permitidas (o `public`, o bloco dos inits e o `Package.swift`), os dois arquivos que ficaram no openGym e por quê (escolha 1), por que o `hexgym-w-` não está na cópia, e o comando que compara a cópia no PR de sync.
  - `watchcore-copy.test.mjs`: para cada uma das 15 fontes e dos 24 testes, lê o original e a cópia, tira da cópia o bloco entre `// HexGym: inits públicos` e `// HexGym: fim`, tira `public ` de cada linha das duas, e confere que ficaram iguais. Uma diferença aparece com o arquivo e a primeira linha que difere. Ele também confere que nenhum arquivo do original ficou sem cópia, fora as duas fontes e os dois testes da escolha 1.

- [ ] **Step 1: Write the failing test** `scripts/hexgym/watchcore-copy.test.mjs`, 1 teste ("a cópia do WatchCore é o original com o public e os inits"), que falha porque a pasta não existe.
- [ ] **Step 2: Run** `node --test scripts/hexgym/watchcore-copy.test.mjs`. Expected: falha.
- [ ] **Step 3: Implement** a cópia, o `public`, os inits, o `Package.swift` e o `README.md`.
- [ ] **Step 4: Run**, com uma vaga de build, `node --test scripts/hexgym/watchcore-copy.test.mjs` e o comando do pacote com `--package-path apple/Packages/WatchCore`. Expected: o teste passa, e os 204 testes do XCTest passam no Mac.
- [ ] **Step 5: Link the package and count it**: o pacote no `project.pbxproj` (o `XCLocalSwiftPackageReference`, o `XCSwiftPackageProductDependency` e o `PBXBuildFile` no `Frameworks` do `HexGymWatch`), `PACKAGES.WatchCore = ['HexGymWatch']` no `project-format.test.mjs`, e a rodada no `check.mjs` com o mesmo `swiftTestFlags` das outras. O `check.test.mjs` passa a esperar a rodada do WatchCore por último (`[…, 'watchcore']`: HexStore, HexDesign, HexBody, WatchCore, ou HexStore, HexDesign, HexBody, HexLive, WatchCore se a #142 tiver entrado antes). A parte `packages` conta pelo XUnit do `swift test`, e o `check.mjs` já soma o arquivo do `--xunit-output` (que leva o XCTest) e o `-swift-testing` (o `passedXunit`, `check.mjs:280`), então os 204 entram sem mudar a leitura; se não entrarem, o PR diz por quê. Run, com uma vaga de build: `node --test scripts/hexgym/*.test.mjs && HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs scripts packages app`. Expected: passa; a parte `packages` cresce 204 e a `scripts` 1; o build do Watch, na parte `app`, compila com o pacote ligado.
- [ ] **Step 6: Commit** "O WatchCore do openGym 1.4.6 em apple/, com acesso público e os testes".

---

### Task 2: O resumo para o Watch no motor

**Depende de:** #166 (o sync com o openGym 1.4.6), que põe o `watch-sync.js` e o `watch-settings.js` da 1.4.6 no lib. Pega a trava do motor antes de gerar.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2 (o resumo), 13 (os padrões do que o Watch mostra) e 16 (o que não vai no resumo).

**Files:**
- Create: `apple/Packages/HexEngine/JS/watch.js`, `watch.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Watch.swift`, `Tests/HexEngineTests/WatchTests.swift`
- Create: `frontend/src/lib/watch-snapshot.parity.test.js`
- Modify: `apple/Packages/HexEngine/JS/runtime.js` (as exportações), `scripts/hexgym/engine-load.mjs` (as duas metas do resumo), o script do motor gerado

**Interfaces:**
- Consumes: `buildCombinedEntries`, `deriveSessionName` (`session-merge.js`); `modeOf`, `setLabel`, `lastEntryFor`, `effectiveRoutineIds`, `isBw`, `isPerSide`, `EFFORT`, `effortOf` (`history.js`); `isWarmupRow`, `isSideSet`, `syncSideAggregate` (`workout-model.js`); `bestSetFor` (`exercise-history.js`); `weightIncrement` (`progression.js`); `sessionHistory` (`backfill.js`); `EXIDX`, `isAssisted` (`exercises.js`); `exerciseNameText` (`format.js`, com o `capWords`, o mesmo nome que o openGym manda); `restNow` (`session-controller.js`); `viewEntry`, `exConverted`, `exUnitOf`, `viewRow`, `shownWeight` e `exView` (`ex-unit.js`); `setBandsOf` e `bandText` (`bands.js`, o `band` de cada série); `stripBidi` (`bidi.js`); `groupRoutines`, `folderOf` e `isArchive` (`routine-folders.js`, para tirar as rotinas arquivadas). Cada um desses módulos entra se for limpo para o motor; senão, a regra vai copiada com a linha de lá, como o `plannedType` abaixo. `settingsForWatch`, `SHOW_DEFAULTS` e `WATCH_DEFAULTS` (`watch-settings.js:25-26` e `:117`, que não importa nada do navegador; se importar, as três vêm copiadas com as linhas citadas). O `watch-sync.js` importa módulos do navegador (o `localStorage`, o Capacitor, o i18n) que o motor não leva, então as funções dele que o motor precisa vêm copiadas para o `watch.js`, cada uma com a linha de lá no cabeçalho, e o teste de paridade confere que fazem o mesmo: `stepOf` (`:317-320`, o passo cortado em 1,25 kg ou 2,5 lb), `watchSet` e `watchEntry` (`:326-385`, com o modo `distance` indo como `cardio` com `track: 'distance'`), `buildReady` (`:392-424`), `buildSnapshot` (`:442-485`), o `bestCache` (`:302-313`), `needsSetIds` e `ensureSetIds` (`:206-233`), `fitSnapshot` (`:1062-1086`), `asciiJson` e `iosBytes` (`:1096-1101`), `healthGoneFor` (`:1112`). O `plannedType` do `health-connect.js` entra se o módulo for limpo para o motor; senão, a regra dele vai copiada também.
- Produces:
  - JS, em `watch.js`, cada função pura e sem relógio:
    - `watchReady(S, today)` → `{ today: ReadySession | null, others: ReadySession[] }`, o `buildReady` da 1.4.6: todas as rotinas que não estão arquivadas (sem o `READY_MAX`, que a 1.4.6 tirou), numa lista só, sem o `folder` e sem os campos de músculo (escolha 16).
    - `watchSnapshot(S, extras, now)` → o objeto `Snapshot` do openGym, campo a campo: `{ v: 1, unit, restSec, ready, active, now, settings, acked?, healthGone?, discarded? }`. O `active` é o do `buildSnapshot` da 1.4.6, com cada entrada pelo `watchEntry` de lá sem os campos de clipe e de músculo, cada série com o `sid` dela, o `rest: { endsAt, total }` quando o `restNow(A.rest, now)` (o descanso do openGym mora no `useUI`, o do HexGym no `active.rest`, escolha 13 da fase 3; a pausa de trocar de lado também vai, como o `timer` de lá), o `restAt` e o `activeAt` que vêm no `extras` (o iPhone os guarda fora do documento, Task 5) e o `healthType`. Não vão o `note`, o `pausedAt`, o `restPaused`, o `restLeft`, o `leftGymAt`, o `muscleNames`, o `streak` e o `routinesHash` (o HexGym não tem pausa do treino, e o resto é da escolha 16). O `settings` é o `settingsForWatch(prefs, health)` com as preferências que vêm no `extras` (o `show` com o `zones: false` sempre), mais o que o `watchExtras` de lá acrescenta e o HexGym usa (o `lang`, o `effort` do `effortOf(S)` e `weighIn: false`; sem o `workoutNote`, o `checkin`, o `autoHolds`, o `birthYear`, o accent e o `forgotten`, escolha 16). Com o `extras.enabled` desligado, o resumo é o vazio do openGym, `{ v: 1, unit, active: null, ready: null, now, settings }` (`watch-sync.js:1306-1308` e `:1319`), mais o `acked`, o `discarded` e o `healthGone` quando houver, como lá (`:1327-1339`, fora do `if prefs.enabled`), para a fila do Watch esvaziar mesmo com o Watch desligado no iPhone. Com ou sem ele, o `acked` e o `discarded` vêm do `extras` como vieram. O `healthGone` só vai com o `extras.health` ligado: o `healthGoneFor` de lá com o prefixo `hexgym-w-`, mais os descartados com o mesmo prefixo, sem repetir (`:1336-1339`). O `ready` é guardado: um segundo `watchSnapshot` com os mesmos objetos `S.routines`, `S.workouts`, `S.week`, `S.dayPlan`, `S.unit` e `S.exWeights` (a mesma identidade, que o `draftOf` mantém quando a parte não muda), o mesmo dia e o mesmo idioma reusa o `ready` de antes. O `last` e o `best` de cada exercício do treino também ficam guardados, como o `bestCache`: pela identidade do `S.workouts`, então um resumo depois de um `set.mark` (que não muda o histórico) reusa os dois, e é isso que deixa a meta de 30 ms de pé.
    - `fitSnapshot(snap, max = WATCH_SNAPSHOT_MAX)`, com `WATCH_SNAPSHOT_MAX = 48 * 1024`, na ordem do `fitSnapshot` da 1.4.6 (os passos dos músculos não cortam nada aqui, porque o resumo não os leva), contando os bytes como o `iosBytes`.
    - `watchSetIds(S)` → o documento com um `sid` em cada série do treino em andamento que não tem, e um novo na cópia de uma série com o mesmo `sid`, como o `ensureSetIds`; sem nada a mudar, o mesmo `S`.
    - O cabeçalho lista as linhas do `watch-sync.js` e do `watch-settings.js` que cada função reproduz.
  - JS, no `runtime.js`: `watchSnapshot(extrasJson, now)` → o texto JSON do resumo já cortado, com cada caractere fora do ASCII escrito como `\uXXXX` (o `asciiJson`, porque o WatchConnectivity guarda texto fora do ASCII em UTF-16, dois bytes por letra); `watchSetIds(now)` → se o documento mudou (a mudança grava o `active` pelo `draftOf`, como o `runLink` de lá, `:1429-1431`).
  - Swift, em `Watch.swift`:

```swift
public struct WatchShowPrefs: Codable, Equatable, Sendable {      // o SHOW_DEFAULTS da 1.4.6, sem o clip e as zonas
  public var hr = true, last = true, kcal = true, next = true
  public var rest = "ring"                       // "ring" | "plain"
}
public struct WatchExtras: Encodable, Sendable {
  public var enabled: Bool, health: Bool, restHaptics: Bool
  public var crown = "reps"                      // o WATCH_DEFAULTS de lá; a página do HexGym não lê
  public var show: WatchShowPrefs
  public var discarded: [String]                 // os ids dos treinos descartados há menos de 12 h (Task 5)
  public var acked: [String]                     // os últimos 80 ids aplicados (Task 5)
  public var restAt: Double                      // a última mudança do descanso no iPhone, em ms (Task 5)
  public var activeAt: Double?                   // a última vez que o treino foi usado no iPhone (Task 5)
}
extension HexEngine {
  public func watchSnapshot(_ extras: WatchExtras, now: Date = .now) throws -> String
  public func watchSetIds(now: Date = .now) throws -> Bool
}
```

  - `engine-load.mjs`: duas metas novas com o documento de 1.040 treinos: `SNAPSHOT_TICK_MS = 30` (o resumo de um treino em andamento, com o `ready` guardado, depois de marcar uma série) e `SNAPSHOT_FULL_MS = 150` (o primeiro, sem nada guardado).

- [ ] **Step 1: Write the failing tests** em `watch.test.mjs`, 9 testes:
  1. sem treino, `active: null`, o `unit` e o `restSec` do perfil, o `now` que veio, e o `ready` com o treino de hoje do PPL e todas as outras rotinas (doze rotinas, onze em `others`, sem as arquivadas e sem `folder`);
  2. com o treino em andamento, cada entrada tem o `id`, o nome no idioma, o `mode`, as séries com `w`, `r`, `done`, `warmup`, `at` e `sid`, o `group` do superset, o `last` e o `best`, e o `cur`; o `step` cortado em 1,25 kg (2,5 lb num perfil em lb), o `unit` próprio de um exercício em outra unidade, o `band` de uma série com elástico e o `track: 'distance'` de um cardio de distância; o `restAt` e o `activeAt` vêm do `extras`; nenhum campo de músculo nem de clipe;
  3. o descanso contando no `active.rest` vai como `rest: { endsAt, total }`, e a pausa de trocar de lado também; acabado (`now ≥ endsAt`), `rest: null`;
  4. um `active` vindo do openGym, com aquecimento, drop set, lados, série com tempo, cardio e `noProg`, vira um `active` com as `sides` e o `sideUp` da série por lado, os `sec` da série com tempo e o `mode: 'cardio'` (Foco da revisão 4);
  5. o `settings` traz o que veio no `extras`, o `show.zones: false`, o `effort` do perfil, o `lang` do motor e `weighIn: false`, e não traz `workoutNote`, `checkin`, `autoHolds` nem `forgotten`; com o `health` ligado, o `healthGone` traz `hexgym-w-<id>` de um treino apagado pelo `workout.delete` e de um descartado, sem repetir, e com ele desligado não vem (Foco da revisão 5); o `discarded` e o `acked` vêm como vieram; com o `enabled` desligado, vem o resumo vazio, com o `settings` e o `acked` que veio;
  6. com 1.040 treinos, 30 rotinas e nomes de 70 letras, o JSON fica com 48 KB ou menos pelo `iosBytes`, as séries do treino em andamento ficam todas, o corte segue a ordem do `fitSnapshot` da 1.4.6, e o texto do `runtime.watchSnapshot` não tem caractere fora do ASCII (Foco da revisão 4);
  7. um segundo resumo depois de um `set.mark` reusa o `ready` e o `last` e o `best` das entradas (os mesmos objetos), um depois de mudar uma rotina faz um `ready` novo, e um depois de gravar um treino faz um `best` novo;
  8. com o `Date.now` trocado por uma função que lança, o `watchSnapshot` roda;
  9. o `watchSetIds` dá um `sid` a cada série sem, troca o da segunda de duas séries com o mesmo, mantém os que já estão, e sem nada a mudar devolve o mesmo documento.
- [ ] **Step 2: Write the failing parity test** em `frontend/src/lib/watch-snapshot.parity.test.js`, 3 testes, com os mesmos `vi.mock` do `watch-sync.test.js` para os módulos do navegador: para três documentos (sem treino, o PPL em andamento com descanso, o `active` do openGym do teste 4), o `buildSnapshot(S, { timer, ready: buildReady(S, hoje), activeAt, restAt })` do openGym, sem os campos de clipe, de músculo e de pasta, é igual ao `watchSnapshot` do motor, sem o `now`, o `settings`, o `acked`, o `healthGone` e o `discarded`, com o mesmo idioma, os mesmos `sid` e o `timer` montado do `active.rest`.
- [ ] **Step 3: Write the failing Swift tests** em `WatchTests.swift`, 2 testes: o `WatchExtras` vira o JSON que o `watch.js` espera; o `watchSetIds` e o `watchSnapshot` no JavaScriptCore de um documento com treino decodificam como um objeto com `v: 1`, o `active.entries` com os nomes em pt-BR e um `sid` em cada série.
- [ ] **Step 4: Run** `node --test apple/Packages/HexEngine/JS/watch.test.mjs`, `cd frontend && npx vitest run src/lib/watch-snapshot.parity.test.js` e, com uma vaga de build, o comando do pacote do HexEngine com `--filter WatchTests`. Expected: falham.
- [ ] **Step 5: Implement** o `watch.js`, as exportações do `runtime.js`, o `Watch.swift` e as metas do `engine-load.mjs`.
- [ ] **Step 6: Take the lock and generate**: pegar a `refs/hexgym/trava-motor` (Restrições); depois, `git merge origin/develop` se `develop` andou. Run, com uma vaga de build: `node scripts/build-hexgym-engine.mjs && cd frontend && npm test && cd .. && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 9, a `packages` 2 e a `load` 2 (de 7 para 9); o PR diz o tempo das duas metas novas. A trava fica com a Task até o merge.
- [ ] **Step 7: Commit** "O resumo do treino para o Watch, no motor".

---

### Task 3: Os eventos do Watch no motor

**Depende de:** Task 2 (e, por ela, #166 (o sync com o openGym 1.4.6)). Pega a trava do motor antes de gerar.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 11 (o descanso do iPhone segue o do Watch), 12, 16 (os eventos que ficam no `ignored`) e 17.

**Files:**
- Modify: `frontend/src/lib/session-controller.js` e `session-controller.test.js` (o lado no `set.mark` e no `set.update`, o `cascade`, o `rest.set` e o `kcal` do `finish`)
- Modify: `apple/Packages/HexEngine/JS/watch.js`, `watch.test.mjs`, `runtime.js`, `Sources/HexEngine/Watch.swift`, `Tests/HexEngineTests/WatchTests.swift`, o script do motor gerado

**Interfaces:**
- Consumes: `step`, o `columnsOf` e o `SET_LIMITS` (o controlador; exportados, se ainda não forem), `apply` e `keyOf` (`session.js`), `sanitizeHr` (`heart-rate.js`), `setSideField`, `toggleSide`, `syncSideAggregate`, `isSideSet` (`workout-model.js`), `sideRestFor` (`supersetFlow.js`), `workoutVolume` (`history.js`), `stampChange`, `stampWorkout` (`sync-merge.js`), `draftOf`. Do `watch-sync.js` 1.4.6, copiados para o `watch.js` com as linhas citadas: `phoneClock` e `MAX_OFF_MS` (`:183-191`), `sidOk`, `setStamp` e `rowBySid` (`:200-262`), `inWatchOrder` (`:611`), `tickFields`, `entryIndexOf` e `rowOf` (`:623-648`), `effortFrom` (`:287`), `watchTickRest` (`:147`), `staleWatchFinish` (`:528`, sem o `readForgottenState` e a pausa, que o HexGym não tem), `patchSetIn` (`:1493-1553`), `ensureWatchSet` (`:1562`) e a ordem e as esperas do `applyEach` (`:757-924`). Do `Workout.jsx` 1.4.6, a regra do `setDone` (`:2498-2550`).
- Produces:
  - No controlador:
    - `set.mark { entry, set, done, side? }` e `set.update { entry, set, fields, side?, cascade? }`. O `side`, `'L'` ou `'R'`, só vale numa série por lado (`isSideSet`); noutra, `TypeError` (o `watchEvents` filtra antes, como o `oneSide` do `Workout.jsx:2502`). Com `side`, o `set.mark` marca só aquele lado pelo `toggleSide` e grava o `at: now` na linha a cada lado feito, como o `toggle` do `Workout.jsx:2315` e o `markSide` do WatchCore (`SessionCore.swift:238`); com um lado feito e o outro faltando, começa a pausa `switch` do `sideRestFor(target, { timed: false, ownSec })` quando ela é maior que 0 (`Workout.jsx:2368`); com os dois feitos, a linha fica feita e começa o descanso da série. O `set.update` com `side` grava os campos daquele lado pelo `setSideField`, como o `setDone` do `Workout.jsx:2524-2529`. O `cascade: false` grava o `w` só naquela série, sem o `cascadeWeight` e sem marcar a série como mexida à mão, como o `setDone` do openGym (`Workout.jsx:2530`); o padrão continua a cascata (escolha 17). Sem `side` e sem `cascade`, as duas ações ficam como a fase 3 fez.
    - `rest.set { endsAt }`: o descanso que conta passa a acabar no `endsAt` (o `align` do `applyRestStep`, `watch-sync.js:160`); sem descanso contando, começa um para a última série feita, com o `total` contado do `now`; `endsAt: null` ou já passado tira o descanso (o `skip` e o `end` de lá). Os efeitos `rest.started` e `rest.cleared` saem como nas outras ações de descanso.
    - `finish { kcal? }`: um `kcal` maior que 0 vai no treino salvo, arredondado, como o `doFinishWorkout` do openGym (`sheets.jsx:4855` e `:4886`). O `auto: 'idle'` de lá, que serve ao Reabrir do treino esquecido, fica de fora (escolha 16).
  - JS, em `watch.js`: `watchEvents(S, events, ctx)`, com `ctx = { now, restAt, activeAt, seen, discarded }`, → `{ doc, changed, applied, ignored, waiting, effects, finished, healthDeleted, restAt, seen }`. Os eventos rodam na ordem do `seq` (o `inWatchOrder`), com as horas postas no relógio do iPhone pelo `off` (o `phoneClock`, que larga um `off` acima de 12 h) e arredondadas para o ms inteiro (o `liveEvents` da fase 3 arredonda, `session.js:543`). Cada evento cai em `applied` (fez efeito), `ignored` (sem efeito agora ou nunca: outro treino, uma série que não existe mais, um tipo desconhecido, um evento da escolha 16, ou um `TypeError` do controlador) ou `waiting` (fica na fila, sem `ack`, para a próxima vez). Um `TypeError` do controlador num evento deixa o documento como estava antes daquele evento e manda o evento para o `ignored`, sem segurar os outros, como o `liveEvents` (`session.js:547-553`); o openGym tenta três vezes (`:911-915`) porque a tela dele pode não estar pronta, e o motor está sempre pronto. Outro erro sobe. Os eventos:
    - O que espera, como o `applyEach`: um evento de um treino `watch-…` cujo `start` ainda não foi aplicado (nem em andamento, nem salvo, nem visto, nem descartado) vai para o `waiting` enquanto o `start` dele está no mesmo lote ou por até 48 h do `at` (o `DEFER_MAX_MS`); depois, `ignored`.
    - `start { wid, routineIds, at }`: sem treino em andamento, o `start` do controlador com `id: wid` e `now: at`, como o `appHandlers.start` do `App.jsx:536-537`, e o `wid` entra no `seen` (os últimos 60). Com outro treino em andamento, o `start` vai para o `waiting` (as séries dele com ele), até o do iPhone ser salvo ou descartado, como o openGym 1.4.6 (`:794-799`). Um `start` de um `wid` já visto, salvo ou descartado (uma tentativa de novo) vai para o `ignored`. O `bw` não entra (escolha 16).
    - `setDone { wid, exId, entryIdx, setIdx, sid?, w?, r?, sec?, side?, hr?, rpe?, rir?, restEnd?, at }`, no treino em andamento com `id === wid`: a linha pelo `rowOf` (o `sid`, senão a posição), e a regra do `setDone` do `Workout.jsx:2498-2550`: se a série (ou o lado) já está feita com um carimbo mais novo que o `at` do evento (o `setStamp`, o `at` ou o `eat` da linha), só o batimento entra, e o esforço só preenche uma série sem esforço; senão, só os campos que a série aceita entram: os do `columnsOf` dela (no cardio nenhum, na série com tempo o `w` e o `sec`, e o esforço só na escala do perfil, escolha 17), cada um dentro do `SET_LIMITS` (um valor fora do limite é largado, e a série é marcada mesmo assim). Eles vão num `set.update` com `cascade: false`, e o `side` só se a série é por lado, como o `oneSide`; sem campo sobrando, não há `set.update`. Depois, `set.mark` com `done: true` (e o `side`) se ainda não estava feita, e o `at` do evento e o `hr` do `sanitizeHr` na série. O descanso segue o do Watch pelo `watchTickRest`: com o `restEnd`, um `rest.set` com esse fim, a não ser que o descanso tenha mudado no iPhone depois do `at` (o `restAt`); com `restEnd: 0`, sem descanso. Sem a linha no treino (o exercício saiu no iPhone, ou a rotina mudou), a série entra numa linha nova pelo `ensureWatchSet`, numa mudança só; um exercício que o motor não conhece vai para o `ignored`. Num treino já salvo com `id === wid`, o `patchSetIn` com o `sid`, o `ifNewer: at` e o `recount` do volume, carimbado pelo `stampWorkout(w, now)` com o `now` do escoamento (o padrão de lá é o `Date.now()`, `sync-merge.js:214`).
    - `rest { wid, endsAt, at }`, no treino em andamento: com o `at` mais novo que o `restAt`, um `rest.set` (o `endsAt` nulo é o Pular), e o `restAt` do resultado passa a ser o `at`; mais velho, `ignored`.
    - `finish { wid, at, idle?, kcal? }` e `discard { wid, at }`, no treino em andamento com `id === wid`: um `finish` com `idle` de um treino usado no iPhone depois do `at` (o `staleWatchFinish`, com o `activeAt` do `ctx` e a última série marcada no iPhone) vai para o `ignored`, e o treino segue; senão, o `finish` do controlador com `now: at` quando o `at` é anterior ao `now` (escolha 12) e o `kcal`, ou o `discard`. O `finished` é o resultado do `finish`, o mesmo da fase 3.
    - `setHr { wid, exId, entryIdx, setIdx, sid?, hr?, restHr? }`: o `hr` e o `restHr` do `sanitizeHr` na série, no treino em andamento ou no salvo, como lá; sem leitura que preste, `ignored`.
    - `healthDeleted { ids }`: vai para o `healthDeleted` do resultado, sem mudar o documento (o Saúde do iPhone é da frente 5B).
    - `stillHere`: `applied`, sem mudar o documento (o iPhone do HexGym não pergunta por treino esquecido, escolha 16).
    - `addSet`, `removeSet`, `workoutNote`, `dailyForm` e `weighIn`: `ignored` (escolha 16). `watchStatus`: `ignored` no motor (é do Swift, Task 5).
    - Os efeitos são os do controlador, na ordem, e o documento é carimbado com o `now` do escoamento, não com o `at`.
  - JS, no `runtime.js`: `watchEvents(eventsJson, ctxJson)` → `{ applied, ignored, waiting, effects, finished, healthDeleted, restAt, seen }`.
  - Swift, em `Watch.swift`:

```swift
public struct WatchEventsContext: Encodable, Sendable {
  public var now: Date, restAt: Double, activeAt: Double?
  public var seen: [String], discarded: [String]
}
public struct WatchEventsOutcome: Decodable, Equatable, Sendable {
  public let applied: [String], ignored: [String], waiting: [String]
  public let effects: [SessionEffect]
  public let finished: FinishSummary?
  public let healthDeleted: [String]
  public let restAt: Double, seen: [String]
}
extension HexEngine {
  public func watchEvents(_ events: [String], context: WatchEventsContext) throws -> WatchEventsOutcome   // cada evento é o texto JSON que chegou do Watch
}
```

  O motor não guarda quais ids já aplicou: quem não manda de novo é a fila do iPhone (Task 5), como o `gym_watch_applied` do openGym. Por isso o mesmo `setDone` duas vezes não pode marcar duas vezes nem estragar a série, e o teste cobra.

- [ ] **Step 1: Write the failing controller tests** em `session-controller.test.js`, 5 testes:
  1. numa série por lado, `set.mark` com `side: 'L'` marca só o esquerdo e grava o `at` da linha; sem `sideRestSec` não começa descanso, e com `sideRestSec: 15` começa a pausa `switch` de 15 s; o `R` depois deixa a linha feita, com o `at` novo e o descanso da série;
  2. `set.update` com `side` grava o `w` e o `r` do lado, e `side` numa série que não é por lado lança;
  3. `set.update` com `w` e `cascade: false` grava a carga só naquela série e não mexe nas seguintes; sem o `cascade`, a cascata da fase 3 segue;
  4. `rest.set` muda o fim do descanso que conta e dá o `rest.started` novo; sem descanso, começa um para a última série feita; com `endsAt: null` ou no passado, tira o descanso e dá o `rest.cleared`;
  5. `finish` com `kcal: 309.6` grava `kcal: 310` no treino salvo; sem `kcal`, ou com 0, o treino não ganha o campo.
- [ ] **Step 2: Write the failing tests** em `watch.test.mjs`, 11 testes:
  1. `start` sem treino abre o treino das rotinas com o `id` do Watch e o `start` do `at`, e põe o `wid` no `seen`; com um treino do iPhone rodando, o `start` e um `setDone` dele vão para o `waiting` e nada muda, e depois do `finish` do treino do iPhone a mesma chamada abre o do Watch com a série (Foco da revisão 5); um `start` com o `wid` de um treino já visto, salvo ou descartado vai para o `ignored`;
  2. `setDone` marca a série com o `w`, o `r`, o esforço, o `at` (arredondado, vindo com fração, e menos o `off` de 3 minutos) e o `hr` do evento, sem mexer na carga das séries seguintes, e dá os efeitos do controlador; o descanso termina no `restEnd` menos o `off`, e com `restEnd: 0` não há descanso;
  3. o mesmo `setDone` duas vezes deixa a série como uma vez só (Foco da revisão 1);
  4. a série marcada ou editada no iPhone com um carimbo mais novo fica com os números do iPhone, e o `hr` do Watch entra; com um carimbo mais velho, os números do Watch vencem; um `setDone` com o `sid` acha a série depois de o iPhone pôr outra série antes dela (Foco da revisão 2);
  5. `setDone` de um lado, e depois do outro, numa série por lado, como no Watch;
  6. `setDone` de um treino já salvo muda a série dele, refaz o volume e carimba o treino com o `now` do escoamento; de um treino que não existe, `ignored`; de uma série cujo exercício saiu do treino no iPhone, a série volta numa linha nova (`ensureWatchSet`);
  7. `finish` com o `at` de três horas antes grava o treino com o fim da última série e o `kcal`, dá o `finished` e o `activity.end`; `discard` tira o treino sem gravar; os dois de outro `wid` vão para o `ignored`; um `finish` com `idle` de um treino com série marcada no iPhone depois do `at` vai para o `ignored`, e o treino segue;
  8. uma volta inteira longe do iPhone: `start`, seis `setDone` e `finish`, chegando todos de uma vez horas depois e fora de ordem, com o `seq` e o `off`, gravam o treino com as horas do Watch no relógio do iPhone; um `setDone` que chega antes do `start` dele fica no `waiting` e entra quando o `start` chega (Foco da revisão 1);
  9. `setHr` põe o `restHr` numa série de um treino salvo, achada pelo `sid`; `healthDeleted` volta no resultado sem mudar o documento; `stillHere` é aplicado sem mudar o documento; um tipo desconhecido, o `addSet`, o `workoutNote`, o `dailyForm` e o `weighIn` vão para o `ignored`;
  10. o que o Watch manda e a série não aceita não trava nada: um `setDone` de cardio sem número marca a série sem `set.update`; um de série com tempo grava o `sec`; um com `rir` num perfil `rpe` marca a série sem o esforço; um com carga de 1.400 marca a série sem a carga; um com `side` numa série que não é por lado marca a série inteira; e o `setDone` que vem depois de cada um é aplicado (Foco da revisão 4);
  11. `rest` com um `+15 s` mais novo que o `restAt` muda o fim do descanso e devolve o `restAt` novo; um mais velho que uma mudança feita no iPhone vai para o `ignored` e não muda nada; `endsAt: null` tira o descanso (Foco da revisão 2).
- [ ] **Step 3: Write the failing Swift test** em `WatchTests.swift`, 1 teste: `watchEvents` com um `start` e um `setDone` no JavaScriptCore dá o `WatchEventsOutcome` com os dois ids no `applied`, o `wid` no `seen` e o `activeWorkout` com a série feita.
- [ ] **Step 4: Run** `cd frontend && npx vitest run src/lib/session-controller.test.js`, `node --test apple/Packages/HexEngine/JS/watch.test.mjs` e, com uma vaga de build, o comando do pacote com `--filter WatchTests`. Expected: os novos falham.
- [ ] **Step 5: Implement** o lado, o `rest.set` e o `kcal` no controlador, o `watchEvents` e o Swift.
- [ ] **Step 6: Take the lock and generate**, como na Task 2. Run, com uma vaga de build: `node scripts/build-hexgym-engine.mjs && cd frontend && npm test && cd .. && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa; a parte `engine` cresce 16 (os 11 do `watch.test.mjs` e os 5 do controlador, que caem no `vitest.hexengine.config.js` como os da fase 3) e a `packages` 1.
- [ ] **Step 7: Commit** "Os eventos do Watch no motor, pelo controlador do treino".

---

### Task 4: O modelo do Watch, a conversa do lado dele e os testes do Watch

**Depende de:** Task 1 (e, por ela, #166 (o sync com o openGym 1.4.6)).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 8, 15 e 16, no lado do Watch.

**Files:**
- Create: `apple/HexGymWatch/Model/WatchStore.swift`, `WatchSessionLink.swift`, `WatchContext.swift`, `WatchFixtures.swift` (inteiro dentro de `#if DEBUG`)
- Create: o alvo `HexGymWatchTests` (pasta `apple/HexGymWatchTests/`, grupo sincronizado, `WATCHOS_DEPLOYMENT_TARGET = 26.0`, `TEST_HOST` no `HexGymWatch`) com `WatchStoreTests.swift` e `WatchFixturesTests.swift`
- Modify: `apple/HexGymWatch/HexGymWatchApp.swift` (o `WatchStore` no ambiente; o tema que chega do iPhone), `apple/HexGym.xcodeproj/project.pbxproj` e `xcshareddata/xcschemes/HexGymWatch.xcscheme` (o alvo de teste no `Testables`), `scripts/hexgym/xcode.mjs` e `xcode.test.mjs` (o `pickSimulator` do Watch e o `HEXGYM_WATCH_SIMULATOR`), `scripts/hexgym/check.mjs` e `check.test.mjs` (a rodada "testes do Watch"), `scripts/hexgym/project-format.test.mjs` (um teste próprio do alvo `HexGymWatchTests`: o `TEST_HOST` no `HexGymWatch` e o `WATCHOS_DEPLOYMENT_TARGET = 26.0`; ele fica fora do `TARGETS`, que é a lista dos alvos com o HexDesign ligado; e o `apple/HexGymWatch/Model/WatchFixtures.swift` entra na lista do teste que já existe, "the prepared documents stay entirely inside #if DEBUG", que passa a levar o caminho de cada arquivo, sem mudar a conta), `docs/hexgym/design-system/cores.md:136` (a frase "A ida do tema do iPhone para o Watch é da fase 4" passa a dizer como ele vai)

**Interfaces:**
- Consumes: o `WatchCore` (Task 1), o `ThemeModel` e o `ThemeStore` do HexDesign.
- Produces:

```swift
struct WatchContext: Equatable, Sendable {          // o que o iPhone manda no applicationContext e por mensagem
  let snapshot: String, at: Double?, theme: String? // as chaves "snapshot", "at" (o carimbo do SnapshotOrder, em segundos, como o stampSnapshot) e "theme"
  init?(_ dictionary: [String: Any])
}
@MainActor protocol PhoneLink: AnyObject {
  var activated: Bool { get }
  var reachable: Bool { get }
  var transferring: Set<String> { get }              // os ids nos outstandingUserInfoTransfers
  func message(events json: [String], reply: @escaping ([String]) -> Void, failed: @escaping () -> Void)  // ["events": json], a resposta "got"
  func transfer(event json: String, id: String)      // transferUserInfo(["event": json, "id": id])
  func ask(idleCheck wid: String, reply: @escaping (Idle.PhoneReply?) -> Void)   // a Task 9 usa; nil sem resposta
}
@MainActor protocol WorkoutHealth: AnyObject {       // o de verdade é da Task 10
  var heartRate: Double? { get }                     // o batimento de agora, para o HeartRateBadge
  var calories: Double? { get }                      // as calorias ativas do treino até agora
  func prepare(type: String?) ; func start(workoutID: String, type: String?, at: Date)
  func recover(workoutID: String) async -> Bool      // recoverActiveWorkoutSession, depois de o app morrer
  func stats(from: Date, to: Date) -> [String: Double]?   // "hr" e "hrMax" do trecho, como o health.stats do openGym
  func pause() ; func resume()                       // o SensorPlan do WatchCore
  func end(save: Bool, at: Date) async -> HealthTotals?
  func delete(syncIDs: [String], keepTrying: Set<String>) async -> [String]   // os resolvidos: apagados, ou sem cópia do Watch
}
struct HealthTotals: Equatable, Sendable { var hrAvg: Double?, hrMax: Double?, calories: Double? }
@MainActor protocol WatchAlerts: AnyObject { func scheduleRest(at: Date, next: String?, sound: Bool) ; func cancelRest() }   // o de verdade é da Task 8

@Observable @MainActor final class WatchStore {
  init(defaults: UserDefaults, link: any PhoneLink, health: any WorkoutHealth, alerts: any WatchAlerts, theme: ThemeModel?)
  private(set) var state: SessionState              // gravado em "hexgym.sessionState" a cada mudança
  private(set) var heardFromPhone: Bool             // "hexgym.heardFromPhone"
  private(set) var rest: WatchRest?                 // { endsAt: Date, startedAt: Date, total: Int, entry: Int, set: Int }
  private(set) var countdownStart: Date?            // o 3, 2, 1 (Task 6 desenha)
  private(set) var summary: WorkoutSummary?
  private(set) var reachable: Bool                  // o PhoneLink ativado e ao alcance
  private(set) var unsentSets: Int                  // OutboxCore.waitingSets, como o updateLink do openGym
  func receive(_ context: WatchContext, live: Bool) // SnapshotOrder, SessionCore.applySnapshot, o acked, o relógio (só com live), o tema, o healthGone, o discarded e os phoneTicks
  func start(_ session: ReadySession, now: Date)    // a contagem; depois begin
  func begin(now: Date)                             // SessionCore.start, o evento start, a sessão do HealthKit
  func tick(entry: Int, set: Int, side: String?, w: Double?, r: Double?, sec: Double?, effort: Effort.Rating?, now: Date)
  func skip(entry: Int, set: Int)
  func adjustRest(by seconds: Int, now: Date) ; func skipRest(now: Date)   // mandam o evento rest
  func finish(discard: Bool, now: Date) async
  func dismissSummary()
}
```

  - O `WatchStore` é o `SessionStore` do openGym 1.4.6 (`frontend/ios/App/Watch/SessionStore.swift`) sem os clipes, a pesagem, o check-in, a nota, o consertar série, as fichas de esforço, as séries com tempo automáticas, o arquivo de rotinas, o demo e a `DebugView` (escolha 16), no `@Observable` do HexGym e com as dependências atrás de protocolos. O que ele reproduz, com as linhas de lá no cabeçalho:
    - guardar o `SessionState` a cada mudança e voltar a ele ao abrir, com o descanso que contava (o `restEnd` e o `restFrom` do `SessionState`, `:197-204`);
    - aplicar o resumo só se for mais novo que o último (o `SnapshotOrder`, no `receive`, `:1778`), pelo `SessionCore.applySnapshot` (um resumo sem o treino começado aqui não o encerra antes de confirmado, o `startedHere`; um treino terminado aqui não volta, o `finishedHere`; o `acked` tira os eventos da fila e solta a cópia do Watch de uma série que o iPhone já aplicou), guardando a amostra do relógio (o `ClockOffset`, `:123-130` e `:592`, na chave `"hexgym.clock"`) só de um resumo que chegou por mensagem (`live: true`) e com o `now`, como o `if live, ..., snap.now != nil` de lá: o contexto da aplicação pode chegar horas depois de feito, e uma amostra dele poria as horas dos eventos fora do lugar (`:1767-1770`);
    - o treino que o iPhone terminou encerra aqui, e um que está no `discarded` fecha a sessão do HealthKit sem gravar;
    - o `tick` pelo `SessionCore.tick`, com o evento `setDone` (com o `sid`, o `restEnd` e o `off`) mandado na hora e o `hr` do `WorkoutHealth.stats(from:to:)` do trecho da série (o `completeSet`, `:721-784`);
    - o `setHr` com o `restHr` quando o descanso fecha (o `closeRest`, `:1481-1492`), e o das séries que o iPhone marcou, pelo `SessionCore.phoneTicks` (o `phoneTicked`, `:790-808`);
    - o descanso pelo `SessionCore.next` (o `restSec` da entrada, ou o do resumo); o do iPhone pelo `RestMath.follow` com o `restAt` do resumo (`:668-677`), ou pelo `RestMath.phoneRest` sem ele; o "+15 s" e o "Pular" com o evento `rest` (o `addRest`, o `skipRest` e o `sendRest`, `:1389`, `:1420` e `:892`), e o `state.restAt` de cada mudança;
    - os eventos pelo `Outbox` do WatchCore, na chave `"hexgym.outbox"` (o `OutboxCore`: até 1.000, de novo em 20 s sem entrega e em 10 min entregue, e só sai pelo `acked`; sem timer, como o Watch da Apple do openGym, o que venceu sai quando chega um resumo, pelo `phoneApplied`, `:1640-1643`, quando o app abre, quando o iPhone volta ao alcance e quando uma transferência falha), cada um com o `off` (o `send`, `:1520`), e a entrega do `deliver` (`:1578`): com alcance, por mensagem em lotes de 40, e o `got` marca entregue; sem alcance, por erro ou pelo que faltou no `got`, pelo `transfer`; o `didFinish userInfoTransfer` marca entregue (`:1668`); ao voltar o alcance, o `onReconnect` manda de novo (`:1619`);
    - o `healthGone` pelo `WorkoutHealth.delete(syncIDs:keepTrying:)`, com o evento `healthDeleted` depois e os resolvidos guardados em `"hexgym.healthDeleted"` (o `removeDeletedFromHealth`, `:1027-1045`). Os ids saem de uma função própria do `WatchStore`, `healthToDelete(_ gone: [String]?, done: [String]) -> [String]`, com o prefixo `hexgym-w-`, porque o `SessionCore.healthToDelete` da cópia só aceita o `opengym-w-` (`SessionCore.swift:432`) e a cópia não muda (escolha 1); o `keepTrying` são os três últimos treinos que rodaram aqui, que podem estar ainda a caminho do Saúde (`:1030-1033`);
    - o `watchStatus` ao ativar (o `sendStatus`, `:1754`), com o `health` (`on`, `off` ou `denied`) e a versão.
    O `wid` de um treino começado no pulso é `"watch-" + UUID` (o `begin`, `:1186`).
  - `WatchSessionLink: NSObject, WCSessionDelegate, PhoneLink` é o lado do WatchConnectivity: lê o contexto na ativação (`receivedApplicationContext`) e no `didReceiveApplicationContext`, com `live: false`, e no `didReceiveMessage`, com `live: true`, e entrega ao `WatchStore` na thread principal, na ordem de chegada.
  - O tema: a chave `theme` do contexto, quando é um dos quatro temas, vai para o `ThemeModel` do Watch (o `ThemeStore.appGroupStore()`, que a galeria da fase 1 já usa).
  - `WatchFixtures`: `-HexGymWatchFixture <nome>` abre o `WatchStore` com um `UserDefaults(suiteName: "hexgym.fixture.<nome>")` limpo, um `PhoneLink` e um `WatchAlerts` que não fazem nada, um `WorkoutHealth` que dá sempre 128 bpm e 310 kcal (para os prints mostrarem o batimento e as calorias), e o estado do nome, com as horas levadas para agora como o `FixtureLoader` do iPhone faz: `sem-iphone` (nada recebido), `pronto` (o PPL com hoje Push e três outras rotinas), `nada-hoje` (as rotinas sem nada hoje), `treino` (o Push em andamento, 5 séries feitas, um superset), `descanso` (o mesmo, com 75 s pela frente), `descanso-numero` (o mesmo, com o `show.rest` "plain"), `lados` (uma série por lado e uma com tempo), `resumo` (o resumo de um treino com recorde, batimento e calorias) e `terminou` (25 minutos sem série). Os resumos preparados são JSON escritos à mão no formato do `Snapshot`, decodificados pelo `WatchFixturesTests` (o `Codable` do WatchCore recusa um campo errado).
  - O simulador do Watch: `pickSimulator(json, 'Apple Watch', requested)`, com o runtime `watchOS-26` ou mais novo: sem o `requested`, o de maior tela entre os da versão mais nova; com ele, o `HEXGYM_WATCH_SIMULATOR` (escolha técnica, o mesmo comportamento do `HEXGYM_SIMULATOR` da #168): o udid volta se está disponível, é Apple Watch pelo `deviceTypeIdentifier` e tem watchOS 26 ou mais novo; senão, um erro com o udid, o motivo, o nome da variável e o `xcrun simctl list devices available`, sem cair em outro aparelho. A parte `app` do `check.mjs` ganha a rodada "testes do Watch" depois de "testes do app": `xcodebuild -scheme HexGymWatch -destination id=<udid> -parallel-testing-enabled NO test`, com o udid do `HEXGYM_WATCH_SIMULATOR`, contada pelo `xcresulttool` como a do iPhone.

- [ ] **Step 1: Write the failing tests**: `WatchStoreTests`, 12 testes, com um `UserDefaults` de suíte nova e um `PhoneLink`, um `WorkoutHealth` e um `WatchAlerts` falsos que guardam as chamadas:
  1. um resumo do iPhone vira o `state.ready` e o `state.workout`, e o tema vai para o `ThemeModel`; um resumo com um `at` mais velho que o último aplicado é largado;
  2. `begin` manda o evento `start` com o `wid` "watch-…", o `seq` e o `off`, e chama o `start` do HealthKit;
  3. `tick` manda o `setDone` com os números, o `sid` e o `restEnd`, e começa o descanso que o `SessionCore.next` diz; o evento fica na fila até um resumo trazer o id no `acked`;
  4. um resumo velho, sem a série que o pulso marcou, não a desmarca, e um resumo sem o treino começado aqui não o encerra (Foco da revisão 1);
  5. um resumo sem o treino que o iPhone terminou encerra aqui, e um com o id no `discarded` chama o `end(save: false)` (Foco da revisão 5);
  6. um `WatchStore` novo com o mesmo `UserDefaults` volta no mesmo treino, no mesmo descanso e com a mesma fila (Foco da revisão 3);
  7. com duas séries na fila e sem alcance, `unsentSets` é 2, e um resumo com os ids no `acked` o zera;
  8. um resumo com `healthGone: ["hexgym-w-a", "opengym-w-b"]` chama o `delete(syncIDs: ["hexgym-w-a"], keepTrying:)` com os treinos recentes uma vez e depois manda o `healthDeleted`; o mesmo resumo de novo não chama o `delete` (Foco da revisão 5);
  9. um `tick` manda o `hr` do `WorkoutHealth` falso, e um resumo com uma série que o iPhone marcou manda um `setHr` com o batimento dele (Foco da revisão 2);
  10. "+15 s" e "Pular" mandam o `rest` com o `endsAt` novo e com `null`; um resumo com o `restAt` mais novo que a última mudança daqui move o descanso, e um mais velho não (Foco da revisão 2);
  11. com alcance, os eventos vão por mensagem, e o que veio no `got` não vai por transferência; o que faltou no `got`, ou uma mensagem que falhou, vai pelo `transfer`; sem alcance, tudo pelo `transfer`, uma vez por id;
  12. um contexto com o `now` de 3 horas antes, chegado pela ativação ou pelo `didReceiveApplicationContext` (`live: false`), não muda o `off` do próximo evento; o mesmo resumo por mensagem (`live: true`) muda (Foco da revisão 1).
  `WatchFixturesTests`, 1: os nove estados abrem, cada resumo preparado decodifica, e o `descanso` deixa 75 s pela frente. No `xcode.test.mjs`, 2: o `pickSimulator` do Watch pega o watchOS 26 mais novo e recusa o 11; com o udid pedido, volta um Apple Watch com watchOS 26, e um iPhone, um udid fora da lista ou um Watch com watchOS 11 dão o erro com o udid e o `HEXGYM_WATCH_SIMULATOR`. No `project-format.test.mjs`, 1: o alvo `HexGymWatchTests` tem o `TEST_HOST` no `HexGymWatch` e o `WATCHOS_DEPLOYMENT_TARGET = 26.0`.
- [ ] **Step 2: Run** `node --test scripts/hexgym/xcode.test.mjs scripts/hexgym/project-format.test.mjs` e, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o alvo de teste, o `WatchStore`, o link, o contexto, os estados preparados, o `pickSimulator` com o `HEXGYM_WATCH_SIMULATOR` e a rodada nova.
- [ ] **Step 4: Run**, com uma vaga de build, `node --test scripts/hexgym/*.test.mjs && HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs scripts app`. Expected: passa; a parte `scripts` cresce 3 e a `app` 13 (os 12 do `WatchStoreTests` e o do `WatchFixturesTests`; a rodada nova conta os testes do Watch). O `check.test.mjs` espera os nomes `['build do app', 'build do Watch', 'testes do app', 'testes do Watch']`. O `AGENTS.md` não muda aqui; o PR diz no corpo como usar a variável.
- [ ] **Step 5: Commit** "O modelo do treino no Watch e o alvo de testes do Watch".

---

### Task 5: A conversa do lado do iPhone

**Depende de:** Task 3 (e, por ela, #166 (o sync com o openGym 1.4.6)).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 8, 11 e 15, no lado do iPhone.

**Files:**
- Create: `apple/HexGym/Watch/WatchLink.swift`, `WatchInbox.swift`, `WatchSync.swift`, `WatchPrefs.swift`
- Create: `apple/HexGymTests/WatchInboxTests.swift`, `WatchSyncTests.swift`
- Modify: `apple/HexGym/AppModel.swift` (`applyWatchEvents` e `watchSetIds`), `apple/HexGym/HexGymApp.swift` (ligar o `WatchSync`, escoar ao abrir e ao voltar para a frente, e mandar o que espera ao ir para o fundo), `apple/HexGym/Workout/SessionEffects.swift` e `WorkoutSession.swift` (a origem dos efeitos e o `activeAt`)

**Interfaces:**
- Consumes: `HexEngine.watchSnapshot`, `watchSetIds`, `watchEvents`, `WatchExtras`, `WatchEventsContext`, `WatchEventsOutcome` (Tasks 2 e 3), `AppModel.revision`, `AppModel.flush()`, `WorkoutSession.refresh()`, `ThemeModel`.
- Produces:

```swift
@MainActor protocol WatchTransport: AnyObject {
  var isReady: Bool { get }                         // ativada, isPaired e isWatchAppInstalled
  var isReachable: Bool { get }
  func updateContext(_ payload: WatchPayload) throws // ["snapshot": String, "at": Double, "theme": String]
  func sendMessage(_ payload: WatchPayload)          // só com isReachable, sem resposta
  var onEvent: (() -> Void)? { get set }             // a fila ganhou evento (o WatchLink já gravou)
  var onAcked: (() -> Void)? { get set }             // chegou de novo um evento já aplicado: o próximo resumo leva o acked
  var onReachable: (() -> Void)? { get set }         // voltou ao alcance: o último contexto vai de novo como mensagem
  var onReady: (() -> Void)? { get set }
}
struct WatchPayload: Equatable, Sendable { let snapshot: String; let at: Double; let theme: String }   // o at em segundos, como o stampSnapshot (o clockJump do SnapshotOrder é 6 * 3600)
final class WatchInbox: Sendable {                   // Application Support do iPhone, fora do App Group
  init(directory: URL)                               // a trava é um Mutex do Synchronization; tudo síncrono
  func add(_ json: String) -> (id: String, applied: Bool)?   // o id, se o evento está gravado (novo ou já na fila), e applied quando ele já tinha sido aplicado (volta para o fim do acked); nil para texto sem id ou gravação que falhou
  func pending() -> [String]                         // na ordem de chegada, até 1.000
  func ack(_ ids: [String])                          // sai da fila e entra nos aplicados (os últimos 1.000)
  func acked() -> [String]                           // os últimos 80 aplicados, o ACKED_MAX
  var seen: [String] { get set }                     // os treinos do Watch já vistos, os últimos 60
}
struct WatchPrefs: Codable, Equatable, Sendable {    // o WATCH_DEFAULTS do watch-settings.js, sem o clipe
  var enabled = true, autoShow = true, restHaptics = true, health = true
  var crown = "reps"
  var show = WatchShowPrefs()
}
struct WatchStatus: Codable, Equatable, Sendable { var health: String?, version: String?, at: Date }
@Observable @MainActor final class WatchPrefsStore {   // UserDefaults do App Group, chaves "hexgym.watch", "hexgym.watch.status" e "hexgym.watch.link"
  init(defaults: UserDefaults)
  var prefs: WatchPrefs ; var status: WatchStatus?
  func discarded(now: Date) -> [String]              // os descartados há menos de 12 h, até 5, como o DISCARDED_FOR_MS
  func markDiscarded(_ wid: String, now: Date)
  var restAt: [String: Double]                       // por treino, a última mudança do descanso, como o noteRestChange (watch-sync.js:124)
  var activeAt: Double?                              // a última vez que o treino foi usado no iPhone, como o phoneActiveAt (:517)
  var watchRestEndsAt: Date?                         // o fim do último descanso que veio de um evento do Watch
}
@Observable @MainActor final class WatchSync {
  init(model: AppModel, transport: any WatchTransport, inbox: WatchInbox, prefs: WatchPrefsStore, theme: ThemeModel)
  func start()                                       // passa a olhar o revision, o tema, o WatchPrefsStore e o onAcked
  func sendNow(now: Date) async                      // monta e manda, se mudou desde o último
  func drain(now: Date) async                        // escoa a fila
  private(set) var lastSent: String?                 // o último resumo, sem o "now"
  private(set) var fromWatch: Set<String>            // os wid dos start aplicados, para o shouldOpen da Task 13
}
```

  - `WatchLink` é o `WCSessionDelegate` do iPhone, a classe `WatchLink` do `WatchBridgePlugin.swift` do openGym 1.4.6 (`:390-521`) em Swift puro: o `didReceiveUserInfo` lê a chave `"event"` e grava na `WatchInbox` pelo `add` síncrono antes de devolver (o `store`, `:441-460`: depois que o método volta, o WatchConnectivity dá a transferência por entregue e o app acordado no fundo pode ser suspenso, então um `actor` ou um `Task` perderia o evento); o `didReceiveMessage` com resposta grava cada evento do lote `"events"` e responde `["got": ids gravados]`, e responde o `idleCheck` com o `wid` e o `activeAt` do último resumo mandado, lidos direto do `UserDefaults` (chave `"hexgym.watch.link"`, gravada pelo `WatchSync` a cada resumo, como o `keepActivity`, `:375`), fora da thread principal (`:414-427`); o `sessionReachabilityDidChange` avisa o `onReachable` (`:486`). Cada evento novo avisa o `WatchSync` pelo `onEvent`, e um evento já aplicado que chega de novo, pelo `onAcked`.
  - `WatchSync.sendNow`: com as preferências `enabled` e o `isReady`, chama o `watchSetIds` (o `sid` de cada série, antes do resumo) e monta o resumo pelo `watchSnapshot` com o `WatchExtras` das preferências, dos descartados, do `acked()` da fila, do `restAt` do treino e do `activeAt`, e manda pelo `updateContext` e, com alcance, pelo `sendMessage`, como o `sendSnapshot` do openGym (`WatchBridgePlugin.swift:167-197`). O `at` do contexto é o carimbo do `stampSnapshot` (`:208-219`): o relógio, mas sempre depois do último dado, guardado no disco. Um resumo igual ao último, sem contar o `now`, não vai de novo (`watch-sync.js:1348`), salvo o que o `acked` e a volta do alcance pedem (abaixo), que esquecem o último antes. Sem treino em andamento, o resumo vai também, para o Watch ter o `ready`. Com "Mandar o treino para o Watch" (`enabled`) desligado, vai o resumo vazio que o motor monta (Task 2), para o Watch largar o que tinha. Uma mudança vai na hora, a não ser que o último resumo tenha ido há menos de 400 ms; então vai no fim dos 400 ms, uma vez só (o `schedule`, `:1387-1394`). Ao ir para o fundo, o que espera vai na hora (o `flush`, `:1397`). Ao voltar o alcance, o último contexto vai de novo como mensagem, com o carimbo de antes, e um resumo novo é agendado logo depois, esquecendo antes o último mandado (`lastSent = nil`, como o ouvinte do `watchState`, `watch-sync.js:1455`), como o `sessionReachabilityDidChange` de lá (`:486-491`). Cada resumo grava o `wid` e o `activeAt` para o `idleCheck`.
  - `WatchSync.drain`: pega a `pending()`, tira os `watchStatus` (o mais novo vai para o `WatchPrefsStore.status`; um mais velho que o guardado não o desfaz, `:876-879`), põe no `fromWatch` o `wid` de cada `start`, manda o resto ao `AppModel.applyWatchEvents` com o `WatchEventsContext` (o `restAt` do treino, o `activeAt`, o `seen` e os descartados), espera o `flush()` gravar o documento, e só então `ack` dos `applied` e dos `ignored` e dos `watchStatus` (Foco da revisão 3); os `waiting` ficam na fila. Guarda o `restAt` e o `seen` que voltaram. Depois, os efeitos com a origem `.watch` e, só então, o `WorkoutSession.refresh()`, para o `watchRestEndsAt` já estar gravado quando o `resume` rodar. Um evento já aplicado que chega de novo é aplicado zero vezes e volta para o fim dos aplicados, para ir no próximo `acked` (`:770`). Depois do `ack`, quando algum id foi reconhecido (aplicado, ignorado ou `watchStatus`), e também quando o `onAcked` avisa, o `WatchSync` esquece o último resumo mandado (`lastSent = nil`) e agenda um resumo pela regra dos 400 ms, como o `onAcked` do openGym (`watch-sync.js:1009-1011`, `:1276-1277` e `:1445`), para ele ir mesmo igual ao anterior e sem mudança no documento: o Watch só tira um evento da fila pelo `acked`, e o resumo que o `revision` disparou durante o escoamento saiu antes do `ack`, sem esses ids. Um erro do motor deixa tudo na fila para a próxima vez.
  - `AppModel.applyWatchEvents(_ events: [String], context: WatchEventsContext) async throws -> WatchEventsOutcome` e `AppModel.watchSetIds(now:) async throws -> Bool`: o motor e a mesma gravação de 0,5 s do `perform`.
  - A origem dos efeitos: `SessionEffects.run(_:origin:)`, com `enum EffectOrigin { case phone, watch }`. Com `.watch`, o `haptic` não toca e o `rest.started` não agenda o aviso do iPhone (e cancela um que estivesse agendado) e guarda o `endsAt` dele no `WatchPrefsStore.watchRestEndsAt`; o `resume` do `SessionEffects` (o que o `WorkoutSession.refresh()` chama a cada volta para a frente, `SessionEffects.swift:73-79`) não agenda um descanso com esse `endsAt`, senão o iPhone bloqueado espelharia o aviso no pulso e o pulso vibraria duas vezes; o resto (a Live Activity, o `lastFinish`) fica igual (escolha 11). Com `.phone`, uma mudança de descanso grava o `WatchPrefsStore.restAt` do treino, e toda ação do treino grava o `activeAt`. O descarte no iPhone de um treino começado no Watch chama o `WatchPrefsStore.markDiscarded` antes do `discard`.
  - O tema: o `theme` do `ThemeModel` do iPhone vai no `WatchPayload`, e trocar o tema manda um resumo novo.

- [ ] **Step 1: Write the failing tests**: `WatchInboxTests`, 5 testes, numa pasta temporária:
  1. o mesmo id duas vezes entra uma vez, e o `add` devolve o id as duas vezes, com `applied: false`;
  2. o `ack` tira da fila, e um id aplicado que chega de novo não entra na fila, volta para o fim do `acked()` e o `add` devolve `applied: true` (Foco da revisão 1);
  3. uma `WatchInbox` nova na mesma pasta tem a mesma fila, os mesmos aplicados e o mesmo `seen` (Foco da revisão 3);
  4. o arquivo lido logo depois do `add`, sem `await`, já tem o evento (Foco da revisão 3);
  5. com 1.100 eventos, a fila guarda os 1.000 mais novos, e o `acked()` dá os 80 últimos aplicados.
  `WatchSyncTests`, 7 testes, com o motor de verdade, um `DocumentStore` numa pasta temporária e um `WatchTransport` falso:
  1. depois de começar um treino no iPhone, o resumo vai na hora, uma vez, com o tema, um `sid` em cada série e um `at` maior que o do anterior; uma segunda mudança dentro de 400 ms vai no fim dos 400 ms;
  2. um resumo igual, só com o `now` diferente, não vai de novo;
  3. um `start` e dois `setDone` na fila viram o treino com as duas séries, o `ack` vem depois do documento gravado (o `DocumentStore` lido de novo tem as séries), e o resumo agendado depois do escoamento, sem chamar o `sendNow` à mão, leva os três ids no `acked`; um `stillHere` escoado manda um resumo com o id dele no `acked` sem mudar o documento; o último id aplicado, que o resumo anterior já levava no `acked`, chegando de novo pelo `add`, também manda um resumo (igual ao anterior, sem contar o `now`) com ele no `acked`; com o motor falhando, nada sai da fila;
  4. uma série vinda do Watch com `restEnd` deixa o `active.rest` terminando nesse fim, não agenda o aviso do iPhone nem muda o `haptic` do `WorkoutSession`, e o `refresh()` que vem depois também não chama o `schedule` do `RestAlerts` falso (escolha 11);
  5. com `enabled` desligado vai o resumo vazio, com o `settings`; mudar uma preferência no `WatchPrefsStore` manda um resumo novo; o `drain` de um `start` põe o `wid` no `fromWatch`;
  6. com um treino do iPhone rodando, um `start` do Watch fica na fila sem `ack`, e entra no `drain` depois do fim do treino do iPhone (Foco da revisão 5);
  7. a resposta ao `idleCheck` traz o `wid` e o `activeAt` do último resumo, lidos do `UserDefaults`, e uma série marcada no iPhone muda o `activeAt` do resumo seguinte.
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs app` (com o `HEXGYM_WATCH_SIMULATOR=<udid>` também, se a Task 4 já tiver entrado). Expected: falham.
- [ ] **Step 3: Implement** o link, a fila, a conversa, as preferências e a origem dos efeitos.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build. Expected: passa, e a parte `app` cresce 12.
- [ ] **Step 5: The pair in the simulator**: com a Task 4 em `develop`, o PR tenta a conversa no par de simuladores do implementador (`xcrun simctl pair <watch> <iphone>`, os dois apps com os documentos preparados `semana-ppl` e `sem-iphone`), ligado só para isso: o Watch recebe o resumo, e um treino começado no iPhone aparece nele. Print das duas telas. Se o WatchConnectivity não entregar no simulador, o PR diz, e o caso vai para a lista do aparelho. Sem a Task 4 em `develop`, o par não é tentado e vai para a lista do aparelho da Task 15.
- [ ] **Step 6: Commit** "A conversa com o Watch do lado do iPhone".

---

### Task 6: O Início do Watch e começar o treino

**Depende de:** Task 4 (e, por ela, #166 (o sync com o openGym 1.4.6)).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 3, e o texto abaixo.

**Files:**
- Create: `apple/HexGymWatch/Screens/WatchRootView.swift`, `ReadyView.swift`, `CountdownView.swift`, `ReadyModel.swift`
- Create: `apple/HexGymWatchTests/ReadyModelTests.swift`
- Modify: `apple/HexGymWatch/HexGymWatchApp.swift` (o `WatchRootView` no lugar do `WatchHomeView`; a galeria continua pelo `-HexGymGallery`), `apple/HexGymWatch/Model/WatchFixtures.swift` (o `-HexGymWatchCountdown YES`), `apple/HexGymWatch/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WatchStore` (`state.ready`, `heardFromPhone`, `countdownStart`, `start`, `begin`), `Countdown` (WatchCore), `HexWordmark`, `HexGlassCard`, `.hexPrimary`, `RollingNumber`, `HexHaptic`.
- Produces:
  - `WatchRootView`: o roteador, na ordem de prioridade do `RootView` do openGym 1.4.6 (`OpenGymWatchApp.swift:74-90`) sem o check-in e a pesagem: o resumo (Task 9), a contagem, a pergunta de inatividade (Task 9), o descanso (Task 8), as páginas do treino (Task 7), e o Início. Até as Tasks 7 a 9, as telas que ainda não existem mostram um `Text` com o nome do exercício atual.
  - `ReadyView`: o Início da escolha 3, no lugar do `HomeView` e do `TodayCard` de lá (`HomeView.swift:9` e `:116`). Cada rotina da lista mostra o nome e "6 exercícios"; tocar começa ela.
  - `CountdownView`: 3, 2, 1 em `.hexFont(.display)` pelo `RollingNumber`, contados pelo `Countdown.number(at:)` do WatchCore num `TimelineView`, com o `HexHaptic.increase` a cada número (o `count` do openGym); no fim, o `WatchStore.begin`. Com Reduzir Movimento, o número troca sem rolar.
  - `struct ReadyModel`: os textos e as decisões do Início a partir do `Ready` e do `heardFromPhone`: o título do cartão, "1 exercício" e "6 exercícios", "Nada marcado para hoje", o texto de antes do primeiro resumo, e a fala do VoiceOver do cartão ("Hoje: Push, 6 exercícios. Começar.").

- [ ] **Step 1: Write the failing tests** em `ReadyModelTests.swift`, 3 testes: os textos com o treino de hoje, sem nada hoje e antes do primeiro resumo; o singular e o plural dos exercícios nos dois idiomas; a fala do cartão.
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o roteador, o Início, a contagem e o modelo.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: o Início com `pronto` no Ultravioleta e no Cobre, com `nada-hoje`, com `sem-iphone`, e o Início no maior tamanho de texto; a contagem parada no 2 (`-HexGymWatchFixture pronto -HexGymWatchCountdown YES`). O toque e o háptico ficam para o aparelho.
- [ ] **Step 6: Commit** "O Início do Watch e a contagem para começar".

---

### Task 7: A série no pulso: a página do exercício, a coroa e o Double Tap

**Depende de:** Task 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 4 e 18, e o texto abaixo.

**Files:**
- Create: `apple/HexGymWatch/Screens/ExercisePager.swift`, `ExercisePage.swift`, `ExercisePageModel.swift`, `HoldView.swift`, `SetDots.swift`, `WorkoutExtrasBar.swift`, `UnsentSign.swift`
- Create: `apple/Packages/HexDesign/Sources/HexDesign/Components/SecondsInput.swift`, `apple/Packages/HexDesign/Tests/HexDesignTests/SecondsInputTests.swift`
- Create: `apple/HexGymWatchTests/ExercisePageModelTests.swift`
- Modify: `apple/HexGymWatch/Model/WatchStore.swift` (o `pick` e a série com tempo), `WatchFixtures.swift` (os argumentos desta Task), `apple/HexGymWatch/Screens/WatchRootView.swift`, `apple/HexGymWatch/Localizable.xcstrings`, `apple/Packages/HexDesign/Sources/HexDesign/Components/WorkoutFormat.swift` (o `spokenSeconds`, ao lado do `spokenReps`, `WorkoutFormat.swift:42`), as tabelas de texto do HexDesign (`Resources/Strings/en.lproj/Workout.strings` e `Workout.stringsdict`, e `pt-BR.lproj/Workout.strings` e `Workout.stringsdict`: o rótulo "s" e a fala dos segundos), `docs/hexgym/design-system/componentes.md` (a frase "a tela do treino do Watch é da fase 3" vira o que esta Task fez, e o `SecondsInput` entra na lista)

**Interfaces:**
- Consumes: `WatchStore` (`state.workout`, `state.entryIndex`, `state.pending`, `unsentSets`, `reachable`, `tick`, `skip`), `WorkoutHealth.calories` (Task 4), `WatchShow.kcal`, `SessionCore.setIndex`, `SessionCore.progress`, `TouchLock`, `Effort` (WatchCore), `LoadInput`, `RepsInput`, `EffortInput`, `WorkoutInputLayout`, `SlantedSegments`, `.hexPrimary`, `HexHaptic.setLogged`.
- Produces:
  - `ExercisePager`: `TabView` com `.tabViewStyle(.verticalPage)`, uma `ExercisePage` por entrada e a página "Terminar" por último (a Task 9 desenha; até lá, um botão "Terminar" que chama `finish(discard: false)`). Depois de uma série, a página anda sozinha para a próxima que o `SessionCore.next` diz, com o `TouchLock` de 1 s contra o toque que vinha para a página de antes, como o openGym.
  - `ExercisePage`: o nome em `.hexFont(.headline)` (até duas linhas, depois rola), "Série 2 de 3" (o aquecimento diz "Aquecimento"), as entradas da série atual (no modo `reps`, `LoadInput` e `RepsInput`, sem carga no peso do corpo; no modo `time`, a carga quando há e o `SecondsInput` novo, de 5 em 5; o `EffortInput` quando o `settings.effort` não é nulo), "Da última vez: 60 kg × 8" (o `last`, quando o `show.last`), os `SetDots` das séries, e o botão "Série feita" com `.handGestureShortcut(.primaryAction)`. Na série com tempo, o botão diz "Começar" e abre a `HoldView`. O passo da carga é o `step` da entrada (o do iPhone) ou o padrão do openGym (2,5 kg, 5 lb). O toque longo de 0,8 s em "Série feita" abre o `.alert` "Pular esta série?" com "Pular" e "Cancelar" (`WatchStore.skip`). Numa série por lado, o botão diz "Lado esquerdo feito" e depois "Lado direito feito", pelo `sideUp`. Numa entrada de cardio, só "Feito". A marca de um treino vindo do openGym que o pulso não edita (drop set, rest-pause) aparece como texto, e a série é marcada inteira (Foco da revisão 4).
  - O háptico: `.sensoryFeedback(HexHaptic.setLogged.feedback(on: .watch), trigger:)` a cada série; a coroa já toca o dela pelo HexDesign.
  - `SecondsInput(value: Int, onStep:)`, no HexDesign: o `RepsInput` com o rótulo "s" e o valor falado em segundos ("45 segundos", pelo `WorkoutFormat.spokenSeconds`), porque o `RepsInput` tem o rótulo "reps" fixo (`WorkoutInput.swift:57-73`).
  - `HoldView`: a série com tempo da escolha 4, como o `HoldView` do openGym 1.4.6 (`RestHold.swift:380-420`): o nome e o lado no alto, o tempo que falta, grande, por `Text(timerInterval:countsDown:)` até o fim, uma barra do tempo que passou, e "Parar" (`.hexPrimary`, com `.handGestureShortcut(.primaryAction)`). No `WatchStore`, como o `startHold`, o `endHold` e o `stopHold` de lá (`SessionStore.swift:941-997`): `startHold(now:)` grava o `holdStartedAt` e o `holdEndsAt = now + segundos da página` e a série para a qual conta, toca o `start`, agenda os toques `count` nos três últimos segundos e o fim; no `holdEndsAt`, o fim sozinho chama o `tick` com os segundos planejados; `endHold(early: true, now:)` ("Parar") chama o `tick` com os segundos que durou, arredondados, e menos de 1 s não marca; `stopHold()` larga a contagem sem série (o treino acabou no meio, ou o iPhone marcou a série antes). O estado da contagem fica no `WatchStore`, fora do `SessionState`, como na 1.4.6 (as propriedades `holdStartedAt` e `holdEndsAt` do `SessionStore`, que não são gravadas): a cópia do WatchCore não muda (escolha 1), e um app reaberto no meio da contagem volta sem ela, com a série por fazer, como o openGym.
  - `SetDots`: um botão por série, desenhado como os segmentos do `SlantedSegments`; tocar numa série pulada chama o `WatchStore.pick(entry:set:)`, que a faz a próxima, como o `pick` do openGym (`SessionStore.swift:353`).
  - `WorkoutExtrasBar`: no alto da página, as calorias do `WorkoutHealth.calories` quando o `show.kcal` e houver número (no openGym 1.4.6, as calorias moram na página de métricas, o `HealthRows`, `SideScreens.swift:444`).
  - `UnsentSign`: com o `unsentSets` maior que 0 e sem alcance, um sinal pequeno no alto, "2 séries esperando o iPhone" (e "1 série esperando o iPhone"), com a fala "2 séries esperando o iPhone. Elas vão quando ele voltar.", como o `SyncPill` do openGym (`SessionView.swift:83`).
  - O Always On (escolha 18): com o `isLuminanceReduced` do ambiente, o botão principal e os pontos somem, o texto fica a 75%, e a `HoldView` continua com os segundos pelo `Text(timerInterval:countsDown:)`.
  - `struct ExercisePageModel`: os textos e as decisões da página a partir da `Entry`, do índice da série e do `pending`: o título da série, as entradas que aparecem por `mode` e por esforço, o rótulo do botão (série, lado, cardio, série com tempo), os números que o `tick` manda (o valor das entradas, ou o do `pending` quando o pulso já mexeu), a linha "Da última vez", o texto das calorias e do sinal das séries esperando, e as falas do VoiceOver ("Supino reto, série 2 de 3, 60 quilos, 8 repetições").

- [ ] **Step 1: Write the failing tests** em `ExercisePageModelTests.swift`, 6 testes: o título e o rótulo para série normal, aquecimento, lado esquerdo, lado direito e cardio; as entradas por modo e esforço; os números do `tick` com e sem `pending`, em kg e em lb; com o estado `lados` e um `active` do openGym com drop set, toda série tem texto e botão (Foco da revisão 4); as calorias ("310 kcal") só com o `show.kcal` e sem calorias quando o número não vem, e o sinal "2 séries esperando o iPhone" no singular e no plural, só sem alcance; o rótulo da série com tempo ("Começar", "Parar") e os segundos da página. No `WatchStoreTests`, 2: o `pick` de uma série pulada a faz a próxima, e o `tick` seguinte marca ela; o `startHold` de 30 s acaba sozinho no `holdEndsAt` e manda o `setDone` com `sec: 30`, o `endHold(early: true)` aos 12 s manda `sec: 12`, e um "Parar" antes de 1 s não manda nada. No `SecondsInputTests`, 1: o rótulo "s", o passo de 5 e a fala em segundos nos dois idiomas.
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs packages app`. Expected: falham.
- [ ] **Step 3: Implement** as páginas, o modelo, a série com tempo, os pontos, as calorias, o sinal das séries esperando, o `SecondsInput` e o Double Tap.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build. Expected: passa; a parte `app` cresce 8 e a `packages` 1.
- [ ] **Step 5: Prints e vídeo**: a página com `treino` no Ultravioleta e no Ciano, a série por lado e a com tempo (`lados`), a carga com o foco da coroa (`-HexGymWatchFocus carga`), o esforço em RIR e em RPE, o alerta de pular (`-HexGymWatchAsk pular`), a série com tempo contando (`-HexGymWatchHold YES`), as calorias e o batimento ligados e desligados (`-HexGymWatchShow hr,last,kcal` e `-HexGymWatchShow last`), o sinal das séries esperando (`-HexGymWatchOffline YES`), a página e a série com tempo no Always On (`-HexGymWatchDimmed YES`, que põe o `isLuminanceReduced`), e a página no maior tamanho de texto; um vídeo marcando uma série e a página andando sozinha (`-HexGymWatchPage <n>` e uma marcação por argumento, `-HexGymWatchTick YES`). A coroa, o Double Tap e o háptico ficam para o aparelho.
- [ ] **Step 6: Commit** "A série no pulso: as páginas do treino, a coroa e o Double Tap".

---

### Task 8: O descanso no Watch

**Depende de:** Task 7.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 5, 7 e 18.

**Files:**
- Create: `apple/HexGymWatch/Screens/RestView.swift`, `RestModel.swift`, `apple/HexGymWatch/Model/WatchHaptics.swift`, `WatchAlerts.swift` (o `SystemWatchAlerts`)
- Create: `apple/HexGymWatchTests/RestModelTests.swift`
- Modify: `apple/Packages/HexDesign/Sources/HexDesign/Components/RestRing.swift` (o parâmetro `haptic`) e `apple/Packages/HexDesign/Tests/HexDesignTests/ProgressTests.swift`, `apple/HexGymWatch/Screens/WatchRootView.swift`, `apple/HexGymWatch/Model/WatchStore.swift` (os hápticos do descanso, a repetição em 5 s e o `inFront`), `WatchFixtures.swift` (o `-HexGymRestSeconds <n>`), `apple/HexGymWatch/HexGymWatchApp.swift` (o aviso de verdade e o `scenePhase` no `inFront`), `apple/HexGymWatch/Localizable.xcstrings`, `docs/hexgym/design-system/movimento-e-haptico.md` (a coluna do fundo)

**Interfaces:**
- Consumes: `WatchStore.rest`, `adjustRest(by:now:)`, `skipRest(now:)`, `RestRing`, `RestRingModel`, `WatchShow.rest`, `WatchSettings.restHaptics`.
- Produces:
  - `RestRing(total:remaining:haptic:)`, no HexDesign: o `haptic: Bool = true` liga o `.sensoryFeedback` do `restDone` (`RestRing.swift:76`); o padrão mantém o iPhone como está. A condição sai para `RestRingModel.restDoneFires(old:new:haptic:) -> Bool`, que o teste cobra.
  - `RestView`: o `RestRing(total:remaining:haptic: restHaptics)` com o `remaining` do `endsAt` por `TimelineView(.periodic(from:by: 1))` (com o `show.rest == "plain"`, só o número grande, como o openGym), "Agora: Supino reto, série 2 de 3" (quando o `show.next`), "+15 s" (`hexSecondaryButton`) e "Pular" (`.hexPrimary`, com `.handGestureShortcut(.primaryAction)`). No zero, com o app na frente e o `restHaptics` ligado, o `RestRing` toca o `restDone` dele (o `.start` do Watch na tabela da fase 1); o VoiceOver anuncia "Descanso acabou"; a tela volta para a página da próxima série. No Always On (escolha 18), os botões somem e o anel dá lugar ao tempo grande por `Text(timerInterval:countsDown:)`, a 75%.
  - `WatchHaptics`: os do `enum Haptics` do openGym 1.4.6 (`SessionStore.swift:1996-2026`), pelo `WKInterfaceDevice.current().play`: `done` → `.success`; `side` → `.click`; `restOver` → `.notification`, `.notification` em 0,45 s, `.directionUp` em 0,9 s; `start` → `.start`; `finished(records:)` → os tempos do `Medal.beats(records:)`, cada batida `.stop`, `.success` ou `.directionUp` como lá; `skip` → `.directionDown`; `count` → `.click`; `restCount` → `.notification`; `ask` → `.notification`, `.notification` em 0,6 s; `discarded` → `.stop`. O `WatchStore` sabe se o app está na frente (`inFront`: só o `scenePhase == .active`; o `.inactive` do pulso abaixado conta como fundo, porque no Always On a tela não redesenha na hora do zero). Na frente, o háptico é o da tela; no fundo, o do `WatchHaptics`. Nos três últimos segundos do descanso, o `restCount` nos dois casos, como o `startRest` do openGym (`:1455-1465`). No fim do descanso: na frente toca o do `RestRing`, no fundo o `restOver`, e nos dois casos o `restOver` de novo em 5 s se nada mudou, como o `restOver` do openGym (`:1496-1504`). Com o `restHaptics` desligado, nenhum desses (o `guard restHaptics` de lá, `:1497`), e o `RestRing` vai com `haptic: false`.
  - `SystemWatchAlerts: WatchAlerts`: um aviso só, `hexgym.rest`, `.timeSensitive`, por `UNTimeIntervalNotificationTrigger` até 2 s depois do `endsAt`, título "Descanso acabou" e corpo "Agora: <exercício>, série <n> de <total>.", com som só com o `restHaptics` ligado (`sound: false` vai sem som, como o `content.sound` de lá, `:1473`); agendar de novo troca o anterior. O `willPresent` devolve `[]` para ele, como o openGym (`:1511-1516`). Com o app rodando, o `WatchStore` toca o háptico no `endsAt` e cancela o aviso antes dos 2 s (escolha 5). A permissão é pedida no primeiro `begin`.
  - `struct RestModel`: o `remaining` (nunca negativo), o texto do tempo ("1:15"), a fala ("1 minuto e 15 segundos de descanso"), o "Agora: ..." da próxima série, o título e o corpo do aviso, e o `haptic` do anel a partir do `restHaptics`.

- [ ] **Step 1: Write the failing tests** em `RestModelTests.swift`, 3 testes: o `remaining` antes, no e depois do `endsAt`; o tempo e a fala nos dois idiomas; o "Agora: ..." num superset e o aviso, com a hora 2 s depois do `endsAt`. No `WatchStoreTests`, 2: o descanso acabado com o app no fundo chama o `restOver` duas vezes, com 5 s entre elas, e uma só se a pessoa mexer antes; com o app na frente, chama só o de 5 s; os três últimos segundos chamam o `restCount` três vezes; e nos dois casos o aviso agendado é cancelado; com o `restHaptics` desligado, nenhum `restOver` nem `restCount`, o aviso é agendado com `sound: false`, e o `RestModel` dá o anel sem háptico. No `ProgressTests.swift` do HexDesign, 1: o `restDoneFires` é verdadeiro na passagem de 1 para 0 com o `haptic` ligado, e falso com ele desligado e fora da passagem.
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs packages app`. Expected: falham.
- [ ] **Step 3: Implement** o parâmetro do `RestRing`, a tela, os hápticos do fundo e o aviso.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build. Expected: passa; a parte `app` cresce 5 e a `packages` 1.
- [ ] **Step 5: Prints e vídeo**: o descanso com `descanso` no Ultravioleta e no Cobre, o descanso em número (`descanso-numero`), o descanso no Always On (`-HexGymWatchDimmed YES`), e no maior tamanho de texto; um vídeo com `-HexGymWatchFixture treino -HexGymRestSeconds 5` (todo descanso dura 5 s) do descanso até a próxima série. Os hápticos, o aviso com o pulso abaixado e o Double Tap ficam para o aparelho.
- [ ] **Step 6: Commit** "O descanso no Watch: o anel, os hápticos e o aviso".

---

### Task 9: O fim do treino no Watch e a pergunta de inatividade

**Depende de:** Task 7.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 6, 7 e 16.

**Files:**
- Create: `apple/HexGymWatch/Screens/FinishPage.swift`, `SummaryView.swift`, `IdleAskView.swift`, `SummaryModel.swift`
- Create: `apple/HexGymWatchTests/SummaryModelTests.swift`
- Modify: `apple/HexGymWatch/Screens/ExercisePager.swift`, `WatchRootView.swift`, `apple/HexGymWatch/Model/WatchStore.swift` (a inatividade), `WatchSessionLink.swift` (o `ask(idleCheck:)` pela mensagem com resposta), `WatchFixtures.swift` (o `-HexGymWatchAsk descartar`), `apple/HexGymWatch/Localizable.xcstrings`

**Interfaces:**
- Consumes: `WatchStore.finish(discard:now:)`, `summary`, `dismissSummary()`, `PhoneLink.ask(idleCheck:reply:)` (Task 4), `Idle` (WatchCore: `Rules.older`, `lastSet`, `since`, `state`, `verdict`, `endAt`, `PhoneReply`), `SessionCore.summary`, `SessionCore.stillHere`, `SessionCore.finish`, `WorkoutSummary`, `RecordStamp(isShown:)`, `RollingNumber`, `HexGlassCard`.
- Produces:
  - `FinishPage`: a última página do pager, "Terminar o treino?", com "Terminar" (`.hexPrimary`) e "Descartar" (`hexSecondaryButton`), e o `.alert` "Descartar este treino? As séries feitas não vão para o histórico." com "Descartar" (destrutivo) e "Cancelar".
  - `SummaryView`: "Treino feito", o nome, a duração, as séries e o volume em números grandes, os recordes (um `RecordStamp` que passa a `isShown: true` no `onAppear`, a única fonte do háptico de recorde na tela, como no iPhone; no fundo, o `finished(records:)` da Task 8), o batimento médio e máximo e as calorias quando vierem (Task 10), e "Pronto". No lugar do `SummaryView` com a medalha do openGym (`SummaryMedal.swift:27`, escolha 16).
  - A inatividade no `WatchStore`, como o `watchIdle`, o `checkIdle`, o `confirmEnd` e o `settleIdle` do openGym 1.4.6 (`SessionStore.swift:1214-1300`): um `Timer` de 30 s com 10 s de tolerância, só com treino, que não conta com descanso em andamento nem com uma série com tempo contando (o `holdEndsAt` da Task 7); a conta vem do `Idle.since` (a última série, aqui ou no iPhone, o `activeAt` do resumo, a hora em que o Watch pegou o treino e o último "Continuar"), com o `Idle.Rules.older` (o HexGym não manda o `forgotten`, escolha 16). No `ask`, a `IdleAskView` com "Terminou?", "Terminar" e "Continuar" (o `ask` dos hápticos); "Continuar" zera a conta e manda o `stillHere` (o `keepGoing`, `:1338`). No `end`, o `WatchStore` pergunta ao iPhone pelo `ask(idleCheck:)` e segue o `Idle.verdict`: sem resposta, fica no `ask`; com o iPhone rodando outro treino ou nenhum, o `finish` com a hora do `Idle.endAt` e o evento `finish` com `idle: true` e esse `at`; com o treino usado no iPhone depois, conta de lá. Passada a hora de terminar sem resposta do iPhone, o sensor descansa (o `Idle.sensorRests` e o `WorkoutHealth.pause()`, `SessionStore.swift:1308`), e volta (`resume()`) quando o iPhone conta que usou o treino (`:1300-1301`).
  - `struct SummaryModel`: os textos do resumo a partir do `WorkoutSummary` (a duração "48 min" e "1 h 12 min", o volume na unidade, "1 série" e "18 séries", a linha de cada recorde, o batimento "Média 128 bpm, máximo 162", as calorias "310 kcal", e a fala do VoiceOver).

- [ ] **Step 1: Write the failing tests** em `SummaryModelTests.swift`, 3 testes: a duração abaixo e acima de uma hora e o volume em kg e em lb; o singular e o plural das séries nos dois idiomas, e o resumo sem batimento; as linhas dos recordes. No `WatchStoreTests`, 2: com 20 minutos sem série vem o `ask`, e "Continuar" zera a conta e manda o `stillHere`; com uma série com tempo contando não vem o `ask`, e uma que acabou sozinha não segura a conta; com 45 minutos e o `PhoneLink` falso sem resposta, o Watch fica no `ask` e não termina; com a resposta de que o iPhone não roda o treino, o treino termina na hora do `Idle.endAt` e manda o `finish` com `idle: true` e esse `at`; com a resposta de que o iPhone o usou há 5 minutos, nada termina.
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a página de terminar, o resumo, a pergunta, a inatividade e o `idleCheck`.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints**: a página "Terminar o treino?", o alerta de descartar (`-HexGymWatchAsk descartar`), o resumo com recorde (`resumo`) no Ultravioleta e no Cobre, a pergunta (`terminou`), e o resumo no maior tamanho de texto.
- [ ] **Step 6: Commit** "O fim do treino no Watch, o resumo e a pergunta de inatividade".

---

### Task 10: A sessão de treino do HealthKit

**Depende de:** Tasks 7 e 9.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8, no Watch, e 16 (sem a data de nascimento).

**Files:**
- Create: `apple/HexGymWatch/Health/WorkoutManager.swift`, `HeartRateBadge.swift`, `WatchHealthModel.swift`
- Create: `apple/HexGymWatchTests/WatchHealthModelTests.swift`
- Create: `apple/Config/HexGymWatch-Info.plist` (`WKBackgroundModes` com `workout-processing`; o `INFOPLIST_FILE` do alvo passa a apontar para ele, e as chaves `INFOPLIST_KEY_*` de hoje continuam), `apple/HexGymWatch/InfoPlist.xcstrings` (o texto das duas chaves de uso nos dois idiomas)
- Modify: `apple/Config/HexGymWatch.entitlements` (`com.apple.developer.healthkit` e `com.apple.developer.healthkit.access` vazio), o `project.pbxproj` (só no alvo `HexGymWatch`: o `INFOPLIST_FILE` e as chaves `INFOPLIST_KEY_NSHealthShareUsageDescription` e `INFOPLIST_KEY_NSHealthUpdateUsageDescription`), `apple/HexGymWatch/HexGymWatchApp.swift` (o `WKApplicationDelegateAdaptor` com o `handleActiveWorkoutRecovery` e o `handle(_ workoutConfiguration:)`, como o `WatchAppDelegate` do openGym, `OpenGymWatchApp.swift:44-60`; o `WorkoutManager` no lugar do `WorkoutHealth` vazio), `apple/HexGymWatch/Model/WatchStore.swift` (o `recover` ao abrir com um treino em andamento, e a pausa e a volta do `SensorPlan`), `apple/HexGymWatch/Screens/ExercisePage.swift` (o batimento), `SummaryView.swift` (o batimento e as calorias), `scripts/hexgym/project-format.test.mjs`, o catálogo do Watch. O alvo `HexGym` do iPhone, o `HexGym.entitlements` e o `HexGym-Info.plist` não mudam aqui: o HealthKit do iPhone é da Task 14 da frente 5B (O Apple Health).

**Interfaces:**
- Consumes: `WorkoutHealth` e `HealthTotals` (Task 4), `SensorPlan` e `HealthWriteCore` (WatchCore), `WatchSettings.health`, `ReadySession.healthType`, `ActiveWorkout.healthType`.
- Produces:
  - `WorkoutManager: WorkoutHealth`, o protocolo inteiro da Task 4 (`heartRate`, `calories`, `prepare`, `start`, `recover`, `stats(from:to:)`, `pause`, `resume`, `end`, `delete(syncIDs:keepTrying:)`), o `WorkoutManager.swift` do openGym 1.4.6 com as linhas citadas no cabeçalho: as permissões (compartilha `workoutType`, `activeEnergyBurned` e `basalEnergyBurned`; lê `workoutType`, `heartRate`, `activeEnergyBurned` e `basalEnergyBurned`; sem a data de nascimento, que é das zonas, `wantsAge = false`, escolha 16), pedidas no primeiro `begin` com o `health` ligado, e de novo quando falta um tipo; a sessão `HKWorkoutSession` com o `HKLiveWorkoutBuilder` e o `HKLiveWorkoutDataSource`, o `activityType` pela tabela `activityTypes` de lá (`:130`, padrão `.traditionalStrengthTraining`) e `.indoor`; o `prepare` na contagem; a pausa depois de 3 h parada pelo `SensorPlan`; a recuperação pelo `recoverActiveWorkoutSession` (o `recover(workoutId:stillRuns:pausedNow:)`, `:221`, que descarta a sessão achada sem treino); a sessão perdida, que grava o que tinha; o batimento pelo `workoutBuilder(_:didCollectDataOf:)` e pela `HKAnchoredObjectQuery`, com a média e o máximo de cada série e de cada descanso (o `setHr` com o `restHr`); as calorias; o fim com `endCollection` e `finishWorkout` ou `discardWorkout`; os metadados `HKMetadataKeySyncIdentifier: "hexgym-w-<wid>"` e `HKMetadataKeySyncVersion: 1` (no lugar do `opengym-w-` de `:126` e `:233`); e o `delete(syncIDs:keepTrying:)`, o `deleteWorkouts` de lá (`:268-300`), que apaga do Saúde os treinos do próprio app com aqueles ids, e as calorias junto, e não dá por resolvido um id do `keepTrying` sem cópia.
  - `HeartRateBadge`: o batimento na página do exercício, com o `show.hr`, redesenhado a cada 4 s ou quando muda 5 bpm, e a fala "128 batimentos por minuto", como o `HeartRateBadge` de lá (`OpenGymWatchApp.swift:186`).
  - `struct WatchHealthModel` (o nome não repete o `HealthModel` do iPhone, que a Task 14 da frente 5B cria): as decisões sem o HealthKit: o `activityType` de cada `healthType`, quando pedir a permissão, quando redesenhar o batimento, o `syncIdentifier` de um `wid`, e o que o `watchStatus` diz (`on`, `off` ou `denied`).
  - `project-format.test.mjs`: o `HexGymWatch.entitlements` tem o HealthKit, o `HexGymWatch-Info.plist` tem o `workout-processing`, e o alvo `HexGymWatch` tem as duas chaves de uso.

- [ ] **Step 1: Write the failing tests** em `WatchHealthModelTests.swift`, 4 testes: o `activityType` de cada `healthType` e o padrão; o `syncIdentifier` `hexgym-w-<wid>`; o redesenho do batimento a cada 4 s ou 5 bpm; o `watchStatus` para permissão dada, negada e desligada. No `WatchStoreTests`, 1: um `WatchStore` que abre com um treino em andamento pede a recuperação da sessão, e um treino descartado chama o `end(save: false)` (Foco da revisão 3 e 5). No `project-format.test.mjs`, 1 teste.
- [ ] **Step 2: Run** `node --test scripts/hexgym/project-format.test.mjs` e, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a sessão, o batimento, as permissões, o plist e o entitlement do Watch.
- [ ] **Step 4: Run**, com uma vaga de build, `node --test scripts/hexgym/*.test.mjs && HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs scripts app`. Expected: passa; a parte `app` cresce 5 e a `scripts` 1. O PR roda uma vez, com uma vaga de build, o `xcodebuild -configuration Release build` do `HexGymWatch` e diz o resultado.
- [ ] **Step 5: Prints**: a página do exercício com o batimento e o resumo com o batimento e as calorias (pelos estados preparados `treino` e `resumo`, com o `WorkoutHealth` fixo em 128 bpm e 310 kcal da Task 4), e o pedido de permissão do HealthKit no simulador, se ele mostrar. O batimento de verdade, as calorias, o treino no app Saúde, o app vivo com o pulso abaixado e a recuperação depois de o watchOS fechar o app ficam para o aparelho. Ligar o HealthKit no App ID para o build interno é da conta do founder (Task 15).
- [ ] **Step 6: Commit** "A sessão de treino do HealthKit no Watch".

---

### Task 11: As complicações e o Smart Stack

**Depende de:** Tasks 8 e 10 (a 10 cria o `HexGymWatch-Info.plist`, onde esta põe o esquema de URL).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 9.

**Files:**
- Create: `apple/Packages/HexStore/Sources/HexStore/WatchWidgetState.swift`, `Tests/HexStoreTests/WatchWidgetStateTests.swift`
- Create: `apple/HexGymWatchWidgets/WorkoutComplication.swift`, `apple/HexGymWatchWidgets/Localizable.xcstrings`
- Modify: `apple/HexGymWatchWidgets/HexGymWatchWidgets.swift` (um `@main struct HexGymWatchWidgetBundle: WidgetBundle` com a complicação do treino e a da marca, o `WordmarkWidget` de hoje, que perde o `@main` e ganha as quatro famílias), `apple/HexGymWatch/Model/WatchStore.swift` (gravar o estado e recarregar as timelines), `apple/Config/HexGymWatch-Info.plist` (o esquema `hexgym-watch`), `apple/HexGymWatch/Screens/WatchRootView.swift` (o `onOpenURL`), `apple/HexGymWatch/Gallery/WatchGalleryView.swift` (o `-HexGymWatchComplications YES`, lido no `WatchGalleryLaunch` como o `-HexGymGallery`: abre uma página com as quatro famílias da complicação nos três modos), o `project.pbxproj` (o HexStore no `HexGymWatch` e no `HexGymWatchWidgets`, e o `WorkoutComplication.swift` também no alvo `HexGymWatch`, por uma exceção do grupo sincronizado, para a página da galeria desenhar as mesmas telas), `scripts/hexgym/project-format.test.mjs` (`PACKAGES.HexStore`), `apple/HexGymWatch/Localizable.xcstrings` (as chaves da complicação também, em pt-BR e inglês, porque no alvo do Watch o `WorkoutComplication.swift` lê o catálogo do app do Watch, e a página do `-HexGymWatchComplications` sairia sem tradução)

**Interfaces:**
- Consumes: `WatchStore` (o treino, a série, o descanso, o `ready`, o `unsentSets`), `Debounce` (WatchCore), `HexWordmark`, `RestRing`, `@Environment(\.hexPalette)`.
- Produces:

```swift
public struct WatchWidgetState: Codable, Equatable, Sendable {
  public enum Mode: String, Codable, Sendable { case rest, set, today, idle }
  public var mode: Mode
  public var title: String, detail: String?           // "Supino reto", "Série 2 de 3"
  public var restEndsAt: Date?, restTotal: Int?
  public var done: Int, total: Int
  public var unsent: Int                              // as séries que não chegaram ao iPhone, como o WidgetState de lá
  public var updatedAt: Date
  public static let key = "hexgym.watchWidget"
  public static func read(from defaults: UserDefaults, now: Date) -> WatchWidgetState   // depois de 45 min sem mudar na série ou no descanso, o estado quieto, que guarda o unsent (WidgetState.swift:39-61)
  public func write(to defaults: UserDefaults)
  public var relevance: Float                           // rest 100, set 60, today 30 (40 com unsent), idle 0 (20 com unsent)
}
```

  - `WorkoutComplication` (kind `"HexGymWorkout"`), nas quatro famílias, a partir do `WatchWidgetState` do App Group do Watch: retangular com o exercício, a série e, no descanso, o tempo que conta (`Text(timerInterval:countsDown:)`) e a barra; circular com o anel do descanso, ou "2/3", ou o "H"; inline com "Descanso 1:15" ou "Supino reto 2/3"; canto com o tempo do descanso. Com séries esperando o iPhone, o retangular diz "2 séries esperando o iPhone", como o `UnsentLine` de lá (`OpenGymWidgets.swift:75`). A timeline põe uma entrada no fim do descanso e uma quieta 45 min depois do `updatedAt`, com `.never`, como o openGym; o `widgetURL` é `hexgym-watch://start` no modo `today` e `hexgym-watch://open` nos outros, como o openGym (`OpenGymWidgets.swift:216`). O `WordmarkWidget` (kind `"HexGymWordmark"`) é a complicação só da marca.
  - O `WatchStore` grava o estado a cada mudança do treino, da série, do descanso ou da fila e chama o `WidgetCenter.shared.reloadAllTimelines()`, como o `RootView` de lá (`OpenGymWatchApp.swift:72` e `:124-136`): com a sessão de treino rodando e no modo `set` ou `rest`, pelo `Debounce` de 1 s do WatchCore; no fim do treino e sem sessão, na hora, porque um app suspenso deixaria a complicação velha; e também na hora quando a sessão do HealthKit para.

- [ ] **Step 1: Write the failing tests**: `WatchWidgetStateTests`, 3 testes no HexStore (ida e volta pelo `UserDefaults`; o estado quieto depois de 45 min, com o `unsent` guardado; a relevância de cada modo, com e sem `unsent`). No `WatchStoreTests`, 1: uma série e um descanso gravam o estado com o modo, a série, o `restEndsAt` e o `unsent` certos e recarregam pelo `Debounce`, e o fim do treino recarrega na hora (o recarregar é injetado no `WatchStore`, e o teste conta as chamadas).
- [ ] **Step 2: Run**, com uma vaga de build, o comando do pacote do HexStore e `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o estado, as complicações, o `WidgetBundle`, o esquema de URL e a ligação dos pacotes.
- [ ] **Step 4: Run**, com uma vaga de build, `node --test scripts/hexgym/*.test.mjs && HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs`. Expected: tudo passa; a parte `packages` cresce 3 e a `app` 1.
- [ ] **Step 5: Prints**: as quatro famílias no descanso, na série e fora do treino, pelas prévias do WidgetKit num mostrador do simulador do Watch, se o simulador deixar trocar a complicação; senão, um print de uma tela de prévias do próprio alvo (`-HexGymWatchComplications YES`). O mostrador de verdade e o Smart Stack ficam para o aparelho.
- [ ] **Step 6: Commit** "As complicações do treino e o Smart Stack".

---

### Task 12: A Live Activity do iPhone no Watch

**Depende de:** a Task 13 da fase 3 (#142), que cria a Live Activity. Não depende da #166: pode andar antes dela.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 10.

**Files:**
- Modify: `apple/HexGymWidgets/WorkoutLiveActivity.swift` (`.supplementalActivityFamilies([.small])` e a tela pequena, pelo `@Environment(\.activityFamily)`)
- Modify: `apple/Packages/HexLive/Sources/HexLive/` (um `WorkoutActivitySmall`, os textos curtos da tela pequena)
- Create: `apple/Packages/HexLive/Tests/HexLiveTests/WorkoutActivitySmallTests.swift`
- Modify, se a #142 não tiver uma prévia: `apple/HexGym/Gallery/GalleryView.swift` (o `-HexGymLivePreview small`, lido no `GalleryLaunch` como o `-HexGymGallery`, só no Debug: abre a tela pequena com o `WorkoutActivitySmall`)

**Interfaces:**
- Consumes: `WorkoutActivityContent` e `WorkoutActivityAttributes` (Task 13 da fase 3).
- Produces:
  - A tela pequena, a mesma que o watchOS põe no Smart Stack: o exercício numa linha, "2/3" e, no descanso, o tempo que conta; os botões da Task 14 da fase 3 aparecem nela quando a #143 tiver entrado. As cores são as da superfície `.island`. Com um treino que roda no iPhone e séries marcadas no pulso, o descanso que ela mostra é o do `active.rest`, que segue o do Watch (Task 3), como o `followWatchRest` do openGym 1.4.6 faz na Live Activity de lá.
  - `struct WorkoutActivitySmall`: as linhas da tela pequena a partir do `WorkoutActivityContent` (o exercício cortado em 24 letras, "2/3", "Descanso" ou "Série feita").

- [ ] **Step 1: Write the failing tests** em `WorkoutActivitySmallTests.swift`, 2 testes: as linhas no descanso e fora dele; o corte do nome.
- [ ] **Step 2: Run**, com uma vaga de build, o comando do pacote do HexLive. Expected: falham.
- [ ] **Step 3: Implement** a família pequena e a tela.
- [ ] **Step 4: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs` (com o `HEXGYM_WATCH_SIMULATOR` também, se a Task 4 já tiver entrado). Expected: tudo passa, e a parte `packages` cresce 2.
- [ ] **Step 5: Prints**: a tela pequena pela prévia do WidgetKit no simulador do iPhone (`-HexGymLivePreview small`, só no Debug, se a #142 não tiver uma), no descanso e fora dele. A Live Activity no Smart Stack do Watch de verdade fica para o aparelho.
- [ ] **Step 6: Commit** "A Live Activity do treino no Smart Stack do Watch".

---

### Task 13: Os ajustes do Watch no iPhone e abrir o treino no Watch

**Depende de:** Tasks 5 e 10 (e, por elas, #166 (o sync com o openGym 1.4.6)), e da Task 14 da frente 5B (O Apple Health): o `HKHealthStore.startWatchApp` pede o HealthKit no alvo do iPhone.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8 (o aviso do Saúde), 13 e 14, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Settings/WatchSettingsView.swift`, `WatchSettingsModel.swift`, `apple/HexGym/Watch/WatchOpen.swift`
- Create: `apple/HexGymTests/WatchSettingsModelTests.swift`, `WatchOpenTests.swift`, `apple/HexGym/Watch/WatchPreviewTransport.swift` (inteiro dentro de `#if DEBUG`: o `WatchTransport` falso pareado dos prints)
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a seção nova, e o `-HexGymSettingsOpen watch` no `SettingsLaunch`, ao lado do `licenses`), `apple/HexGym/Watch/WatchSync.swift` (abrir no Watch depois do `start` do iPhone, com o `fromWatch` da Task 5), `apple/HexGym/Localizable.xcstrings`, `scripts/hexgym/project-format.test.mjs` (o `WatchPreviewTransport.swift` na lista do teste do `#if DEBUG`; o teste já existe, e a conta não muda)

**Interfaces:**
- Consumes: `WatchPrefsStore`, `WatchStatus`, `WatchSync.fromWatch` (Task 5), `WatchTransport.isReady`, `HKHealthStore.startWatchApp(with:completion:)`.
- Produces:
  - `WatchSettingsView`: a seção "Apple Watch" da escolha 13, numa `List` da Apple com `Toggle`s, só com um Watch pareado e com o app instalado (`isReady`); embaixo, o que o Watch disse por último ("Saúde: permitido", "Saúde: não permitido, mude em Ajustes do iPhone, Saúde, Acesso", ou "O Watch ainda não respondeu") e o aviso da seção 8.12: "Se você também usa o openGym com o Watch, os dois apps gravam o mesmo treino no Saúde, e ele aparece duas vezes." Mudar qualquer chave grava no `WatchPrefsStore`, que é `@Observable` e que o `WatchSync` da Task 5 já olha, e um resumo novo vai; desligar "Mandar o treino para o Watch" manda o resumo vazio da Task 2.
  - `struct WatchOpen`: `func shouldOpen(prev: ActiveWorkout?, next: ActiveWorkout?, prefs: WatchPrefs, now: Date, fromWatch: Set<String>) -> Bool`, o `shouldOpenOnWatch` do openGym 1.4.6 (`watch-sync.js:1044-1050`) com o `OPEN_ON_WATCH_WINDOW_MS` de lá (`:1037`, 2 min): abre quando um treino começa no iPhone (o `wid` não está no `fromWatch` que o `drain` da Task 5 preenche), com o `enabled` e o `autoShow` ligados, dentro da janela. Quem abre é o `HKHealthStore.startWatchApp`, com o `activityType` do treino e `.indoor`.
  - `struct WatchSettingsModel`: os textos da seção, o que cada chave muda no `WatchPrefs`, e o texto do estado do Watch.

- [ ] **Step 1: Write the failing tests**: `WatchOpenTests`, 2 testes (os casos do `watch-sync.open.test.js` da 1.4.6 que valem sem o navegador: começar no iPhone abre; vindo do Watch, fora da janela ou com o `autoShow` desligado, não abre). `WatchSettingsModelTests`, 2 testes (cada chave muda o `WatchPrefs`, e os padrões são os da escolha 13, com as calorias ligadas; o texto do estado para `on`, `denied`, `off` e sem resposta).
- [ ] **Step 2: Run**, com uma vaga de build, `HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a seção, o modelo e o abrir no Watch.
- [ ] **Step 4: Run** o mesmo comando, com uma vaga de build e o `HEXGYM_WATCH_SIMULATOR`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a seção no Ultravioleta e no maior tamanho de texto (`-HexGymSettingsOpen watch` e um `WatchTransport` falso pareado, só no Debug). O app do Watch abrindo sozinho fica para o aparelho.
- [ ] **Step 6: Commit** "Os ajustes do Watch no iPhone e abrir o treino no Watch".

---

### Task 14: Um id próprio para cada exercício da rotina (#125)

**Depende de:** são dois PRs na mesma issue. O do ADR (Step 1): nenhuma, e anda antes da #166. O do código (Steps 2 a 6): o `/decide` do Lipe no ADR e a Task 3 (a ordem do pacote do motor; por ela, #166 (o sync com o openGym 1.4.6)). O do código pega a trava do motor antes de gerar.

**Portão humano:** o campo novo muda o contrato do documento, que o openGym também lê, e pelo `docs/decisions/README.md` isso é caso de ADR com o `/decide` do Lipe (a própria #125 diz que o conserto pede uma decisão sobre o documento). A delegação de 03/11/2026 não cobre um `/decide`: o Step 1 propõe, e o código só começa depois da decisão. A opção recomendada é a 1, que o resto desta Task descreve; se a decisão for outra, a Task é reescrita pelo ADR antes do Step 2.

A conta da #125: hoje o id da linha da rotina é o id do exercício mais quantas vezes ele já apareceu antes ("0025#1"), porque o documento do openGym não tem um id por exercício da rotina (o 1.4.6 deu um id às séries do treino em andamento, o `sid`, e não aos exercícios da rotina). Com o mesmo exercício duas vezes, se outro aparelho tira ou põe uma cópia, a edição de um exercício perde a mudança, e o editor de rotina acha a linha pelo id da tela, não pelo motor. Ela não pesa na conversa com o Watch (veja "Ordem e dependências").

**Files:**
- Create (PR do ADR): `docs/decisions/adr/<NNNN>-id-do-exercicio-da-rotina.md`; Modify: `docs/decisions/README.md` (o índice)
- Modify (PR do código): `apple/Packages/HexEngine/JS/actions.js` e `actions.test.mjs` (as ações `slot.*` pelo `slotId`), `runtime.js` (o `routines()` devolve o `slotId`), o script do motor gerado
- Modify (PR do código): `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift` (o `slotId` nas ações e no resumo da rotina), `Tests/HexEngineTests/`
- Modify (PR do código): `apple/HexGym/Routines/` (o editor de rotina e a edição de um exercício mandam o `slotId`), `apple/HexGymTests/`

**Interfaces:**
- Consumes: as ações `slot.*` da fase 2, o `routines()` e o `SlotSummary`.
- Produces:
  - O campo `slotId` (texto) em cada item de `routine.ex`. O `slot.add` grava o `slotId` que vem na ação (um UUID do Swift, como o `id` do `start`). O primeiro `slot.*` numa rotina dá um `slotId` a cada item dela que não tem (um UUID que vem na ação, `slotIds: [String]`, na ordem), dentro da mesma mudança carimbada.
  - As ações `slot.update`, `slot.remove`, `slot.move`, `slot.replace`, `slot.superset` e `slot.unsuperset` aceitam `slotId` no lugar do `index`. Com um `slotId` que não existe mais, lançam `TypeError` e nada muda: a edição não cai noutra cópia.
  - O `routines()` devolve, para cada item, o `slotId` gravado, ou a chave antiga ("0025#1") quando não há, e as ações aceitam a chave antiga só enquanto o item não tem `slotId`.
  - O documento do openGym: um item com `slotId` passa pelas funções do openGym 1.4.6 que mexem em rotina (o `lib` que o editor de rotina de lá usa) sem perder o campo, ou o perde sem quebrar nada; o teste de ida e volta diz qual dos dois acontece, e, se perder, o HexGym dá um novo na próxima edição.

- [ ] **Step 1: Propose the ADR (o primeiro PR)**: o `new-adr.sh` cria `docs/decisions/adr/<NNNN>-id-do-exercicio-da-rotina.md` (o primeiro ADR do repositório leva o 0001; se outro entrar antes, a #176 por exemplo, o número seguinte), com **Status: proposed**, a conta da #125 e três opções com prós e contras: 1. o `slotId` no documento, como esta Task descreve (recomendada: a edição acha a linha certa em qualquer aparelho, e o campo passa pelo openGym ou some sem quebrar nada); 2. o id só no aparelho, num mapa fora do documento (o documento não muda, mas dois aparelhos não concordam sobre o id); 3. manter a chave "0025#1" com a trava do PR #122 (nada muda, e o caso da #125 continua). O PR do ADR leva só o ADR e o índice do `docs/decisions/README.md`, cita a #125 sem fechá-la ("Refs #125", nunca "Closes"), e entra em `develop` pelo laço. Depois do merge, o `request-decision.sh` pede a decisão na #125 (`human:pending`, `state:blocked`). Nenhum agente roda o `/decide` nem o `decide.sh`.
- [ ] **Step 2: Write the failing tests (o segundo PR)**, depois do `/decide`, numa worktree nova, em `actions.test.mjs`, 5 testes: o `slot.add` grava o `slotId`; o primeiro `slot.update` dá `slotId` a toda a rotina; com o mesmo exercício duas vezes, tirar a primeira cópia e depois editar a segunda pelo `slotId` muda a segunda (o critério da #125); um `slotId` que sumiu lança e não muda nada; a ida e volta pelo lib do openGym. Em Swift, 1 teste no HexEngine (as ações com `slotId` no JavaScriptCore) e 2 no `HexGymTests` (o editor e a edição de um exercício mandam o `slotId`).
- [ ] **Step 3: Run** `node --test apple/Packages/HexEngine/JS/actions.test.mjs`. Expected: falham.
- [ ] **Step 4: Implement** o campo, as ações e as telas, com o caminho do ADR no corpo do PR, que fecha a #125.
- [ ] **Step 5: Take the lock and generate**, como na Task 2. Run, com uma vaga de build: `node scripts/build-hexgym-engine.mjs && HEXGYM_SIMULATOR=<udid> HEXGYM_WATCH_SIMULATOR=<udid> node scripts/hexgym/check.mjs`. Expected: tudo passa; a parte `engine` cresce 5, a `packages` 1 e a `app` 2. O corpo da #125 ganha, num comentário, o que o teste de ida e volta mostrou.
- [ ] **Step 6: Commit** "Um id próprio para cada exercício da rotina".

---

### Task 15: A versão 0.5.0

**Depende de:** todas as outras, da fase 4 e as que entrarem nela depois, a versão 0.4.0 (#145), a #159 e a #166 (o sync com o openGym 1.4.6). É a Task da versão: segue os passos da Task 16 da fase 0, na mesma ordem e com um comentário na issue por passo, retomando pelo último comentado, com estas trocas:

- **Os nomes:** versão `0.5.0`, branch `release/0.5.0`, worktree `.claude/worktrees/release-0.5.0`, milestone "Fase 4: Apple Watch" (número 5), resumo `docs/status/m5-apple-watch-status.md` (`--milestone 5`), PR "Versão 0.5.0: o Apple Watch", tag `v0.5.0` com o título "HexGym 0.5.0", e o PR de volta "Versão 0.5.0 de volta para develop".
- **Passo 1:** o que sobrar aberto sai do épico da fase 4 e vai para o milestone "Primeiro TestFlight externo", com `orphan:ok` (a #176, se ainda esperar o `/decide`, inclusive).
- **Passo 2:** na branch da release, um commit "Versão 0.5.0" com `MARKETING_VERSION = 0.5.0` nos quatro alvos e no `HexGymWatchTests`. O número do build não muda no projeto: o `testflight.mjs` (#24) põe a data e a hora em UTC no passo 5.
- **Passo 3:** prints do Início do Watch, da página da série, do descanso, do resumo, de uma complicação e da seção Apple Watch dos Ajustes, e o vídeo de um treino completo no simulador do Watch, do Início ao resumo (é o "o founder vê" da fase, no que o simulador mostra).
- **Passo 5:** o build interno no TestFlight, com `node scripts/hexgym/testflight.mjs` (#24), levando o app do Watch dentro do do iPhone. Se a assinatura pedir o HealthKit no App ID e a conta não deixar a assinatura automática ligar, o passo para e pede ao founder pela sessão principal.
- **Passo 7:** o pedido de decisão vai nesta issue: 1. Aprovar a versão 0.5.0 (recomendada); 2. Pedir mudanças. Ele traz a lista do que só o Watch de verdade prova, para o founder conferir no build interno, cada item com uma caixa:
  - um treino inteiro no Watch com o iPhone no bolso: começar, as séries pela coroa e pelo Double Tap, o descanso, terminar, e o treino no histórico do iPhone;
  - o mesmo com o iPhone longe (em casa, por exemplo): o Watch treina sozinho, o sinal "séries esperando o iPhone" aparece, e o treino aparece no iPhone quando os dois se encontram, e o sinal some;
  - os hápticos no pulso: a série feita, os lados, os três últimos segundos e o fim do descanso (com a repetição em 5 s), o fim do treino com os recordes, com o app na frente e com o pulso abaixado; e nenhum deles com "Vibrar no fim do descanso" desligado;
  - a série com tempo contada no pulso, acabando sozinha e parada antes, e voltar a uma série pulada pelos pontos;
  - o +15 s e o Pular no pulso mudando o descanso do iPhone;
  - as telas do treino e do descanso no Always On, com o pulso abaixado;
  - o aviso do fim do descanso no Watch quando o sistema fechou o app, e sem aviso duplicado do iPhone nem do próprio Watch com o app rodando;
  - a pergunta "Terminou?" depois de 20 minutos parado, e o treino que não termina sozinho enquanto é usado no iPhone;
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

---

## A conta esperada no `check.mjs`

A partida é a de `develop` no `16fa8ea`: `scripts 110, engine 2698, load 7, packages 116, app 104` (o `scripts` do PR #175; o `engine`, o `load`, o `packages` e o `app` do PR #162, mais 1 no `engine` e 1 no `app` do PR #178, e 5 no `app` do PR #177). Só com o que esta fase soma (sem o que a #166 e as outras fases trazem):

| Task | scripts | engine | load | packages | app |
|---|---|---|---|---|---|
| 1 | +1 | | | +204 | |
| 2 | | +9 | +2 | +2 | |
| 3 | | +16 | | +1 | |
| 4 | +3 | | | | +13 |
| 5 | | | | | +12 |
| 6 | | | | | +3 |
| 7 | | | | +1 | +8 |
| 8 | | | | +1 | +5 |
| 9 | | | | | +5 |
| 10 | +1 | | | | +5 |
| 11 | | | | +3 | +1 |
| 12 | | | | +2 | |
| 13 | | | | | +4 |
| 14 | | +5 | | +1 | +2 |
| **Total** | **+5** | **+30** | **+2** | **+215** | **+58** |

No fim, só com a fase 4: `scripts 115, engine 2728, load 9, packages 331, app 162`. As mudanças no `check.test.mjs` (Tasks 1 e 4) e no teste do `#if DEBUG` do `project-format.test.mjs` (Tasks 4 e 13) mexem em testes que já existem e não contam.
