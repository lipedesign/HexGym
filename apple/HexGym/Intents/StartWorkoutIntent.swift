// O "Começar treino" da Siri e dos Atalhos (Task 15 do plano da fase 3, issue #144, escolha 11). O intent
// abre o app na frente (supportedModes .foreground) e deixa o pedido para o RootView (StartRequest), que
// atende quando o documento está aberto: com um treino em andamento, abre ele; com uma rotina pedida,
// começa ela; sem rotina, começa as de hoje; sem nada para hoje, abre o Início. Nenhum treino começa aqui:
// quem começa é o WorkoutLauncher, como no botão do Início.

import AppIntents
import Foundation

struct StartWorkoutIntent: AppIntent {
  static var title: LocalizedStringResource { "Start workout" }
  static var description: IntentDescription? {
    IntentDescription("Opens the workout in HexGym: the one in progress, the routine you pick or today's.")
  }
  static var supportedModes: IntentModes { .foreground }

  // A rotina pedida. Sem ela, as rotinas de hoje.
  @Parameter(title: "Routine")
  var routine: RoutineEntity?

  static var parameterSummary: some ParameterSummary {
    Summary("Start \(\.$routine)")
  }

  init() {}

  init(routine: RoutineEntity?) {
    self.routine = routine
  }

  func perform() async throws -> some IntentResult {
    let request = StartRequest(routine: routine?.id)
    await MainActor.run { StartRequest.pending = request }
    return .result()
  }
}
