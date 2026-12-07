// O pedido de começar o treino que vem da Siri e dos Atalhos (Task 15 do plano da fase 3, issue #144,
// escolha 11). O StartWorkoutIntent põe o pedido aqui (StartRequest.pending), e o RootView atende quando o
// documento está aberto e as abas aparecem: lê o resumo do motor (engine.home()) e as rotinas
// (engine.routines()), e o decide diz o que fazer, sem tela:
//   - com um treino em andamento, abre ele, peça a Siri a rotina que pedir (como o "Começar" do app, que
//     abre o que está aí: views/Home.jsx:104 do openGym);
//   - com uma rotina pedida que existe, começa ela;
//   - com uma rotina pedida que não existe mais (apagada depois de a Siri aprender o nome), abre o Início;
//   - sem rotina pedida, começa as rotinas de hoje, quando o dia é de treino;
//   - num dia de descanso, sem nada marcado ou com o treino de hoje feito, abre o Início, onde o "Escolher
//     outro treino" está à mão (Foco da revisão 5). Um Menu da Apple não abre por código, e o app não
//     empurra um segundo treino no mesmo dia, como o botão principal do Início (HomeModel).
//
// Quem começa e abre a tela do treino é o WorkoutLauncher, o mesmo do botão do Início: é o único lugar
// onde um treino começa, para o que vier antes de um treino novo valer também pela Siri.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: o decide recebe os ids das rotinas que
// existem, e o pedido guarda a rotina pedida. O plano dizia decide(home:routine:), mas, sem as rotinas, a
// rotina apagada e o pedido sem rotina não se distinguem.

import Foundation
import HexEngine
import Observation

// O que o app faz com o pedido.
nonisolated enum StartDecision: Equatable, Sendable {
  // Abre a tela do treino em andamento.
  case resume
  // Começa o treino destas rotinas e abre a tela.
  case start([String])
  // Abre o Início, sem começar nada.
  case chooseOnHome
}

nonisolated struct StartRequest: Equatable, Sendable {
  // Um pedido igual ao anterior também é atendido: o id muda a cada um.
  let id: UUID
  // O id da rotina pedida ("Começar Push no HexGym"), ou nil ("Começar treino no HexGym").
  let routine: String?

  init(routine: String?, id: UUID = UUID()) {
    self.routine = routine
    self.id = id
  }

  // O que fazer, pelo resumo do motor e pelos ids das rotinas do documento.
  func decide(home: HomeSummary, routines: [String]) -> StartDecision {
    if home.active != nil { return .resume }
    if let routine {
      return routines.contains(routine) ? .start([routine]) : .chooseOnHome
    }
    let today = home.today.routines.map(\.id)
    return home.today.status == "planned" && !today.isEmpty ? .start(today) : .chooseOnHome
  }

  // O pedido que espera o RootView. O intent põe, e o RootView tira antes de atender.
  @MainActor static var pending: StartRequest? {
    get { StartInbox.shared.pending }
    set { StartInbox.shared.pending = newValue }
  }

  // Tira o pedido que espera, para ele ser atendido uma vez só.
  @MainActor static func take() -> StartRequest? {
    defer { StartInbox.shared.pending = nil }
    return StartInbox.shared.pending
  }
}

// Onde o pedido espera, observado pelo RootView: um pedido que chega com o app fechado fica aqui até as
// abas aparecerem.
@Observable @MainActor final class StartInbox {
  static let shared = StartInbox()
  var pending: StartRequest?
}
