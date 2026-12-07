# Fase 5, frente B do HexGym (corpo e números): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da frente B da fase 5. Cada Task é uma issue do milestone "Fase 5: O resto do openGym" (número 7), sub-issue do épico da frente, e um PR para `develop`: uma worktree e uma branch por Task, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** o founder acompanha o corpo e os números no iPhone, com tudo o que o openGym 1.4.6 tem disso. Ele pode:
- registrar as pesagens do dia, com a hora de cada uma, e as medidas;
- ver os gráficos do peso, das medidas e de cada exercício, com o nível de força;
- ver o resumo dos treinos, a sequência de semanas, o cardio da semana e a atividade do ano, as séries da semana por músculo contra a faixa de cada um, o esforço, o tempo por exercício e o equilíbrio estrutural;
- saber quais músculos estão prontos, recuperando ou cansados, e registrar sessões de recuperação;
- guardar e comparar fotos de progresso;
- gerar o relatório em PDF e ver "Seu mês" e "Seu ano";
- ligar o Apple Health e registrar o peso pela Siri.

**Arquitetura:** as contas já existem no lib do openGym 1.4.6 e entram no script do motor com o sync da #166. São elas:
- peso e medidas: `weigh-ins.js`, `weigh-in-check.js`, `bodyweight.js`, `measurements.js`;
- força e esforço: `onerm.js`, `strength-level.js`, `effort.js`, `per-set.js`, `relative-strength.js`, `structuralBalance.js`, `strength-exercises.js`, `exercise-time.js`;
- os números do resumo: `counted-log.js`, `streak.js`, `streak-rule.js`, `lifetime.js`, `cardio-goals.js`;
- músculos e recuperação: `muscles.js`, `muscle-targets.js`, `recovery.js`, `recovery-view.js`, `recovery-hint.js`, `recovery-sessions.js`;
- relatório, "Seu mês" e "Seu ano": `report.js`, `month-story.js`, `wrapped.js`, `wrapped-cards.js`;
- Apple Health e fotos: `health-connect.js`, `health-read.js`, `day-photos.js`, `workout-media.js`, `photo-gallery.js`, `photo-compare.js`;
- partes do app: `modules.js`.

Todos entram sozinhos no script do motor, menos o `recovery-hint.js`: no 1.4.6 ele importa o `i18n.js`, que puxa o React, e a #166 faz nele a mesma troca de uma linha que faz no `coach-demo.js` (`./i18n.js` para `./i18n-core.js`, pedida à frente C em 07/12/2026 e registrada num comentário na #166). A Task 4 confere que ele entrou no script. O `streak.js` e o `streak-rule.js` importam do `api/coach/core/`, que o script do motor já aceita.

O que o app web ainda calcula dentro das telas (`views/Stats.jsx`, `views/Measurements.jsx`, `views/ProgressPhotos.jsx`, `sheets.jsx`, `components/Heatmap.jsx`) vira leitura pura do HexEngine, em módulos novos de `apple/Packages/HexEngine/JS/` (`weight.js`, `measure.js`, `numbers.js`, `readiness.js`, `outside.js`, `year.js`). As ações novas vão no `actions.js`, e cada módulo tem o seu par Swift. O app ganha a aba Progresso, com uma pasta por assunto, e os gráficos no Swift Charts da Apple, num componente só do app. As leituras pesadas rodam no ator do motor e ficam guardadas pela `revision` do `AppModel` e pelo dia (seção 8.13). O Apple Health entra pelo HealthKit no app, e as decisões de dados ficam no motor.

**Tecnologias:**
- Swift (`swift-tools-version: 6.2`), SwiftUI, Swift Charts, HealthKit, PhotosUI, App Intents e Swift Testing;
- o JavaScript do motor, testado com o `node --test` (Node 22);
- Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`, nas seções:
- 5 e 6;
- 7, com o HealthKit e o "registrar peso";
- 8.2 e 8.3;
- 8.7, com o prefixo `hexgym-` no HealthKit;
- 8.11, com o sync com o openGym;
- 8.12, com o Apple Health;
- 8.13, com a recuperação e os gráficos em cache;
- 9, na linha "5. O resto do openGym".

As decisões visuais da fase 1 valem como estão (página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/`). As das fases 2 e 3 também, menos a troca da escolha 1 abaixo.

**A paridade é com o openGym 1.4.6** (`upstream/main` `97f0c91`, de 30/11/2026), que entra no `develop` pelo PR de sync da #166, da frente C, pela seção 8.11. Toda Task do motor depende da #166, e toda Task de tela depende de uma do motor. Assim, nada desta frente começa antes do sync. As linhas do openGym citadas aqui são as do `upstream/main`, e cada Task as confere no `develop` depois do sync.

## Escolhas desta frente

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da frente B (Artifact, publicada pela sessão da frente) mostra as telas propostas e, a cada merge, o PR, os prints do simulador e a escolha.

1. **A aba Progresso:** no openGym, "Stats" é uma aba. No HexGym, ela vira a quinta aba, "Progresso" (`chart.xyaxis.line`), no lugar de "Ajustes".
   - Os Ajustes abrem pelo botão de engrenagem no topo do Início, numa folha, como no openGym, em que os ajustes saem do Home.
   - As abas ficam "Início", "Rotinas", "Exercícios", "Histórico" e "Progresso".
   - Isso troca a escolha 1 da fase 3, porque a barra de abas do iPhone mostra cinco abas sem esconder nenhuma em "Mais" (Task 8).
2. **O Progresso em quatro partes, como o Stats do 1.4.6:** "Visão geral", "Corpo", "Levantamentos" e "Esforço", numa tela só que rola, com um `Picker` segmentado no topo que leva a cada parte (o `StatsIndex` do openGym).
   - **Visão geral:** os números, o total levantado, a sequência de semanas, a recuperação, o cardio da semana e a atividade do ano.
   - **Corpo:** o peso, as medidas e as fotos.
   - **Levantamentos:** os exercícios, os músculos, o nível de força e o equilíbrio estrutural.
   - **Esforço:** o esforço e o tempo por exercício. Sem o módulo de esforço, o tempo por exercício vai para "Levantamentos", como lá.
   - No fim de tudo, o relatório, "Seu mês" e "Seu ano".
   - Uma parte que o perfil desligou nos módulos do openGym (`S.modules`, pelo `isOn`) não aparece. A sequência só aparece com o módulo `motivation` ligado, como lá.
   - Os números contam só os exercícios que entram na progressão, pelo `countedS` do openGym, como o Stats.
   - A ordem dos cartões é fixa. Reordenar os cartões, como o openGym deixa, fica para depois (escolha 16).
   - Cada cartão é um `HexGlassCard` que abre a tela dele numa `NavigationStack` (Tasks 8 a 19).
3. **Os gráficos:** Swift Charts, num componente só, o `TrendChart`.
   - A linha fica no accent do tema, e a meta é tracejada (`RuleMark`).
   - Tocar e arrastar mostra o valor e a data (`chartXSelection`), e o eixo Y se inverte para o RIR.
   - O intervalo é um `Picker` segmentado da Apple: "1M", "3M", "1A" e "Tudo".
   - Todo gráfico tem os Audio Graphs do VoiceOver (`AXChartDescriptorRepresentable`), recurso nativo que o openGym não tem (Task 8).
4. **O peso, com várias pesagens por dia (o `weigh-ins.js` do 1.4.6):**
   - **A tela:** o valor do dia grande (`RollingNumber`), a diferença de 30 dias, o gráfico com a meta e o ritmo semanal com o corredor do openGym ("No ritmo", "Rápido demais", "Devagar", "Fora da faixa"). Embaixo, as semanas com a média e a diferença, e dentro de cada dia as pesagens com a hora.
   - **Registrar:** abre uma folha com a data (`DatePicker`), a hora (o `defaultTimeFor` do openGym), a entrada de carga do HexDesign (`LoadInput`, de 0,1 em 0,1) e as três últimas pesagens. Numa data passada, a hora começa na da primeira pesagem do dia, e uma pesagem na mesma hora corrige a que já existe, como o `addWeighIn`. Uma pesagem mais de 15 % longe da anterior pede confirmação (o `weighInOff`), com o texto que o openGym já tem.
   - **No Início:** o cartão do peso com a meta, como o Home do openGym.
   - **Apagar:** pelo deslizar da linha, com "Desfazer" por 5 segundos.
   - **O menu da tela:** a meta (`targetW`), o ritmo (`rateGoal`) e o valor do dia ("Primeira", "Média", "Última", o `bwDaily`), (Task 8).
5. **As medidas, como o 1.4.6:**
   - **A tela:** a medida escolhida (`Picker`, que abre na cintura, como lá), o último valor, a diferença para o anterior, o gráfico e o histórico.
   - **Registrar:** uma folha com um campo decimal por medida ligada. Uma data que já tem medição recusa uma nova e manda editar a que existe, e a edição pode mudar a data, como o 1.4.6. A folha tem na unidade de cada uma, a pressão arterial e o pulso quando ligados (com o aviso do `bpProblem`) e a nota.
   - **"Gerenciar medidas":** liga e desliga as medidas do openGym, cria, renomeia e apaga as suas, e escolhe a unidade de comprimento das medidas (cm ou in, o `measureUnit`, que não depende mais do kg ou lb do peso).
   - As regras de unidade são as do código do 1.4.6 (`lengthUnitOf`, `measurementUnit`, `customMeasurementUnits`). O parágrafo "Body measurements" do `CLAUDE.md` ficou para trás nesse ponto (Task 9).
6. **A atividade:** a grade de 53 semanas por 7 dias em Swift Charts (`RectangleMark`).
   - Quatro tons do accent, pelos quartis de todos os dias registrados, como o `components/Heatmap.jsx`. A grade termina no fim da semana de hoje.
   - A troca "Tempo" e "Volume" fica gravada no documento (`heatmapMetric`).
   - Tocar num dia com treino abre o detalhe do treino da fase 3 (#141). Tocar num dia sem treino não faz nada nesta frente: marcar o dia de descanso pelo calendário (`dayOverrideSheet`) é do plano da semana (Task 10).
7. **O progresso de um exercício:** a tela abre pelo cartão do Progresso (com a busca dos exercícios que já têm histórico) e pelo detalhe do exercício da fase 2 (o botão "Progresso"). Ela tem:
   - as métricas do openGym ("Melhor série", "Por série", "1RM estimado", "Esforço", "Máximo de repetições", "Relativo ao peso");
   - o gráfico e o melhor do período todo;
   - o nível de força do exercício, de Iniciante a Elite (o `strengthLevel`). Sem o sexo no perfil, ele usa a tabela masculina e avisa, como o openGym, com o botão "Sobre você"; sem pesagem perto da sessão, usa a mais próxima e avisa que é aproximado;
   - as últimas cinco sessões;
   - a calculadora de 1RM.

   A fórmula do 1RM fica nos Ajustes (`oneRmFormula`, com as fórmulas do `FORMULAS` e a "ponderada" do openGym), (Task 11).
8. **Os músculos, num cartão só, como o 1.4.6:** a tela "Músculos" tem três modos num `Picker`:
   - **"Volume":** as séries da semana de cada músculo contra a faixa dele (o `muscle-targets.js`), com o planejado como marca, e a faixa editável.
   - **"Recuperação":** "Cansados", "Recuperando" e "Prontos", cada músculo com a barra de fadiga e "Pronto em 18 h" (o `recoveryEtas`).
   - **"Força":** os músculos com a força estimada e os destreinados.

   Tocar num músculo abre o detalhe dele, com a força e os exercícios. A folha "Sobre você" grava o sexo e o ano de nascimento, que o nível de força usa, como o openGym. Enquanto a arte do corpo (#100 e #101) espera o `/decide 10`, tudo é lista; quando a #101 entrar, a Task 20 põe o corpo em cima (Tasks 12 e 20).
9. **O mapa muscular:** a arte do corpo da fase 2 (a base e as máscaras por região da #100, a `BodyFigureView` da #101), tingida pelo nível de cada músculo. Não usa os desenhos SVG do MuscleMap que o openGym usa (`body-paths.js`): o app tem um corpo só, o mesmo do detalhe do exercício e da primeira abertura. Os 21 músculos do modelo 2 do openGym (com as três cabeças do ombro e o latíssimo separado) viram regiões pelo `RegionCatalog` (Task 20).
10. **O Apple Health:** uma seção "Apple Health" nos Ajustes.
    - **O que grava, quando ligada:**
      - os treinos, como `HKWorkout` de fortalecimento tradicional, com as calorias ativas estimadas, como o 1.4.6;
      - as pesagens, uma amostra por pesagem;
      - além do openGym, a gordura corporal e a cintura das medidas, que o HealthKit tem.
    - **Os registros:** levam o prefixo `hexgym-` (seção 8.7). O treino usa o mesmo `hexgym-w-<id>` do Watch (fase 4). Antes de gravar, o iPhone procura o id em qualquer fonte que não seja o próprio app e, achando, deixa a cópia do Watch, que tem os batimentos (a regra `watchSaved` do openGym). Quando o Watch não mediu as calorias, o iPhone grava a estimativa nele, como lá.
    - **O que não vai:** o histórico de antes de ligar, o importado e o que o openGym já pode ter gravado não voltam ao Health (seção 8.12). Um treino importado nunca é gravado.
    - **O que lê:** ler o peso, os batimentos e a composição corporal (gordura e massa magra) são interruptores próprios, desligados por padrão. A composição lida fica no arquivo do Apple Health do aparelho, fora do documento, como o openGym, e aparece num cartão nas medidas (o `HealthBodyCard`).
    - **O aviso:** a tela avisa que quem usa o openGym gravando no Health também vê os treinos em dobro.

    (Tasks 6 e 14.)
11. **As fotos de progresso, como o 1.4.6:**
    - **Adicionar:** pelo `PhotosPicker` da Apple, até 20 de uma vez, cada foto com o seu dia (a data da biblioteca), ou pela câmera com a última foto em transparência por cima.
    - **Ver:** uma grade por mês.
    - **Comparar:** de 2 a 9 fotos lado a lado (o `compareRows`), com o deslizador entre duas e o zoom de pinça (o `ZOOM_MAX` do openGym).
    - **Onde ficam:** os arquivos no App Group, fora do documento, que guarda só a referência, como o openGym. Mandar as fotos ao servidor é um follow-up da frente A.

    (Task 15.)
12. **O relatório:** os intervalos do openGym (7 dias, 4 semanas, 3 meses e um período escolhido), montado numa página do app e exportado em PDF pelo `ImageRenderer`, com o `ShareLink` da Apple para salvar ou mandar. O PDF de desempenho é desta frente; o do plano é da frente A (Task 16).
13. **Antes do treino e a Siri:**
    - **Pesar antes do treino:** o ajuste é o `weighIn` do openGym. Um perfil novo começa desligado, e um perfil sem a chave começa ligado, como o `freshState` e o `DEF`. Ligado, e com o módulo `body` ligado, o "Começar treino" de um treino novo abre a folha da pesagem, com "Pular", no `WorkoutLauncher.start` da fase 3. O "Retomar" e a Siri começam sem a folha, como o `startFlow` do openGym, que só roda na tela.
    - **O peso do treino:** como o `startFlow`, o `bw` do treino é o peso que a pessoa acabou de digitar, e "Pular" deixa `bw: null`. O `start` do controlador da fase 3 (`session-controller.js`) grava o valor do dia, que com "Primeira" e outra pesagem antes no mesmo dia é outro. Como esta frente não muda `frontend/`, o motor ganha uma ação que grava o `bw` do treino ativo logo depois do `start` (Task 1), combinada com a fase 3.
    - **A Siri:** o atalho "Registrar peso no HexGym", com o valor, pela Siri e pelos Atalhos, no mesmo provedor de atalhos da fase 3. Ele grava direto pelo motor, com o id `siri-…`, como o `importPendingWeighIns` do openGym.

    É o que a escolha 12 da fase 3 deixou para a fase 5 (Task 17).
14. **A dica e as sessões de recuperação:** o cartão da dica do 1.4.6 ("descanso", "mais leve hoje", "dividir", "coberto", "esquecido", o `recoveryHint`) aparece no Início quando há dica, com "Agora não", que guarda o dia (`S.recoveryHintDay`), e um ajuste para desligar. As sessões de recuperação (sauna, gelo, massagem, mobilidade, caminhada) são registradas pela tela "Músculos", como o `RecoverySheet` (Task 18).
15. **Seu mês e Seu ano:** "Seu mês" e "Seu ano" do 1.4.6. "Seu ano" aparece de 1º de dezembro a 31 de janeiro, e qualquer ano passado pelo Progresso; "Seu mês" é o mês oferecido pelo `offeredMonth` e os anteriores.
    - Os cartões do `wrappedCards` e do `monthCards` aparecem em páginas que deslizam na horizontal (`TabView` em páginas), desenhados em SwiftUI no design system.
    - Os textos dos cartões que dizem "openGym" ("Your year in openGym") passam a dizer "HexGym", trocados pelo motor na leitura.
    - Cada cartão vira imagem pelo `ImageRenderer` para compartilhar.
    - O cartão de chamada aparece no Início na temporada.
    - O aviso local das 18 h fica para a fase 6, com os widgets.

    (Task 19.)
16. **O que fica fora desta frente:**
    - exportar o CSV do corpo e mandar as fotos ao servidor (frente A);
    - pesar pelo Watch e a sessão de treino do HealthKit no Watch (fase 4);
    - widgets do peso e da recuperação, e o aviso de "Seu ano" (fase 6);
    - o "explorador de músculos" do openGym (`/muscles`), que entra com o corpo, depois da Task 20;
    - a estante dos desafios (`ChallengesStatsCard`), que a frente C põe atrás do cartão do Início;
    - a tela que liga e desliga os módulos, da Task 7 da frente C. As telas desta frente perguntam ao motor (`isOn`) e respeitam o `S.modules`: as partes do Progresso, a sequência, a dica, "Seu ano" no Início e a pesagem antes do treino.

    Ficam também fora, propostos à sessão principal como follow-ups da fase 5, porque mudam o começo e o meio do treino ou são telas à parte:
    - o check-in diário antes do treino, com o "mais leve hoje" (`daily-form.js`, `S.dayForm`, e o cartão dele no Stats);
    - os esportes e os sinais vitais lidos do Health (`activities.js`, `vitals.js`), que também entram na fadiga;
    - o passo do peso por perfil (`weight-step.js`, `S.wstep`);
    - as Ferramentas do openGym (tabela de 1RM, carga por RPE, DOTS, IMC, gordura, ritmo; `views/Tools.jsx`) e o Diário, com todas as notas (`views/Journal.jsx`);
    - os lembretes de check-in das medidas (`CheckinReminder.jsx`), notificações locais que vão junto do lembrete do treino da frente C;
    - reordenar e esconder os cartões do Progresso (`Arranged`).

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3 e dos levantamentos de 07/12/2026.

- **Plataforma e Xcode:**
  - iOS 26 como mínimo, nada só do iOS 27.
  - Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido, nem num comando que só imprime o caminho.
  - Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`. Cada parte só passa se rodou pelo menos um teste, contado por um arquivo (regra da #44).
  - **A conta de cada Task:** toda Task diz quanto cada parte cresce, contando os testes que ela lista. A regra é um teste por função no XUnit do `swift test` e na parte `app`, um por `test` ou `it` no `node --test` e no Vitest, e um por meta no `engine-load.mjs`.
  - **Os casos gravados não contam:** o `RecordedCasesTests` é um teste por fuso que percorre todos os casos, e o `record-engine-cases --check` não conta teste.
  - **O PR:** a conta de partida é a do `develop` no começo da Task. O PR diz a de antes e a de depois e, se o número for outro, por quê. O QA confere a conta, não só o código de saída.
  - **Os testes que caem de vez em quando:** os testes de propriedade do openGym (`sync-merge.property.test.js`, `plates.property.test.js`) rodam de novo, e o PR diz se caíram. O `HexEngineTests.timersFireOnceAndCanBeCancelled` também, com a máquina carregada.
- **O código do openGym:** nenhum arquivo de `frontend/` muda nesta frente.
  - As contas que hoje vivem dentro das telas do openGym são copiadas para os módulos do HexEngine. Cada uma leva no comentário o arquivo e a função de onde veio, para o PR de sync com o openGym comparar (seção 8.11).
  - `cd frontend && npm test` continua verde.
- **O script do motor e a trava:**
  - **Gerar o script:** toda mudança em `apple/Packages/HexEngine/JS/` muda o script gerado. A Task roda `node scripts/build-hexgym-engine.mjs` e faz o commit do `hexengine.js.deflate` e do `hexengine.js.sha256` juntos.
  - **A trava:** só gera o script quem tem a trava única das sessões, a ref `refs/hexgym/trava-motor`.
    - Pegar com `git update-ref refs/hexgym/trava-motor "$(printf '%s\n' 'fase-5b: #<issue>, PR #<n>' | git hash-object -w --stdin)" ""`. Um erro quer dizer que outra sessão tem a trava.
    - Ver o dono com `git cat-file -p refs/hexgym/trava-motor`.
    - Soltar com `git update-ref -d refs/hexgym/trava-motor`, só depois do merge.
  - **A reserva do sync:** enquanto existir a ref `refs/hexgym/reserva-sync`, só a frente C pega a trava. A frente C faz o sync com o openGym e cria a reserva quando está pronta para gerar o motor do sync. Quem soltar a trava confere com `git show-ref refs/hexgym/reserva-sync` e, se a reserva existir, avisa a frente C.
  - **Com a trava ocupada:** a sessão segue numa Task de tela e tenta de novo no próximo passo natural, sem laço de espera.
  - Por isso as Tasks 1 a 7 vão uma de cada vez. Quem entra depois de outra sessão mexer no motor faz `git merge origin/develop` e gera o script de novo antes do QA.
- **Builds pesados e simuladores (regra das sessões de 07/12/2026):** no máximo dois builds pesados ao mesmo tempo na máquina.
  - **As vagas:** o `xcodebuild` (build ou test), o `swift build`, o `swift test` e as partes `packages` e `app` do `check.mjs` só rodam com uma das duas vagas.
    - Pegar com `git update-ref refs/hexgym/vaga-build-1 "$(printf '%s\n' 'fase-5b: #<issue>' | git hash-object -w --stdin)" ""`. Se falhar, a `vaga-build-2`.
    - Ver o dono com `git cat-file -p refs/hexgym/vaga-build-1`.
    - Soltar logo que o build acabar, com `git update-ref -d refs/hexgym/vaga-build-<n>`.
    - Com as duas ocupadas, a sessão faz outra coisa e tenta depois. A vaga vale só durante o build, e a trava do motor é à parte.
  - **O simulador:** liga só para o teste ou os prints e desliga logo depois (`xcrun simctl shutdown <udid>`).
  - **O Vitest:** numa rodada repetida, leva `--maxWorkers=4`.
  - **O `npm ci`:** só na worktree que vai rodar a parte que precisa dele.
  - **Worktree nova:** só com 6 GB livres em `df -g /System/Volumes/Data`, conferidos num comando antes e separado do que cria a worktree. No merge, saem a worktree, a branch local, o `apple/DerivedData`, os `.build` e o simulador.
  - **A parte `app`:** roda com o simulador da Task, por `HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs app` (a #168, em `develop` desde o PR #175). Um UDID que não serve dá erro com o motivo e não cai em outro aparelho.
- **Arquivos de todo mundo:** estes arquivos também mudam nas outras frentes e na fase 3:
  - o `Localizable.xcstrings` (toda Task de tela);
  - o `RootView.swift` (Tasks 8, 10, 14 e 17) e o `HomeView.swift` (Tasks 8, 18 e 19);
  - o `SettingsView.swift` (Tasks 11, 14, 17 e 18; a frente A cria a seção "Dados" no mesmo arquivo);
  - o `ProgressDestination.swift` (uma linha por Task de tela);
  - o `actions.js` e o `Actions.swift` (Tasks 1 a 4, 6 e 7);
  - o `project.pbxproj` e o `apple/Config/HexGym-Info.plist` (Tasks 14, 15 e 17; o lado do Watch é da fase 4);
  - o `engine-load.mjs` e o `engine-load.test.mjs` (Tasks 3 e 4).

  PRs pequenos, e `git merge origin/develop` antes do QA. Se o merge mudar o head, a revisão isolada roda de novo nele.
- **O motor:**
  - Um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal.
  - O Swift troca só texto JSON e modelos `Codable` pequenos, e o documento fica dentro do JS.
  - As leituras novas seguem o padrão do `workouts.js`. A função pura recebe o documento, o `runtime.js` ganha o invólucro que devolve texto JSON, e o par Swift fica numa `extension HexEngine` do seu arquivo.
  - Toda leitura que depende do dia recebe o `now` de fora.
  - Um valor fora do que a ação aceita lança `TypeError` e não muda nada.
- **Os ajustes:**
  - No Swift, cada ajuste novo é um caso do `enum SettingChange` (`Actions.swift`), levado pelo `EngineAction.setSetting(SettingChange)`.
  - No JS, é uma linha da tabela `SETTINGS` do `actions.js`, mais a chave no `settings()` do `actions.js` e no `DocumentSettings` do Swift.
  - Só uma Task do motor cria um ajuste. As Tasks de tela só chamam `.setSetting(.<caso>(…))`.
  - As chaves novas do `DocumentSettings` são opcionais no Swift, com o padrão do openGym aplicado na leitura. Assim os JSON e os inits dos testes que já existem (`OnboardingFlowTests`, `ActionsTests`) continuam valendo sem mudança.
- **O documento:**
  - Toda mudança passa pelo motor, com `draftOf` e `stampChange`, como o `update()` do `store/useStore.js`. As exclusões das listas que o openGym marca (`DEL_LISTS` do `sync-merge.js`: `bodyweight`, `measurements` e as outras) ficam em `S.deleted` pelo `stampDeletions`.
  - Uma pesagem apagada num dia que tem outras fica em `gone` dentro do dia, como o `removeWeighIn`.
  - O que o openGym apaga sem marca (um campo próprio de medida, o `removeCustom`) é apagado igual.
  - Nenhuma chave do documento se perde ao ler e gravar, e o HexGym não escreve `theme`, `accent` nem `lang`.
  - As fotos e o estado do Apple Health ficam fora do documento, como no openGym.
- **Unidades:**
  - **O peso do corpo:** fica na unidade do perfil, com 0,1.
  - **As cargas:** como no openGym.
  - **As medidas:** guardadas em cm, kg (com 0,001 kg), por cento (0 a 100) ou número puro.
    - O comprimento aparece em cm ou in pelo `lengthUnitOf` (o `measureUnit` do perfil, ou o kg/lb quando ele é nulo).
    - Os campos próprios ficam na unidade que eles escolheram, que não muda com o perfil. Um campo próprio antigo sem unidade fica em cm.
    - Cada leitura própria leva a sua unidade (o `normalizeMeasurementEntry`).
    - A pressão arterial (mmHg) e o pulso (bpm) nunca convertem.
  - **Trocar a unidade do perfil:** converte o peso, as pesagens do dia, a meta e o ritmo pelo `convertStateUnit` (o `settings.set unit` que o motor já tem), e não mexe nas medidas.
- **Desempenho (seção 8.13):**
  - Nenhuma leitura no `body` de uma `View`. A tela pede ao motor numa `Task`, guarda o resultado pela `revision` do `AppModel` e pelo dia, e mostra o último valor enquanto recalcula.
  - No `jsc` sem JIT, com os 1.040 treinos do `engine-load.mjs`, as metas novas são: o resumo do Progresso em 150 ms, um exercício em 100 ms e os músculos em 100 ms (Tasks 3 e 4).
  - O que só um iPhone de verdade mede vai para a lista do fim da fase.
- **Design system:** toda tela usa o HexDesign: `.hexFont`, `.buttonStyle(.hexPrimary)`, `HexGlassCard`, `hexSecondaryButton`, `HexSpacing`, `@Environment(\.hexPalette)`, `LoadInput`, `RollingNumber`, `SlantedSegments`, `RecordStamp` e `HexHaptic`.
  - Os componentes da Apple entram como vêm: `TabView`, `NavigationStack`, `List`, `Menu`, `Picker`, `DatePicker`, `Toggle`, `.sheet`, `.swipeActions`, `.alert`, `PhotosPicker`, `ShareLink`, `ContentUnavailableView` e Swift Charts.
  - Os números ficam em Barlow pelo `.hexFont`, com algarismos tabulares nos eixos e nos valores que mudam.
- **As pegadinhas do iOS 27 (fase 2):**
  - o `confirmationDialog` esconde o Cancelar: usar `.alert`;
  - o `.badge` toma o valor de acessibilidade do botão: usar um selo desenhado;
  - `.accessibilityElement(children: .ignore)` por fora de um `Button` tira a ativação pelo VoiceOver;
  - os traços de acessibilidade não chegam aos botões da barra do UIKit: usar o rótulo.
- **Acessibilidade:** toda tela funciona com:
  - Dynamic Type até AX5, sem nada cortado, com os cartões e os números empilhando;
  - o VoiceOver, com rótulo, valor e ação em cada controle, e cada gráfico com os Audio Graphs e um resumo falado (por exemplo, "Peso, 82,4 kg, 1,2 kg a menos em 30 dias");
  - Reduzir Movimento, Aumentar Contraste, Reduzir Transparência e Texto em Negrito.

  O alvo de toque tem pelo menos 44 pt. A cor nunca é a única pista: o estado da recuperação e o nível de força também vão em texto.
- **Mídias da Gym visual:** nenhuma entra no app, nos prints ou nos vídeos desta frente (seção 8.8).
  - Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações.
  - Nada maior que 180 px delas em lugar nenhum, e nada novo em `catalogue/media/`.
  - As fotos de progresso dos prints são imagens geradas pelo teste (formas e cores lisas), nunca foto de pessoa.
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova. Swift Charts, HealthKit e PhotosUI são da Apple.
- **Texto para o usuário:**
  - Simples e humano, sem travessão.
  - Português do Brasil e inglês no catálogo do app (`apple/HexGym/Localizable.xcstrings`).
  - Os nomes dos músculos, das medidas, das fórmulas, dos níveis de força e os textos que o openGym já tem vêm do motor, nos 20 idiomas.
  - Os nomes da Apple ficam na grafia da Apple: iPhone, Apple Watch, Apple Health, Saúde, Siri, Atalhos, VoiceOver, Dynamic Type, Audio Graphs.
- **Prints e vídeo dos PRs:**
  - Ficam em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, e aparecem no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`.
  - Cada implementador e cada QA cria o seu simulador (`xcrun simctl create "HexGym-<issue>" <tipo do iPhone 18 Pro> <runtime do iOS 27>`) e apaga no fim, sem usar nem desligar o de outra sessão.
  - Os prints saem com `xcrun simctl io <udid> screenshot`. O vídeo sai com `xcrun simctl io <udid> recordVideo --codec h264`, até 15 s e menos de 5 MB.
  - Toda Task de tela tem print em tamanho padrão e em AX5. Nunca um aparelho físico.
- **Abrir o app num estado, para prints e testes:** argumentos de lançamento, como os das fases 1 a 3. A Task 8 cria:
  - `-HexGymTab progresso`;
  - `-HexGymProgress <rota>`, que abre a tela da rota dentro da aba: `peso`, `medidas`, `exercicio:<id>`, `musculos`, `musculo:<slug>`, `esforco`, `equilibrio`, `fotos`, `relatorio`, `ano:<ano>`;
  - `-HexGymSheet <nome>`, que abre uma folha: `pesar`, `medir`, `gerenciar-medidas`, `sobre-voce`, `recuperacao`, `sequencia` (Task 10) e `pesar-antes` (Task 17);
  - `-HexGymHealthState <estado>`, só no build Debug, que finge o estado do Apple Health nos Ajustes: `desligado`, `ligado`, `sem-permissao`, `erro` (Task 14);
  - o documento preparado `corpo`.

  Com os Ajustes numa folha, os argumentos que já abrem os Ajustes (`-HexGymTab ajustes`, `-HexGymSettingsOpen <rota>`, `-HexGymGallery YES`, e o `-HexGymSettingsRoute <rota>` que a frente C cria) abrem o Início com a folha dos Ajustes e empurram a rota dentro dela.

  O QA não toca no simulador: ele confere por esses argumentos e pelos documentos preparados.
- **O que só um iPhone de verdade prova:** o Apple Health (a permissão, os treinos, as pesagens e as calorias no app Saúde, e a leitura do peso, dos batimentos e da composição), a Siri por voz, a câmera, as fotos da biblioteca do aparelho, os Audio Graphs falados, o desempenho com um histórico grande e o gráfico a 120 Hz. Cada Task diz o que ficou para o aparelho. A lista vai para a versão da fase 5, que junta as três frentes e fica com a sessão principal.
- **Os testes do app:** a parte `app` do `check.mjs` roda o alvo `HexGymTests` (Swift Testing). A lógica de tela que dá para provar sem tela (textos, ordem, decisões, a fala do VoiceOver) vai num tipo pequeno testado ali. O que só a tela prova vai nos prints.
- **Frentes e fases ao mesmo tempo:**
  - Correm junto a fase 3 (as Tasks de tela que faltam, da #138 à #145), a fase 4 e as frentes A e C da fase 5, cada uma com a sua sessão.
  - Uma Task que precise mexer num arquivo que um PR aberto de outra sessão mexe espera o merge dele ou faz o merge de `develop` antes do QA.
  - Todo `gh issue list` desta frente leva `--milestone "Fase 5: O resto do openGym"` e a etiqueta da frente, `frente-b`.
  - Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`).
  - Todo `gh` leva `-R lipedesign/HexGym`.
  - Todo comando que escreve no GitHub (`gh`, `git push`, os scripts do relentless) começa com `export GH_TOKEN="$(gh auth token --user lipedesign)";` no mesmo comando, sem imprimir o token, porque a conta ativa do `gh` nesta máquina pode ser outra. Ninguém troca a conta global nem faz login.
  - Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem acompanha o corpo e os números. Cada linha ganhou um teste na Task dona do código.

1. **A unidade trocada no meio:** um perfil em kg com pesagens, meta e ritmo em kg, medidas em cm (sem `measureUnit`) e um campo próprio em kg passa para lb.
   - O peso, as pesagens, a meta e o ritmo aparecem em lb, e as medidas do openGym em in.
   - O campo próprio continua em kg, e os valores guardados das medidas não mudam.
   - Com `measureUnit: 'cm'`, as medidas ficam em cm mesmo no perfil em lb.
   - Um valor de 0,1 lb num campo em lb vai e volta sem perder (os 0,001 kg).

   Testes nas Tasks 1, 2 e 9.
2. **O dia, a hora e o fuso:**
   - Duas pesagens no mesmo dia, às 07:10 e às 21:40, dão o valor do dia pela regra do perfil (primeira, média ou última).
   - Uma pesagem lançada para ontem fica no dia de ontem, na hora padrão do openGym. Num dia que já tem pesagem, a hora começa na da primeira, e uma pesagem na mesma hora corrige a que existe.
   - Uma medida registrada às 23h50 fica no dia certo.
   - A semana começa no dia do perfil (`weekStart`).
   - A data do Apple Health no formato "2024-01-15 07:30:00 +0100" dá o mesmo dia no Node e no JavaScriptCore.
   - Os casos gravados rodam nos três fusos do `check.mjs`. A hora exata (`t`) que o JavaScriptCore não lê do texto do Apple Health fica fora da comparação.

   Testes nas Tasks 1, 2, 3 e 5.
3. **O pouco e o nada:**
   - nenhuma pesagem: o ritmo diz que faltam pesagens;
   - uma pesagem só: o gráfico com um ponto;
   - um exercício com uma sessão só: o intervalo curto do openGym, fora de "Tudo";
   - nenhum esforço registrado: a parte "Esforço" some;
   - nenhum treino: todos os músculos prontos, a força em "sem dados" e nenhuma dica;
   - sem sexo: o nível de força usa a tabela masculina e avisa, com o botão "Sobre você";
   - sem pesagem perto da sessão: o nível usa a mais próxima e diz que é aproximado; sem pesagem nenhuma, o nível some;
   - todas as medidas desligadas;
   - um campo próprio sem valor;
   - o relatório de um período vazio;
   - um ano sem treino em "Seu ano".

   Testes nas Tasks 1 a 4, 7 e 8 a 19.
4. **Apagar e não voltar:**
   - Apagar a única pesagem de um dia ou uma medição deixa a marca em `S.deleted`.
   - Apagar uma de duas pesagens do dia deixa a marca em `gone`.
   - O "Desfazer" devolve o mesmo registro, e ele continua lá depois de uma sincronização (o `restoreWeighIn` carimba o agora).
   - O Apple Health tira só o registro `hexgym-` apagado, nunca o que o openGym ou o Watch gravaram, e nunca lê de volta o que o próprio app gravou. Um dia apagado com duas pesagens tira as duas.
   - Um treino que o Watch já salvou não é gravado de novo pelo iPhone, e um treino do próprio iPhone que mudou é gravado de novo.

   Testes nas Tasks 1, 2, 6, 8, 14 e 15.
5. **O histórico grande:**
   - Com os 1.040 treinos do `engine-load.mjs`, o resumo, um exercício e os músculos ficam nas metas.
   - O app não chama o motor de novo a cada redesenho (o cache pela `revision` e pelo dia).
   - Abrir o Progresso depois de um treino mostra os números novos.

   Testes nas Tasks 3, 4, 8 e 10.

## Mapa dos arquivos

```
apple/Packages/HexEngine/JS/
  weight.js, weight.test.mjs             o peso e as pesagens (Task 1)
  measure.js, measure.test.mjs           as medidas (Task 2)
  numbers.js, numbers.test.mjs           o resumo, a sequência, o cardio, a atividade, os exercícios,
                                         o esforço, o tempo, o equilíbrio estrutural e o relatório (Task 3)
  readiness.js, readiness.test.mjs       os músculos, a recuperação, a força e a dica (Task 4)
  outside.js, outside.test.mjs           o Apple Health e as fotos de progresso (Task 6)
  year.js, year.test.mjs                 "Seu mês" e "Seu ano" (Task 7)
apple/Packages/HexEngine/Sources/HexEngine/
  Weight.swift, Measure.swift, Numbers.swift, Readiness.swift, Outside.swift, Year.swift
apple/HexGym/
  Progress/                              a aba, as partes, o cache e as rotas (Tasks 8 e 10)
  Progress/Charts/                       TrendChart, RangePicker, ActivityHeatmap (Tasks 8 e 10)
  Body/                                  o peso (Task 8), as medidas (Task 9), as fotos (Task 15)
  Numbers/                               o exercício (Task 11), o esforço e o equilíbrio (Task 13)
  Muscles/                               os músculos (Task 12), a recuperação (Task 18), o corpo (Task 20)
  Health/                                o Apple Health (Task 14)
  Report/                                o relatório (Task 16)
  Year/                                  "Seu mês" e "Seu ano" (Task 19), nos arquivos Story*
  Intents/LogWeightIntent.swift          registrar o peso pela Siri (Task 17)
apple/HexGymTests/                       um arquivo por assunto
docs/hexgym/prints/<issue>/              os prints e os vídeos dos PRs
```

**Arquivos de antes que mudam:**
- No motor:
  - `apple/Packages/HexEngine/JS/runtime.js` e `actions.js` (Tasks 1 a 4, 6 e 7);
  - `Actions.swift` (Tasks 1 a 4, 6 e 7);
  - `scripts/hexgym/engine-load.mjs` e `engine-load.test.mjs` (Tasks 3 e 4);
  - `scripts/hexgym/engine-cases.mjs` (Tasks 1, 2 e 5).
- No app:
  - `apple/HexGym/RootView.swift` (Tasks 8, 10, 14 e 17);
  - `Home/HomeView.swift` (Tasks 8, 18 e 19);
  - `Body/MeasurementsView.swift`, da Task 9, onde a Task 14 põe o cartão da composição do Apple Health;
  - `Fixtures/FixtureDocuments.swift` (Task 8);
  - `Library/ExerciseDetailView.swift` (Task 11);
  - `Settings/SettingsView.swift` (Tasks 11, 14, 17 e 18);
  - `History/WorkoutDetailView.swift` da #141, que as Tasks 10 e 11 abrem;
  - `Workout/WorkoutView.swift` (o `WorkoutLauncher.start`, Task 17);
  - o provedor de atalhos da #144 e o `AppShortcuts.xcstrings` dele (Task 17);
  - `apple/HexGym/Localizable.xcstrings`, em toda Task de tela.
- Na configuração:
  - `apple/Config/HexGym-Info.plist`, o `InfoPlist.xcstrings` novo e `apple/Config/HexGym.entitlements` (Tasks 14 e 15);
  - `apple/HexGym.xcodeproj/project.pbxproj` (Tasks 14, 15 e 17).

## Ordem, trilhas e dependências

| Task | O que entrega | Trilha | Depende de |
|---|---|---|---|
| 1 | O peso no motor | motor | #166 |
| 2 | As medidas no motor | motor | 1 |
| 3 | Os números no motor | motor | 1 |
| 4 | Os músculos e a recuperação no motor | motor | 3 |
| 5 | A importação do Apple Health no motor (#27) | motor | #166 |
| 6 | O Apple Health e as fotos no motor | motor | 2, 3 |
| 7 | "Seu mês" e "Seu ano" no motor | motor | 3 |
| 8 | A aba Progresso e o peso | telas | 1, #141 |
| 9 | As medidas | telas | 2, 8 |
| 10 | A visão geral: os números, a sequência, o cardio e a atividade | telas | 3, 8, #141 |
| 11 | O progresso de um exercício e o nível de força | telas | 4, 8, #141 |
| 12 | Os músculos: o volume da semana, a recuperação e a força | telas | 4, 8 |
| 13 | O esforço, o tempo por exercício e o equilíbrio estrutural | telas | 3, 8 |
| 14 | O Apple Health | telas | 6, 9 |
| 15 | As fotos de progresso | telas | 6, 8, 10 |
| 16 | O relatório | telas | 10 |
| 17 | Pesar antes do treino e registrar o peso pela Siri | telas | 8, #144 |
| 18 | A dica e as sessões de recuperação | telas | 12 |
| 19 | "Seu mês" e "Seu ano" | telas | 7, 10 |
| 20 | O mapa muscular | telas | 12, #101 |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-5b-corpo-e-numeros.md, Task N`.
- **O modelo:** as issues saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`motor`, `design-system`, `acessibilidade`), a `frente-b` e `state:todo`.
- **O corpo:** o critério de aceite de cada Task vai copiado no corpo, porque o revisor isolado só lê o corpo, junto com a marca das escolhas recomendadas.
- **O quadro:** cada uma vira sub-issue do épico da frente e entra no Project 6.
- **A #27:** já existe e vira a issue da Task 5.
- **Os números:** nas linhas `Depende de:`, o número da Task vira o da issue.

**Duas trilhas.**
- **O motor (Tasks 1 a 7):** muda só `apple/Packages/HexEngine/` e os dois scripts do motor. Vai uma Task de cada vez, com a trava, e começa quando a #166 entrar.
- **As telas (Tasks 8 a 20):** mudam só `apple/HexGym/`, `apple/HexGymTests/`, `apple/Config/` e o pbxproj. Começam quando a Task 1 e a #141 entrarem.
- **Os implementadores:** a sessão da frente roda um implementador por vez. Um segundo, para a outra trilha, roda pela sessão principal, com o briefing completo (worktree, branch, issue, o que fazer, o que não tocar e o simulador). O QA, a revisão e o merge ficam com a sessão da frente.
- **A ordem de partida:** 1; depois 2 e 8 juntas; 3 e 9; 4 e 10; 5, 6 e 7 entre as telas 11 a 15; o resto das telas na ordem da tabela.
- **O que espera:** a Task 17 espera a #144 da fase 3, porque o provedor de atalhos é um só no app. A Task 20 espera a #101, que espera o `/decide 10` do founder.

Ficam fora desta frente, de propósito: o que a escolha 16 lista; a versão da fase 5, que junta as três frentes e fica com a sessão principal; as mídias da Gym visual (seção 8.8); o modo claro.

---

### Task 1: O peso no motor

**Depende de:** a #166 (o sync com o openGym 1.4.6).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 4 e o `weighIn` e o peso do treino da escolha 13.

**Files:**
- Create: `apple/Packages/HexEngine/JS/weight.js`, `weight.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Weight.swift`, `Tests/HexEngineTests/WeightTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas; `weighIn` e `bwDaily` no `SETTINGS` e no `settings()`), `Actions.swift` (os casos novos, `SettingChange.weighIn(Bool)` e `.bwDaily(String)`, com o booleano no `JSONValue`, e as duas chaves opcionais no `DocumentSettings`), `scripts/hexgym/engine-cases.mjs` (um caso), o script do motor gerado e os casos gravados

**Interfaces:**
- **Consumes:** nenhuma destas funções do lib muda.
  - Do `weigh-ins.js`: `addWeighIn`, `removeWeighIn`, `restoreWeighIn`, `editWeighIn`, `settleDay`, `readingsOf`, `dailyValue`, `dailyModeOf`, `defaultTimeFor`, `newReadingId`, `DAILY_MODES`.
  - Do `weigh-in-check.js`: `weighInOff`.
  - Do `bodyweight.js`: `weeklyWeights`, `weighInAt`, `weightRate`, `rateCorridor`, `rateStatus`, `bodyweightAt`.
  - Do `format.js`: `weekStartOf`, `isoOf`.
  - Do `modules.js`: `isOn`.
  - O `t` do `i18n-core.js`.
- **Produces, no JS:** em `weight.js` e pelo `runtime.js`.
  - `bodyweight(S, { range, now })` devolve:
    `{ unit, max, daily, latest: { d, w, t } | null, delta30, points: [{ t, d, y }], weeks: [{ key, avg, n, delta, days: [{ d, w, readings: [{ id, at, w, src }] }] }], goal, goalText: { kind: 'gain' | 'lose' | 'reached', by } | null, rate: { enough, n, perWeek, pct, status }, rateGoal, corridor: { lo, hi } | null, homeCard }`
    - `range` em dias, com 0 para tudo.
    - Os pontos vêm um por dia, pelo `weighInAt`. As semanas vêm do `weeklyWeights`, com o `weekStartOf(S)`, e as leituras pelo `readingsOf`.
    - O `status` do ritmo é o do `rateStatus`: `'in'`, `'fast'`, `'slow'`, `'off'` (só com `dir: 'hold'`) ou `null` (sem corredor ou sem `enough`).
    - O `delta30` e o `max` (700 kg ou 1.500 lb) são os do card de peso do `Stats.jsx` e do `BwSheet` do `sheets.jsx`. O `goalText` é o do cartão de peso do `Home.jsx` (linhas 305 a 311). Os três vão copiados, com a fonte no comentário.
    - O `daily` é o `dailyModeOf(S)`.
    - O `homeCard` é o `isOn(S, 'body')`: o cartão do peso no Início aparece com o módulo ligado, mesmo sem pesagem (o estado vazio do `Home.jsx`).
  - `weighInForm(S, { d, now })` devolve `{ d, at, last3: [{ d, at, w }], start }`: a hora padrão (`defaultTimeFor`, que num dia com pesagem dá a hora da primeira), as três últimas pesagens e o valor inicial da folha.
  - `weighInBeforeWorkout(S)` devolve `S.weighIn !== false && isOn(S, 'body')`, a condição do `startFlow` do `sheets.jsx` (linha 4092) para abrir a folha antes do treino.
  - `weighInCheck(S, { w })` devolve `{ off: Boolean, last, text }`, pelo `weighInOff` contra a última pesagem, com o texto que o openGym já tem ("{0} is more than 15% off your last weigh-in, {1}.") pelo `t`.
- **Produces, as ações novas no `actions.js`:**
  - `weighIn.add { d, at, w, id }`: o `addWeighIn` com o `dailyModeOf(S)`. `w` fica na unidade do perfil, maior que 0 e até o `max`, a 0,1. `d` é uma data válida até hoje, e `at` vem em "HH:MM" ou `null`; um `at` nulo recebe o `defaultTimeFor(S, d, hoje, now)` antes do `addWeighIn`, que guarda o `at` como vem. O `id` vem do Swift. Uma pesagem no mesmo dia e na mesma hora de outra corrige a que existe, como o `addWeighIn`.
  - `weighIn.edit { d, id, to: { d, at, w } }`: o `editWeighIn`.
  - `weighIn.remove { d, id }` devolve `result: { undo }`: o `removeWeighIn`, que devolve o `undo` com a leitura e, quando ela era a última, o dia inteiro. Num dia com outras, a leitura fica em `gone`; a última do dia tira o dia, com a marca em `S.deleted.bodyweight`. Um id que não existe lança.
  - `weighIn.restore { undo }`: o `restoreWeighIn`, que devolve a pesagem com o carimbo de agora, para ela não perder para o próprio `gone` numa sincronização (o `settleDay`).
  - `goal.set { targetW }`: um número na unidade do perfil, ou `null`.
  - `rateGoal.set { rateGoal }`: `{ dir: 'lose' | 'gain' | 'hold', by: '%' | 'w', lo, hi }`, ou `null`. Aceita o que o `rateCorridor` aceita e lança com o resto, como o `RateGoalSheet` (`components/WeightRate.jsx`), que não exige `lo <= hi`.
  - `workoutBw.set { bw }`: grava o `bw` do treino ativo (`S.active.bw`), um número na unidade do perfil ou `null`. Sem treino ativo, ou na edição de um treino salvo (o `editingWorkoutId` que o `runningOf` do `session.js` olha), lança. É o que a Task 17 chama logo depois do `start` do controlador da fase 3, para o `bw` ser o peso digitado na folha, ou `null` com "Pular", como o `startFlow` do openGym.
  - `settings.set` passa a aceitar `weighIn` (um booleano) e `bwDaily` (`'first'`, `'avg'` ou `'last'`). Trocar o `bwDaily` recalcula o `w` de cada dia pelo `settleDay`, como o openGym faz ao trocar o ajuste.
- **Produces, no Swift:** em `Weight.swift`.
  - Os tipos `BodyweightSummary`, `WeighInDay`, `WeighInReading`, `WeightWeek`, `WeightRate`, `RateGoal`, `WeighInForm`, `WeighInCheck` e `WeighInUndo` (`Codable`, `Sendable`; o `WeighInUndo` é o JSON do `undo`, guardado como veio).
  - As leituras `func bodyweight(range: Int, now: Date) throws -> BodyweightSummary`, `func weighInForm(day: String, now: Date) throws -> WeighInForm`, `func weighInBeforeWorkout() throws -> Bool` e `func weighInCheck(weight: Double) throws -> WeighInCheck`.
  - Os casos `EngineAction.addWeighIn(day:at:weight:id:)`, `.editWeighIn(day:id:to:)`, `.removeWeighIn(day:id:)` (o resultado traz o `WeighInUndo`), `.restoreWeighIn(undo:)`, `.setWeightGoal(Double?)`, `.setRateGoal(RateGoal?)` e `.setWorkoutBw(Double?)`.
  - `SettingChange.weighIn(Bool)` e `.bwDaily(String)`.
  - `DocumentSettings.weighIn: Bool?`, lido como `true` sem a chave, como o `DEF`, e `.bwDaily: String?`, lido como `'first'`.

- [ ] **Step 1: Write the failing tests** em `weight.test.mjs`, 13 testes, com documentos montados no teste:
  1. `bodyweight` sem pesagem dá `latest: null`, `points: []`, `weeks: []` e `rate.enough: false`.
  2. Com pesagens de 60 dias, os pontos do intervalo de 30 dias são um por dia, as semanas começam no `weekStart` do perfil e o `delta30` é o do openGym.
  3. Duas pesagens no mesmo dia (07:10 e 21:40) dão o valor do dia pela primeira, pela média e pela última, conforme o `bwDaily`, e as duas aparecem em `readings` (Foco da revisão 2).
  4. O ritmo com 6 pesagens em 14 dias tem `enough: true` e `status: 'in'` dentro do corredor; fora dele, com uma meta `lose`, dá `'fast'` ou `'slow'`, e com uma meta `hold` dá `'off'`. Sem meta, o `status` é `null`.
  5. `weighIn.add` arredonda a 0,1. Ele lança com 0, com mais que o `max`, com data inválida e com data futura. Uma pesagem para ontem sem hora fica no dia de ontem, com a hora do `defaultTimeFor`.
  6. Num dia passado com uma pesagem às 07:10, o `weighInForm` dá `at: '07:10'`, e um `weighIn.add` às 07:10 corrige essa pesagem em vez de criar outra (Foco da revisão 2).
  7. `weighIn.remove` de uma de duas pesagens deixa a marca em `gone` do dia. O da única tira o dia, com a marca em `S.deleted.bodyweight` (Foco da revisão 4).
  8. `weighIn.restore` com o `undo` do `weighIn.remove` devolve a mesma pesagem, e o dia passado pelo `settleDay` ainda a tem, nos dois casos do teste 7 (Foco da revisão 4).
  9. `weighIn.edit` muda a hora e o valor de uma pesagem e recalcula o valor do dia.
  10. `weighInCheck` dá `off: true` com 20 % a mais que a última pesagem, com o texto do openGym, e `false` com 5 %.
  11. `goal.set` e `rateGoal.set` gravam, e `rateGoal.set` lança com `dir` desconhecido e com um corredor que o `rateCorridor` recusa. `workoutBw.set` grava no treino ativo e lança sem treino ativo.
  12. Trocar a unidade do perfil de kg para lb pelo `settings.set unit` converte as pesagens, as leituras de cada dia, a meta e o ritmo, e não mexe em `S.measurements` (Foco da revisão 1).
  13. `settings.set` aceita `weighIn` e `bwDaily`, e lança com `bwDaily: 'meio'`. O `settings()` traz o `weighIn` (`true` sem a chave) e o `bwDaily`. Com o módulo `body` desligado, o `homeCard` e o `weighInBeforeWorkout` dão `false`; com `weighIn: false`, o `weighInBeforeWorkout` também.

  Em `WeightTests.swift`, 2 testes:
  - o resumo do peso e a folha decodificam no JavaScriptCore;
  - `addWeighIn`, `removeWeighIn` seguido de `restoreWeighIn` com o undo do resultado, e `.setSetting(.weighIn(false))` mudam o documento.

  Em `engine-cases.mjs`, 1 caso novo, com as funções do lib (os casos chamam módulos de `frontend/src/lib`, não os módulos do HexEngine): o `weigh-ins.js#addWeighIn` com duas pesagens no mesmo dia, com o `t` e o `id` passados nos argumentos (sem eles, o `Date.now()` e o `newReadingId` mudam a cada gravação), o `weigh-ins.js#dailyValue` nos três modos e o `bodyweight.js#weeklyWeights`, nos três fusos (Foco da revisão 2).
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/weight.test.mjs` e o comando do pacote do HexEngine com `--filter WeightTests`. Expected: falham.
- [ ] **Step 3: Implement** o `weight.js`, os invólucros do `runtime.js`, as ações, os ajustes e o `Weight.swift`.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/record-engine-cases.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `engine` cresce 13 e a `packages` cresce 2.
- [ ] **Step 5: Commit** "O peso no motor: as pesagens do dia, a meta e o ritmo".

---

### Task 2: As medidas no motor

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 5.

**Files:**
- Create: `apple/Packages/HexEngine/JS/measure.js`, `measure.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Measure.swift`, `Tests/HexEngineTests/MeasureTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas; `measureUnit` no `SETTINGS` e no `settings()`), `Actions.swift` (os casos novos, `SettingChange.measureUnit(String?)` e a chave opcional no `DocumentSettings`), `scripts/hexgym/engine-cases.mjs` (um caso), o script do motor gerado e os casos gravados

**Interfaces:**
- **Consumes:** do `measurements.js`, nenhuma destas funções muda: `MEASUREMENT_FIELDS`, `DEFAULT_MEASUREMENT_KEYS`, `CUSTOM_MEASUREMENT_UNITS`, `MEASUREMENT_NOTE_MAX`, `BP_KEY`, `pairKeys`, `builtinUnit`, `lengthUnitOf`, `measurementUnit`, `toMeasurementDisplay`, `fromMeasurementDisplay`, `customMeasurementUnits`, `normalizeMeasurementEntry`, `normalizeMeasurementsState`, `measurementValue`, `enabledMeasurementFields`, `measurementSeries`, `latestMeasurement`, `measurementEntryHasValues`, `sameMeasurementKind`, `zeroIsReading`, `measurementUnitLabel`, `inMeasurementRange`, `bpOf`, `bpText`, `bpSeries`, `bpProblem`.
- **Produces, no JS:** em `measure.js`.
  - `measurements(S, { key, range, now })` devolve:
    `{ lengthUnit, fields: [{ key, name, unit, unitLabel, custom, enabled, hasData, pair }], available, key, latest: { d, y, text } | null, previous: { d, y } | null, delta, points: [{ t, d, y, y2 }], entries: [{ d, count, note, preview: [{ key, name, text }] }] }`
    - O `available` é o da tela de medidas do 1.4.6: as medidas ligadas mais as que têm dado.
    - Sem `key`, vale a cintura quando está em `available`, se não a primeira, como o `Measurements.jsx` (linha 281). Para a pressão arterial, `key` é o `BP_KEY` e os pontos trazem `y` (sistólica) e `y2` (diastólica), pelo `bpSeries`.
    - O `delta`, o `count` e o `preview` (três campos) vêm do `views/Measurements.jsx`, copiados com a fonte no comentário.
  - `measurementEntry(S, d)` devolve `null` ou `{ d, values: { [key]: número na unidade de mostrar | null }, note }`, para a folha de editar.
- **Produces, as ações novas:** como o `views/Measurements.jsx` do 1.4.6.
  - `measurement.save { d, from, values, note }`:
    - Uma data válida até hoje. Um registro por data.
    - Sem `from`, é uma medição nova: numa data que já tem medição, lança com o texto do openGym ("That date already has measurements. Edit it instead.").
    - Com `from`, edita a medição de `from` e pode mudar a data para `d`; uma `d` que já tem outra medição lança com o mesmo texto.
    - Cada valor dentro do `inMeasurementRange`, convertido da unidade de mostrar para a guardada pelo `fromMeasurementDisplay`. Os campos próprios usam a unidade deles, e o kg tem 0,001.
    - `null` tira o campo. A nota tem até `MEASUREMENT_NOTE_MAX`. A pressão arterial passa pelo `bpProblem` e lança com o problema que ele der. No fim, roda o `normalizeMeasurementsState`.
    - Sem nenhum valor e sem nota, lança.
  - `measurement.delete { d }`: tira o registro, com a marca em `S.deleted.measurements`.
  - `measurementField.set { key, enabled }`:
    - Liga ou desliga uma medida do openGym em `S.measurementEnabled`. O `null` vira a lista padrão antes.
    - O `BP_KEY` liga e desliga as três chaves do par: `bpSys`, `bpDia` e `pulse`.
  - `customMeasurement.add { id, name, unit }`: o nome sai sem espaço nas pontas, com até 60 letras. Não pode estar vazio, nem repetir outro campo próprio ou uma medida padrão (a mensagem do openGym). O `id` vem do Swift.
  - `customMeasurement.rename { id, name }`: com as mesmas regras do nome. O `normalizeMeasurementsState` passa o nome novo às leituras; o nome guardado na leitura só vale quando a definição do campo não existe, como o 1.4.6.
  - `customMeasurement.setUnit { id, unit }`: com valores gravados, a unidade só troca dentro do mesmo tipo (`customMeasurementUnits`). Os valores guardados não mudam.
  - `customMeasurement.delete { id }`: o `removeCustom` do 1.4.6. Tira o campo e os valores dele das medições, sem marca em `S.deleted`, como lá.
  - `settings.set` passa a aceitar `measureUnit` (`'cm'`, `'in'` ou `null`).
- **Produces, no Swift:** em `Measure.swift`.
  - Os tipos `MeasurementsSummary`, `MeasurementField`, `MeasurementEntrySummary` e `MeasurementForm`.
  - As leituras `func measurements(key: String?, range: Int, now: Date) throws -> MeasurementsSummary` e `func measurementEntry(day: String) throws -> MeasurementForm?`.
  - Os casos `EngineAction.saveMeasurement(day:from:values:note:)`, `.deleteMeasurement(day:)`, `.setMeasurementField(key:enabled:)`, `.addCustomMeasurement(id:name:unit:)`, `.renameCustomMeasurement(id:name:)`, `.setCustomMeasurementUnit(id:unit:)` e `.deleteCustomMeasurement(id:)`.
  - `SettingChange.measureUnit(String?)` e `DocumentSettings.measureUnit: String?`.

- [ ] **Step 1: Write the failing tests** em `measure.test.mjs`, 10 testes:
  1. `measurements` sem nada dá as medidas padrão em `fields`, `available` igual às ligadas, a cintura como `key` e nenhum ponto (Foco da revisão 3).
  2. Num perfil em lb sem `measureUnit`, a cintura gravada em cm aparece em in. Com `measureUnit: 'cm'`, aparece em cm. O campo próprio em kg continua em kg (Foco da revisão 1).
  3. `measurement.save` de 0,1 lb num campo em lb volta 0,1 lb, o valor guardado em kg tem 0,001, e cada leitura própria leva a sua `unit`.
  4. `measurement.save` sem `from` numa data ocupada lança com o texto do openGym; com `from` edita e muda a data; lança com 101 % e com um valor fora do `inMeasurementRange`; e `null` tira o campo.
  5. Uma medida salva com o `d` de hoje às 23h50 locais fica no dia de hoje nos três fusos (Foco da revisão 2).
  6. `measurement.delete` deixa a marca em `S.deleted.measurements` (Foco da revisão 4).
  7. A pressão arterial: `measurementField.set` com o `BP_KEY` liga as três chaves do par (sistólica, diastólica e pulso). Salvar 150 sem a diastólica, 80 sobre 120, 300 sobre 95 e o pulso 20 lança, cada um com o problema do `bpProblem`. 150 sobre 95 grava e não converte num perfil em lb.
  8. `customMeasurement.add` recusa um nome vazio, um de 61 letras, um repetido e o nome de uma medida padrão. `customMeasurement.rename` troca o nome do campo e o das leituras.
  9. `customMeasurement.setUnit`, com valores gravados, troca cm por in e recusa cm por kg. `customMeasurement.delete` tira o campo e os valores dele.
  10. `settings.set` aceita `measureUnit` `'in'` e `null`, e lança com `'mm'`.

  Em `MeasureTests.swift`, 2 testes:
  - o resumo das medidas e a folha decodificam no JavaScriptCore;
  - `saveMeasurement` e `.setSetting(.measureUnit("cm"))` mudam o documento.

  Em `engine-cases.mjs`, 1 caso novo: o `measurements.js#measurementSeries` de 30 dias, nos três fusos.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/measure.test.mjs` e o comando do pacote com `--filter MeasureTests`. Expected: falham.
- [ ] **Step 3: Implement** o `measure.js`, os invólucros, as ações, o ajuste e o `Measure.swift`.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/record-engine-cases.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `engine` cresce 10 e a `packages` cresce 2.
- [ ] **Step 5: Commit** "As medidas no motor".

---

### Task 3: Os números no motor

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 6, 7 e 12.

**Files:**
- Create: `apple/Packages/HexEngine/JS/numbers.js`, `numbers.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Numbers.swift`, `Tests/HexEngineTests/NumbersTests.swift`
- Modify: `runtime.js`, `actions.js` (`balance.override`, `streakRule.set` e `cardioGoals.set`; `heatmapMetric`, `oneRmFormula` e `balanceTemplate` no `SETTINGS` e no `settings()`), `Actions.swift` (os casos novos, `SettingChange.heatmapMetric(String)`, `.oneRmFormula(String)` e `.balanceTemplate(String)`, e as chaves opcionais no `DocumentSettings`), `scripts/hexgym/engine-load.mjs` (duas metas), `scripts/hexgym/engine-load.test.mjs` (o `overBudget names each limit that was passed` com as metas novas), o script do motor gerado

**Interfaces:**
- **Consumes:**
  - Do `counted-log.js`: `countedS`. Toda leitura desta Task que conta treinos, séries ou volume lê o `countedS(S)`, como o `Stats.jsx` (linhas 594 e 595), e só a sequência lê o documento inteiro, como lá.
  - Do `history.js`: `streakWeeks`, `lifetimeVolume`, `workoutDay`, `workoutDuration`, `metricEntriesForExercise`, `bestWeightForEntry`, `completedRepsOf`.
  - Do `streak.js`: `streakInfo`. Do `streak-rule.js`: `currentRule`, `setStreakRule`, `STREAK_RULES`, `RULE_IDS`.
  - Do `lifetime.js`: `lifetimeTotals`, `likenessOf`.
  - Do `cardio-goals.js`: `cardioWeekTotals`, `cardioGoalsOf`, `withCardioGoals`, `CARDIO_KINDS`, `KIND_LABEL`, `GOAL_UNITS`, `GOAL_MAX`, `GOALS_MAX`, `toShown`, `fromShown`.
  - Do `exercise-time.js`: `entryTimes`, `exerciseTimeRows`.
  - Do `exercises.js`: `betterWeight`, `isAssisted`.
  - Do `dumbbells.js`: `currentDbLoad`, `workoutAs`.
  - Do `format.js`: `weekStartOf`, `isoOf`, `weekKey`.
  - Do `onerm.js`: `formulaOf`, `FORMULAS`, `FORMULA_NAMES`, `estimate1RM`, `e1rmSeries`, `best1RM`.
  - Do `per-set.js`: `perSetSessions`, `perSetLines`, `dropOffSet`.
  - Do `pyramid.js`: `maxRepsSeries`.
  - Do `relative-strength.js`: `relativeSeries`.
  - Do `bodyweight.js`: `bodyweightAt`.
  - Do `exercise-history.js`: `exerciseHistory`, `bestSetFor`.
  - Do `effort.js`: `effortSummary`, `effortWeeks`, `effortHistogram`, `displayScale`, `toScale`, `scaleName`, `readsRatingsOnly`.
  - Do `recovery.js`: `anchorsByWorkout`, `resolveSetRir`.
  - Do `structuralBalance.js`: `computeBalance`, `overrideKey`, `withOverride`.
  - Do `structuralBalance-view.js`: `balanceStatusView`.
  - Os modelos de `structuralBalanceTemplates.js` (`TEMPLATES`, `TEMPLATE_LIST`, `DEFAULT_TEMPLATE_ID`).
  - Do `report.js`: `reportData`.
  - Do `modules.js`: `isOn`.
  - O `exerciseNameFor` e o `t`, do `i18n-core.js`.
- **Produces, no JS:** em `numbers.js`.
  - `progressSummary(S, { now })` devolve:
    `{ unit, parts: ['overview', 'body', 'lifts', 'effort'] (só as ligadas pelo isOn e com conteúdo, como o Stats), tiles: { workouts, thisMonth, weight30: { delta, tone } | null }, lifetime: { volume, workouts, sets, hours, likeness } | null, streak: { weeks, best, freezes, rule, ruleName } | null, cardioWeek: { goals: [{ kind, label, have, goal, unit }], show } , readiness: null, hasEffort, hasTime, lastMeasurement: { d, count } | null, weightCard: { latest, points } }`
    - Os números, as partes e as condições de cada cartão são os do `Stats.jsx` do 1.4.6, copiados com a fonte no comentário: a sequência só com o módulo `motivation` ligado e algum treino; o cardio só com algum treino; o `hasTime` pelo `entryTimes`.
    - O `lifetime` é o cartão "Levantado no total" do `Stats.jsx` (linhas 631 a 633 e 963 a 966), sobre o `countedS`: o `volume` pelo `lifetimeVolume`, os `workouts`, `sets` e `hours` pelo `lifetimeTotals`, e o `likeness` pelo `likenessOf` do volume em kg (`S.unit === 'lb' ? volume * LB_KG : volume`). É `null` com o volume 0.
    - O `readiness` fica `null` aqui e a Task 4 preenche.
  - `activity(S, { metric, now })` devolve `{ metric, from, to, weeks: [[{ d, level, value, keys }]] }`:
    - 53 colunas de 7 dias, a última terminando no fim da semana de hoje, como o `components/Heatmap.jsx` (linhas 45 a 53), montadas por `heatWeeks(values, { now, weekStart })`, exportada do `numbers.js` para a Task 6 usar nas fotos;
    - o `level` de 0 a 4, pelos quartis de todos os dias registrados, como lá;
    - `keys`, as chaves dos treinos do dia (as do `workouts.js`).
  - `exercisesWithHistory(S, { query })` devolve `[{ id, name, sessions, last }]`, do mais recente para o mais antigo, com a busca pelo nome no idioma do motor.
  - `exerciseProgress(S, { exId, metric, range, now })` devolve `{ metrics, metric, unit, points: [{ t, d, y, m }], series: [{ label, points }], best: { y, d, text } | null, current, rangeTooShort, sessions: [{ key, d, lines: [texto], record }] }`:
    - as métricas `top`, `perSet`, `e1rm`, `effort`, `maxReps` e `relative`, só as que o exercício tem dados para mostrar;
    - as contas do progresso de exercício do `Stats.jsx` do 1.4.6, com a fonte no comentário;
    - o `best` olha o período todo;
    - o `rangeTooShort` só vale fora de "Tudo", como lá;
    - as sessões são as cinco últimas do `exerciseHistory`.
  - `oneRepMax({ w, r, rir, formula })` devolve `{ estimate, formulas: [{ key, name, estimate }] }`, a calculadora do `sheets.jsx`.
  - `effort(S, { days, now })` devolve `{ scale, summary, weeks, histogram, show, estimated }`, o cartão de esforço do 1.4.6. O `estimated` é `!readsRatingsOnly(S, win) && summary.est > 0`, como o selo do `Stats.jsx` (linha 452).
  - `exerciseTime(S, { days, now })` devolve as linhas do `exerciseTimeRows` no intervalo (90 dias por padrão, pelo `rangeStart(win)`, como o `ExerciseTimeCard` do `Stats.jsx`), com os nomes resolvidos.
  - `structuralBalance(S, { template })` devolve `{ template, templates: [{ key, name }], roles: [{ roleId, name, exerciseName, current, actualPct, targetPct, status, statusText, needsBodyweight, needsAnchor, isOverridden }] }`, o `StructuralBalance.jsx`.
  - `report(S, { range, from, to, now })` devolve o `reportData` do 1.4.6, com os nomes resolvidos e os números já em texto onde o `ReportSheet.jsx` monta texto.
  - `streakRules(S)` devolve `{ rule, rules: [{ id, name, text }] }`, para a folha da regra.
- **Produces, as ações:**
  - `balance.override { roleId, exerciseId }`: com `null`, volta ao do modelo.
  - `streakRule.set { rule, today }`: o `setStreakRule`, que vale da semana de `today` em diante e não muda as semanas já contadas. Uma regra fora do `RULE_IDS` lança.
  - `cardioGoals.set { goals }`: o `withCardioGoals`, com até `GOALS_MAX` metas, cada uma com um tipo do `CARDIO_KINDS`, uma unidade do `GOAL_UNITS` e um valor até o `GOAL_MAX`.
  - O `settings.set` aceita `heatmapMetric` (`'time'` ou `'vol'`), `oneRmFormula` (o que o `formulaOf` aceita: uma chave de `FORMULAS` ou `'weighted'`) e `balanceTemplate` (um id de `TEMPLATES`).
- **Produces, no Swift:** em `Numbers.swift`.
  - Os tipos `Codable`: `ProgressSummary`, `LifetimeTotals`, `StreakSummary`, `CardioWeek`, `CardioGoal`, `ActivityGrid`, `ActivityDay`, `ExerciseWithHistory`, `ExerciseProgress`, `OneRepMax`, `EffortSummary`, `ExerciseTimeRow`, `StructuralBalance`, `BalanceRole`, `ProgressReport` e `StreakRules`.
  - As leituras:
    - `func progressSummary(now: Date) throws -> ProgressSummary`;
    - `func activity(metric: String, now: Date) throws -> ActivityGrid`;
    - `func exercisesWithHistory(query: String) throws -> [ExerciseWithHistory]`;
    - `func exerciseProgress(exerciseId: String, metric: String?, range: Int, now: Date) throws -> ExerciseProgress`;
    - `func oneRepMax(weight: Double, reps: Int, rir: Double?, formula: String?) throws -> OneRepMax`;
    - `func effort(days: Int, now: Date) throws -> EffortSummary`;
    - `func exerciseTime(days: Int, now: Date) throws -> [ExerciseTimeRow]`;
    - `func structuralBalance(template: String?) throws -> StructuralBalance`;
    - `func report(range: String, from: String?, to: String?, now: Date) throws -> ProgressReport`;
    - `func streakRules() throws -> StreakRules`.
  - Os casos `EngineAction.overrideBalance(roleId:exerciseId:)`, `.setStreakRule(rule:today:)` e `.setCardioGoals([CardioGoal])`.
  - Os três casos novos do `SettingChange` e as chaves opcionais no `DocumentSettings`.
- **`engine-load.mjs`:** com os 1.040 treinos (Foco da revisão 5), as metas
  - `PROGRESS_MS = 150`, para o `progressSummary` mais o `activity`;
  - `EXERCISE_MS = 100`, para o `exerciseProgress` do exercício com mais sessões, na métrica `e1rm`, no intervalo "Tudo".

  O `engine-load.test.mjs` passa a conferir as duas metas novas no `overBudget names each limit that was passed`, sem teste novo.

- [ ] **Step 1: Write the failing tests** em `numbers.test.mjs`, 14 testes:
  1. `progressSummary` sem treino dá zeros, `weight30: null`, `lifetime: null` (volume 0), `streak: null` e `hasEffort: false`.
  2. Com o documento de demonstração, os números batem com as funções do lib (`lifetimeVolume`, `lifetimeTotals`, `streakInfo`), e o "Este mês" conta só o mês de `now`.
  3. Um exercício fora da progressão não conta nos números nem no total levantado, como o `countedS`.
  4. Com `S.modules` desligando o `body`, a parte `'body'` some de `parts`; com o `motivation` desligado, o `streak` vem `null`.
  5. `streakRule.set` troca a regra da semana de `today` em diante e não muda a sequência das semanas passadas; lança com uma regra desconhecida.
  6. `cardioGoals.set` grava duas metas e o `cardioWeek` traz o que foi feito na semana; lança com uma unidade desconhecida e com mais de `GOALS_MAX` metas.
  7. `activity` tem 53 colunas de 7 dias, termina no fim da semana de hoje e começa no `weekStart` do perfil. Os níveis são os quartis de todos os dias registrados, nas duas métricas.
  8. Um treino que passa da meia-noite conta no dia em que começou (Foco da revisão 2).
  9. `exercisesWithHistory` vem do mais recente para o mais antigo e acha pelo nome em pt-BR.
  10. `exerciseProgress` do supino: `top` e `e1rm` dão um ponto por sessão, e o `best` olha o período todo. Com uma sessão só, o `rangeTooShort` vale no intervalo de 30 dias e não vale em "Tudo" (Foco da revisão 3). Num exercício assistido, a carga menor é a melhor.
  11. `oneRepMax` dá o `estimate1RM` da fórmula do perfil e a lista das fórmulas; `settings.set` aceita `oneRmFormula: 'weighted'` e lança com `'xyz'`.
  12. `effort` sem esforço registrado nem estimável dá `show: false`. Com RIR, a semana e o histograma batem com o `effort.js`, e o `estimated` é `!readsRatingsOnly(S, win) && summary.est > 0` (sem estimativa no intervalo, ele é falso).
  13. `exerciseTime` sem tempos registrados dá `[]`; com tempos, dá as linhas do `exerciseTimeRows`, e um tempo de 120 dias atrás fica fora do intervalo de 90 dias e dentro de "tudo".
  14. `structuralBalance` dá o status de cada papel, e `balance.override` troca o exercício de um papel e volta com `null`. O `report` de um período sem treino dá os totais em zero.

  Em `NumbersTests.swift`, 2 testes:
  - o resumo, a atividade e o progresso de um exercício decodificam no JavaScriptCore;
  - `overrideBalance`, `setStreakRule` e `.setSetting(.heatmapMetric("vol"))` mudam o documento.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/numbers.test.mjs` e o comando do pacote com `--filter NumbersTests`. Expected: falham.
- [ ] **Step 3: Implement** o `numbers.js`, os invólucros, as ações, os ajustes, o `Numbers.swift` e as duas metas.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `engine` cresce 14, a `load` cresce 2 e a `packages` cresce 2. O PR traz a tabela do `engine-load.mjs`.
- [ ] **Step 5: Commit** "Os números no motor: o resumo, a sequência, a atividade, os exercícios, o esforço e o equilíbrio".

---

### Task 4: Os músculos e a recuperação no motor

**Depende de:** Task 3, e a troca do `recovery-hint.js` para o `i18n-core.js` que vem com a #166.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8 e 14, e o nível de força da escolha 7.

**Files:**
- Create: `apple/Packages/HexEngine/JS/readiness.js`, `readiness.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Readiness.swift`, `Tests/HexEngineTests/ReadinessTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas), `Actions.swift`, `numbers.js` (o `readiness` do `progressSummary`), `scripts/hexgym/engine-load.mjs` (a meta), `scripts/hexgym/engine-load.test.mjs` (o `overBudget names each limit that was passed` com a meta nova), o script do motor gerado

**Interfaces:**
- **Consumes:**
  - Do `recovery.js`: `fatigueOf`, `strengthOf`, `LB_TO_KG`.
  - Do `recovery-view.js`: `fatigueStateOf`, `fatigueRecoveryMs`, `fmtRecoveryIn`, `recoveryEtas`, `fmtRecoveryShort`, `fmtReadyAt`.
  - Do `muscles.js`: `MUSCLES`, `MUSCLE_NAME`, `levelsOf`, `muscleBalanceWindow`, `loadOfWorkouts`, `loadOfWeeklyPlan`.
  - Do `muscle-targets.js`: `DEFAULT_TARGETS`, `TARGET_MUSCLES`, `TARGET_MAX`, `targetOf`, `statusOf`, `weeklyMuscleSets`, `mostRoom`, `withTarget`.
  - Do `strength-exercises.js`: `strengthExerciseRowsForMuscle`.
  - Do `strength-level.js`: `strengthLevel`, `strengthLevels`, `LEVELS`, `LEVEL_NAME`, `sexOf`, `ageOf`.
  - Do `recovery-hint.js`: `recoveryHint`, `hintText`, `setRecoveryHint`. O módulo só entra no script com a troca da #166; a Task confere que o `recovery-hint.js` está na lista de módulos do script gerado e, se faltar, para e avisa a frente C.
  - Do `recovery-sessions.js`: `RECOVERY_KINDS`, `RECOVERY_LABEL`, `RECOVERY_PRESETS`, `RECOVERY_MIN_MAX`, `recoverySessionsOf`, `withRecovery`, `recoveryLine`, `recoveryTotals`.
  - Do `structuralBalance.js`: `bodyweightKgOf`.
  - O `t`.
- **Produces, no JS:** em `readiness.js`.
  - `muscles(S, { mode, weekOffset, now })` devolve `{ mode, counts: { ready, recovering, fatigued }, rows: [...], untrained: [{ slug, name }], levels }`, os três modos do cartão de músculos do `Stats.jsx` do 1.4.6.
    - **No modo `'volume'`:** `rows` traz `{ slug, name, sets, planned, target: [lo, hi], status }`, pelo `weeklyMuscleSets` e o `targetOf`. O `weekOffset` volta semanas.
    - **No modo `'recovery'`:** traz `{ slug, name, fatigue, state, stateText, readyIn, readyAt }`, em grupos (cansados, recuperando, prontos) e, dentro de cada grupo, pela fadiga, da maior para a menor. A fadiga vem do `fatigueOf`, com o `bodyweightKg` e a `unit` do perfil, como o `Stats.jsx`. Os tempos vêm do `recoveryEtas`.
    - **No modo `'strength'`:** traz `{ slug, name, strength, detrained, weeksSince }`.
    - Os `levels`, para o mapa, vêm do `levelsOf`, nas escalas de fadiga e de força do `Stats.jsx`, copiadas.
  - `muscleDetail(S, slug, { now })` devolve `{ slug, name, fatigue, state, stateText, readyIn, strength, target, exercises: [{ id, name, est, estDate, primary, level }] }`, com as linhas do `strengthExerciseRowsForMuscle`. Um `slug` desconhecido lança.
  - `strengthLevelOf(S, exId, { now })` devolve `null` quando o `strengthLevel` devolve `null` (um exercício sem padrão, ou nenhuma pesagem), ou `{ level, levelName, ratio, next: { level, name, weight } | null, sex, age, approx, maleTable }`. O `maleTable` é verdadeiro sem o sexo no perfil, quando o openGym usa a tabela masculina e a tela avisa (`StrengthLevel.jsx`, linhas 30 a 33). O `approx` é o do `strengthLevel`: nenhuma sessão tinha pesagem a até 30 dias, e ele usou a mais próxima.
  - `recoveryHintOf(S, { now })` devolve `{ kind: 'rest' | 'lighter' | 'split' | 'covered' | 'neglect', text, region, group, day, days, routine } | null`: o `recoveryHint` com o `fatigue` (o mapa do `fatigueOf` para `now`, como acima) e o `today` local, e o texto pelo `hintText`. Com o módulo `health` desligado, dá `null`, como o `Home.jsx` (linha 276).
  - `recoverySessions(S, { from, to })` devolve `{ items: [{ id, d, kind, min, line }], totals }`.
  - O `progressSummary` da Task 3 passa a trazer `readiness: { ready, recovering, fatigued }`.
- **Produces, as ações novas:**
  - `muscleTarget.set { slug, range }`: o `withTarget`, que arredonda, limita de 0 ao `TARGET_MAX` e troca as pontas quando vêm invertidas, como lá; `null` volta ao padrão. Um `slug` fora do `TARGET_MUSCLES` lança.
  - `about.set { sex, birthYear }`: `'female'`, `'male'` ou `null`, e um ano de 1920 até o ano de `now` menos 10, como o `StrengthLevel.jsx` (linhas 99 a 108). `null` tira a chave, em vez de gravar `null`. É a folha "Sobre você" do `StrengthLevel.jsx`.
  - `recoveryHint.set { on }`: o `setRecoveryHint`.
  - `recoveryHint.dismiss { today }`: grava `S.recoveryHintDay = today`, o "Agora não" do cartão, que só vale para o dia.
  - `recovery.save { id, d, kind, min }`: o `withRecovery`, com o `kind` do `RECOVERY_KINDS` e `min` de 1 ao `RECOVERY_MIN_MAX`.
  - `recovery.delete { id }`.
- **Produces, no Swift:** em `Readiness.swift`.
  - Os tipos `MusclesSummary`, `MuscleRow`, `MuscleDetail`, `MuscleStrengthRow`, `StrengthLevel`, `RecoveryHint` e `RecoverySessions`.
  - As leituras `func muscles(mode: String, weekOffset: Int, now: Date) throws -> MusclesSummary`, `func muscleDetail(_ slug: String, now: Date) throws -> MuscleDetail`, `func strengthLevel(exerciseId: String, now: Date) throws -> StrengthLevel?`, `func recoveryHint(now: Date) throws -> RecoveryHint?` e `func recoverySessions(from: String, to: String) throws -> RecoverySessions`.
  - Os casos `EngineAction.setMuscleTarget(slug:range:)`, `.setAbout(sex:birthYear:)`, `.setRecoveryHint(Bool)`, `.dismissRecoveryHint(today:)`, `.saveRecovery(id:day:kind:minutes:)` e `.deleteRecovery(id:)`.
- **`engine-load.mjs`:** a meta `MUSCLES_MS = 100`, para o `muscles` no modo `'recovery'` com os 1.040 treinos. Ela troca a linha "fatigue (só para registro)". O `engine-load.test.mjs` passa a conferir a meta nova, sem teste novo.

- [ ] **Step 1: Write the failing tests** em `readiness.test.mjs`, 10 testes:
  1. Sem treino, os 21 músculos estão prontos, com fadiga 0, a força está "sem dados" e o `recoveryHintOf` dá `null` (Foco da revisão 3).
  2. 36 horas depois de um treino de pernas, o quadríceps está cansado ou recuperando, com o `readyIn` do `recoveryEtas`, e o bíceps está pronto. A ordem é cansados, recuperando e prontos.
  3. Num perfil em lb, a fadiga é a mesma do perfil em kg com os mesmos treinos convertidos.
  4. No modo `'volume'`, as séries da semana batem com o `weeklyMuscleSets`, e o status com a faixa padrão. `muscleTarget.set` muda a faixa, `[20, 10]` vira `[10, 20]`, `null` volta ao padrão, e um `slug` desconhecido lança.
  5. `muscleDetail` do peitoral traz as linhas de força do supino e lança com um `slug` desconhecido.
  6. `strengthLevelOf` do supino: sem o sexo, dá o nível com `maleTable: true`; com o sexo, `maleTable: false`; com a única pesagem 90 dias antes das sessões, `approx: true`; sem pesagem nenhuma, `null`; e um exercício sem padrão dá `null` (Foco da revisão 3).
  7. `about.set` grava, e lança com `sex: 'x'`, com 1919 e com o ano de `now` menos 9. `sex: null` tira a chave `sex` do documento.
  8. `recovery.save` grava uma sauna de 15 minutos, lança com 0 e com um `kind` desconhecido, e `recovery.delete` tira.
  9. O `recoveryHintOf` dá cada um dos cinco tipos num documento montado para ele (descanso planejado com pernas cansadas; rotina de pernas com pernas cansadas; sem plano com uma região cansada; rotina que volta a um grupo esquecido; sem plano com um grupo esquecido há 8 dias).
  10. O `progressSummary` traz as três contas da recuperação. `recoveryHint.set` com `false` e `recoveryHint.dismiss` com o dia de hoje fazem o `recoveryHintOf` dar `null`, e o dismiss deixa de valer no dia seguinte. Com o módulo `health` desligado, o `recoveryHintOf` dá `null`.

  Em `ReadinessTests.swift`, 2 testes:
  - os músculos, o detalhe e o nível de força decodificam no JavaScriptCore;
  - `setAbout` e `saveRecovery` mudam o documento.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/readiness.test.mjs` e o comando do pacote com `--filter ReadinessTests`. Expected: falham.
- [ ] **Step 3: Implement** o `readiness.js`, os invólucros, as ações, o `Readiness.swift` e a meta.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa, e o `recovery-hint.js` aparece na lista de módulos do script. A parte `engine` cresce 10, a `load` cresce 1 e a `packages` cresce 2.
- [ ] **Step 5: Commit** "Os músculos, a recuperação e o nível de força no motor".

---

### Task 5: A importação do Apple Health no motor (#27)

**Depende de:** a #166.

No 1.4.6, a importação já lê o dia da pesagem do Apple Health por partes: o `parseWhen` do `import-csv.js` não depende do `new Date(texto)`. A hora exata (`t: new Date(dt[1]).getTime() || null`, linha 1096) dá um número no Node e `null` no JavaScriptCore, que não lê esse formato, sem quebrar nada. Esta Task prova isso no motor e fecha a #27. Ela não muda `frontend/`.

**Files:**
- Modify: `scripts/hexgym/engine-cases.mjs` (um caso), os casos gravados
- Create: `apple/Packages/HexEngine/Tests/HexEngineTests/HealthImportTests.swift`

**Interfaces:**
- Consumes: o `parseBodyweight` do `import-csv.js`, pelo `call(name,json)` do HexEngine.
- Produces: nenhuma interface nova.

- [ ] **Step 1: Write the tests:**
  - No `engine-cases.mjs`, 1 caso com o `import-csv.js#parseBodyweight` de um XML do Apple Health com três registros de peso, com fuso +0100, -0300 e +1300, nos três fusos (Foco da revisão 2). O caso leva `ignore` nos caminhos do `t` de cada leitura, porque o Node grava um número e o JavaScriptCore dá `null`; o `d`, o `at` e o `w` são comparados.
  - Em `HealthImportTests.swift`, 1 teste: o mesmo XML importado pelo motor no JavaScriptCore dá os três dias do texto, com os pesos certos e o `t` nulo.
- [ ] **Step 2: Run** com uma vaga de build: `node scripts/hexgym/record-engine-cases.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `packages` cresce 1, e as outras não mudam. Se o dia sair errado no JavaScriptCore, a Task para e avisa a frente C, porque o sync não trouxe o `parseWhen`.
- [ ] **Step 3: Commit** "A importação do Apple Health funciona no motor do iPhone". O PR fecha a #27.

---

### Task 6: O Apple Health e as fotos no motor

**Depende de:** Tasks 2 e 3 (o `heatWeeks` da grade das fotos).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 10 e 11.

**Files:**
- Create: `apple/Packages/HexEngine/JS/outside.js`, `outside.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Outside.swift`, `Tests/HexEngineTests/OutsideTests.swift`
- Modify: `runtime.js`, `actions.js` (as ações novas), `Actions.swift`, o script do motor gerado

**Interfaces:**
- **Consumes:**
  - Do `health-connect.js`: `healthRecords`, `planSync`, `recordKey`, `goneIds` e `weightRecordId`, com os argumentos que o `health-sync.js` do 1.4.6 passa.
  - Do `health-read.js`: `mergeWeighIns`, `mergeHeartRate`, `mergeBodyComp`, `bodyCompSummary` e `isOwnRecord`.
  - Do `measurements.js`: `measurementValue`.
  - Do `day-photos.js`: `dayPhotosOf`, `addDayPhoto`, `removeDayPhoto`, `restoreDayPhoto`, `moveProgressPhoto`, `workoutOn` e `fileProgressPhoto`.
  - Do `workout-media.js`: `addWorkoutMedia`, `removeWorkoutMedia`, `restoreWorkoutMedia`.
  - Do `photo-gallery.js`: `monthGroups`, `photoCounts`, `photoNudge`.
  - Do `photo-compare.js`: `COMPARE_MAX`, `compareRows`, `byDate` e `daysApart`.
  - Do `media-refs.js`: o formato `MediaRef` e o `normalizeMediaRef`.
- **Produces, no JS:** em `outside.js`.
  - `healthPlan(S, { written, since, now })` devolve `{ sessions, weights, body, remove: { sessions, weights, body }, written }`, os nomes do `planSync`.
    - **Os ids:** o `healthRecords`, o `goneIds` e o `planSync` rodam com os ids do openGym, como vêm (o `isGone` do `planSync` reconhece as leituras de um dia apagado só pelo formato `opengym-bw-<dia>-*`). O prefixo troca só nas bordas: o `written` que o app guarda chega com `hexgym-` e é passado ao `planSync` com `opengym-`, e tudo o que sai (os registros, o `remove` e o `written` novo) volta para `hexgym-`. Ficam `hexgym-w-<id>` com as calorias em `hexgym-w-<id>-kcal`, `hexgym-bw-<dia>` e `hexgym-bw-<dia>-<id>`.
    - **O tipo `body`:** é um tipo a mais, com a gordura corporal e a cintura das medidas. Os ids são `hexgym-bf-<dia>`, em por cento, e `hexgym-wc-<dia>`, em cm, às 08:00 do dia, como o `weightRecord`. Ele passa por uma passada própria no mesmo molde do `planSync`, com o `recordKey` e o `k: 'body'`, e sai do Health quando a medição do dia está marcada em `S.deleted.measurements`.
    - **O que entra:** só o que tem o dia igual ou depois de `since` (o dia em que o Apple Health foi ligado). Nunca entra uma pesagem com `src`, e nunca um treino importado (escolha 10).
    - **O que sai do Health:** só o que o documento marca como apagado (Foco da revisão 4).
    - **O `written`:** é o mapa que o app guarda fora do documento, com os ids `hexgym-`.
  - `healthBodyComp(store, records)` devolve o `store` novo, pelo `mergeBodyComp`, e `bodyComp(store)` devolve o `bodyCompSummary(store)`. São leituras puras: o `store` da composição vive no arquivo do Apple Health do aparelho (o `health.json` da Task 14), nunca no documento, como o openGym (`health-read.js`, linhas 146 a 151).
  - `photos(S, { now })` devolve `{ months: [{ month, days: [{ d, items: [{ key, hash, ext, where: 'workout' | 'day' }] }] }], counts, grid, nudge }`: os meses pelo `monthGroups`, do mais novo para o mais antigo, as contas pelo `photoCounts` e o aviso pelo `photoNudge`, como o `views/ProgressPhotos.jsx` do 1.4.6. O `key` é o do `progressPhotosOf` (`<treino>:<hash>` ou o do dia), porque o mesmo arquivo pode estar em dois treinos; a cópia do `progressPhotosOf` sem os vídeos vai com a fonte no comentário. O `grid` é a grade de dias com foto dos últimos 12 meses, pelo `heatWeeks` da Task 3 sobre o `counts`.
  - `compareLayout({ n })` devolve as linhas do `compareRows`, com `n` de 2 ao `COMPARE_MAX`.
- **Produces, as ações novas:**
  - `health.weighIns { records, seen }` devolve `result: { seen, added }`.
    - Roda o `mergeWeighIns` do 1.4.6, uma pesagem por leitura com a hora.
    - Antes, tira os registros do próprio app pelo `isOwnRecord`, ampliado ao prefixo `hexgym-` e ao `app.hexgym`.
  - `health.heartRate { key, samples }`: o `mergeHeartRate` no treino da chave.
  - `photo.add { d, ref }` devolve `result: { where }`: o `fileProgressPhoto`, com `'workout'`, `'day'`, `'no-room'`, `'dup'` ou `'invalid'`.
  - `photo.move { key, d }`: o `moveProgressPhoto` com a entrada do `progressPhotosOf` daquele `key`. Um `key` que não existe lança.
  - `photo.remove { key }` devolve `result: { undo }`: o `removeWorkoutMedia` ou o `removeDayPhoto`, e o `undo` guarda a referência, o lugar (o treino ou o dia) e a posição, como o `views/ProgressPhotos.jsx` (linhas 96 a 120).
  - `photo.restore { undo }`: o `restoreWorkoutMedia` ou o `restoreDayPhoto` com o `undo`, para o "Desfazer".
- **Produces, no Swift:** em `Outside.swift`.
  - Os tipos `HealthPlan`, `HealthRecord` (com `kind`, `id`, `start`, `end`, `type`, `title`, `notes`, `kg`, `kcal`, `percent` e `cm`), `HealthWritten` (o valor de cada id no `written`: `{ k: 'session' | 'weight' | 'body', key }`, como o `planSync` guarda), `HealthBodyStore` (o JSON do `store`, guardado como veio), `BodyCompSummary`, `PhotoLibrary` (com o `grid` no `ActivityGrid` da Task 3), `PhotoMonth`, `PhotoDay`, `PhotoItem`, `PhotoUndo` e `MediaRef`.
  - As leituras `func healthPlan(written: [String: HealthWritten], since: String, now: Date) throws -> HealthPlan`, `func healthBodyComp(store: HealthBodyStore?, records: [HealthRecord]) throws -> HealthBodyStore`, `func bodyComp(store: HealthBodyStore) throws -> BodyCompSummary?`, `func photos(now: Date) throws -> PhotoLibrary` e `func compareLayout(count: Int) throws -> [Int]`.
  - Os casos `EngineAction.healthWeighIns(records:seen:)`, `.healthHeartRate(key:samples:)`, `.addPhoto(day:ref:)`, `.movePhoto(key:day:)`, `.removePhoto(key:)` (o resultado traz o `PhotoUndo`) e `.restorePhoto(undo:)`.

- [ ] **Step 1: Write the failing tests** em `outside.test.mjs`, 11 testes:
  1. `healthPlan`, com `since` de hoje, não manda o treino nem a pesagem de ontem e manda os de hoje com o prefixo `hexgym-`.
  2. Uma pesagem com `src` nunca vai, e um treino importado também não.
  3. Duas pesagens no mesmo dia viram dois registros, `hexgym-bw-<dia>` e `hexgym-bw-<dia>-<id>`.
  4. A gordura corporal e a cintura de uma medida de hoje vão como `body`, em por cento e em cm, também num perfil em lb.
  5. Um treino apagado (em `S.deleted.workouts`) e já gravado sai em `remove`. Um treino só ausente do documento não sai (Foco da revisão 4).
  6. Um dia apagado que tinha duas pesagens gravadas tira `hexgym-bw-<dia>` e `hexgym-bw-<dia>-<id>` do Health, e o `written` novo não tem mais nenhum dos dois (Foco da revisão 4).
  7. Um treino mudado depois de gravado volta a ser gravado, porque o `recordKey` mudou.
  8. `health.weighIns` recusa 15 kg e 450 kg e descarta os registros `hexgym-` e `opengym-`.
  9. `health.heartRate` grava os batimentos no treino da chave. `healthBodyComp` devolve o `store` com a gordura, o documento não muda, e o `bodyComp` dá o resumo.
  10. `photo.add`, num dia com treino, vai para o treino. A mesma foto de novo dá `'dup'`. `photo.move` troca o dia.
  11. `photos` agrupa por mês e por dia, do mais novo para o mais antigo, com as contas e o aviso do openGym. `photo.remove` seguido de `photo.restore` com o `undo` devolve a foto no mesmo lugar, a de um treino e a de um dia. `compareLayout` dá as linhas do openGym para 2, 5 e 9. O mesmo arquivo em dois treinos aparece com dois `key`, e o `photo.remove` de um deixa o outro. O `grid` tem o nível do dia com duas fotos acima do de um dia com uma.

  Em `OutsideTests.swift`, 2 testes:
  - o plano do Health e as fotos decodificam no JavaScriptCore;
  - `addPhoto` e `healthWeighIns` mudam o documento.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/outside.test.mjs` e o comando do pacote com `--filter OutsideTests`. Expected: falham.
- [ ] **Step 3: Implement** o `outside.js`, os invólucros, as ações e o `Outside.swift`.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `engine` cresce 11 e a `packages` cresce 2.
- [ ] **Step 5: Commit** "O Apple Health e as fotos de progresso no motor".

---

### Task 7: "Seu mês" e "Seu ano" no motor

**Depende de:** Task 3.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 15.

**Files:**
- Create: `apple/Packages/HexEngine/JS/year.js`, `year.test.mjs`
- Create: `apple/Packages/HexEngine/Sources/HexEngine/Year.swift`, `Tests/HexEngineTests/YearTests.swift`
- Modify: `runtime.js`, `actions.js` (a ação nova), `Actions.swift`, o script do motor gerado

**Interfaces:**
- **Consumes:**
  - Do `wrapped.js`: `wrappedYears`, `seasonYear`, `homeCardYear`, `wrappedOf`, `withYear`, e a conta do ano (`yearStats`, `bodyChange`).
  - Do `wrapped-cards.js`: `wrappedCards`, `fmtCount`, `volumeParts`, `hoursOf`, `comparisonLine`, `PERSONALITY`.
  - Do `month-story.js`: `storyMonths`, `offeredMonth`, `monthStats`, `monthLabel`, `monthCards`.
  - Do `modules.js`: `isOn`.
  - Não consome o desenho em canvas (`layoutWrappedCard`, `drawWrappedCard`), que o app faz em SwiftUI.
- **Produces, no JS:** em `year.js`.
  - `yearsWithData(S)` devolve `[ano]`, pelo `wrappedYears`.
  - `monthsWithData(S, { now })` devolve `{ offered, months: [{ month, label }] }`, pelo `storyMonths` e o `offeredMonth`.
  - `homeYearCard(S, { now })` devolve `{ year } | null`, pelo `homeCardYear`, só na temporada, se não foi dispensado e com o módulo `motivation` ligado.
  - `yearCards(S, { year })` e `monthCards(S, { month })` devolvem `{ title, cards: [{ kind, title, big, lines: [texto], tiles: [{ label, value }] }] }`, os cartões do `wrappedCards` e do `monthCards` (este sobre o `monthStats` do mês) com os textos já no idioma do motor. A marca "openGym" nos textos vira "HexGym". Um período sem treino dá `cards: []`.
- **Produces, a ação:** `year.mark { year, what: 'opened' | 'dismissed' }`, que grava em `S.wrapped` pelo `withYear`.
- **Produces, no Swift:** em `Year.swift`.
  - Os tipos `StoryCards`, `StoryCard` e `StoryMonths`.
  - As leituras `func yearsWithData() throws -> [Int]`, `func monthsWithData(now: Date) throws -> StoryMonths`, `func homeYearCard(now: Date) throws -> Int?`, `func yearCards(year: Int) throws -> StoryCards` e `func monthCards(month: String) throws -> StoryCards`.
  - O caso `EngineAction.markYear(year:what:)`.

- [ ] **Step 1: Write the failing tests** em `year.test.mjs`, 7 testes:
  1. `yearsWithData` dá os anos com treino, do mais novo para o mais antigo.
  2. `homeYearCard` dá o ano corrente em 15 de dezembro e o anterior em 20 de janeiro, como o `seasonYear`, e `null` em 1º de fevereiro.
  3. `year.mark` com `'dismissed'` faz o `homeYearCard` dar `null`; com o módulo `motivation` desligado, ele também dá `null`.
  4. `yearCards` de um ano com treinos traz os cartões do openGym, com os números batendo com o `yearStats`, e nenhum texto diz "openGym".
  5. `yearCards` de um ano sem treino dá `cards: []` (Foco da revisão 3).
  6. `monthsWithData` dá o mês do `offeredMonth` e os anteriores com treino.
  7. `monthCards` de um mês com treinos traz os cartões do `monthCards` do openGym; de um mês sem treino, `cards: []`.

  Em `YearTests.swift`, 1 teste: os cartões do ano e do mês decodificam no JavaScriptCore.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/year.test.mjs` e o comando do pacote com `--filter YearTests`. Expected: falham.
- [ ] **Step 3: Implement** o `year.js`, os invólucros, a ação e o `Year.swift`.
- [ ] **Step 4: Generate and check.** Run, com a trava e com uma vaga de build: `node scripts/build-hexgym-engine.mjs && node scripts/hexgym/check.mjs scripts engine load packages`. Expected: tudo passa. A parte `engine` cresce 7 e a `packages` cresce 1.
- [ ] **Step 5: Commit** "Seu mês e Seu ano no motor".

---

### Task 8: A aba Progresso e o peso

**Depende de:** a Task 1 e a #141 da fase 3, que muda a aba Histórico no mesmo `RootView.swift`.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 1, 2, 3 e 4.

**Files:**
- Create: `apple/HexGym/Progress/ProgressView.swift` (a aba, com o `Picker` das partes e os cartões que já têm dados: o peso e um lugar para as medidas), `ProgressRoute.swift`, `ProgressDestination.swift`, `ProgressCache.swift`
  - O `ProgressRoute.swift` é o `enum` das rotas: `weight`, `measurements`, `exercise(String)`, `muscles`, `muscle(String)`, `effort`, `balance`, `photos`, `report`, `year(Int)`, `month(String)`.
  - O `ProgressDestination.swift` tem uma linha por rota. As rotas das Tasks seguintes abrem um `ContentUnavailableView` "Em breve" até a Task delas trocar a linha.
- Create: `apple/HexGym/Progress/Charts/TrendChart.swift`, `RangePicker.swift`
- Create: `apple/HexGym/Body/WeightView.swift`, `WeighInSheet.swift`, `WeightGoalSheet.swift`, `WeightModel.swift`
- Create: `apple/HexGymTests/WeightModelTests.swift`, `ProgressCacheTests.swift`, `RootTabsTests.swift`
- Modify: `apple/HexGym/RootView.swift`, `apple/HexGym/Home/HomeView.swift` (o botão de engrenagem que abre os Ajustes numa folha, e o cartão do peso com a meta, como o `Home.jsx`), `apple/HexGym/Fixtures/FixtureDocuments.swift` (o documento `corpo`), `apple/HexGym/Localizable.xcstrings`
  - No `RootView.swift`: a aba Progresso no lugar de Ajustes, o `RootTab.progress = "progresso"`, e os argumentos `-HexGymTab progresso`, `-HexGymProgress` e `-HexGymSheet`.
  - Os argumentos antigos dos Ajustes continuam: `-HexGymTab ajustes`, `-HexGymSettingsOpen <rota>` e o `-HexGymGallery YES` (o `GalleryLaunch.opensGallery`), que abriam a aba, passam a abrir o Início com a folha dos Ajustes por cima, já na rota pedida. O `-HexGymSettingsRoute <rota>` da frente C entra no mesmo caminho: se ele já estiver em `develop` quando esta Task começar, ela o liga à folha; se não, a frente C liga quando o criar, pelo mesmo ponto do `RootView`.

**Interfaces:**
- **Consumes:**
  - As leituras `engine.bodyweight(range:now:)`, `engine.weighInForm(day:now:)` e `engine.weighInCheck(weight:)`.
  - As ações do peso da Task 1, pelo `AppModel.perform`.
  - `.setSetting(.bwDaily(…))`, `AppModel.revision` e `engine.settings()`.
- **Produces:**
  - `struct TrendPoint: Identifiable, Equatable { let date: Date; let value: Double; let mark: Double? }` e `struct TrendSeries { let label: String; let points: [TrendPoint] }`.
  - `struct TrendChart: View`, com `init(points: [TrendPoint], series: [TrendSeries] = [], goal: Double? = nil, band: ClosedRange<Double>? = nil, invert: Bool = false, unit: String, summary: String, format: @escaping (Double) -> String)`.
    - A linha e os pontos ficam no accent, e a meta é tracejada. Uma faixa (`band`) fica num `RectangleMark` claro.
    - A seleção por toque e arraste mostra o valor e a data num balão de vidro.
    - O eixo Y se inverte quando `invert` é verdadeiro.
    - Os Audio Graphs vêm pelo `AXChartDescriptorRepresentable`, com o `summary`.
    - Um ponto só aparece como um ponto com o valor. Sem nenhum ponto, o gráfico não é desenhado, e quem chama mostra o vazio.
  - `enum ProgressRange: Int, CaseIterable { case month = 30, quarter = 90, year = 365, all = 0 }` e `struct RangePicker: View`, o `Picker` segmentado "1M", "3M", "1A" e "Tudo".
  - `@MainActor final class ProgressCache`, com `func value<T>(_ key: String, revision: Int, day: String, load: @Sendable () async throws -> T) async rethrows -> T`.
    - Guarda o último resultado por chave e só chama o motor de novo quando a `revision` ou o dia mudam (Foco da revisão 5).
    - Fica no ambiente, criado no `RootTabs`.
  - `WeightView`:
    - o valor do dia (`RollingNumber`), a diferença de 30 dias com a cor da meta e o texto ("Faltam 2,4 kg para a meta");
    - o `RangePicker`, o `TrendChart` com a meta e o ritmo ("Perdendo 0,4 kg por semana, no ritmo", ou "Registre mais pesagens para ver o ritmo");
    - a `List` das semanas, com a média e a diferença. Os dias ficam dentro de cada semana e, com mais de uma pesagem, cada pesagem aparece com a hora.
    - Deslizar uma pesagem apaga, com o "Desfazer" num aviso de 5 s, que manda o `restoreWeighIn` com o `WeighInUndo` do resultado.
    - Na barra: "Registrar" (`plus`) e o menu com "Meta", "Ritmo" e "Valor do dia" ("Primeira", "Média", "Última").
    - Sem pesagem, o `ContentUnavailableView` "Nenhuma pesagem ainda" com "Registrar peso".
  - `WeighInSheet`:
    - a data (`DatePicker`, até hoje) e a hora (`DatePicker` de hora, começando no `at` da folha);
    - o `LoadInput` de 0,1 em 0,1 na unidade do perfil, começando no `start`;
    - as três últimas pesagens e "Salvar".
    - Com o `weighInCheck` dando `off`, um `.alert` com o texto dele (o do openGym, traduzido) e os botões "Salvar assim" e "Corrigir".
    - A Task 17 também usa esta folha, com `init(context: .beforeWorkout)`, que mostra "Pular".
  - `WeightGoalSheet`: a meta em kg ou lb (com "Sem meta") e o ritmo do openGym (perder, ganhar ou manter; por cento ou peso; de e até).
  - O cartão do peso no Início: o valor do dia e o texto da meta (o `goalText`), como o `Home.jsx`. Aparece pelo `homeCard` do `bodyweight` (o módulo `body` ligado), também sem pesagem: aí mostra o estado vazio do openGym (o "No weigh-ins yet..." do `Home.jsx`, linhas 320 a 322, traduzido, que muda com o `weighIn`) e o botão de registrar. Tocar abre o peso na aba Progresso.
  - `struct WeightModel`: os textos da tela, da diferença, da meta, do ritmo (os quatro estados), das semanas e das pesagens com hora, e a fala do VoiceOver ("Peso, 82,4 quilos, 1,2 quilo a menos em 30 dias"), no idioma do aparelho.
  - O `ProgressView`, nesta Task:
    - mostra o `Picker` das partes (só as do `parts`);
    - na parte "Corpo", mostra o cartão do peso, com o valor do dia, a diferença e um `TrendChart` pequeno de 30 dias, sem eixos;
    - as outras Tasks põem os seus cartões nele.
  - O documento `corpo`:
    - o `semana-ppl`, mais 180 dias de pesagens (uma a cada dois ou três dias, descendo devagar, e duas por dia em cinco dias), uma meta e um ritmo;
    - 8 medições com cintura, quadril, braço, gordura corporal, pressão arterial e dois campos próprios ("Massa muscular", em kg, e "Passos", sem unidade);
    - o sexo e o ano de nascimento.

- [ ] **Step 1: Write the failing tests:**
  - Em `WeightModelTests.swift`, 5 testes:
    - os textos da diferença e da meta, nos dois idiomas e nas duas unidades;
    - o texto do ritmo nos quatro estados e no "faltam pesagens";
    - a fala do VoiceOver;
    - com o motor de verdade e o `corpo`: registrar e apagar uma pesagem mudam a lista, e o "Desfazer" devolve (Foco da revisão 4);
    - sem pesagem, o estado vazio.
  - Em `ProgressCacheTests.swift`, 2 testes:
    - a mesma `revision` e o mesmo dia não chamam o `load` de novo;
    - uma `revision` nova ou o dia seguinte chamam.
  - Em `RootTabsTests.swift`, 1 teste: `-HexGymTab ajustes`, `-HexGymSettingsOpen licenses` e `-HexGymGallery YES` abrem o Início com a folha dos Ajustes na rota certa (as Licenças e a galeria), e `-HexGymTab progresso` abre a aba Progresso.
- [ ] **Step 2: Run** com uma vaga de build e o simulador da Task: `HEXGYM_SIMULATOR=<udid> node scripts/hexgym/check.mjs app` ("a parte `app`" nas Tasks seguintes). Expected: falham.
- [ ] **Step 3: Implement** a aba, o cache, os gráficos, as rotas, o peso e os argumentos de lançamento. Os Ajustes continuam iguais, só abrem de outro lugar.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 8.
- [ ] **Step 5: Prints e vídeo:**
  - os prints:
    - o Progresso com o `corpo`;
    - o peso nos intervalos de 3 meses e de 1 ano, com a seleção num ponto;
    - um dia com duas pesagens;
    - a folha de registrar e o alerta dos 15 %;
    - a meta e o ritmo;
    - o peso vazio, com o `vazio`;
    - o Início com a engrenagem e os Ajustes abertos por ela;
    - o peso e o Progresso em AX5;
    - o peso no Ultravioleta e no Cobre.
  - um vídeo registrando uma pesagem e apagando com "Desfazer".
- [ ] **Step 6: Commit** "A aba Progresso e o peso".

Fica para o aparelho: o arraste no gráfico a 120 Hz e os Audio Graphs falados.

---

### Task 9: As medidas

**Depende de:** Tasks 2 e 8.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 5.

**Files:**
- Create: `apple/HexGym/Body/MeasurementsView.swift`, `MeasurementSheet.swift`, `ManageMeasurementsView.swift`, `MeasurementsModel.swift`
- Create: `apple/HexGymTests/MeasurementsModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `measurements`), `apple/HexGym/Progress/ProgressView.swift` (o cartão das medidas), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.measurements(key:range:now:)`, `engine.measurementEntry(day:)`, as ações das medidas, `.setSetting(.measureUnit(…))`, `TrendChart`, `RangePicker` e `ProgressCache`.
- **Produces:**
  - `MeasurementsView`:
    - o `Picker` da medida (do `available`, abrindo na `key` que o motor der, a cintura) e o último valor com a unidade;
    - a diferença para o anterior ("−1,5 cm desde 12 de nov.");
    - o `RangePicker`, que começa em "3M", como o openGym;
    - o `TrendChart` (duas séries na pressão arterial);
    - a `List` das medições, cada uma com a data, quantas medidas e as três primeiras.
    - Tocar abre a folha de editar, que manda o `saveMeasurement` com o `from` da medição e pode mudar a data. Deslizar apaga, com um `.alert`, como o openGym.
    - Na barra: "Registrar" (`plus`) e "Gerenciar medidas".
    - Sem medição, o `ContentUnavailableView` "Nenhuma medida ainda".
  - `MeasurementSheet`:
    - a data;
    - um campo decimal por medida ligada (`TextField` com o teclado decimal, no idioma do aparelho), com a unidade ao lado;
    - a pressão arterial em dois campos e o pulso, com o aviso do `bpProblem` em texto;
    - a nota, com até 500 letras.
    - O por cento recusa mais que 100. "Salvar" fica desligado sem nenhum valor e sem nota. Os erros do motor (a data que já tem medição, a pressão com problema) aparecem em texto embaixo do campo.
  - `ManageMeasurementsView`:
    - a unidade de comprimento ("Centímetros", "Polegadas", "Igual ao peso");
    - as medidas do openGym, com um `Toggle` cada;
    - "Suas medidas", os campos próprios, cada um com renomear, a unidade e apagar.
    - "Adicionar medida" pede o nome e a unidade num `Picker` (cm, in, %, kg, lb ou "Sem unidade"). Com valores gravados, o `Picker` só mostra as unidades do mesmo tipo e explica "Para outro tipo de medida, crie uma nova."
    - Apagar um campo próprio pede um `.alert` ("Apagar Massa muscular? Os valores dela saem de todas as medições.").
    - Os erros do nome vêm do motor, em texto.
  - `struct MeasurementsModel`: os textos, a conversão do texto digitado para número no idioma do aparelho e a fala do VoiceOver.

- [ ] **Step 1: Write the failing tests** em `MeasurementsModelTests.swift`, 5 testes:
  1. O texto digitado "82,5" em pt-BR e "82.5" em inglês viram 82,5, e "abc" não vira número.
  2. A diferença e a data, nos dois idiomas.
  3. Num perfil em lb, a cintura aparece em in e a "Massa muscular" continua em kg. Com "Centímetros", a cintura fica em cm (Foco da revisão 1).
  4. Com o motor de verdade e o `corpo`, salvar, editar mudando a data e apagar uma medição mudam a lista, e uma medição nova numa data ocupada mostra o texto do openGym (Foco da revisão 4).
  5. Com todas as medidas desligadas e sem campo próprio, a folha diz para ligar uma medida em "Gerenciar medidas" (Foco da revisão 3).
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** a tela, a folha e o gerenciar.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints:**
  - as medidas com a cintura, com a "Massa muscular" e com a pressão arterial;
  - a folha de registrar;
  - o gerenciar, com um campo próprio;
  - o alerta de apagar o campo;
  - o vazio;
  - a tela e a folha em AX5.
- [ ] **Step 6: Commit** "As medidas: registrar, ver e gerenciar".

---

### Task 10: A visão geral: os números, a sequência, o cardio e a atividade

**Depende de:** as Tasks 3 e 8, e a #141 (o detalhe do treino).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2 e 6.

**Files:**
- Create: `apple/HexGym/Progress/SummaryTiles.swift`, `LifetimeCard.swift`, `StreakCard.swift`, `StreakRuleSheet.swift`, `CardioWeekCard.swift`, `CardioGoalsSheet.swift`, `apple/HexGym/Progress/Charts/ActivityHeatmap.swift`, `apple/HexGym/Progress/SummaryModel.swift`
- Create: `apple/HexGymTests/SummaryModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressView.swift` (a parte "Visão geral", com os cartões desta Task, e as partes pelo `parts`), `apple/HexGym/RootView.swift` (o `-HexGymSheet sequencia`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.progressSummary(now:)`, `engine.activity(metric:now:)`, `engine.streakRules()`, `AppModel.perform(.setStreakRule(…))`, `.setCardioGoals(…)`, `.setSetting(.heatmapMetric(…))`, o `WorkoutDetailView` da #141 e o `ProgressCache`.
- **Produces:**
  - `SummaryTiles`: os números em `RollingNumber` (Treinos, Este mês e, com o módulo `body`, o Peso em 30 dias com a cor da meta), numa grade que vira uma coluna a partir de AX3.
  - `LifetimeCard`: "Levantado no total", com o volume, os treinos, as séries e as horas (só a partir de 1 h) e a comparação do openGym (o `likenessOf`, como "o peso de 3 elefantes"). Só aparece com o `lifetime` do resumo.
  - `StreakCard`: a sequência de semanas, o melhor, os congelamentos guardados e a regra em uso; o botão "Regra" abre o `StreakRuleSheet`, com as três regras do openGym e o texto de cada uma, e diz que a troca vale daqui para a frente. Só aparece com o `streak` do resumo.
  - `CardioWeekCard`: as metas de cardio da semana, cada uma com a barra em `SlantedSegments` e o número ("45 de 90 min"); "Metas" abre o `CardioGoalsSheet`, com até `GOALS_MAX` metas (o tipo, a unidade e o valor).
  - `ActivityHeatmap`: a grade de 53 por 7 em Swift Charts (`RectangleMark`).
    - Quatro tons do accent e um quinto vazio, com os meses no eixo de cima.
    - O `Picker` "Tempo" e "Volume", gravado no documento, e a legenda "Menos" e "Mais".
    - Tocar num dia com um treino abre o detalhe dele. Com mais de um, abre um `Menu` com os treinos do dia. Um dia vazio não faz nada.
    - O VoiceOver lê por semana ("Semana de 3 de nov., 3 treinos").
  - `struct SummaryModel`: os textos dos números (o volume em t, ou em mil lb a partir de 10.000), da sequência, do cardio, a fala de cada um e a da semana da atividade.

- [ ] **Step 1: Write the failing tests** em `SummaryModelTests.swift`, 6 testes:
  1. Os textos dos números e do total levantado, nos dois idiomas e nas duas unidades.
  2. A fala da semana da atividade.
  3. O resumo sem treino dá zeros, "Sem pesagem" e nenhum cartão de sequência, total ou cardio (Foco da revisão 3).
  4. Com o motor de verdade e o `semana-ppl`, a atividade termina no fim da semana de hoje, e o dia de um treino tem a chave dele.
  5. Os textos da sequência e das três regras, e trocar a regra pelo `setStreakRule` muda a regra lida.
  6. Gravar duas metas de cardio pelo `setCardioGoals` faz o cartão mostrar as duas, com o texto de cada uma.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** os números, o total, a sequência e a regra, o cardio, a atividade e as partes do Progresso.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 6.
- [ ] **Step 5: Prints:**
  - o Progresso inteiro com o `corpo`, em duas ou três telas;
  - a folha da regra da sequência e a das metas de cardio;
  - a atividade em "Tempo" e em "Volume";
  - o vazio;
  - o Progresso em AX5.
- [ ] **Step 6: Commit** "A visão geral do Progresso: os números, a sequência, o cardio e a atividade do ano".

Fica para o aparelho: o Progresso abrindo com um histórico grande (a meta da seção 8.13).

---

### Task 11: O progresso de um exercício e o nível de força

**Depende de:** as Tasks 4 e 8, e a #141.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 7.

**Files:**
- Create: `apple/HexGym/Numbers/ExerciseProgressView.swift`, `ExercisePickerView.swift`, `OneRepMaxSheet.swift`, `StrengthLevelCard.swift`, `AboutYouSheet.swift`, `ExerciseProgressModel.swift`
- Create: `apple/HexGymTests/ExerciseProgressModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `exercise`), `apple/HexGym/Progress/ProgressView.swift` (o cartão "Exercícios", na parte "Levantamentos", com os três de sessão mais recente), `apple/HexGym/Library/ExerciseDetailView.swift` (o botão "Progresso", quando há histórico), `apple/HexGym/Settings/SettingsView.swift` (a linha "Fórmula do 1RM"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.exercisesWithHistory(query:)`, `engine.exerciseProgress(exerciseId:metric:range:now:)`, `engine.oneRepMax(…)`, `engine.strengthLevel(exerciseId:now:)`, `AppModel.perform(.setAbout(…))`, `.setSetting(.oneRmFormula(…))`, `TrendChart`, `RangePicker` e `ProgressCache`.
- **Produces:**
  - `ExercisePickerView`: a lista com busca (`.searchable`) dos exercícios com histórico, cada um com o número de sessões e a última data.
  - `ExerciseProgressView`:
    - o nome e o `Picker` das métricas que o exercício tem;
    - o `RangePicker`, que começa em "Tudo", como o openGym;
    - o "Melhor" do período todo, com o `RecordStamp`;
    - o `TrendChart`, com as linhas por série na métrica "Por série" (até cinco) e o esforço como intensidade do ponto;
    - o aviso do intervalo curto;
    - o `StrengthLevelCard`;
    - as cinco últimas sessões (tocar abre o detalhe do treino) e o botão "Calcular 1RM".
  - `StrengthLevelCard`: o nível em texto e em `SlantedSegments` de cinco níveis, com o peso que falta para o próximo.
    - Com `maleTable`, ele avisa, como o openGym, que usa a tabela masculina enquanto o perfil não diz o sexo, com o botão "Sobre você", que abre o `AboutYouSheet`.
    - Com `approx`, ele diz que o nível usa a pesagem mais próxima.
    - Com `null`, o cartão não aparece.
  - `AboutYouSheet`: o sexo ("Feminino", "Masculino", "Prefiro não dizer") e o ano de nascimento, gravados pelo `setAbout`.
  - `OneRepMaxSheet`:
    - a carga (`LoadInput`), as repetições (`RepsInput`) e, quando o perfil usa, o esforço (`EffortInput`);
    - o 1RM estimado grande, com as fórmulas embaixo e a do perfil marcada.
  - A linha "Fórmula do 1RM" nos Ajustes: um `Picker` com os nomes do motor.
  - `struct ExerciseProgressModel`: os textos, o nome de cada métrica e a fala do gráfico ("1RM estimado do supino reto, de 80 para 92,5 kg em 6 meses, melhor 95 kg em 2 de out.").

- [ ] **Step 1: Write the failing tests** em `ExerciseProgressModelTests.swift`, 5 testes:
  1. Os nomes das métricas e a fala do gráfico, nos dois idiomas.
  2. Com uma sessão só, no intervalo "1M", o aviso do intervalo curto (Foco da revisão 3).
  3. Com o motor de verdade e o `semana-ppl`, a lista de exercícios vem do mais recente, e o supino tem as métricas `top`, `perSet` e `e1rm`.
  4. A calculadora com 100 kg e 5 repetições dá o valor do Epley.
  5. O cartão do nível, sem sexo no perfil, mostra o nível com o aviso da tabela masculina e o botão "Sobre você"; com o `corpo`, sem o aviso; e some num exercício sem padrão (Foco da revisão 3).
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** a busca, a tela, o nível, a folha "Sobre você", a calculadora, o botão no detalhe e a linha dos Ajustes.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints:**
  - a busca;
  - o supino em "1RM estimado" e em "Por série";
  - um exercício com uma sessão;
  - o nível de força e a folha "Sobre você";
  - a calculadora;
  - o detalhe do exercício com o botão;
  - a tela em AX5.
- [ ] **Step 6: Commit** "O progresso de cada exercício, o nível de força e a calculadora de 1RM".

---

### Task 12: Os músculos: o volume da semana, a recuperação e a força

**Depende de:** Tasks 4 e 8.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 8.

**Files:**
- Create: `apple/HexGym/Muscles/MusclesView.swift`, `MuscleDetailView.swift`, `MuscleTargetSheet.swift`, `MusclesModel.swift`
- Create: `apple/HexGymTests/MusclesModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (as rotas `muscles` e `muscle`), `apple/HexGym/Progress/ProgressView.swift` (o cartão "Recuperação" da "Visão geral", com as três contas em `SlantedSegments`, e o cartão "Músculos" de "Levantamentos"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:**
  - `engine.muscles(mode:weekOffset:now:)`, `engine.muscleDetail(_:now:)` e `AppModel.perform(.setMuscleTarget(…))`.
  - O `ProgressCache`, com o relógio de um minuto do openGym, por `TimelineView(.everyMinute)`, sem chamar o motor fora do minuto.
- **Produces:**
  - `MusclesView`: o `Picker` "Volume", "Recuperação" e "Força".
    - **Volume:**
      - as setas de semana;
      - uma linha por músculo, com as séries feitas, a faixa desenhada (do `lo` ao `hi`), a marca do planejado e o status em texto ("Dentro da faixa", "Abaixo", "Acima");
      - os não treinados embaixo;
      - tocar e segurar numa linha abre o `MuscleTargetSheet`.
    - **Recuperação:** três seções ("Cansados", "Recuperando", "Prontos"), com uma linha por músculo: o nome, a barra de fadiga em três zonas e o texto ("Pronto em 18 h", "Pronto").
    - **Força:** os músculos com a força estimada e os destreinados ("6 semanas sem treinar").
    - Tocar num músculo abre o detalhe.
  - `MuscleDetailView`:
    - o nome, o estado em texto, a fadiga, a força e a faixa;
    - os exercícios do músculo, com a força estimada e o nível de cada um. Tocar abre o progresso do exercício (Task 11, pela rota `exercise`).
  - `MuscleTargetSheet`: o de e até das séries da semana (`Stepper`, de 0 a 40) e "Voltar ao padrão".
  - `struct MusclesModel`: os textos, a fala de cada linha ("Quadríceps, cansado, pronto em 18 horas"; "Peitoral, 12 séries, dentro da faixa de 10 a 20") e o agrupamento.

- [ ] **Step 1: Write the failing tests** em `MusclesModelTests.swift`, 5 testes:
  1. A fala das linhas, nos três modos e nos dois idiomas.
  2. O agrupamento e a ordem da recuperação.
  3. Sem treino, todos prontos, a força em "Sem dados ainda" e o volume em 0 com a faixa (Foco da revisão 3).
  4. Com o motor de verdade e o `semana-ppl`, a recuperação tem os 21 músculos.
  5. Mudar a faixa do peitoral pelo `setMuscleTarget` muda o status.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** os três modos, o detalhe, a faixa e os cartões.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints:**
  - os três modos com o `semana-ppl`;
  - a semana passada no volume;
  - a folha da faixa;
  - o detalhe do peitoral;
  - o vazio;
  - com Aumentar Contraste;
  - a lista em AX5.
- [ ] **Step 6: Commit** "Os músculos: o volume da semana, a recuperação e a força".

---

### Task 13: O esforço, o tempo por exercício e o equilíbrio estrutural

**Depende de:** Tasks 3 e 8.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 2.

**Files:**
- Create: `apple/HexGym/Numbers/EffortView.swift`, `ExerciseTimeCard.swift`, `StructuralBalanceView.swift`, `NumbersModel.swift`
- Create: `apple/HexGymTests/NumbersModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (as rotas `effort` e `balance`), `apple/HexGym/Progress/ProgressView.swift` (a parte "Esforço", o cartão do tempo por exercício, e o cartão do equilíbrio em "Levantamentos"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.effort(days:now:)`, `engine.exerciseTime(days:now:)`, `engine.structuralBalance(template:)`, `AppModel.perform(.overrideBalance(…))`, `.setSetting(.balanceTemplate(…))`, `TrendChart` e `ProgressCache`.
- **Produces:**
  - `EffortView`:
    - o intervalo (30 dias, 90 dias, 1 ano, tudo) e o resumo do openGym;
    - o `TrendChart` das semanas, invertido para o RIR;
    - o histograma em barras (Swift Charts, `BarMark`);
    - o número marcado como estimado quando o `estimated` é verdadeiro, como o openGym.
    - A parte "Esforço" aparece como o `parts` do resumo diz: com o esforço, ou com o módulo de esforço ligado e tempos registrados.
  - `ExerciseTimeCard`: o tempo por exercício do openGym, com o `Picker` do intervalo (90 dias por padrão) e o texto do openGym sem tempos no intervalo ("Nenhuma série com tempo neste período."), em "Esforço" ou, com o módulo de esforço desligado, em "Levantamentos", só quando o `hasTime` do resumo é verdadeiro.
  - `StructuralBalanceView`:
    - o `Picker` do modelo;
    - uma linha por papel, com o exercício, o atual, a meta, o status em texto e cor, e o menu "Trocar exercício", que abre a biblioteca para escolher um;
    - os avisos "Precisa do peso do corpo" e "Precisa do exercício de base", como no openGym.
  - `struct NumbersModel`: os textos e as falas das telas e do cartão do tempo.

- [ ] **Step 1: Write the failing tests** em `NumbersModelTests.swift`, 4 testes:
  1. Os textos do esforço nas duas escalas, com e sem a marca de estimado.
  2. O status do equilíbrio em texto, nos dois idiomas.
  3. Com o motor de verdade e o `vazio`, a parte "Esforço" não aparece no Progresso (Foco da revisão 3).
  4. O cartão do tempo vai para "Levantamentos" com o módulo de esforço desligado e some sem tempos registrados.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** as duas telas e os cartões.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints:**
  - as duas telas e o cartão do tempo com o `corpo`;
  - o equilíbrio com um exercício trocado;
  - as duas em AX5.
- [ ] **Step 6: Commit** "O esforço, o tempo por exercício e o equilíbrio estrutural".

---

### Task 14: O Apple Health

**Depende de:** Tasks 6 e 9 (a 9 depende da 8; o cartão da composição vai na tela das medidas). A Task 13 da fase 4 (o `startWatchApp`) espera esta Task.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 10.

**Files:**
- Create: `apple/HexGym/Health/HealthSync.swift`, `HealthState.swift`, `HealthSettingsView.swift`, `HealthModel.swift`
  - O `HealthSync.swift` tem o `HKHealthStore`, gravar, tirar e ler.
  - O `HealthState.swift` cuida do arquivo `health.json` no App Group: `on`, `since`, `written`, `readWeight`, `readHeartRate`, `readBody`, `body` (o `store` da composição), `seen`, `at` e `error`.
- Create: `apple/HexGym/Body/HealthBodyCard.swift`, o cartão da composição lida do Apple Health, como o `HealthBodyCard` do `Measurements.jsx`
- Create: `apple/Config/InfoPlist.xcstrings` (as duas frases de uso, em pt-BR e inglês), `apple/HexGymTests/HealthModelTests.swift`
- Modify: `apple/Config/HexGym.entitlements` (`com.apple.developer.healthkit`), `apple/Config/HexGym-Info.plist` (`NSHealthShareUsageDescription` e `NSHealthUpdateUsageDescription`), `apple/HexGym.xcodeproj/project.pbxproj` (a capacidade do HealthKit no alvo `HexGym`, só ele; o alvo do Watch é da fase 4), `apple/HexGym/Settings/SettingsView.swift` (a seção "Apple Health"), `apple/HexGym/AppModel.swift` (depois de cada gravação do documento, um `HealthSync.sync` sem esperar), `apple/HexGym/RootView.swift` (o `-HexGymHealthState <estado>`, só no Debug), `apple/HexGym/Body/MeasurementsView.swift` (o `HealthBodyCard` em cima da lista, quando há composição lida), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.healthPlan(written:since:now:)`, `engine.healthBodyComp(store:records:)`, `engine.bodyComp(store:)` e, pelo `AppModel.perform`, `.healthWeighIns(…)` e `.healthHeartRate(…)`.
- **Produces:**
  - `actor HealthSync`:
    - `func enable() async -> HealthEnableResult`: pede a permissão de gravar treinos, calorias ativas, peso, gordura corporal e cintura, e grava o `since` de hoje.
    - `func disable(removeWritten: Bool) async`.
    - `func sync(plan: HealthPlan) async`:
      - grava os treinos com o `HKWorkoutBuilder`, `.traditionalStrengthTraining`, ou o tipo do `type`, e as calorias;
      - grava as amostras com o `HKMetadataKeySyncIdentifier` igual ao id `hexgym-…` e o `HKMetadataKeySyncVersion`;
      - tira os de `remove` e guarda o `written`.
      - **O treino que o Watch já salvou:** antes de gravar um treino, procura o id por `HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: [id])`, em qualquer fonte que não seja o próprio app (`sourceRevision.source.bundleIdentifier` diferente do do app). Se o Watch já salvou o treino, o iPhone não grava e anota o id como gravado; quando o Watch não mediu as calorias, o iPhone grava a estimativa ligada ao treino dele. É a regra `watchSaved` do `AppleHealthPlugin.swift` do 1.4.6 (linhas 434 a 447 e 508 a 519). Um treino do próprio iPhone que mudou é regravado, como qualquer registro com o `SyncVersion` (Foco da revisão 4).
    - `func readWeights(since: Date) async -> [HealthWeight]`, `func readHeartRate(from: Date, to: Date) async -> [HealthHeartRate]` e `func readBodyComp(since: Date) async -> [HealthRecord]`. A composição lida passa pelo `engine.healthBodyComp` e o `store` volta para o `health.json`, nunca para o documento. Usam as janelas do openGym: 30 dias na primeira vez, 24 h dos batimentos, de novo a cada 10 min e ao voltar para a frente.
  - `HealthSettingsView`:
    - o `Toggle` "Apple Health", com a explicação do que vai, e o "desde" ("Grava o que você registrar a partir de hoje");
    - os `Toggle` "Ler peso", "Ler batimentos" e "Ler composição corporal";
    - o aviso dos treinos em dobro com o openGym;
    - o erro em texto ("O HexGym não tem permissão. Abra os Ajustes do iPhone para dar.");
    - "Desligar e tirar o que o HexGym gravou", num `.alert`.
  - `struct HealthModel`: os textos e a decisão de quando ler de novo (a janela e o intervalo), testável sem o HealthKit.

- [ ] **Step 1: Write the failing tests** em `HealthModelTests.swift`, 4 testes:
  1. Os textos dos estados (desligado, ligado, sem permissão, erro), nos dois idiomas.
  2. A decisão de ler de novo: 10 min, a volta para a frente e a primeira vez com 30 dias.
  3. O `HealthState` grava e lê o `health.json` numa pasta temporária, sem perder chave.
  4. Com o motor de verdade e o `corpo`, o plano com o `since` de hoje só tem os registros de hoje; e a composição lida vai para o `HealthState`, sem mudar a `revision` do documento (Foco da revisão 4).
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** o `HealthSync`, o estado, a seção dos Ajustes e a capacidade do HealthKit.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 4. O build do alvo `HexGym` com a capacidade nova passa sem assinatura, como o `check.mjs` faz.
- [ ] **Step 5: Prints:**
  - a seção "Apple Health" desligada, ligada e com o erro de permissão (pelo `-HexGymHealthState <estado>`, só no Debug);
  - as medidas com o cartão da composição, com um `store` preparado no teste;
  - o alerta de desligar;
  - a seção em AX5.
- [ ] **Step 6: Commit** "O Apple Health: treinos, pesagens e medidas, e ler o peso, os batimentos e a composição".

Fica para o aparelho:
- a permissão do Health;
- os treinos, as calorias, as pesagens, a gordura e a cintura no app Saúde;
- ler o peso, os batimentos e a composição;
- o treino do Watch sem cópia.

Se a conta da Apple precisar da capacidade do HealthKit ligada no App ID (`app.hexgym`), é um passo do founder no portal, pedido na issue.

---

### Task 15: As fotos de progresso

**Depende de:** Tasks 6, 8 e 10 (o `ActivityHeatmap`).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 11.

**Files:**
- Create: `apple/HexGym/Body/PhotosView.swift`, `PhotoCompareView.swift`, `PhotoCameraView.swift`, `PhotoStore.swift`, `PhotosModel.swift`
  - O `PhotoCameraView.swift` usa o `UIImagePickerController` com o `cameraOverlayView`.
  - O `PhotoStore.swift` guarda os arquivos em `<App Group>/media/<hash>.<ext>`, com o hash SHA-256 do CryptoKit.
- Create: `apple/HexGymTests/PhotoStoreTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `photos`), `apple/HexGym/Progress/ProgressView.swift` (o cartão com as três últimas, em "Corpo"), `apple/Config/HexGym-Info.plist` e `apple/Config/InfoPlist.xcstrings` (`NSCameraUsageDescription`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.photos(now:)`, `engine.compareLayout(count:)`, o `ActivityHeatmap` da Task 10, os casos das fotos da Task 6 pelo `AppModel.perform` (o `removePhoto` devolve o `PhotoUndo` que o "Desfazer" manda no `restorePhoto`), e o `PhotosPicker`.
- **Produces:**
  - `actor PhotoStore`:
    - `func save(_ data: Data, mime: String) throws -> MediaRef`: grava uma vez por hash, reduz para no máximo 2.048 px no lado maior, em HEIC ou JPEG, e devolve a referência com o tamanho e as dimensões.
    - `func url(for hash: String) -> URL?`.
    - `func thumbnail(for hash: String, side: CGFloat) async -> CGImage?`, guardada em memória.
  - `PhotosView`:
    - o `PhotosPicker` (até 20), com a data de cada foto pela data dela na biblioteca ou, sem data, hoje;
    - "Câmera", que abre a câmera com a última foto em transparência;
    - a grade por mês, do mais novo para o mais antigo, com as contas e o aviso do openGym (o `photoNudge`, como "Faz 30 dias da última foto") em cima.
    - Tocar abre a foto inteira, com "Mudar o dia", "Apagar" e o "Desfazer".
    - "Comparar" escolhe de 2 a 9.
    - Com alguma foto, o cartão "Dias com foto (últimos 12 meses)", com o `ActivityHeatmap` da Task 10 sobre o `grid`, a legenda "Menos" e "Mais" e a fala "{0} fotos". Tocar num dia rola a grade até ele, como o `jumpTo` do `ProgressPhotos.jsx` (linha 337).
    - Sem foto, o `ContentUnavailableView` "Nenhuma foto ainda", com "Adicionar fotos".
    - O aviso de "não coube" aparece quando o treino e o dia já têm o máximo.
  - `PhotoCompareView`: as fotos nas linhas do `compareLayout`, com a data e os dias entre elas. Com duas, um deslizador mostra a antes e a depois. O zoom de pinça vai até 4x.

- [ ] **Step 1: Write the failing tests** em `PhotoStoreTests.swift`, 4 testes:
  1. Salvar a mesma imagem duas vezes grava um arquivo só, com o hash certo.
  2. Uma imagem de 4.000 px sai com 2.048 px no lado maior.
  3. Com o motor de verdade e o `corpo`, adicionar uma foto num dia com treino põe ela no treino, e apagar e desfazer com o `PhotoUndo` devolve ela ao mesmo treino e à mesma posição (Foco da revisão 4).
  4. A fala da grade ("3 fotos, 12 de nov.").
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** o armazenamento, a grade, a foto, a câmera, o comparar e o cartão.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints:**
  - a grade com imagens geradas pelo teste (formas e cores lisas);
  - a foto aberta;
  - o comparar com 2 no meio do deslizador e com 4;
  - o vazio;
  - a grade em AX5.

  Nunca foto de pessoa.
- [ ] **Step 6: Commit** "As fotos de progresso".

Fica para o aparelho: a câmera com a foto anterior por cima, e o `PhotosPicker` com a biblioteca de verdade e a data das fotos.

---

### Task 16: O relatório

**Depende de:** Task 10.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 12.

**Files:**
- Create: `apple/HexGym/Report/ReportView.swift`, `ReportPage.swift`, `ReportPDF.swift`, `ReportModel.swift`
  - O `ReportView.swift` é a página na tela.
  - O `ReportPage.swift` é a mesma página em tamanho A4, para o PDF.
- Create: `apple/HexGymTests/ReportPDFTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (a rota `report`), `apple/HexGym/Progress/ProgressView.swift` (o cartão no fim), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.report(range:from:to:now:)`, `ActivityHeatmap` e `TrendChart`.
- **Produces:**
  - `ReportView`:
    - o `Picker` do intervalo ("7 dias", "4 semanas", "3 meses", "Escolher"), com as datas quando o intervalo é escolhido;
    - a página: os totais, a semana em barras, o calendário, os principais exercícios, os músculos e os recordes, como o `ReportSheet.jsx` do openGym;
    - o `ShareLink` "Exportar PDF".
  - `enum ReportPDF { static func make(_ report: ProgressReport, palette: HexPalette) throws -> URL }`: o `ImageRenderer` da `ReportPage` num PDF de páginas A4, numa pasta temporária, com o nome "HexGym relatório <de> a <até>.pdf".

- [ ] **Step 1: Write the failing tests** em `ReportPDFTests.swift`, 3 testes:
  1. Com o motor de verdade e o `semana-ppl`, o PDF de 4 semanas existe, tem pelo menos uma página, e o texto dele (pelo PDFKit) traz o total de treinos.
  2. O nome do arquivo, nos dois idiomas.
  3. Um período sem treino dá o PDF com "Nenhum treino neste período" (Foco da revisão 3).
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** a página, o PDF e o compartilhar.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints:**
  - o relatório de 4 semanas na tela;
  - a primeira página do PDF, convertida em PNG;
  - o vazio;
  - a tela em AX5.
- [ ] **Step 6: Commit** "O relatório em PDF".

---

### Task 17: Pesar antes do treino e registrar o peso pela Siri

**Depende de:** a Task 8 e a #144 da fase 3 (o provedor de atalhos do app).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 13.

**Files:**
- Create: `apple/HexGym/Intents/LogWeightIntent.swift`
- Create: `apple/HexGymTests/LogWeightIntentTests.swift`
- Modify: o provedor de atalhos da #144 e o `AppShortcuts.xcstrings` dele (o atalho novo), `apple/HexGym/Workout/WorkoutView.swift` (no `WorkoutLauncher.start`, a folha da pesagem antes do `session.perform(.start(...))`, só no caminho de um treino novo, e o `setWorkoutBw` logo depois do `start`), `apple/HexGym/Settings/SettingsView.swift` (o `Toggle` "Pesar antes do treino"), `apple/HexGym/RootView.swift` (o `-HexGymSheet pesar-antes`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `WeighInSheet(context: .beforeWorkout)` (Task 8), `AppModel.perform(.addWeighIn(…))`, `.setWorkoutBw(…)` (Task 1), `.setSetting(.weighIn(…))`, `engine.weighInBeforeWorkout()` (Task 1: o `weighIn` e o módulo `body`) e `engine.settings().weighIn` para o `Toggle`.
- **Produces:**
  - **A pesagem antes do treino:** com o `weighInBeforeWorkout` verdadeiro, o "Começar treino" de um treino novo (no Início e no editor de rotina) abre a `WeighInSheet`, com "Pular" e "Começar". O peso salvo entra antes do `start`, e logo depois do `start` o `setWorkoutBw` grava no treino o peso digitado, ou `null` com "Pular", como o `startFlow` do openGym. O "Retomar" e a Siri começam sem a folha. A mudança no `WorkoutLauncher.start` é combinada com a fase 3 no PR.
  - **O atalho:** `struct LogWeightIntent: AppIntent`, "Registrar peso".
    - O parâmetro do peso é um `Measurement<UnitMass>`, na unidade do perfil.
    - Grava uma pesagem de hoje com a hora de agora e o id `siri-<aleatório>`, e responde "Peso de hoje: 82,4 kg." sem abrir o app.
    - A frase "Registrar peso no HexGym" entra no provedor, em pt-BR e inglês.

- [ ] **Step 1: Write the failing tests** em `LogWeightIntentTests.swift`, 5 testes:
  1. Com o motor de verdade e o `corpo`, o intent com 82,4 kg grava uma pesagem de hoje e devolve o texto. Uma segunda pesagem no mesmo dia fica ao lado da primeira.
  2. Num perfil em lb, 180 lb grava 180.
  3. Um peso fora do limite devolve o erro em texto, sem gravar.
  4. Com o motor de verdade, o `bwDaily` em "Primeira" e uma pesagem de 80 kg às 07:00 de hoje, começar um treino com 82 kg na folha deixa o treino com `bw` 82; com "Pular", com `bw` nulo.
  5. Com o módulo `body` desligado, ou o `weighIn` desligado, o launcher não pede a folha.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** a folha antes do treino, o ajuste e o intent.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints e vídeo:**
  - os prints:
    - a folha antes do treino, pelo `-HexGymSheet pesar-antes`;
    - o ajuste nos Ajustes;
    - o atalho no app Atalhos do simulador.
  - um vídeo do "Começar treino" com a pesagem e o zoom para o treino.
- [ ] **Step 6: Commit** "Pesar antes do treino e registrar o peso pela Siri".

Fica para o aparelho: a Siri por voz, em pt-BR e inglês.

---

### Task 18: A dica e as sessões de recuperação

**Depende de:** Task 12.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 14.

**Files:**
- Create: `apple/HexGym/Muscles/RecoveryHintCard.swift`, `RecoverySessionSheet.swift`, `RecoverySessionsView.swift`, `RecoveryModel.swift`
- Create: `apple/HexGymTests/RecoveryModelTests.swift`
- Modify: `apple/HexGym/Home/HomeView.swift` (o cartão da dica, quando há dica), `apple/HexGym/Muscles/MusclesView.swift` (no modo "Recuperação", "Registrar recuperação" e a lista da semana), `apple/HexGym/Settings/SettingsView.swift` (o `Toggle` "Dica de recuperação no Início"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.recoveryHint(now:)` (já `nil` com o módulo `health` desligado), `engine.recoverySessions(from:to:)`, `AppModel.perform(.saveRecovery(…))`, `.deleteRecovery(…)`, `.setRecoveryHint(…)` e `.dismissRecoveryHint(today:)`.
- **Produces:**
  - `RecoveryHintCard`: um `HexGlassCard` com o texto do motor ("Pernas ainda cansadas: hoje, treine mais leve"), "Ver músculos", que abre a aba Progresso na rota `muscles`, e "Agora não", que manda o `dismissRecoveryHint` com o dia de hoje. Sem dica, nada aparece.
  - `RecoverySessionSheet`: o tipo (sauna, gelo, massagem, mobilidade, caminhada, outro) e os minutos, com os atalhos do `RECOVERY_PRESETS` em botões. Também a data e "Salvar".
  - `RecoverySessionsView`: as sessões da semana, com o total. Deslizar apaga.
  - `struct RecoveryModel`: os textos e as falas.

- [ ] **Step 1: Write the failing tests** em `RecoveryModelTests.swift`, 4 testes:
  1. Os textos das cinco dicas (descanso, mais leve, dividir, coberto e esquecido), nos dois idiomas.
  2. Com o motor de verdade e o `semana-ppl`, salvar uma sauna de 15 minutos aparece na lista e no total da semana.
  3. Com a dica desligada, o Início não mostra o cartão.
  4. "Agora não" esconde o cartão só até o dia seguinte.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** o cartão, a folha, a lista e o ajuste.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints:**
  - o Início com a dica;
  - a folha da sessão;
  - a lista da semana;
  - o cartão em AX5.
- [ ] **Step 6: Commit** "A dica de recuperação no Início e as sessões de recuperação".

---

### Task 19: "Seu mês" e "Seu ano"

**Depende de:** Tasks 7 e 10.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 15.

**Files:**
- Create: `apple/HexGym/Year/StoryView.swift`, `StoryCardView.swift`, `StoryShare.swift`, `StoryModel.swift`
- Create: `apple/HexGymTests/StoryModelTests.swift`
- Modify: `apple/HexGym/Progress/ProgressDestination.swift` (as rotas `year` e `month`), `apple/HexGym/Progress/ProgressView.swift` (no fim, "Seu mês" com o mês oferecido e "Seu ano" com os anos com dados), `apple/HexGym/Home/HomeView.swift` (o cartão de chamada de "Seu ano" na temporada, com "Ver" e "Agora não"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** `engine.yearsWithData()`, `engine.monthsWithData(now:)`, `engine.homeYearCard(now:)`, `engine.yearCards(year:)`, `engine.monthCards(month:)` e `AppModel.perform(.markYear(…))`.
- **Produces:**
  - `StoryView`: os cartões de um ano ou de um mês em páginas que deslizam na horizontal (`TabView` com `.page`), em tela cheia, com o índice embaixo e "Compartilhar" em cada cartão. Abrir um ano marca `'opened'`. Com Reduzir Movimento, troca de página sem animação.
  - `StoryCardView`: um cartão no design system, com o número grande em Barlow, as linhas e os blocos, no tamanho 1080 por 1920 para compartilhar.
  - `enum StoryShare { static func image(_ card: StoryCard, palette: HexPalette) -> UIImage }`: o `ImageRenderer` do cartão, para o `ShareLink`.
  - `struct StoryModel`: os textos e a fala de cada cartão.

- [ ] **Step 1: Write the failing tests** em `StoryModelTests.swift`, 4 testes:
  1. Com o motor de verdade e o `semana-ppl`, o ano tem cartões, a fala do primeiro traz o total de treinos, e nenhum texto diz "openGym".
  2. O mês oferecido tem cartões, e um mês sem treino não aparece no Progresso (Foco da revisão 3).
  3. O `StoryShare` gera uma imagem de 1080 por 1920.
  4. "Agora não" no Início marca `'dismissed'`, e o cartão some (Foco da revisão 3: um ano sem treino não mostra cartão).
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** a tela, os cartões, o compartilhar e as entradas no Progresso e no Início.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints e vídeo:**
  - os prints: três cartões do ano, dois do mês, o Início com a chamada e um cartão em AX5;
  - um vídeo passando os cartões.
- [ ] **Step 6: Commit** "Seu mês e Seu ano".

---

### Task 20: O mapa muscular

**Depende de:** a Task 12 e a #101 da fase 2 (a `BodyFigureView`), que espera a #100 e o `/decide 10` do founder. Sem a #101 em `develop`, a Task não começa.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 9.

**Files:**
- Create: `apple/HexGym/Muscles/MuscleMapView.swift`, `MuscleMapModel.swift`
- Create: `apple/HexGymTests/MuscleMapModelTests.swift`
- Modify: `apple/HexGym/Muscles/MusclesView.swift` (o corpo em cima da lista, frente e costas, nos três modos), `apple/HexGym/Progress/ProgressView.swift` (o corpo pequeno no cartão da recuperação), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- **Consumes:** a `BodyFigureView` e o `BodyArt` da #101, o `RegionCatalog` (o `group` de cada região), os `levels` do `engine.muscles(mode:weekOffset:now:)` e o `engine.settings().body`.
- **Produces:**
  - `struct MuscleMapModel`: de um mapa `slug → nível` (0 a 4) para as regiões do `RegionCatalog`.
    - Os 21 músculos do modelo 2 do openGym, com o `front-delts`, o `side-delts` e o `rear-delts` nas regiões do ombro e o `lats` separado do `upper-back`.
    - A opacidade de cada nível é de 0, 25, 50, 75 e 100 % do accent. Com Aumentar Contraste, vale a escala da #101.
  - `MuscleMapView`: frente e costas lado a lado, com a legenda dos níveis. Tocar numa região abre o músculo, pela rota `muscle`. O VoiceOver lê o mapa como a lista da Task 12, e o desenho é decorativo.

- [ ] **Step 1: Write the failing tests** em `MuscleMapModelTests.swift`, 3 testes:
  1. Os 21 músculos do openGym caem em pelo menos uma região cada, e nenhuma região fica com dois músculos.
  2. O nível 4 do quadríceps acende só as regiões do quadríceps.
  3. Com Aumentar Contraste, a escala muda.
- [ ] **Step 2: Run** a parte `app`, com uma vaga de build. Expected: falham.
- [ ] **Step 3: Implement** o mapa e os dois lugares.
- [ ] **Step 4: Run** a parte `app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints:**
  - a recuperação com o corpo, nos dois corpos;
  - a força e o volume com o corpo;
  - com Aumentar Contraste.
- [ ] **Step 6: Commit** "O mapa muscular da recuperação, da força e do volume".
