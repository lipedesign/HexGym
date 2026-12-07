// A Live Activity do treino de verdade (Task 13 do plano da fase 3, issue #142, escolha 8), sobre o
// ActivityKit, no lugar da que não fazia nada (SilentWorkoutActivity). O SessionEffects chama as três
// ações pelos efeitos do controlador do treino (activity.start, activity.update e activity.end) e pelo
// resume, quando o app abre ou volta para a frente com um treino em andamento:
//   - start: encerra a Live Activity de outro treino (o workoutID) e, se já existe uma deste treino
//     com o tema de agora, fica com ela e a atualiza; senão, pede uma nova (Activity.request, sem push).
//     Assim o app que abre de novo recria o controlador sobre a Live Activity que ficou, e uma troca de
//     tema nos Ajustes aparece na próxima volta para a frente;
//   - update: manda o conteúdo novo para a Live Activity que existe; sem ela, nada acontece;
//   - end: encerra todas na hora (.immediate).
// Com as Live Activities desligadas pela pessoa nos Ajustes, nada acontece, e o treino segue igual.
//
// O staleDate de cada conteúdo é o fim do descanso: passado ele, a Live Activity desenha "Descanso
// acabou" (WorkoutLiveActivity), mesmo sem o app rodar para mandar outro conteúdo.
//
// A ordem das chamadas, como a do SystemRestAlerts (achado da Task 6, PR #156): o refresh e o perform do
// WorkoutSession podem se cruzar, e o update e o end do ActivityKit são assíncronos. Cada chamada entra
// numa fila serial na hora em que é feita e só roda depois da de antes: o que fica na tela é sempre o da
// última chamada.
//
// O ActivityKit fica atrás de dois protocolos (LiveActivitySystem e LiveActivityHandle), para os testes
// trocarem por um falso.

import ActivityKit
import Foundation
import HexDesign
import HexLive
import os

// O que o controlador usa do ActivityKit.
@MainActor protocol LiveActivitySystem {
  // A pessoa deixa o app mostrar Live Activities (Ajustes > HexGym).
  var enabled: Bool { get }
  // As Live Activities do treino que ainda estão na tela.
  func running() -> [any LiveActivityHandle]
  // Uma Live Activity nova; lança quando o sistema recusa (desligadas, ou o app fora da frente).
  func request(_ attributes: LiveActivityTags, content: WorkoutActivityContent, staleDate: Date?) throws -> any LiveActivityHandle
}

// Uma Live Activity do treino na tela.
@MainActor protocol LiveActivityHandle: AnyObject {
  var tags: LiveActivityTags { get }
  func update(_ content: WorkoutActivityContent, staleDate: Date?) async
  func end() async
}

// Os atributos de uma Live Activity, sem o ActivityKit: o treino, o começo e o tema.
nonisolated struct LiveActivityTags: Equatable, Sendable {
  let workoutID: String
  let start: Date
  let theme: String
}

@MainActor final class WorkoutActivityController: WorkoutActivityControlling {
  private let system: any LiveActivitySystem
  // O tema do aparelho agora, lido a cada start (o ThemeStore do App Group).
  private let theme: () -> HexTheme
  // A Live Activity deste treino, quando existe.
  private var current: (any LiveActivityHandle)?
  // A última chamada da fila, que a seguinte espera.
  private var last: Task<Void, Never>?

  private static let logger = Logger(subsystem: "app.hexgym", category: "treino")

  // Ao criar, o controlador fica com a Live Activity que já está na tela, se houver: a de um treino que
  // seguia quando o app foi fechado. O start do resume confere se ela é deste treino.
  init(system: any LiveActivitySystem, theme: @escaping () -> HexTheme) {
    self.system = system
    self.theme = theme
    current = system.running().first
  }

  // O controlador do app: o ActivityKit e o tema do App Group.
  static func live() -> WorkoutActivityController {
    WorkoutActivityController(system: SystemLiveActivities(), theme: { ThemeStore.appGroupStore().load() })
  }

  func start(_ content: WorkoutActivityContent, workoutID: String, start: Date) async {
    await queued { await self.started(content, workoutID: workoutID, start: start) }
  }

  func update(_ content: WorkoutActivityContent) async {
    await queued {
      guard let current = self.current else { return }
      await current.update(content, staleDate: content.restEndsAt)
    }
  }

  func end() async {
    await queued {
      self.current = nil
      for activity in self.system.running() { await activity.end() }
    }
  }

  private func started(_ content: WorkoutActivityContent, workoutID: String, start: Date) async {
    guard system.enabled else {
      current = nil
      return
    }
    let tags = LiveActivityTags(workoutID: workoutID, start: start, theme: theme().rawValue)
    var mine: (any LiveActivityHandle)?
    for activity in system.running() {
      if mine == nil, activity.tags.workoutID == workoutID, activity.tags.theme == tags.theme {
        mine = activity
      } else {
        await activity.end()
      }
    }
    if let mine {
      current = mine
      await mine.update(content, staleDate: content.restEndsAt)
      return
    }
    do {
      current = try system.request(tags, content: content, staleDate: content.restEndsAt)
    } catch {
      current = nil
      Self.logger.info("a Live Activity não começou: \(String(describing: error), privacy: .public)")
    }
  }

  // A chamada entra na fila agora e roda depois da de antes.
  private func queued(_ work: @escaping @MainActor () async -> Void) async {
    let previous = last
    let task = Task { @MainActor in
      await previous?.value
      await work()
    }
    last = task
    await task.value
  }
}

// O ActivityKit de verdade.
@MainActor struct SystemLiveActivities: LiveActivitySystem {
  var enabled: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

  func running() -> [any LiveActivityHandle] {
    Activity<WorkoutActivityAttributes>.activities
      .filter { $0.activityState == .active || $0.activityState == .stale }
      .map(SystemLiveActivity.init)
  }

  func request(_ tags: LiveActivityTags, content: WorkoutActivityContent, staleDate: Date?) throws -> any LiveActivityHandle {
    let attributes = WorkoutActivityAttributes(workoutID: tags.workoutID, start: tags.start, theme: tags.theme)
    let activity = try Activity.request(attributes: attributes, content: ActivityContent(state: content, staleDate: staleDate), pushType: nil)
    return SystemLiveActivity(activity)
  }
}

// Uma Live Activity de verdade, guardada pelo id. O Activity do ActivityKit não é Sendable: em vez de
// levá-lo do ator principal para o update e o end, que são assíncronos, cada chamada acha a Live Activity
// pelo id fora do ator principal e fala com ela ali mesmo.
@MainActor final class SystemLiveActivity: LiveActivityHandle {
  private let id: String
  let tags: LiveActivityTags

  init(_ activity: Activity<WorkoutActivityAttributes>) {
    id = activity.id
    tags = LiveActivityTags(workoutID: activity.attributes.workoutID, start: activity.attributes.start, theme: activity.attributes.theme)
  }

  func update(_ content: WorkoutActivityContent, staleDate: Date?) async {
    await Self.update(id: id, ActivityContent(state: content, staleDate: staleDate))
  }

  func end() async {
    await Self.end(id: id)
  }

  private nonisolated static func update(id: String, _ content: ActivityContent<WorkoutActivityContent>) async {
    await Activity<WorkoutActivityAttributes>.activities.first { $0.id == id }?.update(content)
  }

  private nonisolated static func end(id: String) async {
    await Activity<WorkoutActivityAttributes>.activities.first { $0.id == id }?.end(nil, dismissalPolicy: .immediate)
  }
}
