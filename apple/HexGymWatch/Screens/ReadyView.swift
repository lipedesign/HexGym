// O Início do Watch (Task 6 do plano da fase 4, issue #247), no lugar do HomeView e do TodayCard do
// openGym 1.4.6 (frontend/ios/App/Watch/HomeView.swift:9 e :116): o HexWordmark pequeno no alto, ao lado
// da hora; o cartão de hoje (HexGlassCard) com o nome da rotina e "6 exercícios"; o botão principal
// "Começar" (.hexPrimary, compacto no Watch); e, embaixo, "Outros treinos", com as outras rotinas que o
// iPhone mandou, numa lista só. Sem nada marcado para hoje, a lista vem primeiro e o cartão diz "Nada
// marcado para hoje". Antes do primeiro resumo, o aviso para abrir o HexGym no iPhone. Tocar em
// "Começar" ou numa rotina abre a contagem (WatchStore.start). Os textos e as decisões são do
// ReadyModel; nada pisca nem conta aqui, então o Watch dorme enquanto a tela espera.
//
// A regra do Watch (QA das PRs #72 e #85): o texto no destaque do tema fica sobre o preto, e as linhas
// da List levam texto branco ou nos cinzas do sistema. Por isso, o cartão e o botão ficam sem o fundo
// cinza da linha, direto no preto, e as rotinas são linhas do sistema, com o texto em branco.
//
// O VoiceOver: o "Começar" diz o cartão inteiro ("Hoje: Push, 6 exercícios. Começar."), e o cartão
// fica fora da leitura, para não ser lido duas vezes. Cada rotina é um botão com o nome e os exercícios.
//
// Escolha recomendada, com a delegação do Lipe de 03/11/2026: a escolha 3 do plano.
import HexDesign
import SwiftUI
import WatchCore

struct ReadyView: View {
  @Environment(WatchStore.self) private var store
  @Environment(\.locale) private var locale
  // O modelo, feito de novo só quando o que o iPhone mandou ou o idioma muda: nada calculado no body.
  @State private var model: ReadyModel?

  var body: some View {
    NavigationStack {
      Group {
        if let model {
          switch model.layout {
          case let .waiting(title, detail): Waiting(title: title, detail: detail)
          case .routines: Routines(model: model) { store.start($0, now: .now) }
          }
        }
      }
      .toolbar {
        ToolbarItem(placement: .topBarLeading) { HexWordmark(size: 18) }
      }
      .containerBackground(.clear, for: .navigation)
    }
    .onChange(of: Inputs(ready: store.state.ready, heard: store.heardFromPhone, locale: locale), initial: true) { _, inputs in
      model = ReadyModel(ready: inputs.ready, heardFromPhone: inputs.heard, text: ReadyText(locale: inputs.locale))
    }
  }

  // O que o modelo lê.
  private struct Inputs: Equatable {
    let ready: Ready?
    let heard: Bool
    let locale: Locale
  }
}

// Antes das rotinas: o título e o que fazer, no meio da tela, rolando com a coroa no texto grande.
private struct Waiting: View {
  let title: String
  let detail: String

  var body: some View {
    ScrollView {
      VStack(spacing: HexSpacing.xs) {
        Text(verbatim: title)
          .hexFont(.headline)
          .foregroundStyle(Color.white)
          .accessibilityAddTraits(.isHeader)
        Text(verbatim: detail)
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity)
      .padding(.horizontal, HexSpacing.xxs)
      .padding(.top, HexSpacing.s)
    }
  }
}

// As rotinas: o cartão de hoje com o "Começar" e a lista, ou a lista e o cartão sem nada para hoje.
private struct Routines: View {
  let model: ReadyModel
  let start: (ReadySession) -> Void

  var body: some View {
    List {
      if !model.listFirst { card }
      Section {
        ForEach(model.rows) { row in
          Button { start(row.session) } label: { RoutineRow(row: row) }
        }
      } header: {
        Text(verbatim: model.listTitle)
          .foregroundStyle(Color.white)
          .accessibilityAddTraits(.isHeader)
      }
      if model.listFirst { card }
    }
  }

  // O cartão e, com o treino de hoje, o "Começar" embaixo dele, direto no preto.
  @ViewBuilder private var card: some View {
    Section {
      TodayCard(model: model)
        .listRowBackground(Color.clear)
        .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 0, trailing: 0))
        .accessibilityHidden(model.today != nil)
      if let today = model.today {
        Button(model.startLabel) { start(today) }
          .buttonStyle(.hexPrimary)
          .accessibilityLabel(Text(verbatim: model.cardSpeech ?? model.startLabel))
          .listRowBackground(Color.clear)
          .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 0, trailing: 0))
      }
    }
  }
}

// O cartão de vidro: "Hoje", o nome e "6 exercícios", ou só "Nada marcado para hoje". Todo texto nele
// fica em branco (a regra do vidro da fase 1).
private struct TodayCard: View {
  let model: ReadyModel

  var body: some View {
    HexGlassCard {
      VStack(alignment: .leading, spacing: HexSpacing.xxs) {
        if let eyebrow = model.cardEyebrow {
          Text(verbatim: eyebrow)
            .hexFont(.caption)
        }
        Text(verbatim: model.cardTitle)
          .hexFont(model.today == nil ? .headline : .title)
          .minimumScaleFactor(0.6)
          .accessibilityAddTraits(.isHeader)
        if let detail = model.cardDetail {
          Text(verbatim: detail)
            .font(.footnote)
        }
      }
      .foregroundStyle(Color.white)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

// Uma rotina da lista: o nome e "6 exercícios", em branco e no cinza do sistema.
private struct RoutineRow: View {
  let row: ReadyModel.Row

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(verbatim: row.name)
        .font(.headline)
        .foregroundStyle(Color.white)
      if let detail = row.detail {
        Text(verbatim: detail)
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, minHeight: HexTarget.minimum, alignment: .leading)
  }
}
