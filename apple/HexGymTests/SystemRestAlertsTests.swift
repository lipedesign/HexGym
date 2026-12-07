// Os testes do aviso de verdade do descanso (Task 9 do plano da fase 3, issue #138), com um centro de
// avisos falso no lugar do UNUserNotificationCenter: o add dele demora, como o do sistema, que é
// assíncrono, e o removePendingNotificationRequests não, como o do sistema.
//
// O primeiro é o achado da Task 6 (PR #156), o primeiro comentário da issue: um cancel feito logo depois
// de um schedule, sem esperar, passava na frente do add ainda em curso e deixava o aviso pendurado. Com a
// fila do SystemRestAlerts, o aviso que fica é sempre o da última chamada. O segundo confere o aviso que
// vai ao sistema (o id, o tempo até o endsAt, o som), a permissão pedida e o app na frente sem aviso.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/SystemRestAlertsTests test

import Foundation
import Testing
import UserNotifications
@testable import HexGym

@Suite @MainActor struct SystemRestAlertsTests {
  @Test func theCallsKeepTheirOrderEvenWhenAddIsSlow() async throws {   // primeiro comentário da issue
    let center = SlowCenter()
    let alerts = SystemRestAlerts(center: center)
    let endsAt = Date.now.addingTimeInterval(60)
    // O schedule e logo o cancel, sem esperar: o add do schedule demora, e o cancel só tira o aviso depois.
    let schedule = alerts.scheduled(at: endsAt, title: "Descanso acabou", body: "Agora: Supino com barra, série 2 de 3.")
    let cancel = alerts.cancelled()
    await schedule.value; await cancel.value
    #expect(center.pending.isEmpty)
    #expect(center.log == ["add", "remove pending", "remove delivered"])

    // O contrário: o cancel e logo o schedule de um descanso novo. O aviso novo fica.
    let again = alerts.cancelled()
    let later = alerts.scheduled(at: endsAt.addingTimeInterval(15), title: "Descanso acabou", body: "")
    await again.value; await later.value
    #expect(center.pending.count == 1)

    // Um descanso que já acabou não agenda nada, e tira o aviso de antes.
    await alerts.schedule(at: Date.now.addingTimeInterval(-1), title: "Descanso acabou", body: "")
    #expect(center.pending.isEmpty)
  }

  @Test func theAlertGoesToTheSystemAtEndsAtWithSoundAndPermission() async throws {
    let center = SlowCenter()
    let alerts = SystemRestAlerts(center: center)
    let endsAt = Date.now.addingTimeInterval(75)
    await alerts.schedule(at: endsAt, title: "Trocar de lado", body: "Agora: Prancha lateral, série 1 de 2 (Direita).")
    let request = try #require(center.pending[RestAlert.id])
    #expect(request.identifier == "hexgym.rest")
    #expect(request.content.title == "Trocar de lado")
    #expect(request.content.body == "Agora: Prancha lateral, série 1 de 2 (Direita).")
    #expect(request.content.sound == .default)
    let trigger = try #require(request.trigger as? UNTimeIntervalNotificationTrigger)
    #expect(!trigger.repeats)
    #expect(trigger.timeInterval > 74 && trigger.timeInterval <= 75)
    // Agendar de novo troca o de antes: um aviso só, com o id dele.
    await alerts.schedule(at: endsAt.addingTimeInterval(15), title: "Descanso acabou", body: "")
    #expect(center.pending.count == 1); #expect(center.pending[RestAlert.id]?.content.title == "Descanso acabou")

    // A permissão: o alerta e o som.
    await alerts.requestPermission()
    #expect(center.authorizations == [[.alert, .sound]])
    // Com o app na frente, o aviso não aparece: o anel e o háptico já avisam.
    #expect(RestAlertPresenter.foreground.isEmpty)
  }
}

// O centro de avisos falso: o add espera um pouco antes de guardar o aviso, como o do sistema, que é
// assíncrono; o remove é na hora. Guarda os avisos agendados, a ordem do que fez e os pedidos de permissão.
nonisolated final class SlowCenter: RestNotificationCenter, @unchecked Sendable {
  private let lock = NSLock()
  private var _pending: [String: UNNotificationRequest] = [:]
  private var _log: [String] = []
  private var _authorizations: [UNAuthorizationOptions] = []

  var pending: [String: UNNotificationRequest] { lock.withLock { _pending } }
  var log: [String] { lock.withLock { _log } }
  var authorizations: [UNAuthorizationOptions] { lock.withLock { _authorizations } }

  func add(_ request: UNNotificationRequest) async throws {
    try await Task.sleep(for: .milliseconds(80))
    lock.withLock {
      _pending[request.identifier] = request
      _log.append("add")
    }
  }

  func removePendingNotificationRequests(withIdentifiers identifiers: [String]) {
    lock.withLock {
      for id in identifiers { _pending[id] = nil }
      _log.append("remove pending")
    }
  }

  func removeDeliveredNotifications(withIdentifiers identifiers: [String]) {
    lock.withLock { _log.append("remove delivered") }
  }

  func requestAuthorization(options: UNAuthorizationOptions) async throws -> Bool {
    lock.withLock { _authorizations.append(options) }
    return true
  }
}
