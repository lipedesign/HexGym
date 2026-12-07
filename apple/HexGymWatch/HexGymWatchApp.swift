// O app do Apple Watch. Por enquanto, a tela provisória com a marca do HexDesign e o botão que abre a
// galeria do design system no Watch (Task 11 do plano da fase 1); as telas do treino vêm nas Tasks 6 a
// 9 do plano da fase 4. O Watch não roda JavaScript: nada de JavaScriptCore nem do HexEngine aqui.
//
// O treino no pulso é o WatchStore (Task 4 do plano da fase 4), no ambiente, ligado ao iPhone pelo
// WatchSessionLink. Com -HexGymWatchFixture <nome>, só no build Debug, ele abre num estado preparado
// (WatchFixtures), longe do treino de verdade.
//
// O tema do Watch é um ThemeModel próprio, nos UserDefaults do App Group deste Watch (a chave
// hexgym.theme). O do iPhone chega com o resumo, na chave theme do contexto, e o WatchStore o grava
// nesse mesmo ThemeModel (escolha 15); a galeria continua com o seletor dela, para os prints. O
// brilho fica atrás da tela, parado, porque o pacote sabe que está no Watch (HexPlatform.current).
import HexDesign
import SwiftUI

@main
struct HexGymWatchApp: App {
  @State private var theme: ThemeModel
  @State private var store: WatchStore

  init() {
    let theme = ThemeModel(store: .appGroupStore())
    _theme = State(initialValue: theme)
    _store = State(initialValue: Self.makeStore(theme: theme))
  }

  var body: some Scene {
    WindowGroup {
      WatchThemedRoot(theme: theme) {
        WatchHomeView()
      }
      .environment(store)
    }
  }

  // O WatchStore do app: o estado preparado do -HexGymWatchFixture, só no Debug, ou o de verdade, nos
  // UserDefaults do próprio Watch, com o iPhone pelo WatchConnectivity. O HealthKit é da Task 10 e o
  // aviso do descanso da Task 8: até lá, os vazios.
  private static func makeStore(theme: ThemeModel) -> WatchStore {
    #if DEBUG
    if let name = WatchFixtures.requested(), let prepared = WatchFixtures.store(named: name, theme: theme) {
      return prepared
    }
    #endif
    let link = WatchSessionLink()
    let store = WatchStore(defaults: .standard, link: link, health: EmptyWorkoutHealth(), alerts: EmptyWatchAlerts(), theme: theme)
    link.attach(store)
    return store
  }
}

// A raiz com o tema: uma view, e não o body da cena, para observar o modelo e trocar o tema na hora.
// O modelo também vai para o ambiente, para a galeria trocar o tema e a prévia de alto contraste.
private struct WatchThemedRoot<Content: View>: View {
  let theme: ThemeModel
  @ViewBuilder let content: Content

  var body: some View {
    content
      .modifier(WatchRootTint())
      .background { BreathingGlow() }
      .hexTheme(theme)
      .environment(theme)
      .onAppear { WatchGalleryLaunch.apply(to: theme) }
  }
}

// O tint dos controles do sistema na raiz do Watch: branco, como no iPhone (QA da PR #85). O tint vira
// a cor do botão de voltar, do texto dos botões de barra e de outros controles do sistema, que no
// Watch ficam sobre o cinza das linhas da List ou do vidro: ali, o accent não é conferido. O accent
// entra só onde é pedido: nos componentes do HexDesign, que leem a paleta, e no preenchimento das
// chaves (WatchSwitchStyle), que não é texto e foi medido acima de 4,5:1 sobre a linha da List.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: o tint branco na raiz do Watch, como no
// iPhone, e o accent só onde é pedido.
private struct WatchRootTint: ViewModifier {
  func body(content: Content) -> some View {
    content
      .tint(Color.white)
      .toggleStyle(WatchSwitchStyle())
  }
}

// A chave da Apple, como vem, com o preenchimento no accent do tema.
private struct WatchSwitchStyle: ToggleStyle {
  func makeBody(configuration: Configuration) -> some View {
    WatchAccentSwitch(configuration: configuration)
  }
}

private struct WatchAccentSwitch: View {
  let configuration: ToggleStyleConfiguration
  @Environment(\.hexPalette) private var palette

  var body: some View {
    Toggle(configuration)
      .toggleStyle(.switch)
      .tint(Color(palette.accent))
  }
}

// A tela provisória do Watch: a marca e o botão principal compacto que abre a galeria.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: o botão "Galeria" embaixo da marca,
// como no iPhone.
private struct WatchHomeView: View {
  @State private var path = NavigationPath(WatchGalleryLaunch.opensGallery ? [WatchRoute.gallery] : [])

  var body: some View {
    NavigationStack(path: $path) {
      VStack(spacing: HexSpacing.m) {
        HexWordmark(size: 30)
        NavigationLink(value: WatchRoute.gallery) {
          Text("Gallery")
        }
        .buttonStyle(.hexPrimary)
      }
      .padding(.horizontal, HexSpacing.xs)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .containerBackground(.clear, for: .navigation)
      .navigationDestination(for: WatchRoute.self) { _ in WatchGalleryView() }
    }
  }
}

// Para onde a tela provisória leva.
enum WatchRoute: Hashable {
  case gallery
}
