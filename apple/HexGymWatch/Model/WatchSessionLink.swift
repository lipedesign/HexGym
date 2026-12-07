// O lado do Watch no WatchConnectivity (Task 4 do plano da fase 4, issue #245): o WCSession do Watch,
// como o SessionStore do openGym 1.4.6 (frontend/ios/App/Watch/SessionStore.swift :1734-1797) o usa,
// mas sem a regra: ela fica no WatchStore, que este link só alimenta.
//   - lê o resumo na ativação (o receivedApplicationContext, que é também como um app aberto no meio
//     de um treino o pega) e no didReceiveApplicationContext, com live: false; e no didReceiveMessage,
//     com live: true, porque só a mensagem diz quanto os relógios estão longe (regra 1);
//   - entrega ao WatchStore na thread principal, na ordem de chegada (a fila principal é FIFO);
//   - conta ao WatchStore a ativação, a mudança de alcance e o fim de cada transferência;
//   - manda os eventos por mensagem (com a resposta "got") ou por transferUserInfo, e a pergunta do
//     idleCheck (Task 9).
// O ping do iPhone ("ping") é respondido com "pong", como lá (:1793-1797).
import Foundation
import WatchConnectivity
import WatchCore

final class WatchSessionLink: NSObject, PhoneLink {
  private let session: WCSession
  // O WatchStore que recebe o que chega. Fraco: o app guarda o store, e o store guarda este link.
  private weak var store: WatchStore?

  init(session: WCSession = .default) {
    self.session = session
    super.init()
  }

  // Liga o link ao store e ativa a sessão. Sem WatchConnectivity (nunca no Watch), nada acontece.
  func attach(_ store: WatchStore) {
    self.store = store
    guard WCSession.isSupported() else { return }
    session.delegate = self
    session.activate()
  }

  var activated: Bool { session.activationState == .activated }
  var reachable: Bool { session.isReachable }
  var transferring: Set<String> {
    Set(session.outstandingUserInfoTransfers.compactMap { $0.userInfo["id"] as? String })
  }

  func message(events json: [String], reply: @escaping @MainActor ([String]) -> Void, failed: @escaping @MainActor () -> Void) {
    session.sendMessage(["events": json], replyHandler: { answer in
      // Um iPhone mais velho responde sem o got: a transferência leva tudo.
      let got = (answer["got"] as? [String]) ?? []
      DispatchQueue.main.async { MainActor.assumeIsolated { reply(got) } }
    }, errorHandler: { _ in
      DispatchQueue.main.async { MainActor.assumeIsolated { failed() } }
    })
  }

  func transfer(event json: String, id: String) {
    session.transferUserInfo(["event": json, "id": id])
  }

  func ask(idleCheck wid: String, reply: @escaping @MainActor (Idle.PhoneReply?) -> Void) {
    guard activated, reachable else {
      reply(nil)
      return
    }
    session.sendMessage(["idleCheck": wid], replyHandler: { answer in
      let phone = Idle.PhoneReply(wid: answer["wid"] as? String, activeAt: (answer["activeAt"] as? NSNumber)?.doubleValue)
      let wid = phone.wid, activeAt = phone.activeAt
      DispatchQueue.main.async { MainActor.assumeIsolated { reply(Idle.PhoneReply(wid: wid, activeAt: activeAt)) } }
    }, errorHandler: { _ in
      DispatchQueue.main.async { MainActor.assumeIsolated { reply(nil) } }
    })
  }

  // Leva o que chegou ao store na thread principal, na ordem em que chegou.
  private nonisolated func onMain(_ body: @escaping @MainActor (WatchStore) -> Void) {
    DispatchQueue.main.async {
      MainActor.assumeIsolated {
        guard let store = self.store else { return }
        body(store)
      }
    }
  }
}

extension WatchSessionLink: WCSessionDelegate {
  nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    // O último resumo do iPhone, também o que um app aberto no meio de um treino pega.
    let context = WatchContext(session.receivedApplicationContext)
    onMain { store in
      if let context { store.receive(context, live: false) }
      store.linkActivated()
    }
  }

  nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
    onMain { store in store.reachabilityChanged() }
  }

  nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    guard let context = WatchContext(applicationContext) else { return }
    onMain { store in store.receive(context, live: false) }
  }

  // Só um resumo que chegou por mensagem diz quanto os relógios estão longe (regra 1).
  nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    guard let context = WatchContext(message) else { return }
    onMain { store in store.receive(context, live: true) }
  }

  // O ping do iPhone é respondido; um resumo mandado com resposta é aplicado, como o contexto.
  nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    if message["ping"] != nil {
      replyHandler(["pong": 1])
      return
    }
    if let context = WatchContext(message) { onMain { store in store.receive(context, live: false) } }
    replyHandler([:])
  }

  nonisolated func session(_ session: WCSession, didFinish userInfoTransfer: WCSessionUserInfoTransfer, error: Error?) {
    let id = (userInfoTransfer.userInfo["id"] as? String) ?? Self.eventID(userInfoTransfer.userInfo["event"] as? String)
    let failed = error != nil
    onMain { store in store.transferFinished(id: id, failed: failed) }
  }

  // O id dentro do JSON de um evento (uma transferência sem o "id" de fora).
  private nonisolated static func eventID(_ json: String?) -> String? {
    guard let data = json?.data(using: .utf8),
          let event = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
    return event["id"] as? String
  }
}
