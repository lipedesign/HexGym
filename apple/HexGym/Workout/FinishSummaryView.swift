// O resumo do fim do treino (Task 11 do plano da fase 3, issue #140, escolha 9), no mesmo fullScreenCover
// da tela do treino, no lugar dela: "Treino feito" e o nome; três números grandes (RollingNumber), a
// duração, o volume e as séries; os recordes num cartão de vidro com o carimbo (RecordStamp), que abre
// escondido e pousa quando o cartão aparece, e é a única fonte do háptico de recorde (Task 3): o carimbo só
// toca e anuncia "Novo recorde" na troca de escondido para mostrado; e, por exercício, "Da última vez" e "Na
// próxima". O "Pronto" fecha a tela e volta ao Início, que já mostra o treino feito.
//
// Tudo vem pronto do FinishModel: o body não calcula nada. Sem imagem do exercício (seção 8.8).
//
// O "Pronto" fica fixo embaixo, sobre o preto da tela, como o painel da série; nos tamanhos de
// acessibilidade, ele entra no fim da lista, para nada ficar fora da tela. Os números ficam um embaixo do
// outro, com o rótulo ao lado; nos tamanhos de acessibilidade, o rótulo vai em cima do número, e o número
// encolhe antes de quebrar.
//
// A regra da #71 vale aqui: no cartão de vidro, o texto vai só em branco; o ouro do recorde fica no carimbo
// e nos símbolos, que não são texto.
import HexDesign
import SwiftUI

struct FinishSummaryView: View {
  let model: FinishModel
  let done: () -> Void

  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let inline = typeSize.isAccessibilitySize
    ScrollViewReader { proxy in
      ScrollView {
        VStack(alignment: .leading, spacing: HexSpacing.l) {
          VStack(alignment: .leading, spacing: HexSpacing.xs) {
            Text(verbatim: model.title)
              .hexFont(.title)
              .foregroundStyle(Color.white)
              .modifier(WholeWords(model.title))
              .accessibilityAddTraits(.isHeader)
            if !model.name.isEmpty {
              Text(verbatim: model.name)
                .hexFont(.headline)
                .foregroundStyle(.secondary)
                .modifier(WholeWords(model.name))
            }
          }
          FinishStats(stats: model.stats)
          if !model.records.isEmpty {
            RecordsCard(model: model)
              .id(FinishLaunch.Anchor.records)
          }
          if !model.exercises.isEmpty {
            VStack(alignment: .leading, spacing: HexSpacing.s) {
              ForEach(model.exercises) { exercise in
                FinishExerciseCard(exercise: exercise)
              }
            }
          }
          if inline {
            DoneButton(label: model.done, action: done)
          }
        }
        .padding(.horizontal, HexSpacing.m)
        .padding(.top, HexSpacing.l)
        .padding(.bottom, HexSpacing.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        Color.clear.frame(height: 1).id(FinishLaunch.Anchor.end)
      }
      .task {
        // Só para os prints em AX5: o resumo rolado até os recordes ou até o fim (FinishLaunch).
        guard let anchor = FinishLaunch.scroll() else { return }
        try? await Task.sleep(for: .milliseconds(400))
        proxy.scrollTo(anchor, anchor: anchor == .end ? .bottom : .top)
      }
    }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      if !inline {
        DoneButton(label: model.done, action: done)
          .padding(.horizontal, HexSpacing.m)
          .padding(.top, HexSpacing.s)
          .padding(.bottom, HexSpacing.xs)
          .background { PanelBackground() }
      }
    }
    .background { BreathingGlow() }
  }
}

// O "Pronto".
private struct DoneButton: View {
  let label: String
  let action: () -> Void

  var body: some View {
    Button(action: action) { Text(verbatim: label) }
      .buttonStyle(.hexPrimary(size: .large))
  }
}

// Os três números: a duração, o volume e as séries, cada um com o rótulo, sobre o fundo da tela.
private struct FinishStats: View {
  let stats: [FinishModel.Stat]

  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    VStack(alignment: .leading, spacing: HexSpacing.s) {
      ForEach(stats) { stat in
        let layout = typeSize.isAccessibilitySize
          ? AnyLayout(VStackLayout(alignment: .leading, spacing: HexSpacing.xxs))
          : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: HexSpacing.s))
        layout {
          Text(verbatim: stat.label)
            .hexFont(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.5)
          if !typeSize.isAccessibilitySize { Spacer(minLength: 0) }
          RollingNumber(value: stat.value, text: stat.text)
            .foregroundStyle(Color.white)
            .lineLimit(1)
            .minimumScaleFactor(0.4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: stat.label))
        .accessibilityValue(Text(verbatim: stat.spoken))
      }
    }
  }
}

// Os recordes: o carimbo, quando há recorde de carga, e uma linha por recorde, os de 1RM estimado depois.
// O carimbo abre escondido e pousa quando o cartão aparece: a troca toca o háptico e anuncia, uma vez só.
private struct RecordsCard: View {
  let model: FinishModel

  @State private var stamped = false

  var body: some View {
    HexGlassCard {
      VStack(alignment: .leading, spacing: HexSpacing.s) {
        if model.hasRecord {
          RecordStamp(isShown: stamped)
            .padding(.vertical, HexSpacing.xs)
        }
        ForEach(model.records) { record in
          RecordLine(record: record)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .onAppear { if !stamped { stamped = true } }
  }
}

private struct RecordLine: View {
  let record: FinishModel.Record

  @Environment(\.hexPalette) private var palette

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: HexSpacing.xs) {
      Image(systemName: record.estimate ? "chart.line.uptrend.xyaxis" : "trophy.fill")
        .font(.subheadline)
        .foregroundStyle(Color(palette.record))
        .accessibilityHidden(true)
      Text(verbatim: record.text)
        .font(.body.weight(.semibold))
        .foregroundStyle(Color.white)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: record.spoken))
  }
}

// Um exercício: o nome, "Da última vez" (ou "Primeira vez") e "Na próxima".
private struct FinishExerciseCard: View {
  let exercise: FinishModel.Exercise

  var body: some View {
    HexGlassCard {
      VStack(alignment: .leading, spacing: HexSpacing.xs) {
        HStack(alignment: .firstTextBaseline, spacing: HexSpacing.xs) {
          Text(verbatim: exercise.name)
            .hexFont(.headline)
            .foregroundStyle(Color.white)
            .modifier(WholeWords(exercise.name))
            .frame(maxWidth: .infinity, alignment: .leading)
          if !exercise.known {
            Image(systemName: "questionmark.circle")
              .font(.body)
              .foregroundStyle(Color.white)
              .accessibilityHidden(true)
          }
        }
        .accessibilityAddTraits(.isHeader)
        Text(verbatim: exercise.last)
          .font(.subheadline)
          .foregroundStyle(Color.white)
          .fixedSize(horizontal: false, vertical: true)
        if let next = exercise.next {
          Text(verbatim: next)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Color.white)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

// O argumento de início do fim do treino, para os prints, do domínio dos argumentos dos UserDefaults
// padrão, que não fica gravado. Só no build Debug, como o -HexGymFixture: num aparelho de verdade, o
// argumento não termina o treino de ninguém. Com um documento preparado com treino em andamento:
//   -HexGymFinish YES        termina o treino na hora, sem perguntar, e abre o resumo (o print do resumo)
//   -HexGymFinish pergunta   abre a tela do treino com a pergunta do "Terminar" (o print do alerta)
//   -HexGymFinishScroll recordes|fim   com o resumo, rolado até os recordes ou até o fim (os prints em AX5)
// e, com -HexGymWorkoutDemo fim, o roteiro do vídeo do PR: a última série, o "Terminar", o resumo e o
// "Pronto", de volta ao Início (WorkoutLauncher.runFinishDemo).
enum FinishLaunch {
  enum Mode: Equatable { case summary, question }

  static func mode(_ defaults: UserDefaults = .standard) -> Mode? {
    #if DEBUG
    switch defaults.string(forKey: "HexGymFinish")?.lowercased() {
    case "yes", "true", "1": .summary
    case "pergunta": .question
    default: nil
    }
    #else
    nil
    #endif
  }

  // Com -HexGymFinishScroll recordes ou fim junto, o resumo abre rolado até o cartão dos recordes ou até
  // o fim, para os prints em AX5.
  enum Anchor: String { case records = "recordes", end = "fim" }

  static func scroll(_ defaults: UserDefaults = .standard) -> Anchor? {
    #if DEBUG
    defaults.string(forKey: "HexGymFinishScroll").flatMap(Anchor.init(rawValue:))
    #else
    nil
    #endif
  }

  static func demo(_ defaults: UserDefaults = .standard) -> Bool {
    #if DEBUG
    defaults.string(forKey: "HexGymWorkoutDemo") == "fim"
    #else
    false
    #endif
  }

  // Cada roteiro roda uma vez por abertura do app.
  @MainActor static var ran = false
}

extension WorkoutLauncher {
  // O -HexGymFinish: termina o treino do documento preparado e abre o resumo, ou abre a tela com a
  // pergunta do "Terminar". Sem animação, para o print.
  func finishOnLaunch(_ screen: WorkoutScreen) async {
    guard let mode = FinishLaunch.mode(), !FinishLaunch.ran, screen.session.workout != nil else { return }
    FinishLaunch.ran = true
    await screen.ready()
    switch mode {
    case .summary:
      await screen.finish().value
      if screen.summary != nil { open(from: .home, reduceMotion: true) }
    case .question:
      open(from: .home, reduceMotion: true)
      try? await Task.sleep(for: .milliseconds(600))
      await screen.requestFinish().value
    }
  }

  // O roteiro do vídeo: as séries por fazer são marcadas antes, menos a última, e o descanso que ficou é
  // pulado; a tela abre na última série; depois de uma pausa para a gravação começar, "Registrar série",
  // "Terminar" (sem pergunta, com tudo feito), o resumo, e o "Pronto", que volta ao Início.
  func runFinishDemo(_ screen: WorkoutScreen, reduceMotion: Bool, done: @escaping () -> Void) async {
    guard FinishLaunch.demo(), !FinishLaunch.ran, let workout = screen.session.workout else { return }
    FinishLaunch.ran = true
    await screen.ready()
    do {
      for _ in 0..<max(0, workout.total - workout.done - 1) {
        guard let next = screen.session.workout?.next else { break }
        _ = try await screen.session.perform(.markSet(entry: next.entry, set: next.set, done: true))
      }
      if screen.session.workout?.rest != nil { _ = try await screen.session.perform(.skipRest) }
      await screen.ready()
      open(from: .home, reduceMotion: true)
      try await Task.sleep(for: .seconds(4))
      await screen.log().value
      try await Task.sleep(for: .seconds(1.5))
      await screen.requestFinish().value
      try await Task.sleep(for: .seconds(5))
      done()
    } catch {
      return
    }
  }
}
