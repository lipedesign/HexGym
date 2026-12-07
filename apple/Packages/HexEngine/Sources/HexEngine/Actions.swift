// As ações sobre o documento e as leituras das telas (Task 5 do plano da fase 2), do actions.js. Toda
// a regra fica no JS do openGym (seção 8.2 do design doc): o rascunho, a mudança e o carimbo do
// update() do store/useStore.js, os limites e o que conta como inválido. O Swift só codifica a ação
// no JSON que o actions.js espera e decodifica a resposta nestes modelos pequenos. Uma ação inválida
// volta como EngineError.javaScript("TypeError: …"), e o documento dentro do motor fica como estava.

import Foundation

// Um valor JSON qualquer, com o mesmo conteúdo na volta. Um objeto passa por um dicionário e volta
// com as chaves em outra ordem; por isso o RoutineSnapshot guarda o texto, e não um destes.
public enum JSONValue: Codable, Equatable, Hashable, Sendable {
  case null, bool(Bool), number(Double), string(String), array([JSONValue]), object([String: JSONValue])

  public init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if c.decodeNil() { self = .null }
    else if let v = try? c.decode(Bool.self) { self = .bool(v) }
    else if let v = try? c.decode(Double.self) { self = .number(v) }
    else if let v = try? c.decode(String.self) { self = .string(v) }
    else if let v = try? c.decode([JSONValue].self) { self = .array(v) }
    else { self = .object(try c.decode([String: JSONValue].self)) }
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.singleValueContainer()
    switch self {
    case .null: try c.encodeNil()
    case .bool(let v): try c.encode(v)
    // Um número inteiro sai sem ".0", como o JSON do motor: o índice e as posições do snapshot
    // precisam voltar inteiros (o restoreRoutine confere com Number.isInteger).
    case .number(let v):
      if v.rounded() == v, abs(v) < 9_007_199_254_740_992 { try c.encode(Int64(v)) } else { try c.encode(v) }
    case .string(let v): try c.encode(v)
    case .array(let v): try c.encode(v)
    case .object(let v): try c.encode(v)
    }
  }
}

// O snapshot que o routine.delete devolve (o routineSnapshot do openGym, com as marcas do
// undoMarks), para o restoreRoutine de depois. Guarda o texto JSON como o motor escreveu, e o apply
// devolve esse texto igual no desfazer: a rotina volta com as chaves na ordem de antes, e o
// documento fica igual byte a byte ao de antes de apagar, menos os carimbos (issue #117). O Swift
// não lê o snapshot.
public struct RoutineSnapshot: Codable, Equatable, Sendable {
  // O texto JSON do snapshot, um objeto.
  public let json: Data

  // O snapshot da resposta do apply, { changed, result: { snapshot } }, nos bytes do texto, sem
  // passar por um dicionário (JSONText). Confia numa resposta que o JSONDecoder já validou, como o
  // apply faz antes, e não confere a gramática do que vai dentro do snapshot.
  init(response: Data) throws {
    guard let json = JSONText.value(at: ["result", "snapshot"], in: response), json.first == UInt8(ascii: "{")
    else { throw EngineError.javaScript("HexEngine: a resposta do apply não traz o snapshot como objeto") }
    self.json = json
  }

  // Um snapshot montado à mão, como nos testes, no texto do JSONEncoder.
  public init(_ value: JSONValue) throws { json = try JSONEncoder().encode(value) }

  // O Codable passa pelo JSONValue, sem a ordem das chaves. O apply não usa este caminho: lê o
  // texto do snapshot direto da resposta do motor e manda o texto de volta (EngineAction.text).
  public init(from decoder: Decoder) throws { json = try JSONEncoder().encode(JSONValue(from: decoder)) }
  public func encode(to encoder: Encoder) throws { try JSONDecoder().decode(JSONValue.self, from: json).encode(to: encoder) }
}

// Os campos que o slot.update muda; nil fica de fora do JSON e não muda nada. Os limites são do
// actions.js (séries de 1 a 20, repetições de 1 a 100, o repsMin até as repetições, segundos de 1 a
// 3.600, carga de 0 a 1.000 na unidade do perfil, nota até 500 letras, modo reps ou time).
public struct SlotFields: Codable, Equatable, Sendable {
  public var sets, reps, repsMin: Int?
  public var weight: Double?
  public var sec: Int?
  public var mode: String?
  public var note: String?

  public init(sets: Int? = nil, reps: Int? = nil, repsMin: Int? = nil, weight: Double? = nil, sec: Int? = nil,
              mode: String? = nil, note: String? = nil) {
    (self.sets, self.reps, self.repsMin, self.weight, self.sec, self.mode, self.note) = (sets, reps, repsMin, weight, sec, mode, note)
  }
}

// Um ajuste do documento. O tema, a cor e o idioma não estão aqui de propósito: o HexGym nunca grava
// os três (seção 8.12 e escolha 4 do plano). O weighIn (pesar antes do treino) e o bwDaily (o valor do
// dia com várias pesagens: "first", "avg" ou "last") são da Task 1 da frente B da fase 5; trocar o
// bwDaily refaz o valor de cada dia. O measureUnit (a unidade das medidas de comprimento: "cm", "in", ou
// nil para seguir o kg ou lb do peso) é da Task 2 e não converte nada guardado.
public enum SettingChange: Encodable, Equatable, Sendable {
  case unit(String), body(String), weekStart(Int), restSec(Int), effort(String), weighIn(Bool), bwDaily(String)
  // Os da Task 3 da frente B da fase 5: a métrica do mapa de atividade ("time" ou "vol"), a fórmula do
  // 1RM (uma do FORMULAS do onerm.js ou "weighted") e o modelo do equilíbrio estrutural (um id do
  // TEMPLATES).
  case heatmapMetric(String), oneRmFormula(String), balanceTemplate(String)
  case measureUnit(String?)

  // A chave do documento e o valor, como o settings.set do actions.js recebe.
  var key: String {
    switch self {
    case .unit: "unit"
    case .body: "body"
    case .weekStart: "weekStart"
    case .restSec: "restSec"
    case .effort: "effort"
    case .weighIn: "weighIn"
    case .bwDaily: "bwDaily"
    case .heatmapMetric: "heatmapMetric"
    case .oneRmFormula: "oneRmFormula"
    case .balanceTemplate: "balanceTemplate"
    case .measureUnit: "measureUnit"
    }
  }

  var value: JSONValue {
    switch self {
    case .unit(let v), .body(let v), .effort(let v), .bwDaily(let v), .heatmapMetric(let v), .oneRmFormula(let v), .balanceTemplate(let v):
      .string(v)
    case .weekStart(let v), .restSec(let v): .number(Double(v))
    case .weighIn(let v): .bool(v)
    case .measureUnit(let v): v.map(JSONValue.string) ?? .null
    }
  }

  private enum Keys: String, CodingKey { case key, value }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    try c.encode(key, forKey: .key)
    try c.encode(value, forKey: .value)
  }
}

// Uma ação, no JSON do actions.js: { "type": "routine.create", "name": … } e assim por diante.
public enum EngineAction: Encodable, Sendable {
  case createRoutine(name: String)
  case renameRoutine(id: String, name: String)
  case setRoutineGlyph(id: String, glyph: String)
  case duplicateRoutine(id: String)
  case moveRoutine(from: Int, to: Int)
  case deleteRoutine(id: String)
  case restoreRoutine(snapshot: RoutineSnapshot)
  case addExercises(routineID: String, exerciseIDs: [String], at: Int?)
  case removeSlot(routineID: String, index: Int)
  case moveSlot(routineID: String, from: Int, to: Int)
  case replaceSlot(routineID: String, index: Int, exerciseID: String)
  case superset(routineID: String, index: Int)
  case unsuperset(routineID: String, index: Int)
  case updateSlot(routineID: String, index: Int, fields: SlotFields)
  case setWeekDay(day: Int, routineIDs: [String])
  case loadStarterPlan(id: String)
  case setSetting(SettingChange)
  case toggleFavourite(id: String)
  // Apaga o treino da chave (a do histórico, Workouts.swift) pelo sameWorkout do openGym, sem levar
  // junto outro treino antigo sem id. Uma chave que não existe volta como o TypeError do motor.
  case deleteWorkout(key: String)
  // As pesagens (Task 1 da frente B da fase 5, weight.js e actions.js), com o peso na unidade do
  // perfil, arredondado a 0,1 pelo motor, e o dia local "2026-12-07", até hoje. A pesagem nova leva o
  // id que o app gera; sem hora (at nil), o motor usa a do openGym (agora para hoje; num dia passado, a
  // da primeira pesagem dele, ou 08:00). Uma pesagem no mesmo dia e na mesma hora de outra corrige a
  // que existe, e o id do resultado é o dela.
  case addWeighIn(day: String, at: String?, weight: Double, id: String)
  case editWeighIn(day: String, id: String, to: WeighInChange)
  // O resultado traz o undo para o restoreWeighIn.
  case removeWeighIn(day: String, id: String)
  case restoreWeighIn(undo: WeighInUndo)
  // A meta de peso, ou nil para tirar.
  case setWeightGoal(Double?)
  // O corredor do ritmo semanal, ou nil para tirar.
  case setRateGoal(RateGoal?)
  // O peso do corpo do treino em andamento, o que a pessoa digitou na folha antes do treino, ou nil
  // com "Pular". Sem treino em andamento, volta como o TypeError do motor.
  case setWorkoutBw(Double?)
  // As medidas (Task 2 da frente B da fase 5, measure.js e actions.js). Salvar a medição do dia local
  // ("2026-12-07", até hoje): sem from, uma medição nova; com from, a edição da medição daquele dia,
  // que pode mudar a data. Uma data que já tem outra medição volta como o TypeError do motor, com o
  // texto do openGym. Os valores vêm na unidade de mostrar de cada medida, pela chave ("waist",
  // "other:<id>", "bpSys"); nil tira o campo, e a chave que não veio fica como estava. A nota nil tira a
  // nota.
  case saveMeasurement(day: String, from: String?, values: [String: Double?], note: String?)
  case deleteMeasurement(day: String)
  // Liga ou desliga uma medida do openGym, a pressão arterial inteira ("pair:bp", as três chaves do
  // par) ou um campo próprio ("other:<id>").
  case setMeasurementField(key: String, enabled: Bool)
  // Os campos próprios, com o id que o app gera e a unidade ("cm", "in", "%", "kg", "lb" ou "none"). Um
  // nome vazio, de mais de 60 letras ou repetido volta como o TypeError do motor. Com valores gravados,
  // a unidade só troca dentro do mesmo tipo. Apagar tira o campo e os valores dele.
  case addCustomMeasurement(id: String, name: String, unit: String)
  case renameCustomMeasurement(id: String, name: String)
  case setCustomMeasurementUnit(id: String, unit: String)
  case deleteCustomMeasurement(id: String)
  // Os programas e o rodízio (plans.js e Plans.swift, Task 1 do plano da fase 5C). O n de uma semana vai
  // de 1 ao número de semanas; as semanas de um programa, de 1 a 16; o rpe da semana fica em RPE, de 6
  // a 10, ou nil; as chaves dos targets são as do ProgrammeDetail.Target.key; o bump do programmeRepeat
  // é 0 ("Repetir") ou 2,5 ("Outra vez, um pouco mais pesado"). O programmeNew e o programmeStarter
  // devolvem o id do programa novo no ActionOutcome, e o programmeStarter, quantas rotinas entraram.
  case programmeNew(name: String, weeks: Int)
  case programmeRename(id: String, name: String)
  case programmeWeeks(id: String, weeks: Int)
  case programmeUseCurrentPlan(id: String)
  case programmeWeek(id: String, n: Int, deload: Bool, rpe: Double?, targets: [String: WeekTarget])
  case programmeCopyWeek(id: String, n: Int)
  case programmeDelete(id: String)
  case programmeStarter(starterID: String)
  case programmeStart(id: String)
  case programmePause, programmeResume, programmeEnd
  case programmeRepeat(bump: Double)
  case scheduleMode(ScheduleMode)
  // As rotinas e os dias de descanso ("rest"), na ordem. A lista vazia para a passada e fica no rodízio.
  case rotationSave([String])
  case rotationStart, rotationStop, rotationRestart
  // Os números (Task 3 da frente B da fase 5). O overrideBalance troca o exercício de um papel do modelo
  // do perfil, e nil volta ao do modelo. O setStreakRule vale da semana de today em diante ("2026-12-07";
  // nil é o dia do now). O setCardioGoals grava as metas semanais de cardio, a primeira em destaque.
  case overrideBalance(roleId: String, exerciseId: String?)
  case setStreakRule(rule: String, today: String?)
  case setCardioGoals([CardioGoal])
  // Os desafios, os módulos e o lembrete (motivation.js e Motivation.swift, Task 2 do plano da fase 5C).
  // O month é o "AAAA-MM" da leitura challenges(now:), até o mês de agora: o challengesSync guarda os
  // desafios do mês na primeira vez e os feitos novos (só onde o cartão aparece), e o challengesHide
  // esconde o cartão até o mês seguinte. O moduleSet recebe um id dos módulos do openGym (outro é
  // TypeError) e o modulePreset, training, body ou all. O reminderSet grava o lembrete inteiro, com a hora
  // em "HH:MM".
  case challengesSync(month: String)
  case challengesHide(month: String)
  case moduleSet(id: String, on: Bool)
  case modulePreset(String)
  case reminderSet(on: Bool, time: String, nudge: Bool, tone: NudgeTone)

  private enum Keys: String, CodingKey {
    case type, name, id, glyph, from, to, snapshot, routineId, roleId, exerciseIds, at, index, exerciseId, fields, day, routineIds, planId
    case key, value
    case weeks, n, deload, rpe, targets, starterId, bump, mode, sequence
    case d, w, undo, targetW, rateGoal, bw
    case rule, today, goals
    case values, note, enabled, unit
    case month, on, preset, time, nudge, tone
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    func type(_ name: String) throws { try c.encode(name, forKey: .type) }
    switch self {
    case .createRoutine(let name):
      try type("routine.create"); try c.encode(name, forKey: .name)
    case .renameRoutine(let id, let name):
      try type("routine.rename"); try c.encode(id, forKey: .id); try c.encode(name, forKey: .name)
    case .setRoutineGlyph(let id, let glyph):
      try type("routine.glyph"); try c.encode(id, forKey: .id); try c.encode(glyph, forKey: .glyph)
    case .duplicateRoutine(let id):
      try type("routine.duplicate"); try c.encode(id, forKey: .id)
    case .moveRoutine(let from, let to):
      try type("routine.move"); try c.encode(from, forKey: .from); try c.encode(to, forKey: .to)
    case .deleteRoutine(let id):
      try type("routine.delete"); try c.encode(id, forKey: .id)
    case .restoreRoutine(let snapshot):
      try type("routine.restore"); try c.encode(snapshot, forKey: .snapshot)
    case .addExercises(let routineID, let exerciseIDs, let at):
      try type("slot.add"); try c.encode(routineID, forKey: .routineId); try c.encode(exerciseIDs, forKey: .exerciseIds)
      try c.encodeIfPresent(at, forKey: .at)
    case .removeSlot(let routineID, let index):
      try type("slot.remove"); try c.encode(routineID, forKey: .routineId); try c.encode(index, forKey: .index)
    case .moveSlot(let routineID, let from, let to):
      try type("slot.move"); try c.encode(routineID, forKey: .routineId); try c.encode(from, forKey: .from); try c.encode(to, forKey: .to)
    case .replaceSlot(let routineID, let index, let exerciseID):
      try type("slot.replace"); try c.encode(routineID, forKey: .routineId); try c.encode(index, forKey: .index)
      try c.encode(exerciseID, forKey: .exerciseId)
    case .superset(let routineID, let index):
      try type("slot.superset"); try c.encode(routineID, forKey: .routineId); try c.encode(index, forKey: .index)
    case .unsuperset(let routineID, let index):
      try type("slot.unsuperset"); try c.encode(routineID, forKey: .routineId); try c.encode(index, forKey: .index)
    case .updateSlot(let routineID, let index, let fields):
      try type("slot.update"); try c.encode(routineID, forKey: .routineId); try c.encode(index, forKey: .index)
      try c.encode(fields, forKey: .fields)
    case .setWeekDay(let day, let routineIDs):
      try type("week.set"); try c.encode(day, forKey: .day); try c.encode(routineIDs, forKey: .routineIds)
    case .loadStarterPlan(let id):
      try type("plan.starter"); try c.encode(id, forKey: .planId)
    case .setSetting(let change):
      try type("settings.set"); try c.encode(change.key, forKey: .key); try c.encode(change.value, forKey: .value)
    case .toggleFavourite(let id):
      try type("favourite.toggle"); try c.encode(id, forKey: .id)
    case .deleteWorkout(let key):
      try type("workout.delete"); try c.encode(key, forKey: .key)
    // Os nil vão como null: o motor confere que a chave veio.
    case .addWeighIn(let day, let at, let weight, let id):
      try type("weighIn.add"); try c.encode(day, forKey: .d); try c.encode(at, forKey: .at); try c.encode(weight, forKey: .w)
      try c.encode(id, forKey: .id)
    case .editWeighIn(let day, let id, let to):
      try type("weighIn.edit"); try c.encode(day, forKey: .d); try c.encode(id, forKey: .id); try c.encode(to, forKey: .to)
    case .removeWeighIn(let day, let id):
      try type("weighIn.remove"); try c.encode(day, forKey: .d); try c.encode(id, forKey: .id)
    case .restoreWeighIn(let undo):
      try type("weighIn.restore"); try c.encode(undo, forKey: .undo)
    case .setWeightGoal(let weight):
      try type("goal.set"); try c.encode(weight, forKey: .targetW)
    case .setRateGoal(let goal):
      try type("rateGoal.set"); try c.encode(goal, forKey: .rateGoal)
    case .setWorkoutBw(let weight):
      try type("workoutBw.set"); try c.encode(weight, forKey: .bw)
    case .saveMeasurement(let day, let from, let values, let note):
      try type("measurement.save"); try c.encode(day, forKey: .d); try c.encode(from, forKey: .from)
      try c.encode(values.mapValues { $0.map(JSONValue.number) ?? .null }, forKey: .values); try c.encode(note, forKey: .note)
    case .deleteMeasurement(let day):
      try type("measurement.delete"); try c.encode(day, forKey: .d)
    case .setMeasurementField(let key, let enabled):
      try type("measurementField.set"); try c.encode(key, forKey: .key); try c.encode(enabled, forKey: .enabled)
    case .addCustomMeasurement(let id, let name, let unit):
      try type("customMeasurement.add"); try c.encode(id, forKey: .id); try c.encode(name, forKey: .name); try c.encode(unit, forKey: .unit)
    case .renameCustomMeasurement(let id, let name):
      try type("customMeasurement.rename"); try c.encode(id, forKey: .id); try c.encode(name, forKey: .name)
    case .setCustomMeasurementUnit(let id, let unit):
      try type("customMeasurement.setUnit"); try c.encode(id, forKey: .id); try c.encode(unit, forKey: .unit)
    case .deleteCustomMeasurement(let id):
      try type("customMeasurement.delete"); try c.encode(id, forKey: .id)
    case .programmeNew(let name, let weeks):
      try type("programme.new"); try c.encode(name, forKey: .name); try c.encode(weeks, forKey: .weeks)
    case .programmeRename(let id, let name):
      try type("programme.rename"); try c.encode(id, forKey: .id); try c.encode(name, forKey: .name)
    case .programmeWeeks(let id, let weeks):
      try type("programme.weeks"); try c.encode(id, forKey: .id); try c.encode(weeks, forKey: .weeks)
    case .programmeUseCurrentPlan(let id):
      try type("programme.useCurrentPlan"); try c.encode(id, forKey: .id)
    case .programmeWeek(let id, let n, let deload, let rpe, let targets):
      try type("programme.week"); try c.encode(id, forKey: .id); try c.encode(n, forKey: .n); try c.encode(deload, forKey: .deload)
      if let rpe { try c.encode(rpe, forKey: .rpe) } else { try c.encodeNil(forKey: .rpe) }
      try c.encode(targets, forKey: .targets)
    case .programmeCopyWeek(let id, let n):
      try type("programme.copyWeek"); try c.encode(id, forKey: .id); try c.encode(n, forKey: .n)
    case .programmeDelete(let id):
      try type("programme.delete"); try c.encode(id, forKey: .id)
    case .programmeStarter(let starterID):
      try type("programme.starter"); try c.encode(starterID, forKey: .starterId)
    case .programmeStart(let id):
      try type("programme.start"); try c.encode(id, forKey: .id)
    case .programmePause:
      try type("programme.pause")
    case .programmeResume:
      try type("programme.resume")
    case .programmeEnd:
      try type("programme.end")
    case .programmeRepeat(let bump):
      try type("programme.repeat"); try c.encode(bump, forKey: .bump)
    case .scheduleMode(let mode):
      try type("schedule.mode"); try c.encode(mode, forKey: .mode)
    case .rotationSave(let sequence):
      try type("rotation.save"); try c.encode(sequence, forKey: .sequence)
    case .rotationStart:
      try type("rotation.start")
    case .rotationStop:
      try type("rotation.stop")
    case .rotationRestart:
      try type("rotation.restart")
    // O exerciseId nil vai como null: o motor confere que a chave veio.
    case .overrideBalance(let roleID, let exerciseID):
      try type("balance.override"); try c.encode(roleID, forKey: .roleId)
      try c.encode(exerciseID, forKey: .exerciseId)
    case .setStreakRule(let rule, let today):
      try type("streakRule.set"); try c.encode(rule, forKey: .rule); try c.encodeIfPresent(today, forKey: .today)
    case .setCardioGoals(let goals):
      try type("cardioGoals.set"); try c.encode(goals, forKey: .goals)
    case .challengesSync(let month):
      try type("challenges.sync"); try c.encode(month, forKey: .month)
    case .challengesHide(let month):
      try type("challenges.hide"); try c.encode(month, forKey: .month)
    case .moduleSet(let id, let on):
      try type("module.set"); try c.encode(id, forKey: .id); try c.encode(on, forKey: .on)
    case .modulePreset(let preset):
      try type("module.preset"); try c.encode(preset, forKey: .preset)
    case .reminderSet(let on, let time, let nudge, let tone):
      try type("reminder.set"); try c.encode(on, forKey: .on); try c.encode(time, forKey: .time); try c.encode(nudge, forKey: .nudge)
      try c.encode(tone, forKey: .tone)
    }
  }

  // O texto JSON que o apply manda ao motor. Os dois desfazer levam o texto do motor colado como
  // está (o snapshot da rotina e o undo da pesagem), porque o JSONEncoder o passaria por um dicionário
  // e trocaria a ordem das chaves; as outras ações não levam objeto do motor, e vão pelo JSONEncoder.
  func text() throws -> Data {
    switch self {
    case .restoreRoutine(let snapshot):
      return Data(#"{"type":"routine.restore","snapshot":"#.utf8) + snapshot.json + Data("}".utf8)
    case .restoreWeighIn(let undo):
      return Data(#"{"type":"weighIn.restore","undo":"#.utf8) + undo.json + Data("}".utf8)
    default:
      return try JSONEncoder().encode(self)
    }
  }
}

// O que a ação devolveu. O JS manda { changed, result: { id?, snapshot?, routines?, undo? } }; o
// Decodable lê o result por dentro e deixa plano.
public struct ActionOutcome: Decodable, Equatable, Sendable {
  public let changed: Bool
  public let id: String?
  // O apply troca o snapshot decodificado pelo texto dele na resposta (RoutineSnapshot(response:)).
  public internal(set) var snapshot: RoutineSnapshot?
  public let routines: Int?
  // O desfazer do removeWeighIn, que o apply também troca pelo texto da resposta.
  public internal(set) var undo: WeighInUndo?

  private enum Keys: String, CodingKey { case changed, result }
  private enum ResultKeys: String, CodingKey { case id, snapshot, routines, undo }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    changed = try c.decode(Bool.self, forKey: .changed)
    let r = try c.nestedContainer(keyedBy: ResultKeys.self, forKey: .result)
    id = try r.decodeIfPresent(String.self, forKey: .id)
    snapshot = try r.decodeIfPresent(RoutineSnapshot.self, forKey: .snapshot)
    routines = try r.decodeIfPresent(Int.self, forKey: .routines)
    undo = try r.decodeIfPresent(WeighInUndo.self, forKey: .undo)
  }
}

// Uma rotina para as telas: o glyph pelo glyphStr do openGym (um emoji antigo passa como está), os
// exercícios, a carga de cada grupo muscular e os dias da semana, na ordem do perfil.
public struct RoutineSummary: Codable, Hashable, Identifiable, Sendable {
  public let id: String, name: String, glyph: String, slots: [SlotSummary], muscles: [String: Double], days: [Int]
}

// Um exercício da rotina. O known é false num exercício que não existe mais, com o nome "Exercício
// desconhecido"; o increment é o passo da carga na unidade do perfil. O target é o resumo da linha do
// editor: o alvo inteiro, como o da tela do treino ("3 × 16-20 · 10 kg · 8-10/lado", issue #163).
public struct SlotSummary: Codable, Hashable, Sendable {
  public let id: String, name: String, known: Bool, setsReps: String, target: String, increment: Double
  public let repStep: Int         // 2 num exercício por lado (o side do openGym), 1 nos outros
  public let sets: Int?, reps: Int?, repsMin: Int?, weight: Double?, sec: Int?
  public let mode: String?        // reps, time ou cardio (o cardio do openGym só é lido nesta fase)
  public let note: String?, superset: String?
}

// A semana fixa: os sete dias, na ordem do weekStart do perfil (0 domingo, 1 segunda).
public struct WeekPlan: Codable, Equatable, Sendable {
  public struct Day: Codable, Equatable, Sendable { public let day: Int, routineIds: [String] }
  public let weekStart: Int, days: [Day]
}

// Os ajustes do documento. O weighIn e o bwDaily são opcionais, para um JSON de antes deles decodificar
// igual; o motor sempre manda os dois, e sem eles valem os padrões do openGym (o DEF): pesar antes do
// treino ligado (asksWeighIn) e o valor do dia pela primeira pesagem (dailyMode). O measureUnit (Task 2
// da frente B) é a unidade das medidas de comprimento, "cm" ou "in", e nil segue o kg ou lb do peso,
// como o null do DEF.
public struct DocumentSettings: Codable, Equatable, Sendable {
  public let unit: String, body: String, weekStart: Int, restSec: Int, effort: String?
  public var weighIn: Bool? = nil
  public var bwDaily: String? = nil
  // Os da Task 3 da frente B da fase 5: "time" ou "vol", a fórmula do 1RM e o modelo do equilíbrio.
  public var heatmapMetric: String? = nil
  public var oneRmFormula: String? = nil
  public var balanceTemplate: String? = nil
  public var measureUnit: String? = nil

  public var asksWeighIn: Bool { weighIn ?? true }
  public var dailyMode: String { bwDaily ?? "first" }
}

// Um plano pronto: o id, quantos dias ele ocupa e quais (weekdays, o getDay() de cada um, 0 é o domingo,
// na ordem do plano).
public struct StarterPlanOption: Codable, Hashable, Identifiable, Sendable { public let id: String, days: Int, weekdays: [Int] }

extension HexEngine {
  // Roda a ação no documento aberto, com o instante dela em ms para o carimbo.
  public func apply(_ action: EngineAction, now: Date = .now) throws -> ActionOutcome {
    let text = String(decoding: try action.text(), as: UTF8.self)
    let response = try run("apply", [text, (now.timeIntervalSince1970 * 1000).rounded()])
    var outcome: ActionOutcome = try decodedAction(response)
    if outcome.snapshot != nil { outcome.snapshot = try RoutineSnapshot(response: response) }
    if outcome.undo != nil { outcome.undo = try WeighInUndo(response: response) }
    return outcome
  }

  public func routines() throws -> [RoutineSummary] {
    try decodedAction(run("routines", []))
  }

  public func week() throws -> WeekPlan {
    try decodedAction(run("week", []))
  }

  public func settings() throws -> DocumentSettings {
    try decodedAction(run("settings", []))
  }

  public func starterPlans() throws -> [StarterPlanOption] {
    try decodedAction(run("starterPlans", []))
  }

  // Os dias que o plan.starter do plano trocaria de fato no documento aberto, na ordem da semana do
  // perfil: os que têm alguma rotina e ficariam com outra coisa. O motor roda o plano num rascunho e
  // não muda o documento (issue #120). Um plano que não existe dá nil.
  public func starterPlanChanges(_ planID: String) throws -> [Int]? {
    try decodedAction(run("starterPlanChanges", [planID]))
  }

  // A resposta do motor num modelo. Um texto que não decodifica é erro do motor, com o que faltou.
  private func decodedAction<T: Decodable>(_ data: Data) throws -> T {
    do {
      return try JSONDecoder().decode(T.self, from: data)
    } catch {
      throw EngineError.javaScript("HexEngine: a resposta não é um \(T.self): \(error)")
    }
  }
}
