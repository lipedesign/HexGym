// Os atalhos do HexGym na Siri, no app Atalhos e no Spotlight (Task 15 do plano da fase 3, issue #144,
// escolha 11). Cada atalho é um AppShortcut da lista abaixo; um atalho novo entra como mais um item dela.
//
// As frases ficam em inglês aqui, e as do português do Brasil, no AppShortcuts.xcstrings, com a mesma
// chave. Toda frase leva o nome do app (\(.applicationName)), como a Apple pede:
//   "Start a workout in HexGym"   "Começar treino no HexGym"
//   "Start my workout in HexGym"  "Começar o treino no HexGym"
//   "Start Push in HexGym"        "Começar Push no HexGym"
// O nome da rotina vem da RoutineQuery, que lê a lista que o AppModel grava; o AppModel chama o
// updateAppShortcutParameters() depois de gravar, para a Siri aprender os nomes novos.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: dois atalhos com o mesmo intent, um para o
// treino de hoje e um para a rotina pedida, para o app Atalhos mostrar os dois; o símbolo
// figure.strengthtraining.traditional nos dois.

import AppIntents

nonisolated struct HexGymShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: StartWorkoutIntent(),
      phrases: [
        "Start a workout in \(.applicationName)",
        "Start my workout in \(.applicationName)",
      ],
      shortTitle: "Start workout",
      systemImageName: "figure.strengthtraining.traditional"
    )
    AppShortcut(
      intent: StartWorkoutIntent(),
      phrases: [
        "Start \(\.$routine) in \(.applicationName)",
      ],
      shortTitle: "Start a routine",
      systemImageName: "figure.strengthtraining.traditional"
    )
  }
}
