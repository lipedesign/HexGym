// A aba Histórico (Task 12 do plano da fase 3, issue #141, escolha 10): os treinos feitos numa List da
// Apple, do mais novo para o mais antigo, em seções por mês ("Novembro de 2026"), cada linha com o nome,
// a data, a duração, as séries e a estrela do recorde, um selo desenhado no dourado do recorde (não o
// .badge, que toma o valor de acessibilidade da linha). Um toque abre o detalhe (WorkoutDetailView), na
// pilha da aba. A lista cresce em páginas de 60, como a do openGym: a próxima sai quando a última linha
// aparece. Sem treinos, o ContentUnavailableView "Nenhum treino ainda" (Foco da revisão 5).
//
// Tudo vem pronto do HistoryModel, pelo HistoryScreen: o body não calcula nada. A lista lê de novo a cada
// revision do documento (um treino terminado ou apagado).
//
// A regra da #71 vale aqui: o texto fica em branco e nos cinzas do sistema, sobre o cartão do sistema da
// List; a estrela, que não é texto, fica no dourado do recorde.
import HexDesign
import HexEngine
import SwiftUI

// O caminho da pilha até o detalhe de um treino, pela chave do histórico. O Início usa o mesmo.
struct HistoryRoute: Hashable {
  let key: String
}

struct HistoryView: View {
  let screen: HistoryScreen

  var body: some View {
    content
      .overlay { overlay }
      .navigationTitle("History")
      .navigationDestination(for: HistoryRoute.self) { route in
        WorkoutDetailView(screen: screen.detail(route.key))
      }
      .task { await screen.load() }
      .onChange(of: screen.documentRevision) { Task { await screen.load() } }
      .containerBackground(.clear, for: .navigation)
  }

  // Com treinos, a lista; sem nenhum, o estado vazio; antes de ler, o fundo, com o ProgressView por cima.
  @ViewBuilder private var content: some View {
    if let model = screen.model, !model.isEmpty {
      List {
        ForEach(model.sections) { section in
          Section {
            ForEach(section.rows) { row in
              NavigationLink(value: HistoryRoute(key: row.key)) {
                HistoryListRow(row: row)
              }
              .accessibilityLabel(Text(verbatim: row.spoken))
              .onAppear { Task { await screen.rowAppeared(row.key) } }
            }
          } header: {
            SettingsHeader(verbatim: section.title)
          }
        }
      }
      .scrollContentBackground(.hidden)
    } else if let model = screen.model {
      ContentUnavailableView {
        Label {
          Text(verbatim: model.emptyTitle)
        } icon: {
          Image(systemName: "clock.arrow.circlepath")
        }
      } description: {
        Text(verbatim: model.emptyDetail)
      }
    } else {
      Color.clear
    }
  }

  @ViewBuilder private var overlay: some View {
    switch screen.phase {
    case .loading:
      ProgressView()
    case .failed:
      ContentUnavailableView {
        Label("Couldn't open your data.", systemImage: "exclamationmark.triangle")
      }
    case .ready:
      EmptyView()
    }
  }
}

// Uma linha: o nome e, embaixo, a data, a duração e as séries; a estrela do recorde à direita. Nos
// tamanhos de acessibilidade, a estrela fica em cima do nome, para o texto ter a largura toda.
private struct HistoryListRow: View {
  let row: HistoryRow

  @Environment(\.dynamicTypeSize) private var typeSize

  var body: some View {
    let layout = typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: HexSpacing.xxs))
      : AnyLayout(HStackLayout(alignment: .center, spacing: HexSpacing.s))
    layout {
      if typeSize.isAccessibilitySize, row.record { RecordStar() }
      VStack(alignment: .leading, spacing: HexSpacing.xxs) {
        Text(verbatim: row.name)
          .font(.body.weight(.semibold))
          .foregroundStyle(Color.white)
          .fixedSize(horizontal: false, vertical: true)
        Text(verbatim: row.detail)
          .font(.subheadline)
          .foregroundStyle(.secondary)
          .fixedSize(horizontal: false, vertical: true)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if !typeSize.isAccessibilitySize, row.record { RecordStar() }
    }
    .frame(minHeight: HexTarget.minimum)
  }
}

// A estrela do recorde, desenhada no dourado do recorde do tema. O VoiceOver diz "com recorde" na fala da
// linha, e a estrela fica escondida dele.
struct RecordStar: View {
  @Environment(\.hexPalette) private var palette

  var body: some View {
    Image(systemName: "star.fill")
      .font(.body)
      .foregroundStyle(Color(palette.record))
      .accessibilityHidden(true)
  }
}

// O argumento de início do Histórico, como o dos Exercícios (ExerciseLaunch), do domínio dos argumentos dos
// UserDefaults padrão, que não fica gravado, para os prints saírem do simulador sem tocar na tela. Com
// -HexGymTab historico e -HexGymSkipOnboarding YES junto:
//   -HexGymWorkoutDetail <chave>   abre o detalhe do treino dessa chave (o id, nos documentos preparados:
//                                  w-2026-11-02-push), por cima da lista
//   -HexGymWorkoutDelete YES       com o -HexGymWorkoutDetail, o detalhe abre com o alerta de excluir
//   -HexGymWorkoutDetailScroll cartoes   com o -HexGymWorkoutDetail, o detalhe rolado até o primeiro
//                                  cartão, para os prints em AX5
enum HistoryLaunch {
  static var key: String? {
    UserDefaults.standard.string(forKey: "HexGymWorkoutDetail").map { $0.trimmingCharacters(in: .whitespaces) }.flatMap { $0.isEmpty ? nil : $0 }
  }

  static var confirmsDelete: Bool { UserDefaults.standard.bool(forKey: "HexGymWorkoutDelete") }

  static var scrollsToCards: Bool {
    UserDefaults.standard.string(forKey: "HexGymWorkoutDetailScroll") == DetailAnchor.cards.rawValue
  }

  // A pilha da aba Histórico quando o app abre: o detalhe pedido, ou só a lista.
  static var path: [HistoryRoute] { key.map { [HistoryRoute(key: $0)] } ?? [] }
}
