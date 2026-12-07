# Fase 5 do HexGym, frente C (Programas e coach): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da frente 5C. Cada Task é uma issue do milestone "Fase 5: O resto do openGym" (número 7), sub-issue do épico da frente, e um PR para `develop`: uma worktree e uma branch por Task, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** o founder roda as rotinas dele como um programa de semanas, com a intensidade de cada semana; troca a semana fixa por um rodízio; vê os três desafios do mês no Início e ganha as medalhas; escolhe quais partes do app quer ver; recebe o lembrete do treino, o empurrão quando pula um dia planejado e o aviso ao chegar na academia; e conversa com o coach, que propõe um plano, revisa o treino e muda a sessão em andamento, tudo dentro do app.

**Arquitetura:** as regras são as do openGym 1.4.6, que o sync da #166 traz para `frontend/src/lib`: `programmes.js`, `rotation.js`, `challenges.js`, `modules.js`, `nudge.js`, `coach.js`, `coach-adapt.js`, `coach-demo.js`, `coach-insights.js` e o núcleo `api/coach/core/`. Todos entram sozinhos no script do motor, menos o `coach-demo.js`: no 1.4.6 ele importa o `i18n.js`, que puxa o React, e a #166 faz nele a mesma mudança de uma linha que a #41 fez no `coach.js` (`./i18n.js` para `./i18n-core.js`). O `coach.js` também só fica limpo porque a #166 mantém o `plan-share.js` sem o `print-doc.js` e sem o `print-pictures.js` (este, novo no 1.4.4, chega ao `mobile.js` e ao Capacitor pelo `media-store.js`). A Task 3 confere que os dois entraram no script. Em `apple/Packages/HexEngine/JS/`, três módulos novos ligam essas regras ao documento aberto, como o `session.js` da fase 3 liga o controlador: o `plans.js` (programas e rodízio), o `motivation.js` (desafios, módulos e lembretes) e o `coach.js` (o coach: o trabalho, a proposta pendente, aplicar, descartar e voltar). O Swift lê e manda ações em JSON, e as telas usam o HexDesign. O que o openGym faz em plugins nativos (a cerca da academia, as notificações agendadas, a chave no Keychain) é Swift no app, com as regras copiadas do openGym e conferidas por casos gravados no Node. O coach roda no aparelho com o provedor de demonstração primeiro; a rede (a chave da própria pessoa e o servidor openGym) vem depois, pela #26 e pela frente A.

**Tecnologias:** Swift (`swift-tools-version: 6.2`), SwiftUI, MapKit, Core Location (`CLMonitor`), UserNotifications, Security (Keychain) e Swift Testing; JavaScript do motor (Node 22, `node --test` e Vitest do frontend); Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`, seções 4, 5, 6, 7 (o modelo de linguagem no aparelho), 8.2 (o `fetch` só para o coach), 8.3, 8.11, 8.12 e 9 (a linha "5. O resto do openGym"). As decisões visuais da fase 1 valem como estão: página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/`. A paridade é com o openGym 1.4.6 (`upstream/main` em `97f0c91`), que entra no `develop` pela #166.

## As três frentes da fase 5

A fase 5 ("O resto do openGym", milestone 7) corre em três frentes ao mesmo tempo, cada uma com a sua sessão, o seu plano, o seu épico e a sua página:
- **A, dados e sincronização:** o servidor openGym e o pareamento, a importação (Strong, Hevy, CSV), o backup e a exportação. É dela a #26 (o `fetch` no motor).
- **B, corpo e números:** peso e medidas, estatísticas e gráficos, mapa muscular e recuperação.
- **C, programas e coach:** este plano.

O sync do openGym 1.4.6 é a #166, fora das três frentes, tocado pela sessão da 5C; as três dependem dele. A versão da fase 5 também fica fora das frentes: a sessão principal a faz depois que as três terminarem.

## Escolhas desta frente

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da frente 5C (Artifact, publicada pela sessão da frente) mostra as telas propostas e, a cada merge, o PR, os prints do simulador e a escolha.

As escolhas recomendadas deste plano:
1. **Onde moram os programas:** na aba Rotinas, que já tem as rotinas e a semana. Embaixo da semana, uma linha "Programas" abre a lista; o programa em andamento aparece em cima da semana, com o nome e "Semana 2 de 6". No openGym, os programas saem do menu do Plano (`Plan.jsx:173`); no HexGym, a aba Rotinas faz o papel do Plano (Tasks 4 e 5).
2. **A lista e o editor de programas:** como os do openGym (`views/Programmes.jsx`). A lista tem o programa em andamento (com "Pausar", "Retomar", "Editar" e "Encerrar programa"; no fim, "Outra vez, um pouco mais pesado", "Repetir" e "Voltar ao meu plano"), "Seus programas", "Novo programa" e os três programas prontos. O editor tem o nome, o número de semanas (um `Stepper` da Apple, de 1 a 16), o calendário (semana fixa ou rodízio, tirado do plano de agora por "Usar meu plano atual"), a lista das semanas e "Começar programa", com o `.alert` do openGym ("A agenda dele substitui seu plano até você encerrar. Depois seu plano volta do jeito que estava."). A semana abre numa folha (`.sheet`): "Semana de deload" (um `Toggle`), "Esforço da semana" (RPE de 6 a 10, ou o RIR equivalente quando o perfil usa RIR) e o %1RM de cada exercício, com "cerca de 80 kg" ao lado (Task 5).
3. **O rodízio:** a tela da semana ganha, em cima, um `Picker` segmentado da Apple, "Semana fixa" e "Rodízio". No rodízio, a lista é a sequência (as rotinas e os dias de descanso, na ordem), com "Adicionar rotina", "Adicionar descanso", arrastar para mudar a ordem e deslizar para tirar; embaixo, "Começar o rodízio" ou, com ele andando, "Próximo: Peito e tríceps" e "Recomeçar o rodízio". Trocar de modo não apaga nada: a semana fixa fica guardada, como no openGym (`chooseRotation` e `chooseFixedWeek`) (Task 4).
4. **Os desafios do mês:** um cartão de vidro no Início, embaixo da semana: "Desafios do mês", os três desafios com uma barra de progresso (os segmentos inclinados do HexDesign) e o número ("9 de 14 treinos"), e um menu com "Ocultar até o próximo mês". Um desafio feito ganha o carimbo do HexDesign, na cor de recorde, e o háptico de recorde; os três feitos dão "Mês de ouro!". Tocar no cartão abre "Medalhas", a estante dos meses, que no openGym fica nas Estatísticas (`ChallengesStatsCard`): as Estatísticas são da frente B, então a estante fica atrás do cartão do Início (Task 6).
5. **O programa no Início:** com um programa andando, o cartão de hoje ganha a linha "Programa Força 4 semanas · Semana 2 de 4" (ou "Semana de deload"), que abre o programa (Task 6).
6. **Os módulos:** nos Ajustes, uma linha "Módulos" com o resumo ("Tudo", "Só o treino", "Treino e corpo" ou "Do meu jeito"), que abre a tela do openGym (`views/Modules.jsx`): "Começar de", com os três presets, e uma chave por módulo, nos três grupos. Desligar nunca apaga nada, e a tela diz isso. Aparecem só os módulos que o HexGym já mostra em algum lugar; os outros ficam no documento como estão, e um preset escreve todos, como no openGym. Cada frente que fizer uma superfície de um módulo pergunta ao motor se ele está ligado (Task 7).
7. **O lembrete do treino e o empurrão:** nos Ajustes, "Lembrete do treino": a chave, a hora (o seletor de hora da Apple) e "Me avise quando eu pular um treino planejado", com o tom ("Amigável", "Chantagem emocional" e "Sargento instrutor", os do openGym). São notificações locais, agendadas pelo app para os próximos 14 dias a partir do documento (os dias planejados, os dias com nota e o que já foi treinado), e refeitas a cada mudança do documento. Sem permissão de notificação, a linha diz como ligar nos Ajustes do iPhone. O openGym confere de madrugada com o servidor (`nudge-check`); o HexGym refaz a agenda ao abrir, ao voltar para o app e ao terminar um treino, o que basta para quem treina só com o aparelho (Task 8).
8. **O lembrete de academia:** nos Ajustes, "Lembrete de academia", como o do openGym 1.4.6: a lista das academias e "Adicionar academia", que abre a busca primeiro ("Encontre a sua academia"), com os resultados do MapKit enquanto a pessoa digita (`MKLocalSearchCompleter`). Escolhida a academia, o editor mostra o mapa da Apple com o alfinete no centro, o raio em "Pequena", "Média" e "Grande" (75, 120 e 200 m), o endereço, "Me lembrar aqui", "Só em certos horários" e "Abrir no Mapas". Quem vigia é o sistema, pelo `CLMonitor`, com o app fechado; a notificação é a do openGym ("Academia à vista", "Pronto para treinar? 💪"), no máximo uma por dia. As academias ficam só no aparelho, no App Group, fora do documento, do backup e da sincronização, como no openGym. A permissão de localização é pedida em dois passos, "Ao usar o app" e depois "Sempre", com uma frase antes de cada um (Task 9).
9. **O aviso ao sair da academia:** com um treino em andamento, sair do raio de uma academia manda "Parece que você saiu da academia", com "Terminar agora" e "Continuar". "Terminar agora" abre o app no resumo do treino; o HexGym não termina o treino sem a pessoa ver o resumo (Task 9).
10. **O coach no aparelho:** o coach do openGym inteiro roda no motor (o pipeline, o validador, a aplicação das propostas, o voltar e o registro). O primeiro provedor é o de demonstração do openGym (`coach-demo.js`), que monta propostas de verdade a partir do documento, sem rede: é ele que deixa o founder ver e usar o coach já, e é o que as telas usam nos testes e nos prints. A tela diz que é uma demonstração. A chave da própria pessoa (Anthropic, OpenAI, Gemini, OpenRouter, MiniMax ou um endereço compatível com a OpenAI) vem na Task 13, e o servidor openGym na Task 14 (Tasks 3, 10 e 11).
11. **O modelo de linguagem da Apple não entra agora:** a seção 7 pede o modelo no aparelho "se o coach do openGym puder usá-lo", e ele não pode como o coach é hoje. Só as regras do coach (`api/coach/prompts/*.md`) têm de 12.500 a 18.000 caracteres por pedido, uns 3.100 a 4.500 tokens, e a janela do modelo do sistema é de 4.096 tokens para o pedido e a resposta juntos; o pedido inteiro, com os dados, passa de 10.000 tokens. Usar o modelo da Apple pediria regras e dados próprios, um coach diferente do openGym (seção 4). Fica registrado para voltar se o openGym ganhar um pedido pequeno, ou se a janela crescer (Task 3).
12. **Onde mora o coach:** um botão "Coach" na barra da aba Rotinas (no openGym, o Coach sai do Plano, `Plan.jsx:157`), que abre a conversa; nos Ajustes, "Coach" abre o modo, o consentimento e as perguntas. Com o módulo do coach desligado, os dois somem (Tasks 10 e 11).
13. **A conversa:** como a do openGym (`views/CoachChat.jsx`): as mensagens da pessoa e do coach, e as propostas em cartões de vidro. O cartão de um plano novo mostra as rotinas e a semana, com "Usar este plano" e "Agora não"; o de uma revisão mostra cada mudança ("Supino: 3 séries → 4") com a razão, uma marca por mudança e "Aplicar as escolhidas"; o do balanço de um treino mostra a nota, os destaques e "Na próxima". Depois de aplicar, "Desfazer a última mudança do coach" volta ao que era (até 3 vezes, o `SNAPSHOT_MAX`). Enquanto o coach pensa, a bolha "Pensando…" diz quanto costuma levar ("Costuma levar uns 2 minutos"), pelo `estimateMs` (Task 11).
14. **O coach no treino:** o menu de cada cartão da tela do treino ganha "Perguntar ao coach", que abre uma folha com os seis motivos do openGym (`ADAPT_REASONS`: "Dói", "Máquina ocupada", "Pouco tempo", "Em grande forma", "Sem energia" e "Outra coisa") e mostra a proposta de mudança da sessão, com "Aplicar" e "Agora não" (Task 12).
15. **A chave da própria pessoa:** guardada no Keychain do iPhone, só neste aparelho (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), nunca no documento, no backup ou na sincronização. Antes do primeiro pedido, a tela de consentimento do openGym mostra o que vai sair e para onde ("Isto vai para a Anthropic"), e um limite diário de pedidos (10, o do openGym) (Task 13).
16. **O que fica de fora nesta frente:** o calendário do Advento e os temas sazonais (a seção 8.12 deixa os sazonais do openGym fora do HexGym); a regra da sequência (`S.streakRule`), que é das Estatísticas, da frente B; compartilhar um programa por arquivo ou link (`plan-share.js`, `routine-link.js`), que vai com a exportação, da frente A; a descoberta de modelos na rede local (Ollama e LM Studio) e o OAuth do OpenRouter, que ficam para depois da Task 13; as superfícies dos módulos de outras frentes (cada frente liga as suas). O check-in da academia por NFC e código fica para a fase 6, com os outros recursos do sistema.

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3 e do levantamento do openGym 1.4.6 de 07/12/2026.

- **Plataforma e Xcode:** iOS 26 como mínimo, nada só do iOS 27; Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido, nem num comando que só imprime o caminho. Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A base:** toda Task depende da #166 (o openGym 1.4.6 no `develop`). Nenhuma Task começa antes do merge dela.
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`, e cada parte só passa se rodou pelo menos um teste, contado por um arquivo (regra da #44). A conta de partida é a de `develop` no começo da Task (a #166 muda a conta, e as outras frentes também): o PR diz a de antes e a de depois, e quanto cada parte cresceu pelos testes que a Task lista (um por função no XUnit do `swift test` e na parte `app`; um por `test` ou `it` no Vitest e no `node --test`); se o número for outro, diz por quê. O QA confere a conta, não só o código de saída. Teste que cai às vezes (`sync-merge.property.test.js`, #159; `plates.property.test.js`; `HexEngineTests.timersFireOnceAndCanBeCancelled` com a máquina carregada) roda de novo antes de contar como falha, e o PR diz se caiu.
- **O código do openGym:** nenhum arquivo de `frontend/` nem de `api/` muda nesta frente. A única mudança do HexGym que esta frente pede no `frontend/`, a do `coach-demo.js` para o `i18n-core.js`, vai na #166. As regras vêm como estão, do 1.4.6; uma regra que pareça errada vira um comentário na issue, para a proposta ao openGym, e não uma mudança aqui.
- **O script do motor:** toda mudança em `apple/Packages/HexEngine/JS/` muda o script gerado. A Task roda `node scripts/build-hexgym-engine.mjs` e commita o `hexengine.js.deflate` e o `hexengine.js.sha256` juntos. A trava do motor é uma só para todas as sessões, em `refs/hexgym/trava-motor`: pegar com `git update-ref refs/hexgym/trava-motor "$(printf '%s\n' '<sessão>: #<issue>, PR #<n>' | git hash-object -w --stdin)" ""` (se der erro, a trava é de outra sessão), ver o dono com `git cat-file -p refs/hexgym/trava-motor`, soltar com `git update-ref -d refs/hexgym/trava-motor` só depois do merge. Só quem tem a trava gera o script. Com a trava ocupada, a Task de motor espera, e as Tasks de tela seguem. Quem pega a trava faz `git merge origin/develop` e gera o script de novo antes do QA.
- **Os arquivos de todo mundo:** o `apple/HexGym/Localizable.xcstrings`, o `apple/HexGym.xcodeproj/project.pbxproj`, o `apple/Config/HexGym-Info.plist`, o `apple/HexGym/RootView.swift`, o `apple/HexGym/Settings/SettingsView.swift`, o `apple/HexGym/Home/HomeView.swift`, o `apple/HexGym/Fixtures/FixtureDocuments.swift`, o `apple/HexGym/Routines/RoutinesView.swift` (trilhas A e C), o `apple/HexGym/AppModel.swift` (trilhas B e C), o `apple/Packages/HexEngine/JS/runtime.js` e o `actions.js`. PRs pequenos e `git merge origin/develop` antes do QA. Se o merge mudar o head, a revisão isolada roda de novo.
- **O motor:** um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal. O Swift troca só texto JSON e modelos `Codable` pequenos; o documento fica dentro do JS e nunca vai inteiro para a tela. Uma leitura que depende do dia recebe o instante em ms (`now`) e usa o dia local dele; nada no JS lê o relógio, a não ser os relógios que o próprio openGym lê por padrão, e então o módulo do HexEngine passa o `now` explícito.
- **O documento:** toda mudança passa pelo motor, com `draftOf` e `stampChange`, como o `update()` do `store/useStore.js`; o app grava pelo `DocumentStore` do HexStore. Nenhuma chave do documento se perde ao ler e gravar. O HexGym não escreve `theme`, `accent` nem `lang`. O que o openGym guarda fora do documento continua fora: a proposta pendente do coach, o limite diário e o modo do coach (o "arquivo do aparelho" do `coach-device.js`), a chave de API, as academias do lembrete e o consentimento por aparelho (`coach-consent.js`) ficam no App Group ou no Keychain, nunca no documento.
- **Desempenho (seção 8.13):** nenhuma leitura nova passa da meta de 30 ms do `engine-load.mjs` no `jsc` sem JIT com 1.040 treinos (os desafios do mês e o programa em andamento entram na medição); nada calculado no `body`; as telas abrem sem esperar o coach.
- **Design system:** toda tela usa o HexDesign (`.hexFont`, `.buttonStyle(.hexPrimary)`, `HexGlassCard`, `hexSecondaryButton`, `HexSpacing`, `@Environment(\.hexPalette)`, `SlantedSegments`, `RecordStamp`, `RollingNumber`, `HexHaptic`). Componentes da Apple como vêm: `TabView`, `NavigationStack`, `List`, `Form`, `Toggle`, `Picker`, `Stepper`, `DatePicker`, `Menu`, `.sheet`, `.alert`, `.swipeActions`, `Map` do MapKit, `.searchable`.
- **As pegadinhas do iOS 27 (fases 2 e 3):** o `confirmationDialog` esconde o Cancelar: usar `.alert`; o `.badge` toma o valor de acessibilidade do botão: usar um selo desenhado; `.accessibilityElement(children: .ignore)` por fora de um `Button` tira a ativação pelo VoiceOver; os traços de acessibilidade não chegam aos botões da barra do UIKit: usar o rótulo.
- **Acessibilidade:** toda tela funciona com Dynamic Type até AX5 (nada cortado), VoiceOver (rótulo, valor e ação em cada controle; o progresso de um desafio é lido como "9 de 14 treinos"), Reduzir Movimento, Aumentar Contraste, Reduzir Transparência e Texto em Negrito; alvo de toque de pelo menos 44 pt.
- **Mídias da Gym visual:** nenhuma entra no app, nos prints ou nos vídeos desta frente (seção 8.8). Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações; nada novo em `catalogue/media/`. Os dados que o coach manda a um provedor são os do `payload.js` do openGym, que não leva mídia.
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova.
- **Texto para o usuário:** simples e humano, sem travessão; português do Brasil e inglês no catálogo do app (`apple/HexGym/Localizable.xcstrings`), partindo das traduções do openGym (`frontend/src/locales/pt.js` e `pt-BR.js`) quando o texto já existe lá; os textos que o motor monta vêm nos 20 idiomas; os nomes da Apple na grafia da Apple (iPhone, Apple Watch, Mapas, Ajustes, VoiceOver, Dynamic Type, Apple Intelligence); no texto de tela, o Keychain é "as chaves do iPhone".
- **Privacidade:** nada sai do aparelho sem a pessoa pedir. O coach só chama um provedor depois do consentimento da Task 10 e só com o que o `payload.js` deixa sair; as academias nunca saem do aparelho; nenhuma telemetria.
- **Prints e vídeo dos PRs:** em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, mostrados no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`. Os prints saem de um simulador do iPhone criado pela Task (`xcrun simctl create "HexGym-<issue>" "iPhone 18 Pro" <runtime iOS 27.0>`, apagado no fim) com `xcrun simctl io <udid> screenshot`. Toda Task de tela tem print em tamanho padrão e em AX5. Nunca um aparelho físico.
- **Abrir o app num estado, para prints e testes:** os argumentos de lançamento das fases anteriores (`-HexGymFixture <nome>`, `-HexGymTab <aba>`, `-HexGymSkipOnboarding YES`, `-HexGymSection <seção>`, `-HexGymWorkout YES`, e o `-HexGymFinish` que a #140 da fase 3 traz) e os desta frente: `-HexGymRoutinesRoute programas` e `-HexGymRoutinesRoute programa:<id>` (Task 5), `-HexGymRoutinesRoute rodizio` (Task 4), `-HexGymHomeRoute medalhas` (Task 6), `-HexGymSettingsRoute modulos`, `lembrete`, `academias` e `coach` (Tasks 7 a 10), `-HexGymCoach demo` (abre a conversa com o provedor de demonstração já escolhido e o consentimento dado, só no build Debug, Task 11), e `-HexGymNow <ISO>` (o instante que as leituras do motor recebem, só no build Debug, para os desafios e o programa terem a data dos documentos preparados; Task 6). Documentos preparados novos (em `apple/HexGym/Fixtures/`, só Debug): `programa-em-andamento`, `rodizio`, `desafios-do-mes`, `coach-com-historico` e `veio-do-opengym-1-4-6` (um documento do openGym 1.4.6 com programa, rodízio, desafios, módulos, `reminder` e `coach`). O QA não toca no simulador: ele confere por esses argumentos e pelos documentos preparados.
- **O que só um iPhone de verdade prova:** as notificações agendadas na hora certa com o app fechado, a cerca da academia (chegar e sair com o app fechado, a permissão "Sempre"), o mapa e a busca do MapKit com a localização real, a chave no Keychain depois de reiniciar o iPhone, e a rede do coach com um provedor de verdade. Cada Task diz o que ficou para o aparelho, e a lista vai para a Task da versão da fase 5, da sessão principal.
- **Os testes do app:** a parte `app` do `check.mjs` roda o alvo `HexGymTests` (Swift Testing). Lógica de tela que dá para provar sem tela (textos, ordem, decisões, a agenda das notificações, as regras da cerca) vai num tipo pequeno testado ali; o que só a tela prova vai nos prints.
- **Outras sessões ao mesmo tempo:** as frentes 5A e 5B, a fase 3 (o treino; a tela do treino em `apple/HexGym/Workout/` é dela) e a fase 4 (o Watch). Uma Task daqui que precise mexer num arquivo que um PR aberto de outra sessão mexe espera o merge dele, ou combina pelo SendMessage. Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`. Todo `gh issue list` desta frente leva `--milestone "Fase 5: O resto do openGym"`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`). Todo `gh` leva `-R lipedesign/HexGym`. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem treina. Cada linha ganhou um teste na Task dona do código.

1. **O documento que veio do openGym 1.4.6:** um programa começado no app web, um rodízio no meio da passada, os desafios do mês escolhidos em outro aparelho, um módulo que o HexGym não conhece, o `reminder` e o `coach` com log e snapshots: o HexGym mostra o que entende, não troca os desafios já escolhidos, não apaga nem reescreve o que não entende, e grava de volta sem perder chave. Testes nas Tasks 1, 2 e 3.
2. **O calendário:** a semana do programa é a semana do calendário do perfil (`weekStart` 0, 1 ou 6), pausar empurra o fim pelas semanas inteiras pausadas, e passar da última semana termina o programa sem apagar o calendário; um treino às 23:30 do dia 31 conta para aquele mês nos três fusos do `check.mjs`; a agenda das notificações atravessa a troca de horário de verão sem pular nem repetir um dia. Testes nas Tasks 1, 2 e 8.
3. **A proposta velha:** o plano mudou (no aparelho ou por uma sincronização) depois que o coach fez a proposta; o HexGym marca as mudanças que não valem mais (`markStale`), não as aplica, e "Desfazer" depois de uma sincronização volta só ao que o coach mudou. Uma resposta que o validador recusa nunca chega à tela como proposta. Testes nas Tasks 3 e 11.
4. **Permissões negadas e o que falta:** notificação negada; localização só "Ao usar o app"; mais de 20 academias (o limite do iOS e do openGym); o coach sem consentimento, sem rede ou com o limite do dia acabado. Nada quebra, e a tela diz o que fazer. Testes nas Tasks 8, 9, 10 e 13.
5. **O app morto no meio:** o coach pensando quando o sistema fecha o app; um programa começado e o app fechado antes de gravar; uma notificação de academia com o app fechado. Ao abrir, a proposta pendente está lá (ou o trabalho volta a rodar uma vez, como o openGym faz ao voltar do segundo plano), o documento está inteiro, e nenhuma notificação sai em dobro. Testes nas Tasks 3, 8 e 9.

## Mapa dos arquivos

```
apple/Packages/HexEngine/JS/
  plans.js, plans.test.mjs                    programas e rodízio no documento aberto (Task 1)
  motivation.js, motivation.test.mjs          desafios, módulos, lembrete e empurrão (Task 2)
  coach.js, coach.test.mjs                    o coach: trabalho, pendência, aplicar, voltar (Task 3; rede na Task 13)
apple/Packages/HexEngine/Sources/HexEngine/
  Plans.swift                                 os modelos e as chamadas de programas e rodízio (Task 1)
  Motivation.swift                            desafios, módulos e lembretes (Task 2)
  Coach.swift                                 o coach (Task 3)
apple/HexGym/
  Plan/RotationView.swift, RotationModel.swift          o rodízio (Task 4)
  Programmes/                                           a lista, o editor e a semana (Task 5)
  Home/ChallengesCard.swift, MedalsView.swift           os desafios e as medalhas (Task 6)
  Settings/ModulesView.swift                            os módulos (Task 7)
  Reminders/                                            o lembrete, o empurrão e a cerca (Tasks 8 e 9)
  Coach/                                                o modo, o consentimento, as perguntas, a conversa (Tasks 10, 11 e 13)
  Coach/WorkoutCoachSheet.swift                         o coach no treino (Task 12)
apple/HexGymTests/                                      um arquivo por assunto, mais ReminderCases.json (Task 9)
scripts/hexgym/record-reminder-cases.mjs                os casos das regras do lembrete, gravados no Node (Tasks 8 e 9)
docs/hexgym/prints/<issue>/                             os prints dos PRs
```

Arquivos de antes que mudam: `apple/Packages/HexEngine/JS/runtime.js` e `actions.js` (Tasks 1, 2 e 3); `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift` (Tasks 1, 2 e 3); `scripts/hexgym/engine-load.mjs` e `engine-load.test.mjs` (Tasks 1 e 2); `apple/HexGym/RootView.swift` (Tasks 4, 5 e 11); `apple/HexGym/Plan/WeekPlanView.swift` (Tasks 4 e 5); `apple/HexGym/Routines/RoutinesView.swift` (Tasks 5 e 11); `apple/HexGym/Home/HomeView.swift` e `HomeModel.swift` (Task 6); `apple/HexGym/Settings/SettingsView.swift` (Tasks 7 a 10); `apple/HexGym/AppModel.swift` (Task 6: o `-HexGymNow`; Task 7: a leitura `modules()` guardada; Task 8: a agenda refeita a cada mudança do documento; Task 9: o `gymStatus` gravado no App Group; Task 10: o `coachRestore`); `apple/HexGym/HexGymApp.swift` (Task 8: o delegado das notificações; Task 9: o monitor da academia); `scripts/hexgym/check.mjs` e `check.test.mjs` (Task 9: o `--check` dos casos do lembrete); `apple/Config/HexGym-Info.plist` (Task 9: as frases da localização); `apple/HexGym/Workout/ExerciseCard.swift` (Task 12, combinada com a fase 3); `apple/HexGym/Fixtures/FixtureDocuments.swift` (Tasks 1 a 3 e de tela); `apple/HexGym/Localizable.xcstrings` em toda Task de tela.

## Ordem e dependências

| Task | O que entrega | Depende de | Trilha |
|---|---|---|---|
| 1 | Programas e rodízio no motor | #166 | motor |
| 2 | Desafios, módulos, lembrete e empurrão no motor | #166 | motor |
| 3 | O coach no motor, com o provedor de demonstração | #166 | motor |
| 4 | O rodízio na tela da semana | 1 | A (Rotinas) |
| 5 | Os programas na tela | 1, 4 | A (Rotinas) |
| 6 | O Início: os desafios do mês, as medalhas e o programa em andamento | 1, 2 | B (Início e Ajustes) |
| 7 | Os módulos nos Ajustes | 2 | B |
| 8 | O lembrete do treino e o empurrão | 2 | B |
| 9 | O lembrete de academia | 8, #140 | B |
| 10 | O coach: o modo, o consentimento e as perguntas | 3 | C (Coach) |
| 11 | A conversa do coach e as propostas | 10 | C |
| 12 | O coach no treino | 11 | C |
| 13 | O coach pela rede, com a chave da própria pessoa | 11, #26 | C |
| 14 | O coach pelo servidor openGym | 11, o pareamento da frente A | C |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-5c-programas-e-coach.md, Task N`. As issues saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`motor`, `dados`, `design-system`) e `state:todo`, o critério de aceite de cada Task copiado no corpo (o revisor isolado só lê o corpo) e a marca das escolhas recomendadas; cada uma vira sub-issue do épico da frente e entra no Project 6. Nas linhas `Depende de:`, o número da Task vira o da issue, e "o pareamento da frente A" vira o número da issue dela quando ela existir (até lá, a Task 14 fica com `state:blocked`).

As Tasks de motor (1, 2 e 3) vêm primeiro e vão uma de cada vez, pela trava única. As de tela vão em três trilhas que não mexem nos mesmos arquivos (a não ser os arquivos de todo mundo): A (aba Rotinas), B (Início e Ajustes) e C (Coach). Até dois implementadores ao mesmo tempo, em trilhas diferentes; a ordem recomendada é 1, 2, 3, e depois A e B juntas, e C quando uma delas terminar. A Task 13 espera a #26 (frente A), e a 14 espera o pareamento da frente A.

---

### Task 1: Programas e rodízio no motor

**Depende de:** #166.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** nenhuma de tela; as leituras abaixo são as que as escolhas 1 a 5 pedem.

**Files:**
- Create: `apple/Packages/HexEngine/JS/plans.js`, `apple/Packages/HexEngine/JS/plans.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Plans.swift`, `apple/Packages/HexEngine/Tests/HexEngineTests/PlansTests.swift`
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, `apple/Packages/HexEngine/JS/actions.js`, `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift`, `scripts/hexgym/engine-load.mjs`, `scripts/hexgym/engine-load.test.mjs` (o `overBudget names each limit that was passed` com as metas novas), `apple/HexGym/Fixtures/FixtureDocuments.swift` (os documentos `programa-em-andamento`, `rodizio` e `veio-do-opengym-1-4-6`), o script do motor gerado

**Interfaces:**
- Consumes (do openGym 1.4.6, nenhuma muda): de `programmes.js`, `programmesOf`, `programmeById`, `programmeRoutineIds`, `currentSchedule`, `newProgramme`, `saveProgramme`, `deleteProgramme`, `resizeWeeks`, `stepWeek`, `programmeStatus`, `startProgramme`, `pauseProgramme`, `resumeProgramme`, `endProgramme`, `repeatProgramme`, `programmeChip`, `programmeSlot`, `pctWeight`, `rpeAs`, `cleanPct`, `cleanRpe`, `MAX_WEEKS`, `REPEAT_BUMP`; de `starter.js`, `starterProgrammeOptions`, `buildStarterProgramme`; de `rotation.js`, `scheduleModeOf`, `sequenceOf`, `REST`, `saveRotation`, `startPass`, `stopPass`, `chooseRotation`, `chooseFixedWeek`, `startNewPass`; de `queue.js`, `queueOf`; `effortOf` (`history.js`), `isoOf` e `weekStartOf` (`format.js`), `t` e `exerciseNameFor` (`i18n-core.js`).
- Produces:
  - Em `runtime.js`, as leituras `programmes(now)`, `programme(id, now)` e `rotation(now)`, que devolvem texto JSON, e as ações novas no `apply` (as `PLAN_ACTIONS` do `plans.js`, juntadas ao mapa `ACTIONS` do `actions.js`, com o mesmo carimbo).
  - `programmes(S, now)` → `{ running, mine, starters }`:
    - `running`: `null`, ou `{ id, name, week, weeks, done, paused, cycle, deload, chip }`, do `programmeStatus(S, isoOf(new Date(now)))`; `chip` é o `programmeChip` ("Semana 2 de 6", no idioma do motor); `deload` diz se a semana de agora é de descarga.
    - `mine`: `[{ id, name, weeks, schedule: { kind: 'days' | 'sequence', routineNames } }]`, na ordem do `programmesOf`.
    - `starters`: `[{ id, name, weeks, summary }]`, do `starterProgrammeOptions`.
  - `programme(S, id, now)` → `null` para um id que não existe, ou `{ id, name, weeks: [{ n, deload, rpe, effortLabel, targets: [{ routineId, routineName, exId, name, known, pct, rpe, aboutWeight }] }], schedule, running }`. O `rpe` sai na escala do perfil pelo `rpeAs` (o `effortLabel` é "RPE 8" ou "RIR 2"); o `aboutWeight` é o `pctWeight` do exercício na unidade do perfil, ou `null` sem 1RM estimado ou sem `pct`. Um exercício que não existe neste aparelho vem com `known: false` e o nome "Exercício desconhecido", como na fase 2.
  - `rotation(S, now)` → `{ mode: 'week' | 'rotation', sequence: [{ kind: 'routine' | 'rest', id, name }], running, next: { id, name } | null, done, total }`, do `scheduleModeOf`, do `sequenceOf` e do `queueOf`.
  - As ações (`type` e os campos), cada uma chamando a função do openGym com o `today` do `now` e o `now`:
    - `programme.new { name, weeks }` → `result: { id }` (o `newProgramme`, com 1 a 16 semanas; fora disso, `TypeError`);
    - `programme.rename { id, name }`, `programme.weeks { id, weeks }` (o `resizeWeeks`), `programme.useCurrentPlan { id }` (o `currentSchedule` gravado no programa);
    - `programme.week { id, n, deload, rpe, targets }`: `targets` é `{ [exId | 'rid:exId']: { pct?, rpe? } }`, limpos pelo `cleanPct` e pelo `cleanRpe` (fora de 30 a 110 e de 6 a 10, `TypeError`); `programme.copyWeek { id, n }` (o "Como na semana passada, um pouco mais pesado", o `stepWeek` com o `REPEAT_BUMP`);
    - `programme.delete { id }`; `programme.starter { starterId }` → `result: { id }` (o `buildStarterProgramme` e o `saveProgramme`);
    - `programme.start { id }`, `programme.pause`, `programme.resume`, `programme.end`, `programme.repeat { bump }` (`bump` é `0` ou `REPEAT_BUMP`).
    - `schedule.mode { mode }` (`'week'` pelo `chooseFixedWeek`, `'rotation'` pelo `chooseRotation`); `rotation.save { sequence }` (rotinas e `'rest'`, pelo `saveRotation`; um id que não é rotina lança `TypeError`); `rotation.start`, `rotation.stop` e `rotation.restart` (o `startPass`, o `stopPass` e o `startNewPass`).
  - Em Swift (`Plans.swift`): `ProgrammesSummary`, `ProgrammeDetail`, `RotationSummary` (`Codable`, `Sendable`, os campos acima), `HexEngine.programmes(now:)`, `programme(_:now:)`, `rotation(now:)`, e os casos novos do `EngineAction` com os nomes das ações (`.programmeNew(name:weeks:)`, `.programmeWeek(id:n:deload:rpe:targets:)`, `.scheduleMode(_:)`, `.rotationSave(_:)` e os outros, um por ação).
  - O cabeçalho do `plans.js` lista as linhas do `views/Programmes.jsx` e do `views/Plan.jsx` do openGym que cada ação reproduz.

- [ ] **Step 1: Write the failing tests** em `plans.test.mjs`, 16 testes, com documentos do `freshState` e rotinas montadas no próprio teste:
  1. `programmes` sem nada dá `running: null`, `mine: []` e os três `starters` do openGym (`strength-4`, `hypertrophy-6`, `linear-12`);
  2. `programme.new` com 4 semanas cria o programa com 4 semanas vazias e devolve o id; com 0 ou 17, `TypeError` e o documento igual;
  3. `programme.useCurrentPlan` grava a semana fixa de agora (`days`); num perfil em rodízio, a `sequence`;
  4. `programme.week` grava o `pct` de um exercício e o `rpe` da semana; com `pct: 25`, `TypeError`;
  5. `programme(id)` traz o `aboutWeight` do `pctWeight` (um supino com 1RM estimado de 100 kg e 80% dá o peso do `pctWeight`, conferido contra a função) e `null` sem treinos do exercício;
  6. com o esforço do perfil em RIR, o `effortLabel` de um RPE 8 é o do `rpeAs`;
  7. `programme.start` grava `S.programme`, troca a `S.week` pela do programa e guarda a de antes em `saved`; `programme.end` volta a semana de antes;
  8. a semana do programa é a do calendário: começado numa quarta, com `weekStart` 1, a segunda seguinte já é a semana 2; com `weekStart` 0 e 6 também (Foco da revisão 2);
  9. `programme.pause` e, duas semanas depois, `programme.resume` empurram a semana de agora em duas; o `chip` diz a mesma semana de antes da pausa;
  10. passada a última semana, `running.done` é verdadeiro e o calendário do programa continua na `S.week` (como no openGym);
  11. `programme.repeat` com `bump: 2.5` recomeça com `cycle: 2`;
  12. `programme.starter` cria o programa pronto e as rotinas dele, como o `buildStarterProgramme`;
  13. `schedule.mode` para `rotation` e de volta para `week` não perde a semana fixa;
  14. `rotation.save` com duas rotinas e um descanso grava a sequência; `rotation.start` dá o `next` da primeira; com um id que não é rotina, `TypeError`;
  15. um documento do openGym 1.4.6 com um programa andando, um rodízio no meio da passada e chaves que o HexGym não conhece abre, as leituras saem certas, e uma ação qualquer grava de volta sem perder chave (Foco da revisão 1);
  16. toda ação que não muda nada devolve o mesmo documento e `changed: false`.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/plans.test.mjs`. Expected: falham (o módulo não existe).
- [ ] **Step 3: Implement** o `plans.js`, as leituras no `runtime.js` e as ações no `actions.js`.
- [ ] **Step 4: Run** `node --test apple/Packages/HexEngine/JS/plans.test.mjs`. Expected: passam, 16.
- [ ] **Step 5: Write the failing Swift tests** em `PlansTests.swift`, 4 testes: o `programmes(now:)` decodifica o documento `programa-em-andamento`; o `programme(_:now:)` de um id que não existe dá `nil`; o `rotation(now:)` decodifica o documento `rodizio`; cada caso novo do `EngineAction` vira o JSON que o `plans.js` espera (um teste com todos, pelo texto).
- [ ] **Step 6: Implement** o `Plans.swift` e os casos do `EngineAction`.
- [ ] **Step 7: Medição:** o `engine-load.mjs` passa a medir o `programmes` e o `rotation` com o histórico grande e um programa andando, na meta de 30 ms.
- [ ] **Step 8: Gerar o motor** com a trava (Restrições globais), `node scripts/build-hexgym-engine.mjs`, e rodar `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 16 (o `node --test` do JS do HexEngine roda na parte `engine`), `packages` cresce 4, e `load` cresce 2 (uma meta por leitura medida).
- [ ] **Step 9: Commit** "Programas e rodízio no motor".

---

### Task 2: Desafios, módulos, lembrete e empurrão no motor

**Depende de:** #166.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 4, 6, 7 e 16 (o Advento fica de fora).

**Files:**
- Create: `apple/Packages/HexEngine/JS/motivation.js`, `apple/Packages/HexEngine/JS/motivation.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Motivation.swift`, `apple/Packages/HexEngine/Tests/HexEngineTests/MotivationTests.swift`
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, `apple/Packages/HexEngine/JS/actions.js`, `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift`, `scripts/hexgym/engine-load.mjs`, `scripts/hexgym/engine-load.test.mjs` (o `overBudget names each limit that was passed` com as metas novas), `apple/HexGym/Fixtures/FixtureDocuments.swift` (o documento `desafios-do-mes`), o script do motor gerado

**Interfaces:**
- Consumes (do openGym 1.4.6): de `challenges.js`, `monthKeyOf`, `monthChallenges`, `pickChallenges`, `savePicks`, `markDone`, `progressOf`, `newlyDone`, `isGold`, `shelfOf`, `challengesOn`, `hiddenFor`, `CHALLENGES`; de `modules.js`, `MODULES`, `GROUPS`, `PRESETS`, `isOn`, `moduleStates`, `presetOf`, `applyPreset`, `setModule`, `turnedOff`; de `nudge.js`, `nudgeFor`, `nudgeMinute`, `toneOf`, `lineIndex`, `NUDGE_TONES`, `NUDGE_COPY`; `excusedOn` (`day-notes.js`); `isoOf`; `t`.
- Produces:
  - Em `runtime.js`: `challenges(now)`, `medals()`, `modules()`, `reminderPlan(now, days)` e `gymStatus(now)`, todas devolvendo texto JSON, e as ações novas no `apply` (as `MOTIVATION_ACTIONS`).
  - `challenges(S, now)` → `{ month, on, hidden, items: [{ id, icon, kind, title, count, n, have, pct, done, known }], gold, newlyDone }`, do mês local do `now`. O `title` e o `count` ("9 de 14 treinos") são montados aqui, com o `t` do `i18n-core.js`, com as mesmas chaves e a mesma regra do `challenge-copy.js` do openGym (que importa o `i18n.js` e não entra no motor); o cabeçalho cita as linhas copiadas, e um teste compara as duas saídas para cada desafio do `CHALLENGES` em português e em inglês. É leitura: quando o mês ainda não tem os desafios guardados, a leitura devolve os do `pickChallenges` sem gravar.
  - A ação `challenges.sync { month }`: grava os desafios do mês quando ainda não estão guardados (`savePicks`) e os feitos novos (`markDone` com o `newlyDone`), como o efeito do `ChallengesCard` do openGym. Com tudo guardado, nada muda. A ação `challenges.hide { month }` grava o `challengesHidden` ("Ocultar até o próximo mês").
  - `medals(S)` → `[{ month, label, done: [id], gold }]`, do `shelfOf`, do mais novo para o mais antigo.
  - `modules(S)` → `{ preset, groups: [{ id, title, modules: [{ id, title, desc, on }] }], presets: [{ id, title, desc }] }`, com os textos pelo `t`, na ordem do openGym. As ações `module.set { id, on }` (o `setModule`; um id fora do `MODULES` lança `TypeError`) e `module.preset { preset }` (o `applyPreset`).
  - `reminderPlan(S, now, days)` → `{ reminder: { on, time, nudge, tone }, slots: [{ day, kind: 'reminder' | 'nudge', at, title, body, routineIds }] }`: as notificações dos próximos `days` dias (1 a 31), a partir do `S.reminder`, como o `buildNudgeNotifications` do `lib/mobile.js` do openGym monta as dele (que importa o Capacitor e não entra no motor): o lembrete na hora escolhida de cada dia com treino planejado; o empurrão no `nudgeMinute` do dia planejado em que nada foi registrado, com a frase do tom pelo `lineIndex`, sem o dia com nota (`excusedOn`) e calado depois de três dias perdidos seguidos. O `at` é o instante em ms no fuso do aparelho. O cabeçalho cita as linhas copiadas do `mobile.js`. As ações `reminder.set { on, time, nudge, tone }` (hora em `HH:MM`; tom do `NUDGE_TONES`).
  - `gymStatus(S, now)` → `{ trainedOn, quietOn, activeSince, title, body, leftTitle, leftBody, leftFinish, leftKeep }`, o `statusOf` do `gym-reminder.js` do openGym (que importa o Capacitor), copiado com as linhas citadas; o `leaveGym` e o `graceMin` vêm como argumentos do Swift, que guarda essas preferências no aparelho.
  - Em Swift (`Motivation.swift`): `MonthChallenges`, `Medal`, `ModulesSummary`, `ReminderPlan`, `GymStatus`, as funções `challenges(now:)`, `medals()`, `modules()`, `reminderPlan(now:days:)`, `gymStatus(now:leaveGym:graceMin:)` e os casos do `EngineAction` (`.challengesSync(month:)`, `.challengesHide(month:)`, `.moduleSet(id:on:)`, `.modulePreset(_:)`, `.reminderSet(...)`).
  - `ModuleFlags` em `Motivation.swift`, com `isOn(_ id: String) -> Bool` sobre o resultado de `modules()`, para as telas das outras frentes perguntarem; o `AppModel` passa a guardar essa leitura na Task 7.

- [ ] **Step 1: Write the failing tests** em `motivation.test.mjs`, 15 testes:
  1. `challenges` de um perfil sem treinos dá três desafios do `pickChallenges`, um de cada tipo, e não grava nada;
  2. com os desafios do mês já guardados (vindos de outro aparelho), a leitura devolve os guardados e não os do `pickChallenges` (Foco da revisão 1);
  3. um treino às 23:30 do dia 31 conta para aquele mês nos fusos `America/Sao_Paulo`, `Europe/Zurich` e `Pacific/Auckland` (Foco da revisão 2; os `TIME_ZONES` do `engine-cases.mjs`), cada fuso num processo filho do Node com `TZ` posto (`child_process.execFileSync(process.execPath, [...], { env: { ...process.env, TZ } })`), porque o `node --test` roda no fuso da máquina;
  4. `challenges.sync` grava os desafios do mês uma vez; a segunda chamada devolve `changed: false`;
  5. um desafio feito entra no `done` pelo `challenges.sync`, e o `newlyDone` da leitura seguinte vem vazio;
  6. os três feitos dão `gold: true`, e o `medals` traz o mês com `gold`;
  7. o `title` e o `count` de cada desafio do `CHALLENGES` são os do `challenge-copy.js`, em português e em inglês (os casos gravados no Node pelo próprio teste, que importa o `challenge-copy.js` com o React do `frontend/node_modules`; se ele não carregar no `node --test`, os casos ficam num JSON gravado por um script, como o `record-routine-cases.mjs`);
  8. `challenges.hide` esconde até o mês seguinte, e no mês seguinte `hidden` é falso;
  9. `modules` sem `S.modules` dá todos ligados e o preset "Tudo"; `module.set` de um id desconhecido lança `TypeError`; um `S.modules` com um id que o HexGym não conhece fica como está depois de um `module.set` de outro (Foco da revisão 1);
  10. `module.preset` "Só o treino" desliga os módulos fora do preset, e o `preset` lido é o mesmo;
  11. `reminderPlan` com o lembrete às 18:00 e uma semana com treinos na segunda e na quinta dá os dois lembretes da semana, na hora certa;
  12. o empurrão sai no dia planejado sem treino, não sai no dia com nota, e cala depois de três dias perdidos seguidos;
  13. um dia já treinado não tem empurrão, e um treino gravado hoje tira o de hoje;
  14. a agenda de 14 dias atravessa a troca de horário de verão de `Europe/Zurich` e de `Pacific/Auckland` sem pular nem repetir dia (Foco da revisão 2; `America/Sao_Paulo` não tem horário de verão desde 2019), cada fuso num processo filho com `TZ`, como o teste 3;
  15. `gymStatus` dá o `trainedOn` do último treino, o `quietOn` de hoje com nota e o `activeSince` de um treino em andamento, como o `statusOf` do openGym (casos com o mesmo documento nas duas funções).
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/motivation.test.mjs`. Expected: falham.
- [ ] **Step 3: Implement** o `motivation.js`, as leituras e as ações.
- [ ] **Step 4: Run** de novo. Expected: passam, 15.
- [ ] **Step 5: Write the failing Swift tests** em `MotivationTests.swift`, 4 testes: decodificar `challenges(now:)` do documento `desafios-do-mes`; `modules()` com todos ligados; `reminderPlan(now:days:)` com 14 dias; os casos novos do `EngineAction` viram o JSON que o `motivation.js` espera.
- [ ] **Step 6: Implement** o `Motivation.swift` e os casos do `EngineAction`.
- [ ] **Step 7: Medição:** o `engine-load.mjs` mede o `challenges` e o `reminderPlan` (14 dias) com o histórico grande, na meta de 30 ms.
- [ ] **Step 8: Gerar o motor** com a trava e rodar `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 15, `packages` cresce 4, `load` cresce 2 (uma meta por leitura medida).
- [ ] **Step 9: Commit** "Desafios, módulos, lembrete e empurrão no motor".

---

### Task 3: O coach no motor, com o provedor de demonstração

**Depende de:** #166.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 10 e 11.

**Files:**
- Create: `apple/Packages/HexEngine/JS/coach.js`, `apple/Packages/HexEngine/JS/coach.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Coach.swift`, `apple/Packages/HexEngine/Tests/HexEngineTests/CoachTests.swift`
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, `apple/Packages/HexEngine/JS/actions.js`, `apple/Packages/HexEngine/Sources/HexEngine/Actions.swift`, `apple/HexGym/Fixtures/FixtureDocuments.swift` (o documento `coach-com-historico`), o script do motor gerado

**Interfaces:**
- Consumes (do openGym 1.4.6, com o `coach-demo.js` já no `i18n-core.js` pela #166): de `coach.js`, `emptyCoach`, `CONSENT_VERSION`, `CATEGORY_TEXT`, `hasConsent`, `planHash`, `markStale`, `applicable`, `validateProposal`, `pushSnapshot`, `revertLast`, `canRevert`, `appendLog`, `logEntry`, `appendChat`, `recordTiming`, `estimateMs`, `applyCreatedPlan`, `applyChangeSet`, `recordDismissal`, `recordDebrief`, `changeTitle`, `changeValues`, `changeMeaning`, `profileLines`, `defaultTrainingDays`; de `coach-demo.js`, `demoStatus`, `demoReview`, `demoPlan`, `demoRefine`, `demoDebrief`, `demoAsk`, `demoAdapt`; de `coach-adapt.js`, `adaptFor`, `markAdaptStale`, `applyAdapt`, `adaptLogEntry`; `insightsFor` e `sessionInsights` (`coach-insights.js`); `todayForCoach` (`coach-context.js`); de `api/coach/core/`, `waitingProposal` (`pending.js`), `isDue` (`due.js`), `build` (`payload.js`) e `runPipeline` (`pipeline.js`).
- Produces:
  - **O trabalho do coach no motor**, como o `coach-local.js` do openGym faz no celular (ele importa o Capacitor e não entra no motor): um trabalho por vez, num estado do módulo (`job`, `last`, `lastError`), começado por uma ação e acompanhado por leitura, como as telas do openGym acompanham (`useCoachStatus`). As esperas e as promessas andam pelos timers do Swift (seção 8.2).
  - `coachStart(kind, opts, now)` em `runtime.js` → `{ started, reason }`: `kind` é `review`, `create`, `refine`, `debrief`, `ask` ou `adapt`; `opts` traz o que o `payload.build` e o demo pedem (`intake`, `note`, `workoutId`, `text`, `entry`, `reason`, `activeId`). Recusa com `reason`: `'busy'` (um trabalho rodando), `'consent'` (sem `hasConsent`), `'cap'` (o limite do dia do `coach-device.js`, 10; a mesma chave `cap` do `JOB_ERRORS` do openGym) ou `'mode'` (sem modo escolhido). No modo `demo`, chama a função do `coach-demo.js` do `kind`; o `network` chega na Task 13.
  - `coachStatus(now)` → `{ job: { kind, startedAt, estimateMs } | null, pending, last, error }`, a mesma forma do `localStatus` do openGym; `pending` é a proposta pendente já embrulhada (`{ id, kind, createdAt, expiresAt, planHash, … }`), com `stale` pelo `markStale` contra o documento de agora e as mudanças prontas para a tela (`changes: [{ id, title, before, after, why, stale }]`, pelo `changeTitle` e o `changeValues`).
  - O arquivo do aparelho: `coachDevice()` → o texto JSON do que o openGym guarda no `opengym-coach.json` (o modo, o provedor, o modelo, o endereço, o apelido, o contador do dia, a proposta pendente, os limites); `coachRestore(json)` devolve esse estado ao módulo quando o app abre. O Swift grava o texto no App Group (`coach-device.json`) depois de toda ação e leitura que o mudou, e o devolve ao abrir; a proposta pendente sobrevive ao app morto, e um trabalho que estava rodando volta a rodar uma vez, como o openGym faz ao voltar do segundo plano (Foco da revisão 5).
  - As ações do coach no `apply`, com o carimbo do documento: `coach.consent { agree }` (grava o `consent` com o `CONSENT_VERSION`; `agree: false` tira); `coach.profile { profile }` (as respostas das perguntas, com os limites do `payload.js`: `PROFILE_TEXT_MAX` e companhia); `coach.cadence { cadence }`; `coach.apply { proposalId, changeIds }` (o `applyCreatedPlan` para um plano, o `applyChangeSet` para uma revisão, o `applyAdapt` para uma mudança da sessão; mudança velha não é aplicada; a pendência sai); `coach.dismiss { proposalId }` (o `recordDismissal`); `coach.revert` (o `revertLast`; sem snapshot, `TypeError`); `coach.debrief.seen { proposalId }` (o `recordDebrief`); `coach.chat { text }` (a mensagem da pessoa, até o `maxMessageLen` de 1.000).
  - As leituras `coach()` → `{ consent, consentVersion, profile, cadence, canRevert, chat, log, categories: [{ id, title, detail }], insights }` (o `insightsFor` da janela do openGym) e `coachDue(now)` (o `isDue` da revisão programada).
  - Em Swift (`Coach.swift`): `CoachState`, `CoachStatus`, `CoachProposal`, `CoachChange`, `CoachStartResult` e as funções `coachStart(_:options:now:)`, `coachStatus(now:)`, `coach()`, `coachDue(now:)`, `coachDevice()`, `coachRestore(_:)`, mais os casos do `EngineAction` (`.coachConsent(agree:)`, `.coachProfile(_:)`, `.coachCadence(_:)`, `.coachApply(proposalId:changeIds:)`, `.coachDismiss(proposalId:)`, `.coachRevert`, `.coachDebriefSeen(proposalId:)`, `.coachChat(_:)`).
  - O cabeçalho do `coach.js` lista as linhas do `coach-local.js`, do `coach-api.js` e das telas do openGym que ele reproduz.

- [ ] **Step 1: Write the failing tests** em `coach.test.mjs`, 16 testes, com timers falsos (`node:test` `mock.timers`) para a espera do demo:
  1. `coachStart` sem consentimento dá `reason: 'consent'`; sem modo, `'mode'`;
  2. com o consentimento e o modo `demo`, `coachStart('review')` começa, `coachStatus` mostra o `job`, e depois da espera do demo o `pending` é a revisão do `demoReview`;
  3. um segundo `coachStart` com o trabalho rodando dá `'busy'`;
  4. o limite do dia: a 11ª partida no mesmo dia dá `'cap'`, e no dia seguinte volta;
  5. `coach.apply` de uma revisão aplica só as mudanças escolhidas, guarda o snapshot, escreve o log e tira a pendência;
  6. o plano mudou depois da proposta: a mudança afetada vem `stale`, e `coach.apply` não a aplica (Foco da revisão 3);
  7. `coach.revert` volta as rotinas e a semana do snapshot; sem snapshot, `TypeError`; no máximo 3 snapshots guardados;
  8. `coach.apply` de um plano novo (`demoPlan`) cria as rotinas e a semana pelo `applyCreatedPlan`, e o `revert` volta;
  9. `coach.dismiss` registra a recusa e tira a pendência;
  10. `debrief` de um treino dá a nota e os destaques, e `coach.debrief.seen` registra;
  11. `adapt` com um treino em andamento dá a mudança da sessão; `coach.apply` muda o `active` pelo `applyAdapt`; com o treino já terminado, a proposta é velha e nada muda;
  12. `coachDevice` e `coachRestore`: a pendência sobrevive a um `restore` do módulo (o app morto), e um trabalho que rodava volta a rodar uma vez (Foco da revisão 5);
  13. um documento do openGym 1.4.6 com `coach.log`, `snapshots`, `chat` e o consentimento da versão 3 abre, `coach()` mostra o que tem, e uma ação grava de volta sem perder chave (Foco da revisão 1);
  14. uma resposta que o validador recusa (um provedor falso que devolve um exercício que não existe duas vezes) termina em `error` e nunca vira `pending` (Foco da revisão 3);
  15. `coach.profile` com um texto maior que o `PROFILE_TEXT_MAX` lança `TypeError` e não grava;
  16. `coachDue` com a cadência semanal de segunda às 18:00 diz `true` na segunda às 18:05 e `false` depois da revisão feita.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/coach.test.mjs`. Expected: falham.
- [ ] **Step 3: Implement** o `coach.js`, as leituras e as ações. O provedor falso do teste 14 é um adaptador `{ spawns: false, invoke }` passado ao `runPipeline`, o mesmo encaixe que a Task 13 usa para a rede.
- [ ] **Step 4: Run** de novo. Expected: passam, 16.
- [ ] **Step 5: Write the failing Swift tests** em `CoachTests.swift`, 4 testes: o `coachStart` e o `coachStatus` no modo `demo` chegam à pendência com os timers do Swift (o `HexEngine` real, espera de até 5 s); `coachDevice` e `coachRestore` com o mesmo texto; os casos do `EngineAction` viram o JSON que o `coach.js` espera; `coach()` decodifica o documento `coach-com-historico`.
- [ ] **Step 6: Implement** o `Coach.swift`.
- [ ] **Step 7: Gerar o motor** com a trava e rodar `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 16, `packages` cresce 4. O `coach-demo.js` e o `coach-adapt.js` aparecem na lista de módulos do script; se o `coach-demo.js` ou o `coach.js` faltar, a Task para e avisa a sessão da frente: a causa é um import que alcança um pacote (o `i18n.js` no `coach-demo.js`, ou o `print-pictures.js` ou o `print-doc.js` no `plan-share.js`), e o conserto vai num PR próprio, fora desta Task. O PR diz quanto o script cresceu com o núcleo do coach (`library-data.js` tem uns 548 KB).
- [ ] **Step 8: Commit** "O coach no motor, com o provedor de demonstração".

---

### Task 4: O rodízio na tela da semana

**Depende de:** Task 1.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 3 e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Plan/RotationView.swift`, `apple/HexGym/Plan/RotationModel.swift`, `apple/HexGymTests/RotationModelTests.swift`
- Modify: `apple/HexGym/Plan/WeekPlanView.swift` (o `Picker` em cima), `apple/HexGym/RootView.swift` (o `-HexGymRoutinesRoute rodizio`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.rotation(now:)`, `EngineAction.scheduleMode`, `.rotationSave`, `.rotationStart`, `.rotationStop`, `.rotationRestart`, `engine.routines()`.
- Produces:
  - `RotationView`: com o modo rodízio, a sequência numa `List` com `.onMove` e `.swipeActions` ("Tirar"), cada linha com o ícone e o nome da rotina, ou "Descanso"; os botões "Adicionar rotina" (um `Menu` com as rotinas) e "Adicionar descanso"; e, embaixo, "Começar o rodízio" (`.hexPrimary`) ou, com ele andando, "Próximo: <rotina>" e "Recomeçar o rodízio" (`hexSecondaryButton`, com `.alert`: "Recomeçar o rodízio?", "A próxima volta começa pela primeira rotina."). Sem rotinas: "Monte uma rotina primeiro", com o botão para a lista.
  - `struct RotationModel`: os textos e as decisões, a partir do `RotationSummary` ("Próximo: Peito", "2 de 5 feitos", a fala do VoiceOver de cada linha: "3, Pernas" e "4, Descanso").

- [ ] **Step 1: Write the failing tests** em `RotationModelTests.swift`, 4 testes: o rótulo do botão em cada estado (parado, andando, terminado); "2 de 5 feitos" e o singular nos dois idiomas; a fala das linhas; sem rotinas, o texto e o botão do vazio.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela, o modelo e o `Picker` na tela da semana.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 4.
- [ ] **Step 5: Prints**: a semana com o `Picker` em "Semana fixa"; o rodízio com o documento `rodizio`, andando; o rodízio vazio; o alerta de recomeçar; e o rodízio em AX5.
- [ ] **Step 6: Commit** "O rodízio na tela da semana".

---

### Task 5: Os programas na tela

**Depende de:** Tasks 1 e 4 (a mesma tela da semana).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 1 e 2, e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Programmes/ProgrammesView.swift`, `ProgrammeEditorView.swift`, `ProgrammeWeekSheet.swift`, `ProgrammesModel.swift`, `apple/HexGymTests/ProgrammesModelTests.swift`
- Modify: `apple/HexGym/Plan/WeekPlanView.swift` (a faixa do programa em andamento e a linha "Programas"), `apple/HexGym/Routines/RoutinesView.swift`, `apple/HexGym/RootView.swift` (as rotas e os argumentos `-HexGymRoutinesRoute programas` e `programa:<id>`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.programmes(now:)`, `engine.programme(_:now:)`, os casos `.programme*` do `EngineAction`, `engine.routines()`, `SlantedSegments` (as semanas do bloco).
- Produces:
  - `ProgrammesView`: o cartão do programa em andamento (o nome, "Semana 2 de 6", os segmentos inclinados das semanas, cheios até a de agora, a de descarga com o contorno, e os botões da escolha 2); "Seus programas" (o nome, "6 semanas" e o calendário: "Seg, Qua e Sex" ou "Rodízio de 4"); "Novo programa" (um `.alert` com o nome); "Programas iniciais" (os três, com "Usar este" que cria e abre o editor).
  - `ProgrammeEditorView`: o nome; o `Stepper` "4 semanas" (1 a 16); "Calendário" (os dias ou o rodízio, com "Usar meu plano atual"); a lista "Semana 1" a "Semana N", cada uma com o resumo ("RPE 8", "Descarga", "3 alvos"); "Começar programa" com o `.alert` da escolha 2; e, no menu, "Apagar programa" com o `.alert` destrutivo.
  - `ProgrammeWeekSheet`: o `Toggle` "Semana de deload"; "Esforço da semana", um `Picker` de RPE 6 a 10 de meio em meio (ou o RIR equivalente), com "Nenhum"; por exercício das rotinas do programa, o %1RM num campo de número com "cerca de 80 kg" ao lado (o `aboutWeight`); e "Como na semana passada, um pouco mais pesado".
  - `struct ProgrammesModel`: os textos e as decisões (o resumo de cada semana, o texto do calendário, "6 semanas" no singular e no plural, os botões do cartão em andamento por estado: andando, pausado, terminado).

- [ ] **Step 1: Write the failing tests** em `ProgrammesModelTests.swift`, 5 testes: os botões do cartão em andamento para andando, pausado e terminado; o resumo de uma semana com descarga, com RPE e com 3 alvos; o texto do calendário para os dias e para o rodízio; "1 semana" e "6 semanas" nos dois idiomas; o RIR equivalente quando o perfil usa RIR.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** as três telas, o modelo e a faixa na tela da semana.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints**: a lista com o documento `programa-em-andamento`; a lista vazia com os programas prontos; o editor; a folha da semana com alvos; o alerta de começar; a faixa na tela da semana; a lista e a folha em AX5.
- [ ] **Step 6: Commit** "Os programas na tela".

---

### Task 6: O Início: os desafios do mês, as medalhas e o programa em andamento

**Depende de:** Tasks 1 e 2.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 4 e 5, e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Home/ChallengesCard.swift`, `apple/HexGym/Home/MedalsView.swift`, `apple/HexGym/Home/ChallengesModel.swift`, `apple/HexGymTests/ChallengesModelTests.swift`
- Modify: `apple/HexGym/Home/HomeView.swift`, `apple/HexGym/Home/HomeModel.swift` (a linha do programa), `apple/HexGym/AppModel.swift` (o `-HexGymNow`), `apple/HexGym/RootView.swift` (o toque na linha do programa), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.challenges(now:)`, `engine.medals()`, `EngineAction.challengesSync`, `.challengesHide`, `engine.programmes(now:)`, `isModuleOn("motivation")`, `SlantedSegments`, `RecordStamp`, `HexHaptic`.
- Produces:
  - `ChallengesCard`: o título "Desafios do mês", os três desafios (o ícone, o título, os segmentos inclinados do progresso e "9 de 14 treinos"); o menu com "Ocultar até o próximo mês"; o carimbo num desafio feito e "Mês de ouro!" com os três. Ao aparecer, a tela manda o `challenges.sync`; um desafio que acabou de ser feito toca o háptico de recorde uma vez (o `newlyDone` da leitura antes do `sync`). Com o módulo "Motivação" desligado, ou escondido no mês, o cartão some.
  - `MedalsView`: "Medalhas", um mês por linha ("Novembro de 2026"), as medalhas dos desafios feitos e o ouro.
  - Na linha do cartão de hoje do `HomeView`: "<programa> · Semana 2 de 4" ou "Semana de deload", que abre o programa na aba Rotinas pela rota `programa:<id>` da Task 5; se a Task 5 ainda não estiver no `develop`, a linha só troca para a aba Rotinas, como o `RootView` faz hoje, e a Task 5 liga a rota depois.
  - `struct ChallengesModel`: os textos e as decisões (a fala do VoiceOver de cada desafio, "Desafio feito: 14 treinos. Medalha nova!", o mês por extenso no idioma do app, quando o háptico toca).
  - O argumento `-HexGymNow <ISO>` (só Debug): o instante que as leituras do Início e dos desafios recebem.

- [ ] **Step 1: Write the failing tests** em `ChallengesModelTests.swift`, 5 testes: a fala de um desafio pela metade e de um feito; o háptico só com o `newlyDone` e uma vez; "Mês de ouro!" só com os três; o mês por extenso nos dois idiomas; o cartão some com o módulo desligado e com o mês escondido.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o cartão, as medalhas, a linha do programa e o argumento.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints**: o Início com `desafios-do-mes` (um feito, dois pela metade); com os três feitos; as medalhas; o Início com `programa-em-andamento`; o Início em AX5.
- [ ] **Step 6: Commit** "Os desafios do mês e o programa no Início".

---

### Task 7: Os módulos nos Ajustes

**Depende de:** Task 2.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 6 e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Settings/ModulesView.swift`, `apple/HexGym/Settings/ModulesModel.swift`, `apple/HexGymTests/ModulesModelTests.swift`
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a linha "Módulos" e o `-HexGymSettingsRoute modulos`), `apple/HexGym/AppModel.swift` (guarda o `ModuleFlags` da Task 2 e o lê de novo a cada mudança do documento), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.modules()`, `EngineAction.moduleSet`, `.modulePreset`, `isModuleOn(_:)`.
- Produces:
  - `ModulesView`: "Começar de", um `Picker` com "Só o treino", "Treino e corpo", "Tudo" e "Do meu jeito" (o último só aparece quando a escolha não é um preset); os grupos "Treino", "Corpo e saúde" e "Extras", cada módulo com o título, a frase e o `Toggle`; no rodapé, "Desligue o que você não usa. Nada é apagado: ao ligar de novo, está tudo lá." Desligar o coach com um modo escolhido pede confirmação (`.alert`, "Desligar o Coach?"), como o openGym.
  - A lista `ModulesModel.shown`: os ids que o HexGym já mostra em algum lugar (no começo: `motivation` e `coach`; as frentes A e B acrescentam os delas quando fizerem a superfície). Os outros ficam no documento como estão.
  - `struct ModulesModel`: o resumo da linha dos Ajustes ("Tudo", "Só o treino", "Treino e corpo", "Do meu jeito") e quando pedir confirmação.

- [ ] **Step 1: Write the failing tests** em `ModulesModelTests.swift`, 3 testes: o resumo para cada preset e para uma escolha solta; só os ids do `shown` aparecem; a confirmação só ao desligar o coach com um modo escolhido.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela, o modelo e a linha.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: os módulos com tudo ligado; com "Só o treino"; o alerta do coach; em AX5.
- [ ] **Step 6: Commit** "Os módulos nos Ajustes".

---

### Task 8: O lembrete do treino e o empurrão

**Depende de:** Task 2.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 7 e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Reminders/ReminderScheduler.swift`, `apple/HexGym/Reminders/ReminderSettingsView.swift`, `apple/HexGym/Reminders/ReminderModel.swift`, `apple/HexGymTests/ReminderSchedulerTests.swift`
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a linha "Lembrete do treino" e o `-HexGymSettingsRoute lembrete`), `apple/HexGym/HexGymApp.swift` (o delegado das notificações, para as ações e o toque abrirem o app), `apple/HexGym/AppModel.swift` (refazer a agenda depois de toda mudança do documento, ao abrir e ao voltar para o app), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.reminderPlan(now:days:)`, `EngineAction.reminderSet`, `UNUserNotificationCenter`.
- Produces:
  - `protocol NotificationScheduling` (o pedido de permissão, as pendentes, adicionar e tirar por identificador), com a implementação do `UNUserNotificationCenter` e uma falsa para os testes.
  - `ReminderScheduler.sync(plan: ReminderPlan, using: NotificationScheduling) async`: troca as notificações com o prefixo `hexgym-reminder-` e `hexgym-nudge-` pelas do plano de 14 dias, só as que mudaram (as que ficam iguais não são tiradas e postas de novo), com o identificador `hexgym-<kind>-<dia>` e o `UNCalendarNotificationTrigger` da data local. Os identificadores das notificações do descanso (fase 3) não são tocados.
  - `ReminderSettingsView`: o `Toggle` "Lembrete do treino", o `DatePicker` de hora, o `Toggle` "Me avise quando eu pular um treino planejado" e o `Picker` do tom ("Amigável", "Chantagem emocional", "Sargento instrutor"), com a frase de exemplo do tom embaixo. Sem permissão: "As notificações estão desligadas para o HexGym. Ligue em Ajustes > Notificações." com o botão que abre os Ajustes do app.
  - `struct ReminderModel`: os textos (o exemplo de cada tom, o resumo da linha dos Ajustes: "Desligado", "18:00" ou "18:00 e o empurrão").

- [ ] **Step 1: Write the failing tests** em `ReminderSchedulerTests.swift`, 6 testes, com o agendador falso:
  1. o plano de 14 dias vira as notificações com os identificadores e as datas certas;
  2. refazer com o mesmo plano não tira nem põe nada;
  3. um treino gravado hoje tira o empurrão de hoje e deixa o resto;
  4. as notificações do descanso (outro prefixo) nunca são tocadas;
  5. sem permissão, nada é agendado e o modelo mostra o aviso (Foco da revisão 4);
  6. um app que abre duas vezes seguidas não deixa notificação em dobro (Foco da revisão 5).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o agendador, a tela, o modelo e a ligação no `AppModel`.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 6.
- [ ] **Step 5: Prints**: a tela ligada; com o empurrão e o tom; sem permissão; em AX5. Uma notificação agendada vista no simulador (`xcrun simctl push` não serve para as locais: o print é da Central de Notificações com o horário adiantado pelo `-HexGymNow`, ou fica para o aparelho, dito no PR).
- [ ] **Step 6: Commit** "O lembrete do treino e o empurrão".

---

### Task 9: O lembrete de academia

**Depende de:** Task 8 e #140 (fase 3, Task 11: o resumo do treino e o `-HexGymFinish`).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8 e 9, e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Reminders/GymPlaces.swift` (as academias no App Group), `GymReminderRules.swift`, `GymMonitor.swift` (o `CLMonitor`), `GymFindView.swift`, `GymEditView.swift`, `GymListView.swift`, `apple/HexGymTests/GymReminderRulesTests.swift`, `apple/HexGymTests/GymPlacesTests.swift`, `apple/HexGymTests/ReminderCases.json`, `scripts/hexgym/record-reminder-cases.mjs`, `scripts/hexgym/record-reminder-cases.test.mjs`
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a linha "Lembrete de academia" e o `-HexGymSettingsRoute academias`), `apple/HexGym/HexGymApp.swift` (o monitor começa com o app, também quando o sistema acorda o app no fundo por uma região), `apple/Config/HexGym-Info.plist` (`NSLocationWhenInUseUsageDescription` e `NSLocationAlwaysAndWhenInUseUsageDescription`), `apple/HexGym/AppModel.swift` (o `gymStatus` gravado no App Group a cada mudança do documento), `apple/HexGym/RootView.swift` (o "Terminar agora" abre o resumo do treino da #140), `scripts/hexgym/check.mjs` e `scripts/hexgym/check.test.mjs` (o passo "casos do lembrete em dia", `record-reminder-cases.mjs --check`, na parte `engine`, ao lado do `record-routine-cases.mjs`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.gymStatus(now:leaveGym:graceMin:)`, `NotificationScheduling` (Task 8), `MKLocalSearchCompleter`, `MKLocalSearch`, `Map`, `CLMonitor`, `CLLocationManager` (só para pedir a permissão).
- Produces:
  - `struct GymPlace: Codable` (`id`, `name`, `address`, `lat`, `lng`, `radius`, `text`, `off`), com a limpeza do `normGym` do openGym (os limites, o arredondamento a 6 casas, o raio de 50 a 500 m, as três medidas `RADIUS_PRESETS` 75, 120 e 200), e `struct GymConfig` (`on`, `gyms`, `window`), no arquivo `gym-reminder.json` do App Group, fora do backup (`isExcludedFromBackup`), no máximo 20 academias (`MAX_GYMS`).
  - `enum GymReminderRules`: `skipReason(config:status:lastFired:now:) -> SkipReason?` (`off`, `fired`, `trained`, `quiet`, `active`, `window`, na ordem do openGym) e `inWindow`, copiados do `frontend/ios/App/GymReminderCore/Sources/GymReminderCore/GymReminderRules.swift` do openGym 1.4.6 (o `GymReminderPlugin.swift` só chama as regras), com o cabeçalho citando as linhas, e conferidos pelos casos gravados.
  - `scripts/hexgym/record-reminder-cases.mjs` (com `--check`, como o `record-routine-cases.mjs`): grava em `apple/HexGymTests/ReminderCases.json` os casos do `skipReason`, do `inWindow` e do `normGym` do `gym-reminder.js` do openGym, rodados no Node. Se o `gym-reminder.js` não carregar no Node por causa do Capacitor, o script carrega só as funções puras pelo Vite do frontend, como o build do motor faz, sem mudar o arquivo do openGym.
  - `GymMonitor`: um `CLMonitor` com uma `CircularGeographicCondition` por academia ligada; ao entrar, lê o `gymStatus` guardado (o app grava o status no App Group a cada mudança do documento, como o openGym manda o `pushGymStatus` ao plugin) e, sem `skipReason`, posta a notificação "Academia à vista" (`hexgym-gym-<dia>`); ao sair com um treino em andamento e o "aviso ao sair" ligado, posta "Parece que você saiu da academia" com as ações "Terminar agora" (abre o app no resumo do treino, o `-HexGymFinish` da fase 3 em forma de rota) e "Continuar".
  - As telas da escolha 8. A permissão: "Para avisar quando você chega na academia, o HexGym precisa saber onde você está, mesmo com o app fechado. A sua localização nunca sai do iPhone." antes do pedido do sistema; com só "Ao usar o app", a lista mostra "O lembrete precisa da localização Sempre" e o botão para os Ajustes.

- [ ] **Step 1: Write the failing tests:**
  - `record-reminder-cases.test.mjs`, 2 testes: o `--check` passa com o arquivo em dia e falha com ele velho;
  - `GymReminderRulesTests.swift`, 4 testes: todos os casos gravados do `skipReason`, do `inWindow` (a janela que vira a meia-noite inclusive) e do `normGym` dão o mesmo resultado no Swift; uma notificação por dia, seja qual for a academia;
  - `GymPlacesTests.swift`, 4 testes: gravar e ler de volta; a 21ª academia é recusada (Foco da revisão 4); o arquivo fica fora do backup; um arquivo estragado vira a configuração vazia, sem derrubar o app.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs scripts app`. Expected: falham.
- [ ] **Step 3: Implement** o script dos casos, as regras, o arquivo, o monitor, as telas e as frases do `Info.plist`.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `scripts` cresce 2 e `app` cresce 8.
- [ ] **Step 5: Prints**: a busca com resultados (o simulador com uma localização fixa por `xcrun simctl location <udid> set <lat>,<lng>`); o editor com o mapa e o raio "Média"; a lista com duas academias; o aviso da permissão "Sempre"; em AX5. A entrada na região pelo `simctl location` é tentada e dita no PR; a prova de verdade fica para o aparelho.
- [ ] **Step 6: Commit** "O lembrete de academia".

---

### Task 10: O coach: o modo, o consentimento e as perguntas

**Depende de:** Task 3.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 10, 11 e 12, e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Coach/CoachSetupView.swift`, `CoachConsentView.swift`, `CoachIntakeView.swift`, `CoachModel.swift`, `CoachDeviceStore.swift` (o `coach-device.json` no App Group), `apple/HexGymTests/CoachModelTests.swift`
- Modify: `apple/HexGym/Settings/SettingsView.swift` (a linha "Coach" e o `-HexGymSettingsRoute coach`), `apple/HexGym/AppModel.swift` (o `coachRestore` ao abrir e a gravação do arquivo do aparelho), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.coach()`, `engine.coachDevice()`, `engine.coachRestore(_:)`, `EngineAction.coachConsent`, `.coachProfile`, `isModuleOn("coach")`.
- Produces:
  - `CoachSetupView`: "Como o coach pensa", com três opções numa lista de escolha da Apple: "Demonstração, sem internet" (escolhida por padrão, com a frase "As propostas são montadas no iPhone a partir do seu treino, para você ver como o coach funciona."), "Com a sua chave" ("Em breve", desabilitada até a Task 13) e "Pelo seu servidor openGym" ("Em breve", desabilitada até a Task 14). Embaixo, "O que o coach lê" e "Refazer as perguntas".
  - `CoachConsentView`: a tela de consentimento do openGym, com os cinco itens do `CATEGORY_TEXT` (título e frase), para onde vai ("Nada sai do iPhone na demonstração."), e "Concordo" e "Agora não". Ela aparece antes do primeiro pedido e quando o `CONSENT_VERSION` muda.
  - `CoachIntakeView`: as perguntas do openGym (`views/CoachIntake.jsx`) num `Form`, em passos: objetivo, experiência, dias por semana e quais, duração da sessão, equipamento, limitações, do que gosta e do que não gosta, e notas, com os limites de tamanho do `payload.js`; "Pronto" grava o perfil e pede o plano (`coachStart("create")`).
  - `CoachDeviceStore`: lê e grava o texto do arquivo do aparelho no App Group, com gravação atômica.
  - `struct CoachModel`: os textos e as decisões (quando mostrar o consentimento, o resumo da linha dos Ajustes: "Desligado", "Demonstração", os passos das perguntas e o que falta em cada um).

- [ ] **Step 1: Write the failing tests** em `CoachModelTests.swift`, 5 testes: o consentimento aparece sem consentimento e com a versão velha, e não aparece com a atual; o resumo da linha para cada modo; o passo das perguntas não segue sem o objetivo e os dias; o texto maior que o limite é cortado no campo, não na gravação; o arquivo do aparelho volta igual depois de gravar e ler.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** as três telas, o modelo, o arquivo e a linha.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 5.
- [ ] **Step 5: Prints**: o modo com a demonstração; o consentimento; dois passos das perguntas; o consentimento e as perguntas em AX5.
- [ ] **Step 6: Commit** "O coach: o modo, o consentimento e as perguntas".

---

### Task 11: A conversa do coach e as propostas

**Depende de:** Task 10.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 12 e 13, e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Coach/CoachChatView.swift`, `CoachProposalCards.swift` (plano, revisão e balanço), `CoachCadenceSheet.swift`, `CoachChatModel.swift`, `apple/HexGymTests/CoachChatModelTests.swift`
- Modify: `apple/HexGym/Routines/RoutinesView.swift` (o botão "Coach" na barra), `apple/HexGym/RootView.swift` (a rota e o `-HexGymCoach demo`), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.coachStart(_:options:now:)`, `engine.coachStatus(now:)`, `engine.coach()`, `engine.coachDue(now:)`, `EngineAction.coachApply`, `.coachDismiss`, `.coachRevert`, `.coachDebriefSeen`, `.coachChat`, `.coachCadence`, `HexGlassCard`.
- Produces:
  - `CoachChatView`: a conversa (as mensagens do `chat`, as da pessoa à direita, as do coach à esquerda); o campo "Pergunte ao coach" com o botão de enviar (`ask`), até 1.000 caracteres; os atalhos "Revisar o meu treino" (`review`) e "Um plano novo" (`create`, pelas perguntas da Task 10 quando ainda não há perfil); a bolha "Pensando…" com "Costuma levar uns 2 minutos" enquanto o `job` roda, acompanhada pelo `coachStatus` a cada 3 s (a cada 60 s parada), como o `useCoachStatus` do openGym; os cartões da escolha 13; "Desfazer a última mudança do coach" no menu quando o `canRevert` deixa, com `.alert`; e "Com que frequência" no menu, que abre a folha da cadência ("Desligado", "Toda semana" com o dia e a hora, "A cada N treinos").
  - A revisão programada: ao abrir o app, com o `coachDue`, o app começa a revisão sozinho, uma vez, como o `checkScheduledReview` do openGym.
  - `struct CoachChatModel`: os textos e as decisões (o texto de cada mudança com o `before` e o `after`, a marca de mudança velha "Seu plano mudou desde esta proposta", o botão "Aplicar as escolhidas" desabilitado sem marca, a fala do VoiceOver de um cartão, o "Costuma levar" pelo `estimateMs`, a mensagem de cada erro do `JOB_ERRORS` do openGym em pt-BR e inglês).

- [ ] **Step 1: Write the failing tests** em `CoachChatModelTests.swift`, 6 testes: os textos de uma mudança de séries, de troca de exercício e de semana; a mudança velha vem desmarcada e não pode ser marcada (Foco da revisão 3); "Aplicar as escolhidas" só com marca; o "Costuma levar" em minutos e em segundos; o texto de cada erro (`consent`, `cap`, `busy`, `unusable`, `timeout`, as chaves do `JOB_ERRORS`); o intervalo da consulta, 3 s com trabalho e 60 s sem.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a conversa, os cartões, a cadência, o modelo e o botão na aba Rotinas.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 6.
- [ ] **Step 5: Prints e vídeo**: a conversa vazia; "Pensando…"; o cartão de revisão com uma mudança velha; o cartão de um plano novo; o balanço de um treino; o alerta de desfazer; a conversa em AX5. Um vídeo curto (até 15 s): pedir a revisão, aplicar duas mudanças e ver a rotina mudada (`-HexGymCoach demo -HexGymFixture coach-com-historico`).
- [ ] **Step 6: Commit** "A conversa do coach e as propostas".

---

### Task 12: O coach no treino

**Depende de:** Task 11.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 14 e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Coach/WorkoutCoachSheet.swift`, `apple/HexGymTests/WorkoutCoachModelTests.swift`
- Modify: `apple/HexGym/Workout/ExerciseCard.swift` (o item "Perguntar ao coach" no menu do cartão; arquivo da fase 3: combinar pelo SendMessage com a sessão da fase 3 antes de começar), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `engine.coachStart("adapt", options: { entry, reason, activeId })`, `engine.coachStatus(now:)`, `EngineAction.coachApply`, `.coachDismiss`, o `WorkoutSession` da fase 3 (para ler o treino de novo depois de aplicar).
- Produces:
  - `WorkoutCoachSheet`: "Como está?", os seis motivos do `ADAPT_REASONS` em botões grandes ("Dói", "Máquina ocupada", "Pouco tempo", "Em grande forma", "Sem energia", "Outra coisa", este com um campo de texto); "Pensando…"; a proposta com as mudanças da sessão ("Supino: 4 séries → 3", "Trocar por Supino com halteres") e "Aplicar" e "Agora não". Aplicar muda o treino em andamento e fecha a folha; o descanso que estiver contando continua.
  - `struct WorkoutCoachModel`: os textos dos motivos e das mudanças de sessão (os tipos do `ADAPT_TYPES` do openGym).

- [ ] **Step 1: Write the failing tests** em `WorkoutCoachModelTests.swift`, 3 testes: o texto de cada tipo de mudança de sessão; o "Outro" pede o texto antes de seguir; uma proposta para um treino que já terminou vem como velha e "Aplicar" some.
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a folha, o modelo e o item no menu.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs app`. Expected: passa, e a parte `app` cresce 3.
- [ ] **Step 5: Prints**: o menu do cartão com o item; os motivos; a proposta; em AX5 (`-HexGymCoach demo -HexGymFixture treino-em-andamento -HexGymWorkout YES`).
- [ ] **Step 6: Commit** "O coach no treino".

---

### Task 13: O coach pela rede, com a chave da própria pessoa

**Depende de:** Task 11 e #26 (o `fetch` no motor, frente A).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 15 e os textos abaixo.

**Files:**
- Create: `apple/HexGym/Coach/CoachKeychain.swift`, `apple/HexGym/Coach/CoachProviderView.swift`, `apple/HexGymTests/CoachKeychainTests.swift`
- Modify: `apple/Packages/HexEngine/JS/coach.js` (o modo `network`), `coach.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Coach.swift`, `apple/HexGym/Coach/CoachSetupView.swift` (a opção "Com a sua chave" ligada), `CoachConsentView.swift` (o destino do provedor), `apple/HexGym/Localizable.xcstrings`, o script do motor gerado

**Interfaces:**
- Consumes: o `fetch` da #26 e o `HexEngine.runAsync` (combinado com a frente A em 07/12/2026: o corpo em fluxo é opcional, porque o `bodyText` dos adaptadores do openGym 1.4.6 cai no `res.text()` quando não há `res.body.getReader()`, e basta a #26 não expor um `res.body` sem `getReader`; um pedido que traz `signal` não ganha teto próprio de 30 s (os adaptadores sempre mandam `signal`), porque o coach espera até 10 min, 25 min no provedor `compatible` pelo `timeoutFor`, e a listagem de modelos 20 s), `HTTP_PROVIDERS`, `baseUrlFor`, `validateBaseUrl` e `phoneMayCall` (`providers.js`), os adaptadores de `api/coach/core/adapters/`, `build` (`payload.js`), `runPipeline`, `timeoutFor` e as regras do `coach-local.js` (o limite do dia, o apelido aleatório guardado, a nova tentativa depois de 15 minutos do `due.js`).
- Produces:
  - O modo `network` do `coachStart`: monta o pedido pelo `payload.build`, escolhe o adaptador do provedor do arquivo do aparelho e chama o `runPipeline` com o `fetch` da #26; a chave entra só no `env` da chamada, vinda do Swift, e nunca fica no módulo depois do pedido.
  - `CoachKeychain`: guardar, ler e apagar a chave de um provedor, com `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, sem sincronizar com o iCloud.
  - `CoachProviderView`: o provedor (Anthropic, OpenAI, Gemini, OpenRouter, MiniMax, "Compatível com a OpenAI" com o endereço), o campo da chave (`SecureField`, com "Colar"), "Onde pegar a chave" (o `keyUrl` do provedor, aberto no Safari), o modelo (a lista do provedor, pelo `models()` do adaptador) e "Testar", que faz um pedido pequeno; e os três limites do openGym (o limite do dia, o tamanho da resposta e o tempo).
  - O consentimento passa a dizer o destino ("Isto vai para a Anthropic") pelo `consentTarget`.
  - Os erros com a chave da própria pessoa usam o `BYOK_ERRORS` do openGym (`coach-api.js`, escolhido pelo `jobErrorText`), não o `JOB_ERRORS`, que fala do dono do servidor: `auth`, `unreachable` e os outros, nos textos do `pt-BR.js`.

- [ ] **Step 1: Write the failing tests:**
  - em `coach.test.mjs`, 4 testes novos, com um `fetch` falso: o pedido de revisão chega ao endereço do provedor com a chave no cabeçalho dele e a resposta vira a pendência; um 401 vira o erro `auth`; um corte por tempo vira `timeout`; sem rede, o erro `unreachable`, e a pendência de antes continua (Foco da revisão 4);
  - em `CoachKeychainTests.swift`, 3 testes: guardar, ler e apagar; a chave de um provedor não aparece para outro; a chave nunca está no documento depois de um pedido (o texto do documento não contém a chave).
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/coach.test.mjs` e `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** o modo `network`, o Keychain, a tela do provedor e o consentimento com o destino.
- [ ] **Step 4: Gerar o motor** com a trava e rodar `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 4 e `app` cresce 3.
- [ ] **Step 5: Prints**: a tela do provedor; o consentimento com o destino; o erro de chave recusada; em AX5. Nenhum pedido a um provedor de verdade sai do QA ou do implementador: a prova com uma chave real fica para o aparelho do founder.
- [ ] **Step 6: Commit** "O coach pela rede, com a chave da própria pessoa".

---

### Task 14: O coach pelo servidor openGym

**Depende de:** Task 11 e o pareamento com o servidor openGym (frente A).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 10 (o terceiro modo).

**Files:**
- Create: `apple/HexGym/Coach/CoachServerClient.swift`, `apple/HexGymTests/CoachServerClientTests.swift`
- Modify: `apple/Packages/HexEngine/JS/coach.js` (o modo `server`: o status, a pendência e o resolver vêm do servidor), `coach.test.mjs`, `apple/HexGym/Coach/CoachSetupView.swift`, `apple/HexGym/Localizable.xcstrings`, o script do motor gerado

**Interfaces:**
- Consumes: o cliente do servidor e o token de sessão da frente A (o pareamento, `POST /api/pair/redeem`, o token no Keychain), as rotas do coach do servidor openGym (`api/coach/routes.js`: o status, pedir revisão, plano, balanço, pergunta e mudança da sessão, resolver e esquecer, e o `/api/config` com o `coach.enabled`).
- Produces:
  - `CoachServerClient`: as chamadas às rotas do coach com o `URLSession` e o token da frente A, a mesma forma de resposta do `coachStatus` do motor, e os erros do servidor (`JOB_ERRORS`) nos mesmos textos.
  - O modo `server` no `coach.js`: com ele, o motor não roda o pipeline; aplica e volta as propostas que o servidor manda, como o `coach.js` do openGym faz no app web, e a resolução volta ao servidor.
  - A opção "Pelo seu servidor openGym" ligada quando o aparelho está pareado e o servidor diz `coach.enabled`.

- [ ] **Step 1: Write the failing tests:** em `coach.test.mjs`, 2 testes (a pendência que veio do servidor é aplicada e resolvida; um servidor sem o coach deixa a opção desligada); em `CoachServerClientTests.swift`, 3 testes com um `URLProtocol` falso (o status, pedir uma revisão, um 401 que pede parear de novo).
- [ ] **Step 2: Run** os dois. Expected: falham.
- [ ] **Step 3: Implement** o cliente, o modo e a opção.
- [ ] **Step 4: Gerar o motor** com a trava e rodar `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 2 e `app` cresce 3. Um teste de integração contra o servidor do openGym rodando localmente (`cd api && npm start` numa porta livre, com o provedor de demonstração do servidor), como pede a seção 8.4, roda no QA e fica dito no PR.
- [ ] **Step 5: Prints**: a opção ligada com o servidor; a conversa com uma proposta vinda do servidor; em AX5.
- [ ] **Step 6: Commit** "O coach pelo servidor openGym".
