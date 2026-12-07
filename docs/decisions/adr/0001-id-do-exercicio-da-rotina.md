# ADR 0001: Um id próprio para cada exercício da rotina

- **Status:** proposed
- **Date:** 2026-12-07 (America/Sao_Paulo)
- **Issue:** #125
- **Human gate:** required (`human:pending` → `/decide`)
- **Decided by:** _(filled by `/decide`)_

## Context
Uma rotina do openGym é uma lista de exercícios (`routine.ex`), e cada item guarda o id do exercício do catálogo (`{ id: "0025", ... }`), sem um id do item. O mesmo exercício pode aparecer duas vezes na mesma rotina. Por isso o HexGym acha a linha de duas formas, nenhuma delas firme:

- O editor de rotina dá a cada linha o id do exercício mais quantas vezes ele já apareceu antes ("0025#1" é o segundo 0025 da rotina; `RoutineEditorModel.rowIDs`).
- As ações do motor (`slot.update`, `slot.remove`, `slot.move`, `slot.replace`, `slot.superset`, `slot.unsuperset`) recebem a posição do item (`index`; `slotIndex` em `apple/Packages/HexEngine/JS/actions.js`).

Com um aparelho só, as duas formas batem. Com dois aparelhos que gravam o mesmo documento (o iPhone e um servidor do openGym, ou dois iPhones), outro aparelho pode tirar ou pôr uma cópia do mesmo exercício por baixo. Aí a posição e a chave "0025#1" passam a apontar para outra cópia. Desde o PR #122, a edição de um exercício para de gravar quando o número de cópias muda (`SlotEditor.swift`), para não cair na cópia errada; em troca, a mudança se perde. E o editor ainda acha a linha pelo id da tela, e não no motor.

O documento é o mesmo que o openGym lê e grava. Um campo novo nos itens da rotina muda esse contrato, e pelo `docs/decisions/README.md` uma mudança de contrato público tem o portão humano. A conversa com o Apple Watch não depende disto: o Watch acha a série pelo `sid` do treino em andamento, e nunca edita rotina.

## Options

### 1. Um `slotId` em cada item da rotina, no documento (recomendada)
Cada item de `routine.ex` ganha um campo de texto `slotId`, um UUID que nunca muda. O `slot.add` grava o `slotId` que vem na ação. O primeiro `slot.*` numa rotina antiga dá um `slotId` a cada item que não tem, na mesma mudança carimbada. As ações `slot.*` aceitam o `slotId` no lugar da posição; com um `slotId` que não existe mais, recusam e nada muda. Enquanto um item não tem `slotId`, a chave antiga continua valendo.
- Pros: a edição acha a linha certa em qualquer aparelho, mesmo com o mesmo exercício duas vezes e com cópias entrando e saindo por baixo. O editor passa a achar a linha no motor, e não na tela. O critério da #125 fica testável: tirar a primeira cópia e editar a segunda muda a segunda. O campo é só texto: o openGym o carrega junto (as funções do lib que mexem num item costumam copiá-lo inteiro, com `{ ...e }`) ou o perde sem quebrar nada, e aí o HexGym dá um novo na próxima edição. Um teste de ida e volta pelo lib do openGym diz qual dos dois acontece.
- Cons: o documento ganha um campo que o openGym não conhece. Se o openGym regravar um item sem o campo, a linha perde o id até a próxima edição no HexGym, e nessa janela vale a regra de hoje. O documento cresce um pouco (uns 50 caracteres por item de rotina, com o nome do campo).

### 2. O id só no aparelho, num mapa fora do documento
O HexGym guarda, no próprio aparelho, um mapa da posição de cada item para um id dele. O documento não muda.
- Pros: nada muda no contrato com o openGym. Sem campo novo, sem teste de ida e volta.
- Cons: dois aparelhos não concordam sobre o id: o mapa de um não vê o que o outro mudou, e o caso da #125 continua quando a mudança vem de fora. O mapa tem que ser refeito a cada sincronização, pela mesma regra de posição que já falha. É mais código para quase o mesmo resultado de hoje.

### 3. Manter a chave "0025#1" com a trava do PR #122
Nada muda: a edição de um exercício continua parando de gravar quando o número de cópias muda por baixo.
- Pros: nenhum código e nenhum risco novo. O caso só aparece com dois aparelhos gravando a mesma rotina ao mesmo tempo, e o HexGym ainda não sincroniza com um servidor.
- Cons: o caso da #125 continua: com sincronização, uma edição pode se perder sem aviso claro. O editor continua achando a linha pela tela. A conta só fica para depois, quando a sincronização (fase 5) a deixar mais frequente.

## Decision
_(filled when accepted)_

## Consequences
- Com a opção 1, a Task 14 do plano da fase 4 (`docs/superpowers/plans/2026-12-07-fase-4-apple-watch.md`) segue como está: 5 testes no motor, 1 no HexEngine e 2 no app, e o PR do código fecha a #125. O PR do código pega a trava do motor e entra depois da Task 3 da fase 4.
- Com a opção 2 ou a 3, a Task 14 é reescrita por este ADR antes do código; com a 3, a #125 fecha sem código, e a trava do PR #122 fica como está.
- Em qualquer opção, a conversa com o Watch não muda.

## Evidence
- A #125 e os achados 1 e 2 e o follow-up 1 do QA do PR #122.
- `RoutineEditorModel.rowIDs` e `SlotEditor.swift` (a trava do número de cópias), e `slotIndex` em `apple/Packages/HexEngine/JS/actions.js`.
- A Task 14 do plano da fase 4 (PR #165, `006f593`).
