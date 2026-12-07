# WatchCore

A lógica do treino no pulso, sem tela: a sessão como o Watch a guarda, o resumo do iPhone aplicado
sobre ela, a fila de eventos (`Outbox`), o relógio do Watch contra o do iPhone (`ClockOffset`), o
descanso (`RestMath`), a ordem dos resumos (`SnapshotOrder`), a inatividade (`Idle`), o fim do treino
(`WorkoutSummary`) e as guardas de número e de JSON (`SafeNum`, `SafeJSON`). É o WatchCore do
openGym 1.4.6, copiado sem mudar uma regra (Task 1 do plano da fase 4,
`docs/superpowers/plans/2026-12-07-fase-4-apple-watch.md`, issue #242, escolha 1). Só o alvo
`HexGymWatch` liga este pacote.

## De onde veio

Tudo de `frontend/ios/App/WatchCore/`, no `develop` do HexGym no `11196086f`, onde o WatchCore é o
que a #166 (o sync com o openGym 1.4.6, `369dcb194`) trouxe: o mesmo do openGym `97f0c9192` (a
versão 1.4.6), com a última mudança no `ea252ccf2` ("Daily check-in on the watch too (#1535)").

| Cópia | Original |
|---|---|
| `Sources/WatchCore/<nome>.swift`, 15 fontes | `frontend/ios/App/WatchCore/Sources/WatchCore/<nome>.swift` |
| `Tests/WatchCoreTests/<nome>.swift`, 24 testes, 204 funções | `frontend/ios/App/WatchCore/Tests/WatchCoreTests/<nome>.swift` |

As fontes: `DailyForm`, `Debounce`, `HealthWriteCore`, `Medal`, `Metrics`, `Model`, `Outbox`,
`Overview`, `PhoneRestAlarm`, `Plan`, `RestMath`, `SensorPlan`, `SessionCore`, `SetNav` e
`SnapshotOrder`. Os testes: `CountdownTests`, `DailyFormTests`, `DebounceTests`, `EffortTests`,
`ExUnitTests`, `HealthWriteCoreTests`, `IdleTests`, `MedalTests`, `MetricsTests`, `OutboxTests`,
`OverviewTests`, `PhoneRestAlarmTests`, `PlanTests`, `ProtocolTwoTests`, `RestMathTests`,
`RoutinesFileTests`, `SensorPlanTests`, `SessionCoreTests`, `SetNavTests`, `SetTypesTests`,
`SnapshotOrderTests`, `TouchLockTests`, `WeighInTests` e `WorkoutNoteTests`. Os testes vêm idênticos
(eles usam `@testable import WatchCore`).

## O que mudou

Só três coisas, e nenhuma muda uma regra:

1. **O `public`.** Cada tipo, propriedade, função, `typealias` e `subscript` que não é `private` ou
   `fileprivate` ganhou `public ` no começo da declaração, para o app do Watch usar o pacote. As
   duas propriedades `private(set)` (`TouchLock.until` e `Keypad.text`) ficaram
   `public private(set)`. O `HealthWriteCore.swift` já vinha com `public`.
2. **Os inits públicos.** O init memberwise que o Swift faz para uma struct é `internal`, e o app do
   Watch não o enxerga. Cada struct pública com propriedades guardadas ganhou, no fim do corpo dela,
   um `public init` com os mesmos parâmetros, na mesma ordem e com os mesmos valores padrão do
   memberwise, entre as linhas `// HexGym: inits públicos` e `// HexGym: fim` (com uma linha em
   branco antes). O `TouchLock` ganhou só o `public init()`, que é o que o app chama, e o `Keypad`,
   que já tinha um init próprio, ganhou só o `public` nele. O plano pedia o bloco numa `extension`
   no fim de cada arquivo, mas o Swift 6.2 recusa, numa `extension`, um init com os mesmos rótulos do
   memberwise ("invalid redeclaration of synthesized initializer"); dentro da struct, o init
   declarado toma o lugar do memberwise, e os testes do openGym compilam como estão.
3. **O `Package.swift`.** É do HexGym: `swift-tools-version: 6.2`, as plataformas do HexGym (watchOS
   26 e, para o `swift test`, macOS 26), o modo de linguagem 5 nos dois alvos, como o código veio, e
   sem `resources`, porque os `Fixtures` do openGym são só do `ClipCodecTests`, que não vem.

## O que ficou no openGym

- `ClipCodec.swift` e o `ClipCodecTests.swift` (com a pasta `Fixtures`): transforma as animações
  dos exercícios em GIF. Converter mídia é o que a seção 8.5 do design doc não quer no Watch, e as
  mídias nem entram no build dos amigos (seção 8.8).
- `HealthReadCore.swift` e o `HealthReadCoreTests.swift`: a leitura do app Saúde no iPhone, que é da
  fase 5.

Nenhum dos 24 testes que vieram usa esses dois arquivos.

## Por que o `hexgym-w-` não está aqui

O HexGym grava o treino no app Saúde com o id `hexgym-w-<id do treino>` (seção 8.7). O
`SessionCore.healthToDelete` da 1.4.6 só aceita o prefixo `opengym-w-` e não tem um ponto de troca.
Mudar a regra aqui faria a cópia deixar de ser o original, então o `WatchStore` do app do Watch tem a
função própria dele para o prefixo do HexGym (Task 4), e a cópia fica como veio.

## Como comparar a cópia

`scripts/hexgym/watchcore-copy.test.mjs` lê cada fonte e cada teste do original e da cópia, tira da
cópia os blocos entre `// HexGym: inits públicos` e `// HexGym: fim` (com a linha em branco antes
de cada um), tira `public ` de cada linha dos dois e confere que ficaram iguais; uma diferença aparece
com o arquivo e a primeira linha que difere. Ele também confere que nenhum arquivo do original ficou
sem cópia, fora os dois da lista acima e os testes deles. No PR de sync com o openGym (seção 8.11),
depois de trazer o `frontend/ios/App/WatchCore` novo:

```bash
node --test scripts/hexgym/watchcore-copy.test.mjs
```

Se ele falhar, a regra mudou no openGym: a mudança entra aqui à mão, com o `public` e os inits do
mesmo jeito, e os testes do pacote rodam com

```bash
DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) --package-path apple/Packages/WatchCore
```
