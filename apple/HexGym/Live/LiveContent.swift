// O conteúdo da Live Activity (Task 13 do plano da fase 3, issue #142), montado do LiveActivityModel do
// motor e do treino lido depois da ação. O HexLive não importa o HexEngine: é aqui que o modelo do motor
// vira o WorkoutActivityContent que a Live Activity desenha e que os botões da Task 14 avançam sozinhos.
//
// Do motor, como vieram: o nome do treino, o done e o total contando linhas, o descanso que conta (sem a
// pausa de trocar de lado, que a Live Activity não mostra), e, em cada série, a posição, o exId, o nome
// com as maiúsculas do openGym e a linha "Série 2 de 3 · 60 kg × 8" no idioma do motor, e o restAfter.
// Daqui, no idioma do app (o catálogo do app, como o aviso da Task 9):
//   - o lugar da série no exercício, para a ilha compacta: "2/3", ou "A1" num aquecimento ("W1" em
//     inglês), contado como a tela do treino (WorkoutScreenModel.place);
//   - o título do aviso, sempre "Descanso acabou";
//   - o corpo do aviso do descanso que conta agora, que nomeia o cur ("Agora: Supino com barra, série 2
//     de 3."), o mesmo texto do aviso que o SessionEffects agenda;
//   - o corpo do aviso do descanso que vem depois de cada série, que nomeia a série seguinte da lista;
//     na última, sem a seguinte, nil, e o aviso vai só com o título.
// Por fim, o conteúdo cabe nos 4 KB do ActivityKit (fitting).

import Foundation
import HexEngine
import HexLive

enum LiveContent {
  static func make(_ model: LiveActivityModel, workout: ActiveWorkout?, text: RestText) -> WorkoutActivityContent {
    let items = (model.cur.map { [$0] } ?? []) + model.ahead
    // O aviso que nomeia a série dada: "Agora: Supino com barra, série 2 de 3.".
    func alert(naming item: LiveActivityModel.Item?) -> String? {
      guard let item, let workout, valid(item, in: workout) else { return nil }
      let upNext = RestPanelModel.upNext(workout, ref: WorkoutRef(entry: item.entry, set: item.set), text: text)
      return upNext.map { RestPanelModel.alertBody($0) }
    }
    let ahead = items.enumerated().map { index, item in
      WorkoutActivityContent.Ahead(
        entry: item.entry, set: item.set, exId: item.exId, exercise: item.exercise, setLine: item.setLine,
        place: place(item, in: workout, text: text), restAfter: item.restAfter,
        alertBody: alert(naming: items.indices.contains(index + 1) ? items[index + 1] : nil))
    }
    return WorkoutActivityContent(
      name: model.name, cur: model.cur == nil ? nil : ahead.first, done: model.done, total: model.total,
      restEndsAt: model.restEndsAt, restTotal: model.restTotal, alertTitle: text.restOver,
      alertBody: alert(naming: model.cur), ahead: model.cur == nil ? ahead : Array(ahead.dropFirst())
    ).fitting()
  }

  // "2/3", ou "A1" num aquecimento; vazio quando o treino lido não tem a série.
  static func place(_ item: LiveActivityModel.Item, in workout: ActiveWorkout?, text: RestText) -> String {
    guard let workout, valid(item, in: workout) else { return "" }
    let place = WorkoutScreenModel.place(workout.entries[item.entry].sets, at: item.set)
    if place.warmup { return String(format: text.warmupPlaceFormat, locale: text.locale, place.number) }
    return "\(place.number)/\(place.total)"
  }

  private static func valid(_ item: LiveActivityModel.Item, in workout: ActiveWorkout) -> Bool {
    workout.entries.indices.contains(item.entry) && workout.entries[item.entry].sets.indices.contains(item.set)
  }
}
