// A raiz do app do iPhone (Task 6 do plano da fase 2): enquanto o motor e o documento abrem, um
// ProgressView; se não deu para abrir, a tela de erro, com a marca e a linha de sempre, sem abas; e,
// com o documento aberto, a TabView da Apple com as cinco abas, Início, Rotinas, Exercícios, Histórico e
// Ajustes, cada uma com o seu NavigationStack. O Início é a tela inicial (HomeView, Task 7 do plano da
// fase 3), e o app abre nele; as Rotinas são a lista das rotinas, com o editor (RoutinesView, Task 11 da
// fase 2); os Exercícios são a biblioteca (LibraryView, Task 9), e um toque abre o detalhe do exercício
// (Task 10); o Histórico é a lista dos treinos feitos, e um toque abre o detalhe de um (HistoryView e
// WorkoutDetailView, Task 12 da fase 3), o mesmo que o último treino do Início abre. O detalhe de um erro
// vai para o log, nunca para a tela.
//
// A tela do treino (Task 8 da fase 3) cobre as abas, num fullScreenCover, e abre pelo zoom do "Começar
// treino" (WorkoutLauncher): a origem é o botão principal do Início ou o "Começar" do editor de rotina, que
// recebem o namespace e o lançador pelo ambiente (workoutDoor). Se o começo falhar, um alerta da Apple
// diz. Com -HexGymWorkout YES, a tela abre sozinha quando há um treino em andamento. Depois do "Terminar"
// (Task 11), o resumo entra no lugar da tela do treino, no mesmo fullScreenCover, e o "Pronto" fecha a tela
// com o Início na frente; com -HexGymFinish YES (só no Debug), o treino do documento preparado termina e o
// resumo abre sozinho (FinishLaunch).
//
// A Siri e os Atalhos (Task 15 da fase 3): o StartWorkoutIntent deixa um pedido (StartRequest.pending), e
// as abas atendem quando aparecem, também quando o pedido abriu o app: o StartRequest.decide, pelo resumo
// do motor e pelas rotinas, diz se a tela do treino em andamento abre, se um treino começa pelo
// WorkoutLauncher (o mesmo do Início, o único lugar onde um treino começa) ou se o Início fica na frente.
// Antes, a aba volta ao Início, de onde o zoom sai.
//
// Antes das abas, a primeira abertura (Task 7), quando o documento foi criado agora ou quando este
// aparelho nunca a viu (OnboardingLaunch.shouldShow). No fim dela, as abas entram com um esmaecido.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: as cinco abas, nesta ordem, com o app
// abrindo no Início (escolha 1 do plano da fase 3, que troca as três abas da escolha 1 da fase 2, com as
// Rotinas primeiro).
import HexDesign
import os
import SwiftUI

struct RootView: View {
  let model: AppModel

  var body: some View {
    switch model.state {
    case .starting:
      ProgressView("Opening…")
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    case .failed:
      FailureView()
    case .ready(let status):
      ReadyRoot(model: model, origin: status.origin)
    }
  }
}

// O documento aberto: a primeira abertura, quando ela aparece, e depois as abas. A decisão sai uma vez
// só, quando o documento abre, com a marca do App Group (OnboardingMark) e os argumentos de início.
private struct ReadyRoot: View {
  let model: AppModel
  @State private var onboarding: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  init(model: AppModel, origin: AppModel.Origin) {
    self.model = model
    _onboarding = State(initialValue: OnboardingLaunch.shouldShow(origin: origin, seen: OnboardingMark.appGroup().seen))
  }

  var body: some View {
    ZStack {
      if onboarding {
        OnboardingView(model: model) {
          withAnimation(HexMotion.enter.animation(reduceMotion: reduceMotion)) { onboarding = false }
        }
        .transition(.opacity)
      } else {
        RootTabs(model: model)
          .transition(.opacity)
      }
    }
  }
}

// As abas. O rawValue é o que o -HexGymTab recebe.
enum RootTab: String, CaseIterable, Hashable {
  case home = "inicio", routines = "rotinas", library = "exercicios", history = "historico", settings = "ajustes"

  // A aba em que o app abre. Vem do domínio dos argumentos dos UserDefaults padrão (xcrun simctl
  // launch ... -HexGymTab ajustes), que não fica gravado, para os prints e os testes de interface:
  //   -HexGymTab <inicio|rotinas|exercicios|historico|ajustes>   abre nessa aba
  //   -HexGymGallery YES                        sem -HexGymTab, abre nos Ajustes, com a galeria aberta
  //   -HexGymSettingsOpen licenses              com -HexGymTab ajustes, as Licenças (SettingsLaunch)
  // Sem eles, ou com um valor que não é aba, o Início. Desde a Task 7, os prints e os testes de
  // interface põem também -HexGymSkipOnboarding YES, para a primeira abertura não ficar na frente das
  // abas num simulador que nunca a viu (OnboardingLaunch).
  static func launch(_ defaults: UserDefaults = .standard) -> RootTab {
    if let raw = defaults.string(forKey: "HexGymTab"), let tab = RootTab(rawValue: raw) { return tab }
    return GalleryLaunch.opensGallery ? .settings : .home
  }
}

// A TabView pinta um fundo opaco por cima do brilho da raiz, e o iOS não deixa o fundo dela
// transparente: por isso, cada aba desenha o brilho que respira atrás da própria pilha.
private struct RootTabs: View {
  let model: AppModel
  @State private var tab = RootTab.launch()
  // A tela inicial, criada uma vez com o documento aberto.
  @State private var home: HomeScreen
  // O histórico, criado uma vez com o documento aberto: a lista e os detalhes, que o Início também abre.
  @State private var history: HistoryScreen
  // A pilha da aba Histórico: o detalhe de um treino por cima da lista. Com -HexGymWorkoutDetail <chave>,
  // já começa no detalhe dele, para os prints (HistoryLaunch).
  @State private var historyPath = HistoryLaunch.path
  // A biblioteca, criada uma vez com o documento aberto: o catálogo fica guardado entre as abas.
  @State private var library: LibraryModel
  // A lista das rotinas e a biblioteca da escolha de exercícios do editor, separada da aba Exercícios,
  // para a busca de uma não aparecer na outra.
  @State private var routines: RoutinesScreen
  @State private var pickLibrary: LibraryModel
  // A pilha da aba Rotinas: o editor de uma rotina por cima da lista. Com -HexGymRoutine, a lista abre
  // o editor da rotina pedida (RoutinesLaunch).
  @State private var routinesPath: [RoutineRoute] = []
  // Só com -HexGymLibraryPick YES: os escolhidos no modo de escolha, para os prints (LibraryLaunch).
  @State private var picked: [String] = []
  // A pilha da aba Exercícios: o detalhe de um exercício por cima da lista. Com -HexGymExercise <id>, já
  // começa no detalhe dele, para os prints (ExerciseLaunch).
  @State private var libraryPath = ExerciseLaunch.path
  // A galeria já aberta nos Ajustes quando o app começa com -HexGymGallery YES, ou as Licenças, para os
  // prints e o vídeo (SettingsLaunch.path).
  @State private var settingsPath = SettingsLaunch.path
  // A tela do treino: quem abre e o estado dela, fora da view (StartWorkoutTransition), e o namespace do
  // zoom.
  @State private var launcher: WorkoutLauncher
  @State private var workout: WorkoutScreen
  @Namespace private var zoom
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  init(model: AppModel) {
    self.model = model
    _home = State(initialValue: HomeScreen(app: model))
    _history = State(initialValue: HistoryScreen(app: model))
    _library = State(initialValue: LibraryModel(app: model))
    _routines = State(initialValue: RoutinesScreen(app: model))
    _pickLibrary = State(initialValue: LibraryModel(app: model))
    _launcher = State(initialValue: WorkoutLauncher(app: model))
    _workout = State(initialValue: WorkoutScreen(app: model))
  }

  var body: some View {
    TabView(selection: $tab) {
      Tab("Home", systemImage: "house", value: RootTab.home) {
        NavigationStack {
          HomeView(screen: home, history: history) { tab = .routines }
        }
        .background { BreathingGlow() }
      }
      Tab("Routines", systemImage: "list.bullet.rectangle", value: RootTab.routines) {
        NavigationStack(path: $routinesPath) {
          RoutinesView(screen: routines, library: pickLibrary, path: $routinesPath)
        }
        .background { BreathingGlow() }
      }
      Tab("Exercises", systemImage: "dumbbell", value: RootTab.library) {
        NavigationStack(path: $libraryPath) {
          if LibraryLaunch.picks {
            LibraryView(model: library, selection: $picked, onAdd: { _ in picked = [] })
          } else {
            LibraryView(model: library)
          }
        }
        .background { BreathingGlow() }
      }
      Tab("History", systemImage: "clock.arrow.circlepath", value: RootTab.history) {
        NavigationStack(path: $historyPath) {
          HistoryView(screen: history)
        }
        .background { BreathingGlow() }
      }
      Tab("Settings", systemImage: "gearshape", value: RootTab.settings) {
        NavigationStack(path: $settingsPath) {
          SettingsView(model: model, path: $settingsPath)
        }
        .background { BreathingGlow() }
      }
    }
    .environment(\.workoutDoor, WorkoutDoor(namespace: zoom, launcher: launcher))
    .fullScreenCover(isPresented: $launcher.isPresented, onDismiss: { workout.clearSummary() }) {
      WorkoutCover(screen: workout, close: { launcher.close(reduceMotion: reduceMotion) }, done: leaveSummary)
        .hexStartWorkoutDestination(id: launcher.source, in: zoom)
    }
    .alert("Couldn't start the workout.", isPresented: $launcher.startFailed) {
      Button("OK", role: .cancel) {}
    }
    // O treino em andamento chegou (o -HexGymWorkout YES ou o -HexGymWorkoutDemo inicio), ou acabou com
    // a tela aberta: a tela fecha, menos quando ele acabou pelo "Terminar", que põe o resumo no lugar dela.
    .onChange(of: model.session.workout?.id, initial: true) { _, id in
      if id == nil, launcher.isPresented, !workout.holdsCover { launcher.close(reduceMotion: reduceMotion) }
      launcher.openOnLaunch()
      Task { await launcher.runDemo(workout, reduceMotion: reduceMotion) }
      Task { await launcher.finishOnLaunch(workout) }
      Task { await launcher.runFinishDemo(workout, reduceMotion: reduceMotion, done: leaveSummary) }
    }
    // O finish que não deu resumo (o motor recusou, ou o treino já tinha saído) não segura a tela.
    .onChange(of: workout.holdsCover) { _, holds in
      if !holds, model.session.workout == nil, launcher.isPresented { launcher.close(reduceMotion: reduceMotion) }
    }
    // Um pedido da Siri ou dos Atalhos, que chegou agora ou esperava as abas aparecerem.
    .onChange(of: StartRequest.pending, initial: true) { _, request in
      guard request != nil, let request = StartRequest.take() else { return }
      Task { await answer(request) }
    }
  }

  // O "Pronto" do resumo: o Início na frente, e a tela fecha para ele.
  private func leaveSummary() {
    tab = .home
    launcher.closeSummary(reduceMotion: reduceMotion)
  }

  // Atende o pedido da Siri: o Início na frente e, pela decisão, a tela do treino em andamento ou um treino
  // novo pelo WorkoutLauncher. Se o motor não responder, fica o Início, e o detalhe vai para o log.
  private func answer(_ request: StartRequest) async {
    tab = .home
    let decision: StartDecision
    do {
      let summary = try await model.engine.home()
      let routines = try await model.engine.routines().map(\.id)
      decision = request.decide(home: summary, routines: routines)
    } catch {
      Self.logger.error("não deu para atender o pedido da Siri (\(String(describing: type(of: error)), privacy: .public)): \(String(describing: error), privacy: .private)")
      return
    }
    switch decision {
    case .resume:
      launcher.open(from: .home, reduceMotion: reduceMotion)
    case .start(let routineIDs):
      await launcher.start(routineIDs, from: .home, reduceMotion: reduceMotion)
    case .chooseOnHome:
      break
    }
  }

  private static let logger = Logger(subsystem: "app.hexgym", category: "siri")
}

// O que o fullScreenCover do treino mostra: a tela do treino e, depois do "Terminar", o resumo no lugar dela
// (Task 11), com o enter do HexDesign; com Reduzir Movimento, só a opacidade muda.
private struct WorkoutCover: View {
  let screen: WorkoutScreen
  let close: () -> Void
  let done: () -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    ZStack {
      if let summary = screen.summary {
        FinishSummaryView(model: summary, done: done)
          .transition(.opacity)
      } else {
        WorkoutView(screen: screen, close: close)
          .transition(.opacity)
      }
    }
    .animation(HexMotion.enter.animation(reduceMotion: reduceMotion), value: screen.summary != nil)
  }
}

// O documento não abriu: a marca e a linha do erro, como a tela provisória mostrava.
private struct FailureView: View {
  var body: some View {
    VStack(spacing: HexSpacing.l) {
      HexWordmark()
      Text("Couldn't open your data.")
        .font(.callout)
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
    }
    .padding(HexSpacing.m)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}
