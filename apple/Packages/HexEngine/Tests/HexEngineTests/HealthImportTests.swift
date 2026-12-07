// A importação do Apple Health no motor (Task 5 do plano da frente B da fase 5, issue #27): o
// export.xml com o fuso no texto da data, importado pelo parseBodyweight do openGym 1.4.6 no
// JavaScriptCore, dá o dia e a hora do texto. O caso gravado do engine-cases.mjs compara a mesma
// resposta com a do Node nos três fusos; este teste diz o que ela é.
//
//   DEVELOPER_DIR=$(node scripts/hexgym/xcode.mjs --swift) swift test $(node scripts/hexgym/xcode.mjs --swift-test-flags) \
//     --package-path apple/Packages/HexEngine --filter HealthImportTests

import Foundation
import Testing
@testable import HexEngine

// O mesmo XML do HEALTH_XML de scripts/hexgym/engine-cases.mjs.
private let healthXML = """
<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="pt_BR">
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-15 07:31:00 +0100" startDate="2024-01-15 07:30:00 +0100" endDate="2024-01-15 07:30:00 +0100" value="80.4"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-16 22:31:00 -0300" startDate="2024-01-16 22:30:00 -0300" endDate="2024-01-16 22:30:00 -0300" value="80.1"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Balança" unit="kg" creationDate="2024-01-17 06:11:00 +1300" startDate="2024-01-17 06:10:00 +1300" endDate="2024-01-17 06:10:00 +1300" value="79.8"/>
</HealthData>
"""

// A meia-noite UTC de um dia "2024-01-15", em ms: o new Date(d).getTime() que o finishBodyweight usa
// quando o instante do texto não foi lido.
private func utcMidnight(_ day: String) -> Double {
  var calendar = Calendar(identifier: .gregorian)
  calendar.timeZone = TimeZone(identifier: "UTC")!
  let p = day.split(separator: "-").map { Int($0)! }
  return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))!.timeIntervalSince1970 * 1000
}

@Test func theHealthExportKeepsTheDayAndTimeOfItsText() async throws {
  let engine = try await loaded("pt-BR")
  let args = try JSONSerialization.data(withJSONObject: [healthXML, ["unit": "kg"]] as [Any])
  let reply = try object(await engine.call("frontend/src/lib/import-csv.js#parseBodyweight", json: args))
  let result = try #require(reply["returned"] as? [String: Any])
  #expect(result["kind"] as? String == "bodyweight")
  #expect(result["source"] as? String == "Apple Health")
  let rows = try #require(result["bodyweight"] as? [[String: Any]])
  // O dia e a hora do texto, não os do instante UTC (o dia 16 às 22:30 -0300 já é dia 17 em UTC, e o
  // dia 17 às 06:10 +1300 ainda é dia 16).
  #expect(rows.map { $0["d"] as? String } == ["2024-01-15", "2024-01-16", "2024-01-17"])
  #expect(rows.map { $0["at"] as? String } == ["07:30", "22:30", "06:10"])
  #expect(rows.map { $0["w"] as? Double } == [80.4, 80.1, 79.8])
  // O JavaScriptCore não lê o instante desse texto: o t fica na meia-noite UTC do dia, sem quebrar nada.
  #expect(rows.map { $0["t"] as? Double } == ["2024-01-15", "2024-01-16", "2024-01-17"].map(utcMidnight))
  #expect(result["from"] as? String == "2024-01-15")
  #expect(result["to"] as? String == "2024-01-17")
}
