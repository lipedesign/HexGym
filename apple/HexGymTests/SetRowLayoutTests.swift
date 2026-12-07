// A linha de uma série com tempo por lado, desenhada sem tela (achados 1 e 3 do QA do PR #162): em AX5 a
// pílula do lado não pode alargar a linha além da largura que o cartão dá, e no tamanho padrão as duas
// pílulas do par têm a mesma largura, a da maior palavra, como a sidepill do openGym (#322).
//
// Cada medida desenha a view com um ImageRenderer novo, na escala 1 e com a largura proposta, como o
// DynamicTypeTests: uma view que não cabe na largura proposta sai mais larga que ela. Como o Dynamic Type
// de verdade só existe no simulador, estes testes moram no app.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs) xcodebuild -project apple/HexGym.xcodeproj -scheme HexGym \
//     -destination id=<udid> -derivedDataPath apple/DerivedData -parallel-testing-enabled NO \
//     -only-testing:HexGymTests/SetRowLayoutTests test

import HexDesign
import SwiftUI
import Testing
@testable import HexGym

@Suite @MainActor struct SetRowLayoutTests {
  // A largura de dentro de um cartão num iPhone estreito: a tela de 375 pt menos as margens da tela e do
  // cartão, com folga.
  static let card: CGFloat = 300
  static let sides = ["Esquerda", "Direita"]

  // A linha "0:30" da prancha lateral, do lado pedido, como o WorkoutScreenModel monta.
  static func row(_ side: String) -> WorkoutRow {
    WorkoutRow(ref: WorkoutRef(entry: 0, set: 0), number: "1", warmup: false, side: side, sideNames: sides, line: "0:30",
               done: false, current: true, spoken: "Série 1 (\(side)), 30 segundos", markLabel: "Série 1 (\(side)) concluída",
               mark: WorkoutSetMark(entry: 0, set: 0, done: true))
  }

  // O tamanho, em pontos, da view desenhada no tamanho de texto e na largura proposta (nil: a ideal).
  func size(_ view: some View, _ type: DynamicTypeSize, width: CGFloat? = nil) -> CGSize {
    let renderer = ImageRenderer(content: view.environment(\.dynamicTypeSize, type))
    renderer.proposedSize = ProposedViewSize(width: width, height: nil)
    renderer.scale = 1
    guard let image = renderer.cgImage else {
      Issue.record("o ImageRenderer não desenhou em \(type)")
      return .zero
    }
    return CGSize(width: image.width, height: image.height)
  }

  @Test func aSideRowNeverGrowsWiderThanTheCard() {                        // achado 1 do QA do PR #162
    for type in [DynamicTypeSize.large, .xxxLarge, .accessibility1, .accessibility3, .accessibility5] {
      for side in Self.sides {
        let width = size(SetRow(row: Self.row(side), select: {}, mark: {}), type, width: Self.card).width
        #expect(width <= Self.card, "\(side) em \(type): \(width) pt")
      }
    }
  }

  @Test func theTimeStaysOnOneLineInAX5() {                               // achado 1 do QA do PR #162
    // Com a pílula ao lado em AX5, o "0:30" ficava sem espaço e quebrava em "0:", "3" e "0". Com ela
    // embaixo, a linha tem a altura de uma linha do tempo mais a pílula, e não a de três linhas do tempo.
    let line = size(Text(verbatim: "0:30").font(.body.weight(.semibold)).monospacedDigit().fixedSize(), .accessibility5).height
    for side in Self.sides {
      let pill = size(SideTag(side: side), .accessibility5).height
      let row = size(SetRow(row: Self.row(side), select: {}, mark: {}), .accessibility5, width: Self.card).height
      #expect(row < 1.5 * line + pill + 4 * HexSpacing.xs, "\(side): linha \(row) pt, tempo \(line) pt, pílula \(pill) pt")
    }
  }

  // A marca de feita da série do painel encostava no contorno em AX3 (nota do QA da rodada 2 do PR #162,
  // conferida na Task 9, issue #138): o círculo cresce com o texto e passava dos 44 pt do alvo. Agora ele
  // tem sempre a folga de cada lado, e no tamanho padrão o alvo continua com os 44 pt.
  @Test func theMarkKeepsItsMarginInsideTheOutlineInAX3AndAX5() {         // terceiro comentário da issue #138
    for type in [DynamicTypeSize.large, .accessibility3, .accessibility5] {
      for done in [false, true] {
        let glyph = size(Image(systemName: done ? "checkmark.circle.fill" : "circle").font(.title2), type)
        let mark = size(Toggle(isOn: .constant(done)) { Text(verbatim: "Série 1 concluída") }.toggleStyle(SetMarkStyle()), type)
        #expect(mark.width >= glyph.width + 2 * SetMarkStyle.inset, "\(type): marca \(mark.width) pt, círculo \(glyph.width) pt")
        #expect(mark.height >= glyph.height + 2 * SetMarkStyle.inset, "\(type): marca \(mark.height) pt, círculo \(glyph.height) pt")
        #expect(mark.width >= HexTarget.minimum); #expect(mark.height >= HexTarget.minimum)
        if type == .large { #expect(mark.width == HexTarget.minimum, "no tamanho padrão, o alvo continua com 44 pt") }
      }
    }
  }

  @Test func bothPillsOfAPairHaveTheWidthOfTheLongerWord() {               // achado 3 do QA do PR #162
    let left = size(SideTag(side: "Esquerda", names: Self.sides), .large).width
    let right = size(SideTag(side: "Direita", names: Self.sides), .large).width
    #expect(left == right)
    // Sem as palavras por baixo, a "Direita" é mais estreita: a largura igual vem delas.
    #expect(size(SideTag(side: "Direita"), .large).width < right)
    // E a SetRow passa as palavras à pílula: na largura ideal, a linha "0:30" da esquerda e a da direita
    // só diferem na pílula, e as duas saem com a mesma largura (achado 1 do QA da rodada 2 do PR #162).
    let leftRow = size(SetRow(row: Self.row("Esquerda"), select: {}, mark: {}), .large).width
    let rightRow = size(SetRow(row: Self.row("Direita"), select: {}, mark: {}), .large).width
    #expect(leftRow == rightRow, "Esquerda \(leftRow) pt, Direita \(rightRow) pt")
  }
}
