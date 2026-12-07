# Fase 5, frente A do HexGym (dados e sincronização): plano de implementação

> **Quem executa:** o orquestrador do relentless, como ele vem (nota `docs/decisions/notes/2026-11-03-um-orquestrador-so.md`), tocado pela sessão da frente 5A. Cada Task é uma issue do milestone "Fase 5: O resto do openGym", sub-issue do épico da frente, e um PR para `develop`: uma worktree e uma branch por Task, o critério de aceite da issue é a Task deste plano (a linha `Plano:` da issue), e a revisão isolada do relentless é a revisão do PR. Os títulos ficam "Task N" porque é assim que a linha `Plano:` das issues aponta para eles. Os passos usam caixas de seleção (`- [ ]`).

**Objetivo:** quem já usa o openGym liga o iPhone ao próprio servidor e treina nos dois sem perder nada; quem vem de outro app traz o histórico (Strong, Hevy, FitNotes, GymMane, Apple Health, CSV do openGym); e todo mundo faz backup, restaura, exporta CSV e FIT e troca arquivos de plano, sem conta e sem nuvem de terceiros.

**Arquitetura:** a sincronização é a do cliente do openGym, reproduzida e não reinventada (seção 8.4). As decisões que hoje moram em `frontend/src/store/useStore.js` (o que fazer com o que o servidor mandou, o corpo do `PUT`, o 409, a adoção depois do pareamento) viram um módulo puro novo do openGym, `frontend/src/lib/sync-client.js`, no formato `(cópia, base, resposta, agora) → {cópia, base, próximo passo}`, montado só com o que o lib já tem (`mergeStates`, `restoredStateFor`, `localExtras`, `syncFingerprint`, `countChanges`, `inUnitOf`). Como todo módulo limpo do lib, ele entra no script do motor sozinho; em `apple/Packages/HexEngine/JS/`, o `sync.js` liga o módulo ao documento aberto. O transporte é Swift: um pacote novo, o `HexSync`, com o `URLSession`, o token no Keychain e o coordenador que chama o motor e grava pelo `DocumentStore`. A importação, o backup e as exportações usam os módulos puros que o openGym já tem (`import-csv.js`, `import-hevy.js`, `export-csv.js`, `fit-export.js`, `plan-share.js`, `zip.js`), ligados ao documento por `JS/imports.js` e `JS/backup.js`, com o que o JavaScriptCore não tem (`URL`, `fetch`, `TextEncoder`, `TextDecoder`, `Blob`) dado pelo motor (issue #26).

**Tecnologias:** Swift (`swift-tools-version: 6.2`), SwiftUI, Foundation (`URLSession`), Security (Keychain), UniformTypeIdentifiers, Swift Testing; JavaScript do motor (Node 22, `node --test` e Vitest do frontend); o servidor do openGym (`api/server.js`) rodando de verdade nos testes de integração; Xcode 27.2 estável.

**Especificação:** `docs/superpowers/specs/2026-10-31-hexgym-native-app-design.md`, seções 2, 4, 5, 8.2, 8.3, 8.4, 8.12 e a linha "5. O resto do openGym" da seção 9. As decisões visuais da fase 1 valem como estão: página https://claude.ai/artifact/3fwPGoNm3EBDZkqesDkvbB e `docs/hexgym/design-system/`. A paridade é com o openGym 1.4.6 (`upstream/main` no `97f0c91`, de 30/11/2026), que entra em `develop` pelo PR de sync da frente 5C (seção 8.11). O `develop` de hoje está na 1.4.3 e não tem o que esta frente usa: o `import-apps.js` (Liftosaur, Liftoff, StrongLifts, Fitbod, JEFIT), o `import-choices.js` (que exercício cada nome vira, as datas, as notas e o esforço), o `backup-sane.js`, o envio comprimido do `PUT /api/data` e 579 linhas novas no `store/useStore.js`. Por isso as Tasks que leem esse código dependem do sync (a linha "sync 1.4.6" da tabela de ordem), e a Task confere de novo, no começo, as linhas que reproduz.

## Escolhas desta frente

O founder delegou em 03/11/2026: o tech lead segue a opção recomendada, inclusive em visual, produto e texto. Cada escolha abaixo vem marcada no plano e na issue como "escolha recomendada, com a delegação do Lipe de 03/11/2026". O que ele pedir para mudar depois vira uma Task normal. A página da frente 5A (Artifact, publicada pela sessão da frente) mostra as telas propostas e, a cada merge, o PR, os prints do simulador e a escolha.

As escolhas recomendadas deste plano:
1. **Onde mora a sincronização:** as decisões no motor, num módulo puro novo do openGym (`sync-client.js`), com o cabeçalho listando as linhas do `store/useStore.js` que ele reproduz, para o PR de sync com o openGym comparar (seção 8.11). O app web do openGym não passa a usar o módulo. O Swift só leva e traz (Tasks 2 e 6).
2. **O pareamento:** como o openGym faz hoje com o app de celular: a pessoa gera o código nos Ajustes do openGym no navegador e digita no iPhone o endereço do servidor e o código de 8 caracteres (letras e os números de 2 a 9, o `PAIR_CODE_ALPHABET` do `api/server.js`). Sem QR nesta frente, porque o openGym não mostra um. O endereço ganha `https://` quando vem sem esquema e perde a barra do fim (o `normalizeServerUrl` do `lib/remote.js`) (Tasks 5 e 7).
3. **Onde fica o token:** no Keychain do iPhone, só neste aparelho e depois do primeiro desbloqueio (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`), nunca no backup do iCloud nem no documento. O endereço e o nome da conta ficam num `server.json` no App Group, porque não são segredo e as telas leem sem o Keychain. O Apple Watch não recebe o token (Task 5).
4. **HTTP sem cadeado:** aceito só onde o `NSAllowsLocalNetworking` da Apple deixa: IPs privados, de link local e de loopback, `localhost`, um nome sem ponto e `*.local`, com o aviso do sistema de rede local na primeira vez. Outro endereço sem `https://` é recusado com "Esse servidor precisa de https."; quando ele parece de casa (a lista do `looksLocal` do openGym, com `.lan`, `.home` e outros), a frase continua com "Use o nome .local ou o IP do servidor." (Tasks 5 e 7).
5. **Depois de parear, com dados dos dois lados:** uma pergunta só, como a do openGym: "Este iPhone tem 3 treinos e 1 rotina que o servidor não tem." com "Juntar com o servidor" (o principal) e "Usar só o do servidor". Na segunda, a cópia do iPhone fica guardada como "Este iPhone, antes de conectar" e aparece em "Dados e backup" para restaurar, como o `keepDeviceCopy` do openGym. Sem dados no iPhone, ou sem nada no servidor, não há pergunta (Tasks 2, 6 e 7).
6. **Quando sincroniza:** o envio vai comprimido em gzip quando o servidor diz `gzip_body` no `GET /api/config`, como o openGym 1.4.6 faz (um décimo dos bytes, e o perfil inteiro sobe a cada série); com um servidor que não diz, vai como texto. Se o servidor recusar o gzip (um 415, ou um 400 com `invalid json` ou `invalid gzip`), o mesmo envio sai de novo na hora sem gzip, e o resto da execução do app segue sem gzip, como o `useStore.js` da 1.4.6 faz. 1,5 s depois de cada mudança; ao abrir o app e ao voltar para ele; a cada 30 s com o app na frente (o `POLL_MS` do openGym), só pelo `GET /api/data/rev`, que é pequeno; ao ir para o fundo, o que falta vai na hora, com o tempo extra do `beginBackgroundTask`; e em "Sincronizar agora". Sem atualização em segundo plano nesta frente (Tasks 6 e 7).
7. **O treino em andamento:** nunca sai do iPhone (seção 8.12). O HexGym tira o `active` do corpo do `PUT` (o servidor já apaga, e assim nem viaja), e toda troca de cópia leva o treino de um lado para o outro pelo `carryActive` do openGym, na unidade da cópia nova, menos o "Apagar tudo", que leva o treino junto, como no openGym (escolha 11) (Task 2).
8. **Fotos e vídeos:** o HexGym não envia nem baixa mídia nesta frente, nem a de exercício personalizado nem as fotos de progresso que a frente 5B guarda no App Group (`S.dayPhotos`, `w.media`). Enviar e baixar mídia é um follow-up desta frente, com a issue "Fotos e vídeos no servidor" criada junto com as outras. As referências ficam no documento como vieram, e o openGym continua mostrando as dele. O backup em zip do openGym é lido só pelo `opengym-backup.json` de dentro, com o aviso "As fotos e os vídeos do backup ficaram de fora." (Tasks 4 e 8).
9. **O backup:** o mesmo arquivo do openGym, `opengym-backup-AAAA-MM-DD.json`, que um abre o do outro, saindo pela folha de compartilhar da Apple. Restaurar pede confirmação; quando o servidor ou o iPhone tem treinos que o backup não tem, a pergunta do openGym (`importConflict`): "Substituir", "Juntar" ou "Cancelar" (Tasks 4 e 8).
10. **O backup automático:** o ajuste `autoBackup` do documento, como no app de celular do openGym: um arquivo por dia em que algo mudou, na pasta "HexGym" do app em Arquivos ("No meu iPhone"), guardando os 14 mais novos (`AUTO_BACKUP_KEEP`), com os nomes do openGym para ele ler. Vem desligado, como lá (Task 8).
11. **Apagar tudo:** em "Dados e backup", com um `.alert` destrutivo que diz quantos treinos saem, como o `resetEverything` do openGym, que leva o apagado aos outros aparelhos (os `resetIds`) e apaga também o treino em andamento, porque o `restartedState` volta ao começo. O alerta diz isso quando há um treino em andamento. O pareamento fica (Tasks 4 e 8).
12. **Importar de outro app:** um arquivo escolhido pelo `fileImporter` da Apple, lido pelo `parseImportFile` do openGym 1.4.6: Strong, Hevy (CSV), FitNotes, Gravl, GymMane, Liftosaur, Liftoff, StrongLifts, Fitbod, JEFIT, CSV do openGym e o `export.xml` do Apple Health (que o Arquivos tira do `export.zip` com um toque). Depois, o resumo do openGym (`import-choices.js`): o que entra ("42 treinos, 120 pesagens"), os nomes que o HexGym não reconheceu, cada um com "Escolher exercício" (a biblioteca da fase 2), "Manter como meu" ou "Deixar de fora", o período, e as notas e o esforço ligados; e "Importar". A escolha fica lembrada como outro nome do exercício, como lá. Importar duas vezes não duplica (o `mergeImport` do openGym). O Apple Health vem filtrado pelo Swift, que lê o XML em fluxo e passa ao motor só os registros que o importador usa, porque o arquivo de quem usa o Apple Health há anos passa de 1 GB. Escolher o `export.zip` mostra como abrir ele no Arquivos, sem leitor de zip novo no Swift (Tasks 3 e 9).
13. **Hevy pela API:** a chave da API do Hevy é digitada, usada uma vez e esquecida (nunca gravada), com o link para a página de desenvolvedor do Hevy. Treinos, rotinas e pesagens, com a escolha do que entra (Tasks 3 e 10).
14. **Exportar:** "Treinos em CSV" e "Corpo em CSV" em "Dados e backup"; "Exportar FIT" no menu do detalhe de um treino do histórico; "Exportar plano" e "Importar plano" no menu da tela de rotinas, com o arquivo de plano do openGym (Task 11).
15. **O que fica com as outras frentes:** o relatório em PDF de desempenho fica com a frente B (corpo e números), que já tem as contas dele; o PDF do plano vira um follow-up desta frente. A versão da fase 5 é da sessão principal.
16. **Servidor antigo:** um servidor do openGym sem revisões (resposta sem `rev`) segue a regra antiga do openGym, a cópia de `_ts` mais novo vence (`restoredStateFor`). A cópia legada do app v1.3.9 (`liftLegacy`) não entra: o HexGym nunca teve uma (Task 2).

## Restrições globais (Global Constraints)

Valem para toda Task. Os valores vêm da especificação, das decisões das fases 1 a 3 e do levantamento de 07/12/2026.

- **Plataforma e Xcode:** iOS 26 como mínimo, nada só do iOS 27; Xcode 27.2 estável em `/Applications/Xcode.app`, por `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs)`. O Xcode-beta nunca é escolhido. Os pacotes rodam com `DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/<pacote>` ("o comando do pacote").
- **A checagem:** `node scripts/hexgym/check.mjs` roda as partes `scripts, engine, load, packages, app`, e cada parte só passa se rodou pelo menos um teste. Toda Task diz quanto cada parte cresce, contando os testes que ela lista; a conta de partida é a de `develop` no começo da Task, e o PR diz a de antes e a de depois e, se o número for outro, por quê. O QA confere a conta, não só o código de saída. Um teste que cai por tempo numa máquina carregada (como o `HexEngineTests.timersFireOnceAndCanBeCancelled`) roda de novo antes de contar como falha, e o PR diz se caiu.
- **O código do openGym:** nesta frente, em `frontend/`, só `frontend/src/lib/sync-client.js` e o teste dele (novos). Nenhum outro arquivo de `frontend/` muda, e nada em `api/` nem em `mcp/`. A data do Apple Health (#27) é da frente 5B, e a 1.4.6 já lê ela por partes (`parseWhen`). `cd frontend && npm test` e `cd api && npm test` continuam verdes.
- **A máquina (regra de 07/12/2026):** build pesado (`xcodebuild` de build ou teste, `swift build`, `swift test` e as partes `packages` e `app` do `check.mjs`) só com uma das duas vagas, `refs/hexgym/vaga-build-1` ou `vaga-build-2`, pegas como a trava do motor (`git update-ref <ref> "$(printf '%s\n' '<sessão>: #<issue>' | git hash-object -w --stdin)" ""`) e soltas logo que o build acaba (`git update-ref -d <ref>`); com as duas ocupadas, outra coisa e tenta depois. O simulador liga só para o teste ou os prints e desliga logo (`xcrun simctl shutdown <udid>`). Vitest em laço com `--maxWorkers=4`. `npm ci` só na worktree que roda a parte que precisa dele. Worktree nova só com 6 GB livres; no merge saem a worktree, o `apple/DerivedData`, os `.build` e o simulador.
- **O motor e a trava:** toda mudança no lib e em `apple/Packages/HexEngine/JS/` muda o script gerado. Só quem tem a trava do motor (`refs/hexgym/trava-motor`, a regra de 07/12/2026 das sessões em paralelo) gera e commita o `hexengine.js.deflate` e o `hexengine.js.sha256`, e a trava só sai depois do merge desse PR. As Tasks de motor (1 a 4) correm uma de cada vez, nessa ordem; quem entra depois de outro PR de motor, desta ou de outra frente, faz `git merge origin/develop` e gera o script de novo antes do QA.
- **O motor:** um `JSContext` só, dentro do ator `HexEngine`, nunca na thread principal. O Swift troca só texto JSON e modelos `Codable` pequenos; o documento fica dentro do JS. Bytes (o zip, o FIT) cruzam a ponte em base64. Uma chamada assíncrona do JS (o `fetch` do Hevy) termina no mesmo ator, pela ponte da Task 1.
- **O documento:** toda mudança passa pelo motor, com `draftOf` e `stampChange`, e o app grava pelo `DocumentStore` do HexStore, com escrita atômica. Nenhuma chave do documento se perde ao ler, sincronizar, importar ou restaurar. O HexGym não escreve `theme`, `accent` nem `lang`, e o que chega do servidor passa pelo `sanitizeAccent` como no openGym. O `active` é do aparelho (escolha 7).
- **O protocolo do openGym:** o HexGym fala com o `api/server.js` como ele é: `POST /api/pair/redeem {code}` → `{token, user}`; `GET /api/me`; `GET /api/config` (o `gzip_body`, que o servidor só diz com sessão); `GET /api/data` → `{state, rev}`; `GET /api/data/rev` → `{rev, wid}`; `PUT /api/data {state, stamped: true, baseRev, baseWid}` → `{rev, wid}` ou 409 `{error: 'conflict', rev, state}`; `Authorization: Bearer <token>` em toda chamada depois do pareamento. Um token renovado que o `GET /api/me` devolva troca o guardado. Nada novo no servidor.
- **Perder dados é o pior que pode acontecer (seção 4):** nenhuma falha de rede, de servidor, de arquivo ou de app morto apaga ou estraga o que está no iPhone. O que não chegou ao servidor fica marcado como devido (`owed`) no `sync-base.json` e vai na próxima vez. Desconectar com mudanças devidas pede confirmação e oferece o backup antes.
- **Desempenho (seção 8.13):** a sincronização nunca segura a tela: o motor roda fora da thread principal, a resposta do servidor é lida fora dela, e o documento só é trocado de uma vez no fim. O `check` de 30 s não baixa o documento quando a revisão não mudou. No `jsc` sem JIT, com os 1.040 treinos do `engine-load.mjs`, um merge de 409 fica abaixo de 300 ms e uma importação de 1.000 treinos de CSV abaixo de 2 s (Tasks 2 e 3).
- **Design system:** toda tela usa o HexDesign (`.hexFont`, `.buttonStyle(.hexPrimary)`, `HexGlassCard`, `hexSecondaryButton`, `HexSpacing`, `@Environment(\.hexPalette)`) e os componentes da Apple como vêm: `Form`, `List`, `NavigationStack`, `TextField`, `SecureField`, `.fileImporter`, `ShareLink`, `.alert`, `ProgressView`, `ContentUnavailableView`. As decisões das fases 1 a 3 ficam como estão.
- **As pegadinhas do iOS 27 (fase 2):** o `confirmationDialog` esconde o Cancelar: usar `.alert`; o `.badge` toma o valor de acessibilidade: usar um selo desenhado; `.accessibilityElement(children: .ignore)` por fora de um `Button` tira a ativação pelo VoiceOver.
- **Acessibilidade:** toda tela funciona com Dynamic Type até AX5, VoiceOver (o estado da sincronização é lido: "Sincronizado agora", "2 mudanças esperando o servidor"), Reduzir Movimento, Aumentar Contraste e Reduzir Transparência; alvo de toque de pelo menos 44 pt.
- **Mídias da Gym visual:** nenhuma entra no app, nos prints, nos arquivos de teste ou nos backups de teste desta frente. Nunca abrir, copiar, converter ou passar por ferramenta de IA as fotos e animações; nada maior que 180 px delas em lugar nenhum; nada novo em `catalogue/media/`.
- **Dependências:** nenhum pacote Swift de terceiros e nenhuma dependência npm nova. O servidor de teste usa as dependências que o `api/` já tem (`npm ci --prefix api`).
- **Texto para o usuário:** simples e humano, sem travessão; português do Brasil e inglês no catálogo do app (`apple/HexGym/Localizable.xcstrings`); os textos que o openGym já tem vêm do motor; os nomes da Apple na grafia da Apple (iPhone, Apple Watch, Apple Health, Arquivos, Keychain só no código).
- **Prints:** em `docs/hexgym/prints/<issue>/`, no commit do próprio PR, mostrados no corpo por `https://github.com/lipedesign/HexGym/blob/<sha>/docs/hexgym/prints/<issue>/<arquivo>?raw=true`. Cada implementador e cada QA cria o próprio simulador (`xcrun simctl create "HexGym-<issue>" ...`) e apaga no fim; nunca usa nem desliga o de outra sessão. A parte `app` do `check.mjs` roda nesse simulador pelo `HEXGYM_SIMULATOR=<udid>` (issue #168) ou, antes dela entrar, pelo `xcodebuild ... test` do `appTests` com `-destination id=<udid>`. Toda Task de tela tem print em tamanho padrão e em AX5. Nunca um aparelho físico.
- **Abrir o app num estado, para prints e testes:** argumentos de lançamento, só no build Debug. Os das fases 2 e 3 continuam (`-HexGymFixture <nome>`, `-HexGymTab <aba>`). A Task 7 acrescenta `servidor` e `dados` ao `-HexGymSettingsOpen` que já existe (`SettingsView.swift`, `SettingsLaunch`) e `-HexGymServer <endereço> -HexGymPairCode <código>` (pareia na abertura); o servidor de teste da Task 5 imprime os dois. O QA não toca no simulador: confere por esses argumentos.
- **O que só um iPhone de verdade prova:** o aviso de rede local com um servidor na rede de casa, o Keychain depois de reiniciar o aparelho, o envio no fundo com o app fechado logo depois de uma mudança, o Arquivos mostrando a pasta do backup automático e um `export.zip` real do Apple Health. Cada Task diz o que ficou para o aparelho, e a página da frente junta a lista para conferir com o founder.
- **Os testes do app:** a parte `app` do `check.mjs` roda o alvo `HexGymTests` (Swift Testing). Lógica de tela que dá para provar sem tela vai num tipo pequeno testado ali; o que só a tela prova vai nos prints.
- **Outras frentes ao mesmo tempo:** as fases 2, 3 e 4 e as frentes 5B e 5C trabalham em paralelo. Arquivos que várias mexem (`Localizable.xcstrings`, `project.pbxproj`, `SettingsView.swift`, `RootView.swift`, `check.mjs`, `check.test.mjs`) vão em PRs pequenos, com `git merge origin/develop` antes do QA; se o merge muda o HEAD, a revisão isolada roda de novo. Nenhuma linha em `docs/decisions/log.jsonl` até o `/decide 36`. Todo `gh issue list` desta frente leva `--milestone "Fase 5: O resto do openGym"`.
- **Repositório, IDs, Git Flow, estado das issues, `.claude/` e commits:** como nas Restrições globais da fase 0 (`docs/superpowers/plans/2026-10-31-fase-0-fundacao.md`). Todo `gh` leva `-R lipedesign/HexGym`, e todo comando que escreve no GitHub (`gh`, `git push`, os scripts do relentless) começa com `export GH_TOKEN="$(gh auth token --user lipedesign)";`, porque a conta global do `gh` nesta máquina pode ser outra. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco da revisão (Review Focus)

O que a especificação implica, nenhuma Task testaria sozinha e mais pode morder quem usa. Cada linha ganhou um teste na Task dona do código.

1. **Dois aparelhos escrevendo ao mesmo tempo:** o iPhone e o navegador mudam a mesma rotina e cada um registra um treino entre duas sincronizações. Depois de as duas sincronizarem, as duas cópias têm os dois treinos, a edição mais nova da rotina, e um treino apagado num lado continua apagado no outro. O terceiro 409 seguido (o `attempt < 2` do openGym) deixa a cópia devida, sem perder nada. Testes nas Tasks 2 (puro) e 6 (dois coordenadores e um servidor de verdade).
2. **O app morto ou sem rede no meio:** uma mudança feita sem rede, o app fechado antes do envio, um 500, um 413 do proxy, um token recusado (401). Ao abrir de novo, a mudança está no iPhone, marcada como devida, e vai assim que o servidor responde; no 401, a tela diz "Conecte de novo" e nada é apagado. Testes nas Tasks 5 (o 500), 6 e 7.
3. **O treino em andamento:** uma sincronização, uma adoção depois do pareamento, e uma restauração de backup no meio de um treino deixam o treino como estava, na unidade da cópia nova, e ele nunca vai no corpo do `PUT`. Testes nas Tasks 2, 4 e 6.
4. **O servidor que mudou por baixo:** o servidor restaurado de um backup (o `_wid` não descende da base), um servidor antigo sem revisões, e o iPhone pareado de novo com outra conta. A cópia do servidor nunca é tomada como está quando não descende da base: é juntada e enviada; com outra conta, a pergunta da escolha 5 aparece. Testes nas Tasks 2 e 6.
5. **Arquivo grande ou estranho:** um `export.xml` do Apple Health de 1 GB, um CSV com BOM e `;`, um JSON que não é backup, um zip sem o `opengym-backup.json`, um zip de 200 MB, o mesmo arquivo importado duas vezes. Nada duplicado, um erro claro, e o documento igual ao de antes quando a leitura falha. Testes nas Tasks 3, 4, 8 (o zip acima de 64 MB) e 9.

## Mapa dos arquivos

```
frontend/src/lib/sync-client.js               as decisões da sincronização, puras (Task 2)
frontend/src/lib/sync-client.test.js          Vitest; roda também contra o script do motor
apple/Packages/HexEngine/JS/
  host-web.js, host-web.test.mjs              URL, fetch, TextEncoder, TextDecoder, Blob (Task 1)
  sync.js, sync.test.mjs                      a sincronização no documento aberto (Task 2)
  imports.js, imports.test.mjs                importar arquivo e Hevy (Task 3)
  backup.js, backup.test.mjs                  backup, restaurar, apagar tudo, CSV, FIT, plano (Task 4)
apple/Packages/HexEngine/Sources/HexEngine/
  HexEngine.swift                             a ponte do fetch e as chamadas assíncronas (Task 1)
  Sync.swift, Imports.swift, Backup.swift     a API de cada assunto (Tasks 2, 3 e 4)
apple/Packages/HexSync/                       pacote novo (Tasks 5 e 6)
  Package.swift
  Sources/HexSync/ServerAddress.swift         o endereço e o "é local?"
  Sources/HexSync/OpenGymClient.swift         as chamadas do protocolo, por URLSession
  Sources/HexSync/TokenStore.swift            o Keychain e o guardado em memória dos testes
  Sources/HexSync/SyncCoordinator.swift       enviar, buscar, o 409, o check e a adoção (Task 6)
  Tests/HexSyncTests/
scripts/hexgym/opengym-test-server.mjs        o servidor do openGym de verdade, numa pasta temporária (Task 5)
apple/HexGym/
  Sync/                                       quem liga o coordenador ao AppModel (Task 7)
  Settings/ServerView.swift, PairView.swift   "Servidor openGym" e o pareamento (Task 7)
  Settings/DataView.swift, AutoBackup.swift   "Dados e backup" e o backup automático (Task 8)
  Settings/ExportFiles.swift                  os arquivos temporários para compartilhar (Task 11)
  Import/                                     importar arquivo e Hevy (Tasks 9 e 10)
  Import/HealthFilter.swift                   o filtro em fluxo do XML do Apple Health (Task 9)
apple/HexGymTests/                            um arquivo por assunto
docs/hexgym/prints/<issue>/                   os prints dos PRs
```

Arquivos de antes que mudam: `apple/Packages/HexEngine/JS/runtime.js` e `polyfills.js` (Tasks 1 a 4); `apple/Packages/HexEngine/Tests/HexEngineTests/HexEngineTests.swift` (Task 1, o `webGlobalsTheEngineDoesNotHaveYet`); `scripts/hexgym/engine-load.mjs` (Tasks 2 e 3); `scripts/hexgym/engine-cases.mjs` e os casos gravados (Task 1); `apple/Packages/HexStore/Sources/HexStore/DocumentStore.swift` (Task 6: a base ganha o `owed`, a impressão digital e as cópias guardadas); `scripts/hexgym/check.mjs` e `check.test.mjs` (Task 5: o pacote HexSync e o `npm ci --prefix api`); `apple/HexGym/AppModel.swift` (Tasks 7 e 8) e `HexGymApp.swift` (Task 7); `apple/HexGym/Settings/SettingsView.swift` (Tasks 7 e 8); `apple/HexGym/RootView.swift` (Task 7, os argumentos de lançamento); `apple/Config/HexGym-Info.plist` (Tasks 7 e 8); `apple/HexGym.xcodeproj/project.pbxproj` e `scripts/hexgym/project-format.test.mjs` (Tasks 5 e 7); `apple/HexGym/History/WorkoutDetailView.swift` e `apple/HexGym/Routines/` (Task 11); `apple/HexGym/Localizable.xcstrings` em toda Task de tela.

## Ordem e dependências

| Task | O que entrega | Trilha | Depende de |
|---|---|---|---|
| 1 | `URL`, `fetch`, `TextEncoder`, `TextDecoder` e `Blob` no motor (#26) | motor | nenhuma |
| 2 | A sincronização no motor: o cliente do openGym, puro | motor | 1, sync 1.4.6 |
| 3 | Importar no motor: arquivo, Hevy e as escolhas do resumo | motor | 2, sync 1.4.6 |
| 4 | Backup, restaurar, apagar tudo e exportar, no motor | motor | 3, sync 1.4.6 |
| 5 | O pacote HexSync: endereço, chamadas, token e o servidor de teste | Swift | nenhuma |
| 6 | O coordenador da sincronização, com o motor e um servidor de verdade | Swift | 2, 5 |
| 7 | "Servidor openGym" nos Ajustes e a sincronização no app | telas | 6 |
| 8 | "Dados e backup": backup, restaurar, backup automático e apagar tudo | telas | 4, 7 |
| 9 | Importar de outro app, por arquivo | telas | 3, 8 |
| 10 | Importar do Hevy | telas | 9 |
| 11 | Exportar CSV, FIT e o arquivo do plano | telas | 4, 8, #141 |

Cada issue leva, no fim das Notas, as duas linhas que o orquestrador lê: `Depende de: #a, #b` (ou `nenhuma`) e `Plano: docs/superpowers/plans/2026-12-07-fase-5a-dados-e-sincronizacao.md, Task N`. A Task 1 é a issue #26, que já existe: o corpo dela ganha o critério de aceite daqui e as duas linhas. "sync 1.4.6" é a issue #166, o sync da frente 5C. As outras saem depois do merge deste plano, com o modelo Tarefa, a etiqueta do tipo, as de área (`motor`, `dados`, `sync`) e `state:todo`, o critério de aceite copiado no corpo (o revisor isolado só lê o corpo) e a marca das escolhas recomendadas; cada uma vira sub-issue do épico da frente e entra no Project 6. Nas linhas `Depende de:`, o número da Task vira o da issue.

Duas trilhas correm ao mesmo tempo, com até dois implementadores (um desta sessão e o segundo como subagente da sessão principal, com o briefing completo, pela regra de 07/12/2026): a do motor (1, 2, 3, 4, uma de cada vez, pela trava, e as três últimas depois do sync) e a do Swift (5, depois 6). A Task 5 não toca no motor e começa já. A Task 1 vem antes porque não depende do sync e a frente 5C precisa do `fetch` no motor para o coach. Enquanto a reserva do sync existir (`refs/hexgym/reserva-sync`), só a 5C pega a trava; quem soltar a trava confere a reserva e avisa a 5C. As telas (7 a 11) vêm depois, nessa ordem, porque mexem nos mesmos Ajustes e no `Localizable.xcstrings`; a 11 espera também o histórico na tela da fase 3 (#141).

Ficam fora desta frente, de propósito: enviar e baixar mídia, a de exercício personalizado e as fotos de progresso da frente 5B (escolha 8, follow-up desta frente); o relatório em PDF (frente B) e o PDF do plano (follow-up); a atualização em segundo plano; o Apple Health direto pelo HealthKit (fase 6); o Watch falando com o servidor (ele fala com o iPhone, fase 4); a versão da fase 5.

---

### Task 1: `URL`, `fetch`, `TextEncoder`, `TextDecoder` e `Blob` no motor (#26)

**Depende de:** nenhuma.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** complementos em JS para `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `Blob` e `AbortController`, e o `fetch` como uma ponte para o `URLSession` do Swift, porque o JavaScriptCore não tem rede.

**Files:**
- Create: `apple/Packages/HexEngine/JS/host-web.js`, `apple/Packages/HexEngine/JS/host-web.test.mjs`
- Modify: `apple/Packages/HexEngine/JS/polyfills.js` (importa o `host-web.js` primeiro), `apple/Packages/HexEngine/Sources/HexEngine/HexEngine.swift` (a ponte e o `runAsync`), `apple/Packages/HexEngine/Tests/HexEngineTests/HexEngineTests.swift`, `scripts/hexgym/engine-cases.mjs` e os casos gravados, o script do motor gerado

**Interfaces:**
- Consumes: o `__hexgymSchedule` e o `bridge(_:generation:)` do `HexEngine.swift`; o `makeCall` do `runtime.js`.
- Produces:
  - Globais do JS, cada um só quando falta (o Node e o navegador ficam com os deles): `URL` e `URLSearchParams` (parse, `href`, `origin`, `protocol`, `host`, `pathname`, `search`, `hash`, `searchParams`, base relativa, erro `TypeError` em endereço inválido, como o WHATWG para http e https); `TextEncoder`/`TextDecoder` (UTF-8, com `fatal: false` trocando o inválido por U+FFFD); `Blob` (`size`, `type`, `arrayBuffer()`, `text()`, `slice()`, partes de texto, `Uint8Array`, `ArrayBuffer` e outro `Blob`); `AbortController`/`AbortSignal`; `fetch(input, init)` → `Promise<Response>` com `ok`, `status`, `statusText`, `headers.get()`, `json()`, `text()`, `arrayBuffer()`, e sem `body` (o coach do openGym usa o `getReader` só quando existe e cai no `res.text()`, como no `fetch` nativo dos celulares; um `body` sem `getReader` quebraria isso). O `init` aceita `method`, `headers` como objeto simples, `body` em texto ou bytes e `signal`. O `abort()` do `signal` cancela a task do `URLSession` e rejeita com um erro de `name` `AbortError`; um `signal` que já chega abortado rejeita na hora, sem pedido.
  - A ponte: o JS chama `__hexgymFetch(id: Int, requestJson: String)` (`{url, method, headers, body}` com o corpo em texto ou base64); o Swift faz o pedido por um `URLSession` próprio do motor (sem cookies, `timeoutIntervalForResource` e `timeoutIntervalForRequest` de 30 minutos, porque o padrão de 60 s sem bytes cortaria um pedido do coach sem stream; o prazo de verdade é o do `signal` ou o de 30 s abaixo) e cancela por `__hexgymFetchAbort(id)`. O prazo: um pedido com `signal` deixa o prazo com quem chamou (o coach usa 10 minutos por pedido, 25 no endpoint compatível e 20 s para listar modelos, pelo `api/coach/core/adapters/http.js` e o `coach-local.js` da 1.4.6), e um sem `signal` tem 30 s e responde no ator por `HexEngine.__settleFetch(id, responseJson)` (`{status, statusText, headers, body64}` ou `{error}`), do contexto da mesma geração.
  - `public func runAsync(_ method: String, _ arguments: [Any]) async throws -> Data` no `HexEngine`: chama um método do global `HexEngine` que devolve uma `Promise` e espera a resolução por uma `CheckedContinuation`, guardada por id; uma rejeição vira `EngineError.javaScript` com a mensagem.
  - `HexEngine(session: URLSession)` para os testes trocarem a rede por um `URLProtocol` de mentira, e `func unload()` (interno, só para os testes) que larga o contexto, para o `load()` seguinte criar outro.

- [ ] **Step 1: Write the failing tests.** Em `host-web.test.mjs`, rodando o `host-web.js` num `vm.createContext` sem os globais do Node (para provar o complemento, não o Node): `url parses like WHATWG` (os 12 casos de `cleanUrl` do `media-refs.test.js` dão o mesmo resultado que o `URL` do Node); `text codec round-trips` (texto com acento, emoji e byte inválido); `blob slices and reads` (`new Blob(['ab', new Uint8Array([99])]).slice(1).text()` dá `'bc'`); `zip and fit match node` (o `zipStore` de dois arquivos e o `workoutFit` do treino `semana-ppl` dão os mesmos bytes que no Node, com o mesmo `now`). Em `HexEngineTests.swift`: `webGlobalsTheEngineHas` substitui o `webGlobalsTheEngineDoesNotHaveYet` e confere `typeof URL, fetch, TextEncoder, TextDecoder, Blob` iguais a `function`; `fetchGoesThroughURLSession` (um `URLProtocol` de mentira responde 200 com JSON, e `runAsync` de um método de teste que faz `fetch(...).then(r => r.json())` devolve o JSON); `fetchErrorRejects` (o protocolo falha com `URLError(.notConnectedToInternet)` e o `runAsync` lança com "fetch failed"); `settleFromOldContextIsIgnored` (no meio do pedido, o teste chama o `unload()` interno e um `load()` novo, e a resposta que chega depois não resolve nada no contexto novo); `abortCancelsTheTask` (o `abort()` no meio cancela a task do `URLSession` e rejeita com `AbortError`; um `signal` já abortado não faz pedido); `signalLeavesTheDeadlineToTheCaller` (com `signal`, um pedido de 40 s do protocolo de mentira termina; sem `signal`, cai em 30 s; e a sessão do motor tem os dois prazos em 30 minutos). Um caso gravado novo em `engine-cases.mjs`: `plan-share` de um exercício personalizado com link, gravado já neste passo pelo `node scripts/hexgym/record-engine-cases.mjs` (a resposta esperada vem do Node, que tem `URL`), para o `RecordedCasesTests` falhar no Step 2 no `jsc`, onde o link ainda se perde (o `cleanUrl` dava `null`).
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/host-web.test.mjs` e o comando do pacote do HexEngine. Expected: falham (o arquivo não existe; o teste velho ainda diz que não há `URL`).
- [ ] **Step 3: Implement** o `host-web.js` (sem dependência, em JS comum, com o cabeçalho dizendo de onde vem cada regra), a importação dele no topo do `polyfills.js`, e no Swift a ponte do `fetch` e o `runAsync`, com o `[weak self]` e a geração como os timers.
- [ ] **Step 4: Run** os mesmos comandos, mais `node scripts/hexgym/check.mjs engine load packages`. Expected: passam; `engine` cresce 4, `load` fica igual, `packages` cresce 5 (um teste trocado por um e cinco novos). O caso gravado novo roda no JavaScriptCore dentro do `RecordedCasesTests` da parte `packages`, que continua contando como um teste; no Step 2 é ele que falha pelo link perdido.
- [ ] **Step 5: Generate** com a trava do motor: `node scripts/build-hexgym-engine.mjs`, e de novo `node scripts/hexgym/record-engine-cases.mjs`, que não deve mudar o caso do Step 1. Commit do script e do `.sha256` juntos.
- [ ] **Step 6: Commit** "URL, fetch, TextEncoder, TextDecoder e Blob no motor". O PR avisa a frente 5C (o coach usa o `fetch`).

---

### Task 2: A sincronização no motor: o cliente do openGym, puro

**Depende de:** Task 1 e o sync do openGym 1.4.6 (#166, frente 5C): as decisões reproduzidas são as do `store/useStore.js` da 1.4.6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 1, 5, 7 e 16.

**Files:**
- Create: `frontend/src/lib/sync-client.js`, `frontend/src/lib/sync-client.test.js`, `apple/Packages/HexEngine/JS/sync.js`, `apple/Packages/HexEngine/JS/sync.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Sync.swift`, `apple/Packages/HexEngine/Tests/HexEngineTests/SyncTests.swift`
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, `scripts/hexgym/engine-load.mjs`, o script do motor gerado

**Interfaces:**
- Consumes (todas do lib, nenhuma muda): `mergeStates`, `inUnitOf`, `localExtras`, `highestStamp`, `entryKey` (`sync-merge.js`); `syncFingerprint`, `countChanges` (`sync-changes.js`); `restoredStateFor`, `hasData`, `DEF`, `clone` (`state-core.js`, o arquivo do HexGym que tira do `store/useStore.js` o que o motor pode ler; na 1.4.6 elas estão no `useStore.js`, e o sync da 5C diz onde ficam); `sanitizeAccent` (`accent.js`); `refillIfComplete` (`rotation.js`).
- Produces, em `sync-client.js` (puro: não lê o relógio, não muda o que recebe; o `now` vem de fora). A base é `{rev, ts, wid}` ou `null`; o resultado leva sempre `{state, base, owed, push, ask}`, em que `push` diz se um `PUT` deve sair já:
  - `pushBody(S, base) → {state, stamped: true, baseRev?, baseWid?}`: o `state` sem `active` (escolha 7).
  - `afterPush(S, sent, base, reply, attempt, now)`, com `attempt` de 0 a 2 contado pelo Swift: `reply` é `{status: 200, rev, wid}`, `{status: 409, rev, state}` ou `{status: 'error', code}`. No 200, a base vira `{rev, ts: sent._ts, wid}` (com `rev` nulo, base `null`, o `dropSync`); no 409 com `attempt < 2`, o `mergeInto` do `useStore.js` (o `mergeStates`, o `carryActive` e o `refillIfComplete` com o carimbo de `queue`) e `push: true` contra a revisão do 409; no terceiro 409 e em todo erro, a cópia igual e `owed: true`.
  - `afterPull(S, base, owed, reply)`: as decisões do `pullState` do `useStore.js`, na mesma ordem: servidor sem revisão (`restoredStateFor`); sem base; `serverMoved`, `descends` e `changed`; sem estado no servidor; não descende (junta e envia); não mudou aqui (adota com `carryActive`); os dois mudaram (junta e envia).
  - `needsPull(base, owed, revReply)`: o `checkRev`: `true` quando não há base, há devido, a revisão ou o `wid` mudaram, ou o servidor não tem a rota.
  - `adoptAfterPairing(S, base, owed, reply, {sameAccount, pre, choice})`: o `runAdopt`, sem a interface: sem `choice` e com o que perguntar, devolve `ask: localExtras(...)` e não muda nada; com `choice: 'merge'` ou `'server'`, a cópia final e, em `'server'`, `kept`: a cópia do iPhone para guardar (escolha 5). O `pre` separa o registrado durante uma adoção que não chegou ao servidor (`splitByPre`).
  - `carryActive(from, to)` e `unsynced(S, fingerprint, owed) → {owed, count}` (o `unsyncedChanges`, sem mídia).
- Produces, no motor: `sync.js` liga cada função ao documento aberto e exporta `syncPushBody(baseJson)`, `syncAfterPush(sentTs, baseJson, replyJson, attempt, now)`, `syncAfterPull(baseJson, owed, replyJson)`, `syncNeedsPull(baseJson, owed, revReplyJson)`, `syncAdopt(baseJson, owed, replyJson, optionsJson)`, `syncUnsynced(fingerprintJson, owed)`, `syncFingerprint()`; o documento aberto só é trocado quando a decisão traz uma cópia nova. `Sync.swift` dá os mesmos nomes no `HexEngine`, com um modelo próprio da base, `EngineSyncBase {rev, ts, wid}` (o HexEngine não depende do HexStore; o coordenador da Task 6 converte do `SyncBase` do HexStore), e os modelos `SyncDecision {base, owed, push, ask: AdoptQuestion?, kept: Data?}` e `AdoptQuestion {workouts, bodyweight, customEx, routines, setup}`.

- [ ] **Step 1: Write the failing tests** em `sync-client.test.js`, 14 testes, cada um com o nome da linha do `useStore.js` que ele prova: `push body never carries active`; `push without base goes without baseRev`; `200 writes rev ts and wid`; `409 merges both workouts and pushes against the conflict rev`; `third 409 in a row leaves the copy owed and unchanged`; `pull adopts the server when nothing changed here, keeping the running workout in the server unit` (kg aqui, lb lá); `pull merges when the server does not descend from the base` (o servidor restaurado, Foco 4); `pull with old server takes the newer _ts`; `needsPull is false when rev and wid match`; `adopt asks with the counts and changes nothing`; `adopt server keeps the device copy aside and the running workout` (Foco 3); `adopt same account merges unless nothing changed since base`; `deleted workout stays deleted after merge` (Foco 1); `unsynced counts changes against the fingerprint`. Em `sync.test.mjs`, contra o script do motor, 7 testes, um por export do `sync.js`, pelo `call`, conferindo que o documento aberto só muda quando a decisão traz cópia nova. Em `SyncTests.swift`, 1 teste, `syncRoundTripThroughEngine`, que passa por todas as funções do `Sync.swift`. No `engine-load.mjs`, a medida `SYNC_MERGE_MS` (300 ms): um 409 com 1.040 treinos de cada lado.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/lib/sync-client.test.js` e `node --test apple/Packages/HexEngine/JS/sync.test.mjs`. Expected: falham.
- [ ] **Step 3: Implement** o `sync-client.js` (o cabeçalho lista as linhas do `useStore.js` reproduzidas: `doPush` (com o `force`, que o Swift faz pelo `pushReplacing(rev: nil, ...)` da Task 6), `mergeInto`, `carryActive`, `adopt`, `checkRev`, `pullState`, `runAdopt`, `splitByPre`, `unsyncedChanges`), o `sync.js`, o `runtime.js` e o `Sync.swift`.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 21 (os 14 do `sync-client.test.js`, que o `vitest.hexengine.config.js` roda contra o script, e os 7 do `sync.test.mjs`), `load` cresce 1, `packages` cresce 1. `cd frontend && npm test` verde.
- [ ] **Step 5: Generate** com a trava do motor, como na Task 1.
- [ ] **Step 6: Commit** "A sincronização do openGym no motor, pura".

---

### Task 3: Importar no motor: arquivo, Hevy e as escolhas do resumo

**Depende de:** Task 2 (pela trava do motor) e o sync do openGym 1.4.6 (#166, frente 5C).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 12 e 13.

**Files:**
- Create: `apple/Packages/HexEngine/JS/imports.js`, `apple/Packages/HexEngine/JS/imports.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Imports.swift`, `apple/Packages/HexEngine/JS/test-fixtures/import/` (CSVs pequenos e inventados de cada app; nada de dado real)
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, `scripts/hexgym/engine-load.mjs`, o script do motor gerado

**Interfaces:**
- Consumes: `parseImportFile`, `mergeImportedRoutines`, `freshRoutines` (`import-apps.js`); `parseImport`, `mergeImport` (`import-csv.js`); `choiceOpts`, `aliasMatches`, `rememberPicks`, `nameKey` (`import-choices.js`); `importHevyData`, `hevySummaryCounts`, `mergeHevyRoutines`, `HevyApiError` (`import-hevy.js`); o `fetch` e o `runAsync` da Task 1. O `choiceOpts` recebe um `Map` e um `Set`, que o `call` do `values.js` recusa: o `imports.js` monta os dois a partir de listas no JSON.
- Produces:
  - `importPreview(text, optionsJson) → {kind, app, counts: {workouts, routines, bodyweight, measurements, customEx}, names: [{key, name, match, sets}], range: {from, to}, unit, error?}`: lê pelo `parseImportFile` sem mudar o documento; `names` são os nomes do arquivo, com o exercício que o openGym achou para cada um (`match`, ou `null`); guarda a leitura no módulo.
  - `importApply(choicesJson, now) → {changed, added}`: `choicesJson` é `{picks: [[key, exId|null|'auto']], skip: [key], from, to, notes, effort}` (o `exId` de um exercício, `null` para manter como seu, `'auto'` para voltar ao que o openGym acharia sozinho); o `imports.js` monta o `Map` de `{name, id}` do `choiceOpts` e do `rememberPicks` tirando o `name` da lista de nomes da leitura guardada (sem ele, o `rememberPicks` pula a escolha), e o `Set` do `skip`; lê de novo com o `choiceOpts`, junta pelo `mergeImport` e pelo `mergeImportedRoutines`, guarda as escolhas pelo `rememberPicks`, tudo num carimbo; sem leitura guardada, `TypeError`.
  - `hevyPreview(apiKey, optionsJson) → Promise<{counts, error?}>` e `hevyApply({workouts, routines, bodyweight}, now)`: a chave só vive dentro da chamada (nada no módulo além do lido).
  - Em `Imports.swift`: `importPreview(_ text: String, unit: String) throws -> ImportPreview`, `importApply(now: Date) throws -> ImportResult`, `hevyPreview(apiKey: String) async throws -> ImportPreview`, `hevyApply(_ parts: HevyParts, now: Date) throws -> ImportResult`.

- [ ] **Step 1: Write the failing tests** em `imports.test.mjs`: `preview counts a Strong export without changing the document`; `apply twice adds nothing the second time` (Foco 5); `csv with BOM and semicolons reads like the web app`; `not a workout file gives the error and the document stays`; `liftosaur and jefit files read like the web app` (os arquivos de exemplo do `import-apps.test.js`); `a pick lands the name on the chosen exercise and is remembered` (a segunda importação do mesmo nome cai nele sem escolher); `skip and the date range leave sessions out`; `hevy preview uses fetch with the api-key header` (o `fetch` de mentira responde as páginas do `import-hevy.test.js`); `hevy 401 gives the key error`; `hevy key is not kept` (depois da chamada, nenhum texto do módulo contém a chave). Um teste Swift `importThroughEngine` e um `hevyThroughURLProtocol`. No `engine-load.mjs`, `IMPORT_MS` (2 s) para 1.000 treinos de CSV.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/imports.test.mjs`. Expected: falha.
- [ ] **Step 3: Implement** o `imports.js`, o `runtime.js` e o `Imports.swift`.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 10, `load` cresce 1, `packages` cresce 2.
- [ ] **Step 5: Generate** com a trava do motor e **Commit** "Importar no motor: arquivo, Hevy e as escolhas do resumo".

---

### Task 4: Backup, restaurar, apagar tudo e exportar, no motor

**Depende de:** Task 3 (pela trava do motor) e o sync do openGym 1.4.6 (#166, frente 5C).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8, 9, 11 e 14.

**Files:**
- Create: `apple/Packages/HexEngine/JS/backup.js`, `apple/Packages/HexEngine/JS/backup.test.mjs`, `apple/Packages/HexEngine/Sources/HexEngine/Backup.swift`
- Modify: `apple/Packages/HexEngine/JS/runtime.js`, o script do motor gerado

**Interfaces:**
- Consumes: `stampRestore`, `stampReplace`, `keepReset`, `mergeStates`, `highestStamp`, `mergeResetIds`, `resetIdsOf`, `entryKey` (`sync-merge.js`); `restartedState`, `DEF`, `clone` (`state-core.js`); `sanitizeAccent`; `dropBrokenRows` (`backup-sane.js`, que a 1.4.6 passa em todo backup lido); `readZip`, `looksLikeZip` (`zip.js`) com o `BACKUP_JSON` de `backup-media.js` copiado como constante (o `backup-media.js` puxa o armazenamento de mídia do navegador e não entra no motor); `workoutsCSV`, `bodyCSV`, `csvCounts` (`export-csv.js`); `workoutFit` (`fit-export.js`); `buildPlanBundle`, `parsePlan`, `mergePlan` (`plan-share.js`); o `carryActive` da Task 2.
- Produces (as regras do `importConflict`, `importBackup` e `resetEverything` do `useStore.js`, reproduzidas e listadas no cabeçalho):
  - `backupText() → string`: `JSON.stringify(S, null, 2)`, o arquivo do openGym; `backupName(today) → 'opengym-backup-AAAA-MM-DD.json'`.
  - `backupRead(text | {zip64}) → {ok, counts, fromZip, mediaLeftOut, error?}`: aceita o JSON e o zip (pelo `readZip` sobre um `Blob` dos bytes), recusa o que não é backup com o erro do openGym; guarda a leitura.
  - `backupConflict(serverJson | null, owed) → {workouts, local} | null`: o `importConflict`, com e sem servidor.
  - `backupRestore(mode: 'replace' | 'merge', serverJson | null, now) → {changed, base?}`: o `importBackup`; o treino em andamento fica (Foco 3).
  - `resetEverything(serverJson | null, now)`: o `restartedState` com `resetAt` e `resetIds`, como o openGym: o treino em andamento sai também (escolha 11).
  - `exportCSV('workouts' | 'body') → {name, text, counts}`; `exportFit(workoutKey) → {name, base64}`; `planExport(name) → {name, text}`; `planPreview(text)` e `planApply(now)`.
  - Em `Backup.swift`, uma função por export, com os modelos `BackupRead`, `BackupConflict`, `ExportFile {name, data}`.

- [ ] **Step 1: Write the failing tests** em `backup.test.mjs`: `backup text is the web app file`; `zip backup reads the json and counts media left out`; `zip without opengym-backup.json is refused and the document stays` (Foco 5); `not a backup is refused`; `restore replace keeps the running workout`; `restore merge keeps the server workouts the backup lacks`; `conflict counts server and owed device workouts`; `reset records resetIds and drops the running workout like the web app`; `csv export matches the web app for semana-ppl`; `fit export is the web app bytes in base64`; `plan export then import adds the routines once`. Testes Swift: `backupRoundTrip` (exportar, apagar tudo, restaurar, o documento volta igual menos os carimbos) e `fitDecodesToBytes`.
- [ ] **Step 2: Run** `node --test apple/Packages/HexEngine/JS/backup.test.mjs`. Expected: falha.
- [ ] **Step 3: Implement** o `backup.js`, o `runtime.js` e o `Backup.swift`.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `engine` cresce 11, `packages` cresce 2.
- [ ] **Step 5: Generate** com a trava do motor e **Commit** "Backup, restaurar, apagar tudo e exportar, no motor".

---

### Task 5: O pacote HexSync: endereço, chamadas, token e o servidor de teste

**Depende de:** nenhuma (não toca no motor).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2, 3 e 4.

**Files:**
- Create: `apple/Packages/HexSync/Package.swift` (iOS 26 e macOS 26, para o `swift test` rodar no Mac), `Sources/HexSync/ServerAddress.swift`, `OpenGymClient.swift`, `TokenStore.swift`, `Tests/HexSyncTests/ServerAddressTests.swift`, `OpenGymClientTests.swift`, `scripts/hexgym/opengym-test-server.mjs`, `scripts/hexgym/opengym-test-server.test.mjs`
- Modify: `scripts/hexgym/check.mjs` e `check.test.mjs` (o HexSync na parte `packages`; o `npm ci --prefix api` na instalação), `apple/HexGym.xcodeproj/project.pbxproj` e `scripts/hexgym/project-format.test.mjs` (o app liga o pacote)

**Interfaces:**
- Produces:
  - `struct ServerAddress: Codable, Hashable, Sendable { let url: URL }` com `init(typing: String) throws(AddressError)`: o `normalizeServerUrl` (sem esquema ganha `https://`, barra do fim sai, espaço sai); `var allowsHTTP: Bool` (o que o `NSAllowsLocalNetworking` deixa: IPs privados, de link local, de loopback e `100.64/10`; `::1`, `fc00::/7` e `fe80::/10`; `localhost`; um nome sem ponto, como `nas`; e `*.local`); `var looksLocal: Bool` (o `looksLocal` de `frontend/src/lib/api.js`, a lista inteira copiada com o comentário da linha, com `.lan`, `.home`, `.home.arpa`, `.internal` e `.localdomain`, só para a dica do erro, como no openGym, onde ela também é só dica); `AddressError.needsHTTPS(looksLocal: Bool)` para `http://` sem `allowsHTTP`, `.invalid` para o resto.
  - `actor OpenGymClient` com `init(address: ServerAddress, token: String?, session: URLSession = .shared)` e `redeem(code: String) async throws -> Pairing {token, user: {id, name}}`, `me() async throws -> Me {user, token?}`, `data() async throws -> DataReply {state: Data?, rev: Int?}`, `rev() async throws -> RevReply {rev: Int?, wid: String?}`, `config() async throws -> ServerConfig {gzipBody: Bool}` (o `gzip_body` do `GET /api/config`), `put(_ body: Data, gzip: Bool) async throws -> PutReply` (com `gzip`, o corpo vai em gzip pelo `Compression` da Apple, com o cabeçalho e o CRC do gzip, e `Content-Encoding: gzip`) (`.ok(rev, wid)` ou `.conflict(rev, state)`); com `gzip`, um 415 ou um 400 `invalid json`/`invalid gzip` faz o mesmo `put` sair de novo sem gzip e o cliente guarda `gzipRefused` (o ator vive a execução inteira do app), e os `put` seguintes vão sem gzip; cada erro como `SyncError` (`.offline`, `.unauthorized`, `.tooLarge`, `.server(Int)`, `.badReply`). O corpo do `state` passa como `Data` crua, sem decodificar o documento no Swift.
  - `protocol TokenStore: Sendable { func token(for: ServerAddress) throws -> String?; func save(_: String, for: ServerAddress) throws; func remove(for: ServerAddress) throws }`, com `KeychainTokenStore` (o serviço `app.hexgym.server`, a conta é o endereço, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, sem sincronizar com o iCloud) e `MemoryTokenStore` para os testes do pacote. O `KeychainTokenStore` é testado na parte `app` (Task 7), onde o simulador tem Keychain.
  - `scripts/hexgym/opengym-test-server.mjs [--json]`: sobe o `api/server.js` numa pasta temporária, numa porta livre (`boundPort` de `api/test/helpers.mjs`), com um usuário que tem uma chave de acesso de mentira (`softPasskey`), imprime `{url, control, uid, dataDir}` e apaga a pasta ao sair. O `control` é um endereço local do próprio script: `POST /code {uid?}` faz o `POST /api/pair/create` de verdade, com o cookie de sessão assinado pelo `DATA_DIR/secret` e a prova de dono pela chave de mentira, como o `api/test/server-pairing.test.js`, e devolve um código novo (o servidor guarda um código vivo por conta, então o teste pede um logo antes de cada pareamento); `POST /user` cria outra conta e devolve o `uid`; `POST /token {uid, daysLeft}` assina com o `DATA_DIR/secret` um token de sessão do tipo `b` que vence em `daysLeft` dias, como o `mintSession` do `server-pairing.test.js`, para provar a renovação (o servidor só renova um token que passou da metade da vida); `POST /stop` e `POST /start` param e sobem o servidor na mesma pasta, para os testes de rede caída; `GET /stats` devolve quantos `GET /api/data` e quantos `PUT /api/data` com `Content-Encoding: gzip` passaram (o script põe um proxy fino do `node:http` na frente do `api/server.js` para contar, e o `url` impresso é o do proxy).

- [ ] **Step 1: Write the failing tests.** `ServerAddressTests`: `normalizesLikeOpenGym` (os casos do `remote.test.js`), `localAddresses`, `publicHTTPIsRefused` (e `http://nas.lan` também, com a dica). `OpenGymClientTests`, com `serverErrorIsTyped` (um `URLProtocol` de mentira responde 500 e o `put` lança `.server(500)`; o coordenador trata todo `SyncError` igual, a cópia devida, como o `serverErrorsLeaveTheCopyOwed` prova), `gzipRefusedFallsBackToText` por um `URLProtocol` de mentira que responde 415 ao corpo em gzip (o envio sai de novo como texto, e o seguinte já vai como texto), e os outros contra o servidor de teste subido por `Process` (`node scripts/hexgym/opengym-test-server.mjs --json`), com um código pedido ao `control` antes de cada pareamento: `redeemGivesToken`, `codeWorksOnce`, `dataStartsEmpty`, `putThenRevMoves`, `putWithOldBaseIsConflict` (traz o `state` do servidor), `gzipPutIsReadByServer` (o servidor de teste diz `gzip_body`, e o documento gravado no `DATA_DIR` é o enviado), `badTokenIsUnauthorized`, `serverDownIsOffline`. `opengym-test-server.test.mjs`: `starts, prints and cleans up`, `each code request gives a code that redeems`.
- [ ] **Step 2: Run** o comando do pacote do HexSync e `node --test scripts/hexgym/opengym-test-server.test.mjs`. Expected: falham.
- [ ] **Step 3: Implement** o pacote, o servidor de teste e a ligação no `check.mjs` e no projeto.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs scripts packages`. Expected: passa; `scripts` cresce 2 (os do servidor de teste; o `check.test.mjs` só muda as listas que já confere, nas linhas 264 a 273 e 369, sem teste novo), `packages` cresce 13 (os 11 de antes, o `serverErrorIsTyped` e o `gzipRefusedFallsBackToText`).
- [ ] **Step 5: Commit** "O pacote HexSync: endereço, chamadas, token e o servidor de teste".

---

### Task 6: O coordenador da sincronização, com o motor e um servidor de verdade

**Depende de:** Tasks 2 e 5.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 5 e 6.

**Files:**
- Create: `apple/Packages/HexSync/Sources/HexSync/SyncCoordinator.swift`, `apple/Packages/HexSync/Tests/HexSyncTests/SyncCoordinatorTests.swift`
- Modify: `apple/Packages/HexSync/Package.swift` (depende do HexEngine e do HexStore), `apple/Packages/HexStore/Sources/HexStore/DocumentStore.swift` e os testes dele

**Interfaces:**
- Consumes: as funções `sync*` do `HexEngine` (Task 2); o `OpenGymClient`, o `TokenStore` e o `ServerAddress` (Task 5); o `DocumentStore`.
- Produces:
  - No HexStore: `SyncBase` ganha `owed: Bool` (padrão `false`, lido de um arquivo antigo sem ele), `fingerprint: String?` e `adoptPending: AdoptMark?` (`{sameAccount, pre}`); `saveKeptCopy(_ document: Data, name: String, at: Date) throws -> KeptCopy` e `keptCopies() throws -> [KeptCopy]`, em `kept/` no App Group; `saveServer(_:)`/`server()` para o `server.json` (`{address, uid, name}`).
  - `actor SyncCoordinator` com `init(engine: HexEngine, store: DocumentStore, tokens: TokenStore, session: URLSession = .shared)`; `pair(address: ServerAddress, code: String) async throws -> PairOutcome` (`.done` ou `.ask(AdoptQuestion)`); `answer(_ choice: AdoptChoice) async throws`; `push() async`; `pull() async`; `check() async` (o `rev` e, quando a revisão mudou, o `pull`); `disconnect(keepCopy: Bool) async throws`; `serverCopy() async -> ServerCopy?` (`{state: Data, rev: Int, wid: String?}`, o `GET /api/data`; `nil` desconectado ou sem resposta, como o `importConflict` do openGym, e a restauração segue sem conflito); `pushReplacing(rev: Int?, wid: String?) async` (o envio contra a revisão lida, o `replaceState` com `baseRev` do `importBackup`: um 409 junta o que outro aparelho escreveu no meio, como um envio comum; com `rev` nulo, o envio forçado sem `baseRev` do `resetEverything`, o `replaceState(S, true)` e o `force` do `doPush`, que toma o lugar do servidor); no pareamento e no primeiro `check()` de cada abertura do app, o `config()`, cujo `gzipBody` vale para os envios dessa execução; no primeiro `check()` de cada abertura do app, o `GET /api/me`, e um `token` na resposta troca o guardado (a renovação do openGym, sem a qual o pareamento expira em `SESSION_DAYS`, 90 dias); `var status: SyncStatus` (`.off`, `.synced(Date)`, `.waiting(count)`, `.offline(count)`, `.needsSignIn`, `.asking(AdoptQuestion)`), publicado por um `AsyncStream<SyncStatus>`.
  - Ordem que nunca muda: grava o documento e a base no disco antes de responder ao servidor e antes de mudar o `status`; um `push` e um `pull` nunca correm juntos (o coordenador é um ator e guarda o pedido que chegou no meio para depois).

- [ ] **Step 1: Write the failing tests** em `SyncCoordinatorTests`, com o motor de verdade, um `DocumentStore` numa pasta temporária e o servidor de teste: `pairEmptyPhoneTakesServer`; `pairWithDataOnBothAsks`, `answerMergeKeepsBoth`, `answerServerKeepsCopyAside`; `twoDevicesConflictMergesBoth` (dois coordenadores, cada um com seu documento, registram um treino e editam a mesma rotina; depois de `push` e `check` dos dois, os dois documentos têm os dois treinos e a rotina mais nova, Foco 1); `deletedWorkoutStaysDeleted`; `offlineChangeIsOwedAndGoesLater` (o servidor parado, a mudança feita, um coordenador novo lendo o mesmo disco envia ao voltar, Foco 2); `unauthorizedKeepsDataAndAsksSignIn`; `runningWorkoutNeverSentAndNeverLost` (Foco 3; o `state` gravado pelo servidor no `DATA_DIR` não tem `active`); `restoredServerIsMergedNotTaken` (Foco 4, a pasta do servidor trocada por uma cópia antiga); `checkWithoutChangesDoesNotDownload` (o `GET /stats` conta os `GET /api/data`, e o envio do teste foi em gzip, porque a 1.4.6 diz `gzip_body`); `serverErrorsLeaveTheCopyOwed` (um corpo acima do `MAX_BODY` de 5 MB dá 413, e o servidor parado no meio do envio, Foco 2); `adoptDuringRunningWorkoutKeepsIt` (Foco 3); `pairWithAnotherAccountAsks` (o iPhone pareado de novo com a conta do `POST /user`, Foco 4); `renewedTokenIsKept` (o token guardado é um do `POST /token` com 1 dia de vida; o `GET /api/me` devolve um novo, e o guardado passa a ser ele); `replaceGoesAgainstTheReadRevision` (outro coordenador envia entre o `serverCopy()` e o `pushReplacing`, e as mudanças dele ficam; depois, `pushReplacing(rev: nil, wid: nil)` vai sem `baseRev` e o servidor fica com a cópia deste iPhone, como depois do "Apagar tudo" do openGym). No HexStore: `oldSyncBaseWithoutOwedReads`, `keptCopiesRoundTrip`.
- [ ] **Step 2: Run** os comandos dos pacotes HexSync e HexStore. Expected: falham.
- [ ] **Step 3: Implement** o coordenador e as mudanças do HexStore.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs packages`. Expected: passa; `packages` cresce 18 (16 do `SyncCoordinatorTests` e 2 do HexStore).
- [ ] **Step 5: Commit** "O coordenador da sincronização, com o motor e um servidor de verdade".

---

### Task 7: "Servidor openGym" nos Ajustes e a sincronização no app

**Depende de:** Task 6.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 2 a 6, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Sync/SyncModel.swift` (`@Observable`, dono do `SyncCoordinator`), `apple/HexGym/Settings/ServerView.swift`, `apple/HexGym/Settings/PairView.swift`, `apple/HexGymTests/SyncModelTests.swift`, `apple/HexGymTests/KeychainTokenStoreTests.swift`
- Modify: `apple/HexGym/AppModel.swift` (cada mudança salva avisa o `SyncModel`; um documento novo vindo do servidor recarrega as telas pela `revision`), `apple/HexGym/HexGymApp.swift` (o `scenePhase`: `check` ao voltar, `push` com `beginBackgroundTask` ao sair), `apple/HexGym/Settings/SettingsView.swift` (a seção "Dados", com "Servidor openGym"), `apple/HexGym/RootView.swift` (os argumentos `-HexGymSettingsOpen servidor|dados` e `-HexGymServer`/`-HexGymPairCode`), `apple/Config/HexGym-Info.plist` (`NSAppTransportSecurity.NSAllowsLocalNetworking` e `NSLocalNetworkUsageDescription`: "O HexGym usa a rede local para falar com o seu servidor do openGym."), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: o `SyncCoordinator`, o `KeychainTokenStore`, o `ServerAddress`.
- Produces:
  - `ServerView`: desconectado, um texto curto ("Use o seu servidor do openGym para ter os mesmos dados no iPhone e no navegador.") e "Conectar a um servidor"; conectado, o endereço, a conta, o estado ("Sincronizado agora", "2 mudanças esperando o servidor", "Sem conexão. As mudanças ficam no iPhone.", "Conecte de novo"), "Sincronizar agora" e "Desconectar". Desconectar com mudanças devidas mostra o `.alert` "Há 2 mudanças que o servidor ainda não tem." com "Fazer backup e desconectar", "Desconectar mesmo assim" (destrutivo) e "Cancelar"; os dados ficam no iPhone de qualquer jeito.
  - `PairView`: dois campos (`TextField` do endereço com teclado de URL, sem correção; código em maiúsculas, 8 caracteres), o passo a passo em uma linha ("No openGym, em Configurações, Conta, toque em Parear o aplicativo.", com os nomes que o openGym em pt-BR usa para `Pair the mobile app`), "Conectar" com `ProgressView`, os erros em texto ("O código não vale mais. Gere outro no openGym.", "Não deu para falar com o servidor.", "Esse servidor precisa de https."). Depois de conectar com dados dos dois lados, o `.alert` da escolha 5.
  - `struct SyncText`: os textos e as falas do VoiceOver do estado, com plural.

- [ ] **Step 1: Write the failing tests:** `SyncModelTests`, 4 testes (o debounce de 1,5 s junta três mudanças num `push`; o `check` a cada 30 s só com o app na frente; o `scenePhase` de fundo faz o `push` na hora; os textos de cada estado nos dois idiomas); `KeychainTokenStoreTests`, 3 testes (gravar e ler; trocar e apagar; o atributo de acesso é o da escolha 3).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** as telas, o `SyncModel` e a ligação no app.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `app` cresce 7.
- [ ] **Step 5: Prints**, com o servidor de teste: desconectado; o pareamento preenchido; o erro do código; a pergunta da escolha 5; conectado e sincronizado; o alerta de desconectar com mudanças; e o pareamento e o conectado em AX5 (`-HexGymSettingsOpen servidor`, `-HexGymServer`, `-HexGymPairCode`).
- [ ] **Step 6: Commit** "Servidor openGym nos Ajustes e a sincronização no app". O PR lista o que fica para o aparelho (o aviso de rede local, o Keychain depois de reiniciar, o envio no fundo).

---

### Task 8: "Dados e backup": backup, restaurar, backup automático e apagar tudo

**Depende de:** Tasks 4 e 7.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** as escolhas 8 a 11, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Settings/DataView.swift`, `apple/HexGym/Settings/AutoBackup.swift`, `apple/HexGymTests/AutoBackupTests.swift`, `apple/HexGymTests/DataModelTests.swift`
- Modify: `apple/HexGym/Settings/SettingsView.swift` ("Dados e backup" na seção "Dados"), `apple/HexGym/AppModel.swift` (o backup automático depois de salvar), `apple/Config/HexGym-Info.plist` (`UIFileSharingEnabled` e `LSSupportsOpeningDocumentsInPlace`, para a pasta aparecer no Arquivos), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `backupText`, `backupName`, `backupRead`, `backupConflict`, `backupRestore`, `resetEverything` do `HexEngine` (Task 4); o `serverCopy()` e o `pushReplacing(rev:wid:)` do `SyncCoordinator` (Task 6), para o conflito e o envio contra a revisão lida, e o `pushReplacing(rev: nil, wid: nil)` depois do `resetEverything`, o envio forçado do openGym; `keptCopies()` do `DocumentStore`.
- Produces:
  - `DataView`, uma `Form` com: "Backup" ("Exportar backup", pelo `ShareLink` de um arquivo temporário; "Restaurar backup", pelo `.fileImporter` de `.json` e `.zip`); "Backup automático" (o `Toggle` do `autoBackup`, com "Um arquivo por dia na pasta HexGym do app Arquivos. Os 14 mais novos ficam."); "Cópias guardadas" (as do `keptCopies()`, cada uma com "Restaurar", que junta); "Importar" (a entrada da Task 9); e "Apagar tudo" (destrutivo).
  - Restaurar: lê, mostra o `.alert` "Restaurar o backup de 12 de março? Ele tem 340 treinos." com "Restaurar" e "Cancelar"; com conflito, "O servidor tem 3 treinos que o backup não tem." com "Juntar", "Substituir" (destrutivo) e "Cancelar". Do zip, o aviso da escolha 8. Um arquivo que não é backup: "Esse arquivo não é um backup do openGym ou do HexGym." Zip acima de 64 MB: "Esse backup é grande demais para o iPhone ler. Exporte no openGym o backup sem fotos."
  - Apagar tudo: o `.alert` "Apagar todos os dados deste iPhone? Saem 340 treinos, 12 rotinas e 90 pesagens. Com o servidor conectado, eles saem dos outros aparelhos também." (e, com um treino em andamento, "O treino em andamento também sai.") com "Apagar tudo" (destrutivo) e "Cancelar".
  - `struct AutoBackup`: `write(_ document: Data, today: String, in folder: URL)`, um arquivo por dia (o do dia é trocado), a poda dos 14 mais novos só pelos nomes do openGym (`opengym-backup-AAAA-MM-DD(-N).json`), os outros arquivos da pasta nunca são apagados.

- [ ] **Step 1: Write the failing tests:** `AutoBackupTests`, 3 testes (um por dia, o do dia trocado; a poda deixa 14; a poda não toca num arquivo de outro nome); `DataModelTests`, 5 testes (com o motor de verdade e um `URLProtocol` de mentira no lugar do servidor, porque a parte `app` roda no simulador, onde não há `Process` para subir o servidor de teste; o servidor de verdade já foi provado nas Tasks 5 e 6: restaurar substituindo, contra a revisão lida; restaurar juntando; apagar tudo leva o treino em andamento, como o openGym, e o alerta diz; os textos dos alertas com plural nos dois idiomas; um zip acima de 64 MB é recusado pelo tamanho, antes de ser lido, Foco 5).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a página, o backup automático e as ligações.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `app` cresce 8.
- [ ] **Step 5: Prints**: a página; o alerta de restaurar; o do conflito; o de apagar tudo; a página em AX5 (`-HexGymSettingsOpen dados`, `-HexGymFixture semana-ppl`).
- [ ] **Step 6: Commit** "Dados e backup: backup, restaurar, backup automático e apagar tudo". O PR lista o que fica para o aparelho (a pasta no Arquivos).

---

### Task 9: Importar de outro app, por arquivo

**Depende de:** Tasks 3 e 8.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 12, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Import/ImportView.swift`, `apple/HexGym/Import/HealthFilter.swift`, `apple/HexGymTests/HealthFilterTests.swift`, `apple/HexGymTests/ImportModelTests.swift`
- Modify: `apple/HexGym/Settings/DataView.swift` ("Importar de outro app"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `importPreview`, `importApply` do `HexEngine` (Task 3).
- Produces:
  - `ImportView`: a lista dos apps que dá para trazer (Strong, FitNotes, Gravl, GymMane, Liftosaur, Liftoff, StrongLifts, Fitbod, JEFIT, Apple Health, openGym em CSV, e Hevy, que abre a Task 10), cada um com uma linha de como exportar lá; "Escolher arquivo" pelo `.fileImporter` (`.commaSeparatedText`, `.plainText`, `.json`, para o Liftosaur e o Liftoff, `.xml`, e `.zip` só para mostrar como abrir o do Apple Health); o resumo: um `HexGlassCard` com o que entra ("42 treinos, 120 pesagens. Os dias que já estão no HexGym ficam como estão."), a seção "Nomes que o HexGym não reconheceu" com cada nome e um `Menu` ("Escolher exercício", que abre o seletor da biblioteca da fase 2; "Manter como meu"; "Deixar de fora"), o período (dois `DatePicker`), os `Toggle` "Notas" e "Esforço", e "Importar"; no fim, "Pronto. 42 treinos entraram." Erro: "Não deu para ler esse arquivo. Confira se ele veio do app certo."
  - `struct HealthFilter`: `filter(_ url: URL) throws -> String`, que lê o `export.xml` com o `XMLParser` em fluxo (por um `InputStream`, sem carregar o arquivo) e devolve um XML só com os `<Record>` dos tipos que o `parseBodyweight` do openGym lê (a lista sai do `import-csv.js` e fica num comentário com a linha). Um `export.zip` escolhido dá o texto "Toque no export.zip no app Arquivos para abrir, e escolha o export.xml de dentro da pasta." (escolha 12).

- [ ] **Step 1: Write the failing tests:** `HealthFilterTests` (um XML pequeno filtrado dá o mesmo resultado no motor que o XML inteiro; um XML gerado de 200 mil registros é filtrado em menos de 10 s no simulador, sem passar de 50 MB de memória a mais, Foco 5); `ImportModelTests` (a prévia de um CSV do Strong; importar duas vezes não duplica; um arquivo estranho dá o erro e o documento fica igual; escolher um exercício para um nome e deixar outro de fora vão no `importApply`).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela e o filtro.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `app` cresce 6.
- [ ] **Step 5: Prints**: a lista; o resumo de um CSV com um nome não reconhecido; o fim; o erro; a lista e o resumo em AX5.
- [ ] **Step 6: Commit** "Importar de outro app, por arquivo". O PR lista o que fica para o aparelho (um `export.zip` real do Apple Health).

---

### Task 10: Importar do Hevy

**Depende de:** Task 9.

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 13, e o texto abaixo.

**Files:**
- Create: `apple/HexGym/Import/HevyView.swift`, `apple/HexGymTests/HevyModelTests.swift`
- Modify: `apple/HexGym/Import/ImportView.swift`, `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `hevyPreview`, `hevyApply` do `HexEngine` (Task 3).
- Produces: `HevyView`: o texto "A chave da API está nos ajustes de desenvolvedor do Hevy. Ela é usada só agora e não fica guardada.", o link para `https://hevy.com/settings?developer`, o `SecureField` da chave, "Buscar" com `ProgressView` e o progresso das páginas, a prévia com três `Toggle` (treinos, rotinas, pesagens) e "Importar". A chave sai da memória da tela ao sair dela ou ao importar. Erros: "O Hevy não aceitou essa chave.", "Não deu para falar com o Hevy."

- [ ] **Step 1: Write the failing tests:** `HevyModelTests` (com um `URLProtocol` de mentira: a prévia conta; os `Toggle` mudam o que entra; a chave não fica em nenhuma propriedade depois de importar; o 401 dá o texto da chave).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** a tela.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `app` cresce 4.
- [ ] **Step 5: Prints**: a chave vazia; a prévia; o erro da chave; a prévia em AX5.
- [ ] **Step 6: Commit** "Importar do Hevy".

---

### Task 11: Exportar CSV, FIT e o arquivo do plano

**Depende de:** Tasks 4 e 8, e o histórico na tela da fase 3 (#141).

**Escolha recomendada, com a delegação do Lipe de 03/11/2026:** a escolha 14.

**Files:**
- Create: `apple/HexGym/Settings/ExportFiles.swift` (os arquivos temporários para o `ShareLink`), `apple/HexGymTests/ExportFilesTests.swift`
- Modify: `apple/HexGym/Settings/DataView.swift` ("Treinos em CSV", "Corpo em CSV"), `apple/HexGym/History/WorkoutDetailView.swift` ("Exportar FIT" no menu), a tela de rotinas em `apple/HexGym/Routines/` ("Exportar plano" e "Importar plano" no menu, com a prévia e "Importar"), `apple/HexGym/Localizable.xcstrings`

**Interfaces:**
- Consumes: `exportCSV`, `exportFit`, `planExport`, `planPreview`, `planApply` do `HexEngine` (Task 4).
- Produces: `struct ExportFiles`: `file(_ export: ExportFile) throws -> URL` numa pasta temporária do app, com o nome do openGym, apagada na abertura seguinte do app.

- [ ] **Step 1: Write the failing tests:** `ExportFilesTests` (o CSV de treinos do `semana-ppl` é igual ao do app web, byte a byte; o FIT de um treino tem o cabeçalho `.FIT` e o tamanho do do app web; exportar e importar o plano deixa as rotinas uma vez só; a pasta temporária é limpa).
- [ ] **Step 2: Run** `node scripts/hexgym/check.mjs app`. Expected: falham.
- [ ] **Step 3: Implement** as entradas nas três telas.
- [ ] **Step 4: Run** `node scripts/hexgym/check.mjs`. Expected: passa; `app` cresce 4.
- [ ] **Step 5: Prints**: as entradas em "Dados e backup"; o menu do detalhe com "Exportar FIT"; a folha de compartilhar com o FIT; a prévia do plano; e em AX5.
- [ ] **Step 6: Commit** "Exportar CSV, FIT e o arquivo do plano".
