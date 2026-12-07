// O descanso sem tela (Task 9 do plano da fase 3, issue #138, escolha 5). O RestPanelModel monta, do
// descanso que o motor dá (o ActiveWorkout.Rest, gravado em active.rest) e da série que vem depois, tudo o
// que o painel do descanso mostra e o que o VoiceOver diz, e o texto do aviso do fim:
//   - o que falta, a partir do endsAt e do agora, nunca abaixo de 0, arredondado como o openGym conta
//     (store/useUI.js:171) e como o motor dá o remaining (session.js);
//   - o tempo ("1:15"), a fala ("1 minuto e 15 segundos de descanso") e o título do painel: "Descanso"
//     enquanto conta, "Descanso acabou" quando chega a 0, e "Trocar de lado" na pausa de trocar de lado de
//     uma série com tempo por lado, que continua contando como a barra do openGym
//     (components/RestTimer.jsx:117) e some sozinha no fim, como o tique do openGym a tira
//     (store/useUI.js:177-183, o restNow do controlador);
//   - "Agora: Supino com barra, série 2 de 3", a série que vem depois do descanso;
//   - o título e o corpo do aviso: "Trocar de lado" na pausa de trocar de lado, como o store/useUI.js:30 do
//     openGym, e "Descanso acabou" no resto, com o corpo "Agora: Supino com barra, série 2 de 3.".
//
// A série do corpo do aviso é a next do treino lido depois da ação, a mesma que o liveActivity() do motor
// põe no cur da Live Activity (o next do activeWorkout). Aqui ela vem do ActiveWorkout, com o número e a
// conta separados, para o texto sair em português ou em inglês pelo catálogo do app, e não pelo idioma
// do motor; o nome do exercício é o do motor, com a primeira letra em maiúscula, como na tela do treino.
//
// Escolhas recomendadas, com a delegação do Lipe de 03/11/2026: a conta arredonda o que falta, como o
// openGym e o motor, e por isso o "0:00" e o "Descanso acabou" chegam meio segundo antes do aviso, que toca
// no endsAt; o "Pular" vira "Próxima série" quando o descanso acabou, porque "pular" um descanso que já
// acabou não diz o que o botão faz (o motor recebe o mesmo rest.skip).

import Foundation
import HexDesign
import HexEngine

// Os textos do descanso, lidos uma vez, na thread principal, no idioma da tela (o catálogo do app tem só o
// português e o inglês).
nonisolated struct RestText: Equatable, Sendable {
  // O idioma dos textos e das falas: pt-BR ou en.
  let locale: Locale
  let rest, restOver, switchSides, skip, nextSet, lessLabel, moreLabel: String
  // O lugar de um aquecimento na Dynamic Island compacta: "A1", "W1" em inglês (Task 13, LiveContent).
  let warmupPlaceFormat: String
  private let upNextFormat, upNextSidedFormat, upNextWarmupFormat, ofRestFormat, toSwitchFormat: String
  private let left, right: String

  @MainActor init(locale: Locale) {
    let portuguese = locale.language.languageCode == .portuguese
    self.locale = Locale(identifier: portuguese ? "pt-BR" : "en")
    func text(_ key: String) -> String { AppText.text(key, locale: locale) }
    rest = text("Rest")
    restOver = text("Rest’s over")
    switchSides = text("Switch sides")
    skip = text("Skip")
    nextSet = text("Next set")
    lessLabel = text("15 seconds less")
    moreLabel = text("15 seconds more")
    warmupPlaceFormat = text("W%lld")
    upNextFormat = text("Up next: %@, set %lld of %lld")
    upNextSidedFormat = text("Up next: %@, set %lld of %lld (%@)")
    upNextWarmupFormat = text("Up next: %@, warm-up %lld")
    ofRestFormat = text("%@ of rest")
    toSwitchFormat = text("%@ to switch sides")
    left = text("Left")
    right = text("Right")
  }

  // "Agora: Supino com barra, série 2 de 3", "Agora: Supino com barra, aquecimento 1" ou, numa série com
  // tempo por lado, "Agora: Prancha lateral, série 1 de 2 (Direita)".
  func upNext(_ exercise: String, _ place: SetPlace) -> String {
    if place.warmup { return String(format: upNextWarmupFormat, locale: locale, exercise, place.number) }
    switch place.side {
    case "L": return String(format: upNextSidedFormat, locale: locale, exercise, place.number, place.total, left)
    case "R": return String(format: upNextSidedFormat, locale: locale, exercise, place.number, place.total, right)
    default: return String(format: upNextFormat, locale: locale, exercise, place.number, place.total)
    }
  }

  // "1 minuto e 15 segundos de descanso", ou "10 segundos para trocar de lado".
  func spoken(_ seconds: Int, kind: String) -> String {
    let time = RestRingModel.spokenTime(seconds, locale: locale)
    return String(format: kind == RestPanelModel.switchKind ? toSwitchFormat : ofRestFormat, locale: locale, time)
  }
}

// O lugar de uma série no exercício, como a tela do treino conta (WorkoutScreenModel.place): o número, a
// conta das séries de trabalho, o aquecimento e o lado (L ou R numa série com tempo por lado).
nonisolated struct SetPlace: Equatable, Sendable {
  let number: Int, total: Int
  let warmup: Bool
  let side: String?
}

nonisolated struct RestPanelModel: Equatable, Sendable {
  static let switchKind = "switch"

  let endsAt: Date
  let total: Int
  let kind: String
  // "Agora: Supino com barra, série 2 de 3"; nil quando não há série por fazer.
  let upNext: String?
  let text: RestText

  init(rest: ActiveWorkout.Rest, upNext: String?, text: RestText) {
    endsAt = rest.endsAt
    total = rest.total
    kind = rest.kind
    self.upNext = upNext
    self.text = text
  }

  // O descanso de agora com a série que vem depois: a do painel da tela (a tocada, ou a next), ou, sem ela,
  // a next do treino. Sem descanso, ou com a pausa de trocar de lado já acabada (ela some no fim, como no
  // openGym), nil.
  init?(workout: ActiveWorkout, ref: WorkoutRef? = nil, now: Date, text: RestText, language: Locale? = nil) {
    guard let rest = workout.rest else { return nil }
    if rest.kind == Self.switchKind, now >= rest.endsAt { return nil }
    self.init(rest: rest, upNext: Self.upNext(workout, ref: ref, text: text, language: language), text: text)
  }

  var isSwitch: Bool { kind == Self.switchKind }

  // O que falta, em segundos, nunca abaixo de 0: arredondado, como o openGym e o motor contam.
  func remaining(at now: Date) -> Int {
    max(0, Int(endsAt.timeIntervalSince(now).rounded()))
  }

  // O descanso comum que chegou a 0: o painel fica em "Descanso acabou" até a próxima série ou o "Pular".
  func isOver(at now: Date) -> Bool {
    remaining(at: now) == 0
  }

  // "1:15", e "1:00:00" a partir de uma hora.
  func time(at now: Date) -> String {
    RestRingModel.time(remaining(at: now))
  }

  // "1 minuto e 15 segundos de descanso".
  func spoken(at now: Date) -> String {
    text.spoken(remaining(at: now), kind: kind)
  }

  // O título do painel: "Trocar de lado", "Descanso acabou" ou "Descanso".
  func title(at now: Date) -> String {
    if isSwitch { return text.switchSides }
    return isOver(at: now) ? text.restOver : text.rest
  }

  // O botão principal: "Pular" enquanto conta, "Próxima série" quando acabou. Os dois mandam o rest.skip.
  func skipLabel(at now: Date) -> String {
    !isSwitch && isOver(at: now) ? text.nextSet : text.skip
  }

  // O primeiro instante dos tiques de 1 s do painel, num instante que já passou: os tiques caem logo
  // depois de cada troca do número arredondado (endsAt menos k segundos e meio), e o anel muda junto com o
  // relógio do descanso. Um começo no futuro deixaria o TimelineView sem tique até lá.
  var tickStart: Date {
    endsAt.addingTimeInterval(-(Double(max(total, 0)) + 1.45))
  }

  // O título do aviso pelo kind, como o store/useUI.js:30 do openGym.
  var alertTitle: String { Self.alertTitle(kind: kind, text: text) }

  // O corpo do aviso: "Agora: Supino com barra, série 2 de 3.", ou vazio sem série por fazer.
  var alertBody: String { Self.alertBody(upNext) }

  static func alertTitle(kind: String, text: RestText) -> String {
    kind == switchKind ? text.switchSides : text.restOver
  }

  static func alertBody(_ upNext: String?) -> String {
    upNext.map { $0 + "." } ?? ""
  }

  // "Agora: ..." da série dada, se ela existe, ou da next do treino.
  static func upNext(_ workout: ActiveWorkout, ref: WorkoutRef?, text: RestText, language: Locale? = nil) -> String? {
    let valid = { (ref: WorkoutRef) -> Bool in
      workout.entries.indices.contains(ref.entry) && workout.entries[ref.entry].sets.indices.contains(ref.set)
    }
    guard let target = ref.flatMap({ valid($0) ? $0 : nil }) ?? workout.next.map(WorkoutRef.init).flatMap({ valid($0) ? $0 : nil })
    else { return nil }
    let entry = workout.entries[target.entry]
    let exercise = LibraryNames.capitalized(entry.name, language: language ?? text.locale)
    return text.upNext(exercise, WorkoutScreenModel.place(entry.sets, at: target.set))
  }
}
