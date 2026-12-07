// O aviso do fim do descanso de verdade (Task 9 do plano da fase 3, issue #138, escolha 6), sobre o
// UNUserNotificationCenter: um aviso local só, com o id hexgym.rest (RestAlert.id), por um
// UNTimeIntervalNotificationTrigger até o endsAt, com o som padrão. Agendar de novo troca o aviso de antes,
// porque o id é o mesmo; cancelar tira o que está agendado e o que já tocou e ficou na Central de
// Notificações, para nenhum "Descanso acabou" velho ficar lá depois da série seguinte.
//
// A ordem das chamadas (achado da Task 6, PR #156): o refresh e o perform do WorkoutSession podem se cruzar,
// e o add do UNUserNotificationCenter é assíncrono, enquanto o removePendingNotificationRequests não é. Um
// cancel que passasse na frente de um add ainda em curso deixaria um aviso pendurado. Por isso cada
// chamada entra numa fila serial, na hora em que é feita, e só roda depois da de antes acabar: o aviso que
// fica é sempre o da última chamada.
//
// Com o app ativo, na frente, o aviso do descanso não aparece (o willPresent devolve [] para o
// hexgym.rest), porque o anel e o háptico já avisam; outro aviso do app segue o padrão do sistema. A
// permissão (.alert e .sound) é pedida no começo do treino (WorkoutSession, no .start); a
// resposta fica no sistema, que só pergunta da primeira vez, e nada muda no documento. Sem permissão, o
// descanso funciona igual dentro do app, e o add não entrega nada.

import Foundation
import os
import UIKit
import UserNotifications

// O que o SystemRestAlerts usa do UNUserNotificationCenter, para os testes trocarem por um falso.
nonisolated protocol RestNotificationCenter: Sendable {
  func add(_ request: UNNotificationRequest) async throws
  func removePendingNotificationRequests(withIdentifiers identifiers: [String])
  func removeDeliveredNotifications(withIdentifiers identifiers: [String])
  func requestAuthorization(options: UNAuthorizationOptions) async throws -> Bool
}

extension UNUserNotificationCenter: RestNotificationCenter {}

@MainActor final class SystemRestAlerts: RestAlerts {
  private let center: any RestNotificationCenter
  // A última chamada da fila, que a seguinte espera.
  private var last: Task<Void, Never>?
  // Quem diz ao sistema que, com o app na frente, o aviso não aparece. O delegate do centro é fraco.
  private let presenter: RestAlertPresenter?

  private static let logger = Logger(subsystem: "app.hexgym", category: "treino")

  // O app usa o centro do sistema e passa a ser o delegate dele; os testes dão um centro falso.
  init(center: any RestNotificationCenter = UNUserNotificationCenter.current()) {
    self.center = center
    if let system = center as? UNUserNotificationCenter {
      let presenter = RestAlertPresenter()
      system.delegate = presenter
      self.presenter = presenter
    } else {
      presenter = nil
    }
  }

  func schedule(at endsAt: Date, title: String, body: String) async {
    await scheduled(at: endsAt, title: title, body: body).value
  }

  func cancel() async {
    await cancelled().value
  }

  // Pede a permissão de avisar com o som. O sistema só pergunta da primeira vez.
  func requestPermission() async {
    do { _ = try await center.requestAuthorization(options: [.alert, .sound]) } catch {
      Self.logger.error("não deu para pedir a permissão dos avisos: \(String(describing: error), privacy: .public)")
    }
  }

  // O schedule e o cancel na fila, devolvidos como a tarefa de cada um: a chamada entra na fila na hora,
  // antes de qualquer espera, e os testes conferem a ordem por elas.
  @discardableResult func scheduled(at endsAt: Date, title: String, body: String) -> Task<Void, Never> {
    enqueue { center in
      let interval = endsAt.timeIntervalSinceNow
      // Um descanso que já acabou não agenda nada; o aviso de antes sai, o agendado e o entregue, como
      // num cancel.
      guard interval > 0 else {
        Self.remove(from: center)
        return
      }
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
      do {
        try await center.add(UNNotificationRequest(identifier: RestAlert.id, content: content, trigger: trigger))
      } catch {
        Self.logger.error("não deu para agendar o aviso do descanso: \(String(describing: error), privacy: .public)")
      }
    }
  }

  @discardableResult func cancelled() -> Task<Void, Never> {
    enqueue { center in Self.remove(from: center) }
  }

  // Tira o aviso do descanso: o agendado e o que já tocou.
  private static func remove(from center: any RestNotificationCenter) {
    center.removePendingNotificationRequests(withIdentifiers: [RestAlert.id])
    center.removeDeliveredNotifications(withIdentifiers: [RestAlert.id])
  }

  // Uma chamada depois da de antes, na ordem em que entraram.
  private func enqueue(_ work: @escaping @MainActor (any RestNotificationCenter) async -> Void) -> Task<Void, Never> {
    let previous = last
    let center = center
    let task = Task { @MainActor in
      await previous?.value
      await work(center)
    }
    last = task
    return task
  }
}

// O delegate do centro: com o app ativo, na frente, o aviso do descanso não aparece, nem com som. Só o dele:
// um outro aviso do app, que venha depois, aparece como o sistema mostra por padrão (a faixa, o som e a
// lista).
//
// O sistema chama o willPresent também com o app no fundo, enquanto ele ainda roda (visto no simulador: o
// app foi para o fundo, os Ajustes estavam na frente, e o aviso chegou ao delegate seis segundos depois).
// Por isso o [] vale só com o app ativo, conferido na hora; no fundo, o aviso do descanso aparece também.
nonisolated final class RestAlertPresenter: NSObject, UNUserNotificationCenterDelegate {
  static let others: UNNotificationPresentationOptions = [.banner, .list, .sound]

  // Se o app está ativo, na frente, na hora em que o aviso chega. Os testes dão o valor.
  private let isActive: @MainActor @Sendable () -> Bool

  init(isActive: @escaping @MainActor @Sendable () -> Bool = { UIApplication.shared.applicationState == .active }) {
    self.isActive = isActive
  }

  static func options(for identifier: String, appActive: Bool) -> UNNotificationPresentationOptions {
    identifier == RestAlert.id && appActive ? [] : others
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async
    -> UNNotificationPresentationOptions {
    let identifier = notification.request.identifier
    let active = await isActive()
    return Self.options(for: identifier, appActive: active)
  }
}
