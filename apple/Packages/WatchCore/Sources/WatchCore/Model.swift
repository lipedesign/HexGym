import Foundation

/*
 * What the phone sends the watch (frontend lib/watch-sync.js buildSnapshot), as the watch reads
 * it. Plain data, no media. Every field the phone may leave out is optional, so an older or a
 * newer phone never makes the watch fail to read a snapshot.
 */

public struct Snapshot: Codable, Equatable {
    public var v: Int
    public var unit: String?
    public var restSec: Double?
    public var active: ActiveWorkout?
    public var ready: Ready?
    public var settings: WatchSettings?
    /// Apple Health sync ids of workouts deleted in openGym ("opengym-w-<id>", newest first): the
    /// watch takes out the copies it saved itself, which the phone may not delete.
    public var healthGone: [String]?
    /// Workouts discarded on the phone lately (their ids): one of these that leaves the snapshot
    /// was not finished, so the watch drops its Apple Health workout instead of saving it (#776).
    public var discarded: [String]?
    /// The ids of this watch's events the phone has applied lately (1.4.5): the outbox lets go of
    /// them, and the watch's own copy of a set it ticked gives way to the phone's.
    public var acked: [String]?
    /// The phone's clock when it made this snapshot (ms, protocol 2): from a snapshot that came as
    /// a message, the watch works out how far its own clock is off the phone's (ClockOffset).
    public var now: Double? = nil
    /// The routines file this snapshot goes with (lib/watch-routines-file.js): `ready.others` is only
    /// what fitted the size limit, the file has all of them. None from an older phone.
    public var routinesHash: String? = nil

    // HexGym: inits públicos
    public init(
        v: Int,
        unit: String? = nil,
        restSec: Double? = nil,
        active: ActiveWorkout? = nil,
        ready: Ready? = nil,
        settings: WatchSettings? = nil,
        healthGone: [String]? = nil,
        discarded: [String]? = nil,
        acked: [String]? = nil,
        now: Double? = nil,
        routinesHash: String? = nil
    ) {
        self.v = v
        self.unit = unit
        self.restSec = restSec
        self.active = active
        self.ready = ready
        self.settings = settings
        self.healthGone = healthGone
        self.discarded = discarded
        self.acked = acked
        self.now = now
        self.routinesHash = routinesHash
    }
    // HexGym: fim
}

/// The file the phone sends with every routine the watch can start (not archived, by folder).
public struct RoutinesFile: Codable, Equatable {
    public var h: String
    public var others: [ReadySession]

    // HexGym: inits públicos
    public init(h: String, others: [ReadySession]) {
        self.h = h
        self.others = others
    }
    // HexGym: fim
}

/// What the watch can start by itself: today's planned session and a few other routines.
public struct Ready: Codable, Equatable {
    public var today: ReadySession?
    public var others: [ReadySession]

    // HexGym: inits públicos
    public init(today: ReadySession? = nil, others: [ReadySession]) {
        self.today = today
        self.others = others
    }
    // HexGym: fim
}

public struct ReadySession: Codable, Equatable {
    public var routineIds: [String]
    public var name: String
    public var entries: [Entry]
    /// Apple Health's workout type for it (lib/health-connect.js plannedType, #799); none from an older phone.
    public var healthType: String?
    /// Each muscle's name in the app's language, carried into the workout it starts. Older phones never send it.
    public var muscleNames: [String: String]? = nil
    /// The phone's folder for it (Plan, lib/routine-folders.js); none from an older phone or for a routine in no folder.
    public var folder: String? = nil

    // HexGym: inits públicos
    public init(
        routineIds: [String],
        name: String,
        entries: [Entry],
        healthType: String? = nil,
        muscleNames: [String: String]? = nil,
        folder: String? = nil
    ) {
        self.routineIds = routineIds
        self.name = name
        self.entries = entries
        self.healthType = healthType
        self.muscleNames = muscleNames
        self.folder = folder
    }
    // HexGym: fim
}

public struct ActiveWorkout: Codable, Equatable {
    public var id: String?
    public var name: String
    public var unit: String
    public var cur: Int
    public var restSec: Double
    public var rest: RestInfo?
    public var entries: [Entry]
    /// When it started (ms since 1970), for the summary's duration.
    public var start: Double?
    /// Apple Health's workout type for it (#799); none: strength training, as before.
    public var healthType: String?
    /// When it was last worked on on the phone (ms): a set ticked, an edit, the app opened with it
    /// (#904). The forgotten-workout check counts from it as from a set logged here.
    public var activeAt: Double? = nil
    /// Paused on the phone at this moment (ms, #976): the workout clock stands still until it
    /// resumes, when `start` moves on by the pause. Older phones never send it.
    public var pausedAt: Double? = nil
    /// The phone walked out of the gym at this moment (ms) during this workout (forgotten
    /// workouts, 1.4.5): "Looks like you left the gym" at once. Older phones never send it.
    public var leftGymAt: Double? = nil
    /// When the rest last changed on purpose, on either side (ms, the phone's clock, protocol 2):
    /// a start, ±15, a pause or a Skip. The watch follows only a change newer than its own
    /// (RestMath.follow). Older phones never send it, and the old rules hold then.
    public var restAt: Double? = nil
    /// The phone's rest is paused (a circuit's, or the workout's): `restLeft` seconds are left (the
    /// phone timer's `left`, whole seconds, not ms like every time in this snapshot).
    public var restPaused: Bool? = nil
    public var restLeft: Double? = nil
    /// Each muscle's name in the app's language, for the Muscles page. Older phones never send it.
    public var muscleNames: [String: String]? = nil
    /// The workout's own note (the phone's session note, cut at 280), for the Overview's "Add note".
    public var note: String? = nil

    // HexGym: inits públicos
    public init(
        id: String? = nil,
        name: String,
        unit: String,
        cur: Int,
        restSec: Double,
        rest: RestInfo? = nil,
        entries: [Entry],
        start: Double? = nil,
        healthType: String? = nil,
        activeAt: Double? = nil,
        pausedAt: Double? = nil,
        leftGymAt: Double? = nil,
        restAt: Double? = nil,
        restPaused: Bool? = nil,
        restLeft: Double? = nil,
        muscleNames: [String: String]? = nil,
        note: String? = nil
    ) {
        self.id = id
        self.name = name
        self.unit = unit
        self.cur = cur
        self.restSec = restSec
        self.rest = rest
        self.entries = entries
        self.start = start
        self.healthType = healthType
        self.activeAt = activeAt
        self.pausedAt = pausedAt
        self.leftGymAt = leftGymAt
        self.restAt = restAt
        self.restPaused = restPaused
        self.restLeft = restLeft
        self.muscleNames = muscleNames
        self.note = note
    }
    // HexGym: fim
}

public struct RestInfo: Codable, Equatable {
    public var endsAt: Double
    /// The rest's whole length (seconds, the phone timer's `total`), when the phone says.
    public var total: Double? = nil

    // HexGym: inits públicos
    public init(endsAt: Double, total: Double? = nil) {
        self.endsAt = endsAt
        self.total = total
    }
    // HexGym: fim
}

public struct Entry: Codable, Equatable {
    public var id: String
    public var name: String
    /// "reps", "time" (a hold, `sec` per set) or "cardio" (logged on the phone).
    public var mode: String
    public var restSec: Double?
    public var last: String?
    public var sets: [SetRow]
    /// No load of its own: `w` is added weight, shown only when there is some.
    public var bodyweight: Bool?
    /// Unilateral: each set is done one side at a time (`sides`).
    public var perSide: Bool?
    /// A superset: neighbours with the same group are done in turns, the rest after each round.
    public var group: String?
    /// The best set before this workout, for the PRs at the finish.
    public var best: BestSet?
    /// Assisted (a lighter weight is the better one).
    public var assisted: Bool?
    /// The weight step this exercise moves in on the phone (its plates or machine stack).
    public var step: Double?
    /// Its own weight unit, "kg" or "lb", when it is not the workout's (#657): its weights, last
    /// time, best and step are in it, and so is what the watch sends back. None: the workout's.
    public var unit: String?
    /// What it trains, with the phone's weights (1 for a main muscle, less for a helper). Older phones never send it.
    public var muscles: [String: Double]? = nil

    public var isTimed: Bool { mode == "time" }
    public var isCardio: Bool { mode == "cardio" }
    public var isBodyweight: Bool { bodyweight == true }
    /// The unit this exercise's weights are shown and typed in.
    public func weightUnit(_ workoutUnit: String) -> String { unit ?? workoutUnit }
    /// What one of its kilos or pounds is in `workoutUnit`, for a total that mixes exercises.
    public func factor(to workoutUnit: String) -> Double {
        let own = weightUnit(workoutUnit)
        if own == workoutUnit { return 1 }
        return own == "lb" ? 0.45359237 : 1 / 0.45359237
    }

    // HexGym: inits públicos
    public init(
        id: String,
        name: String,
        mode: String,
        restSec: Double? = nil,
        last: String? = nil,
        sets: [SetRow],
        bodyweight: Bool? = nil,
        perSide: Bool? = nil,
        group: String? = nil,
        best: BestSet? = nil,
        assisted: Bool? = nil,
        step: Double? = nil,
        unit: String? = nil,
        muscles: [String: Double]? = nil
    ) {
        self.id = id
        self.name = name
        self.mode = mode
        self.restSec = restSec
        self.last = last
        self.sets = sets
        self.bodyweight = bodyweight
        self.perSide = perSide
        self.group = group
        self.best = best
        self.assisted = assisted
        self.step = step
        self.unit = unit
        self.muscles = muscles
    }
    // HexGym: fim
}

public struct BestSet: Codable, Equatable {
    public var w: Double?
    public var r: Double?
    public var sec: Double?

    // HexGym: inits públicos
    public init(w: Double? = nil, r: Double? = nil, sec: Double? = nil) {
        self.w = w
        self.r = r
        self.sec = sec
    }
    // HexGym: fim
}

/// One side of a per-side set.
public struct SideRow: Codable, Equatable {
    public var w: Double?
    public var r: Double?
    public var done: Bool

    // HexGym: inits públicos
    public init(w: Double? = nil, r: Double? = nil, done: Bool) {
        self.w = w
        self.r = r
        self.done = done
    }
    // HexGym: fim
}

public struct Sides: Codable, Equatable {
    public var L: SideRow
    public var R: SideRow

    public subscript(_ side: String) -> SideRow {
        get { side == "R" ? R : L }
        set { if side == "R" { R = newValue } else { L = newValue } }
    }

    // HexGym: inits públicos
    public init(L: SideRow, R: SideRow) {
        self.L = L
        self.R = R
    }
    // HexGym: fim
}

public struct SetRow: Codable, Equatable {
    public var w: Double?
    public var r: Double?
    public var sec: Double?
    public var done: Bool
    public var warmup: Bool
    /// When it was ticked (ms since 1970), on whichever side ticked it: the later tick wins.
    public var at: Double?
    /// A per-side set's two sides; `done` is both of them.
    public var sides: Sides?
    /// The bands the set is done with, as the phone names them ("Red + Yellow"), shown only.
    public var band: String?
    /// The set's id in the running workout (protocol 2, #1162): events name the set by it, so a set
    /// added or taken out elsewhere never moves a tick onto another set's place.
    public var sid: String? = nil

    /// The side up next on a per-side set ("L", then "R"), or nil.
    public var sideUp: String? {
        guard let s = sides else { return nil }
        if !s.L.done { return "L" }
        if !s.R.done { return "R" }
        return nil
    }

    // HexGym: inits públicos
    public init(
        w: Double? = nil,
        r: Double? = nil,
        sec: Double? = nil,
        done: Bool,
        warmup: Bool,
        at: Double? = nil,
        sides: Sides? = nil,
        band: String? = nil,
        sid: String? = nil
    ) {
        self.w = w
        self.r = r
        self.sec = sec
        self.done = done
        self.warmup = warmup
        self.at = at
        self.sides = sides
        self.band = band
        self.sid = sid
    }
    // HexGym: fim
}

/// The phone's Settings → Apple Watch (frontend lib/watch-settings.js).
public struct WatchSettings: Codable, Equatable {
    /// Apple Health workout session (live heart rate, saved workouts).
    public var health: Bool?
    /// The wrist taps when a rest is over.
    public var restHaptics: Bool?
    /// What the Digital Crown turns first on a set: "reps" or "weight" (older phones).
    public var crown: String?
    /// The app's language ("en", "de", "pt-BR", …): the watch shows its words in it.
    public var lang: String?
    /// Whether a workout started here asks for the body weight first (the phone's check-in).
    public var weighIn: Bool?
    /// The last body weight logged, where the weigh-in's crown starts.
    public var lastBw: Double?
    /// What the watch shows during a workout (Settings → Apple Watch); nil is the default.
    public var show: WatchShow?
    /// The effort the profile logs per set, "rpe" or "rir"; nil: none (no effort tile).
    public var effort: String?
    /// Timed holds start by themselves (the phone's Settings → Workout): rest over, 3-2-1, hold.
    public var autoHolds: Bool?
    /// The app's accent colour ("#rrggbb", the dark theme's) and the ink that reads on it (1.4.5).
    public var accent: String?
    public var onAccent: String?
    /// The phone's Settings → Workout → Forgotten workouts (1.4.5); nil from an older phone.
    public var forgotten: ForgottenSettings?
    /// The Overview may offer "Add note" (the phone applies workoutNote); nil from an older phone.
    public var workoutNote: Bool?
    /// A workout started here asks the daily check-in first (#1535, the phone's "Ask on the watch
    /// too"); nil from an older phone, which never asks.
    public var checkin: Bool? = nil
    /// The newest day answered on the phone (YYYY-MM-DD): today's answered, nothing to ask.
    public var checkinDay: String? = nil

    // HexGym: inits públicos
    public init(
        health: Bool? = nil,
        restHaptics: Bool? = nil,
        crown: String? = nil,
        lang: String? = nil,
        weighIn: Bool? = nil,
        lastBw: Double? = nil,
        show: WatchShow? = nil,
        effort: String? = nil,
        autoHolds: Bool? = nil,
        accent: String? = nil,
        onAccent: String? = nil,
        forgotten: ForgottenSettings? = nil,
        workoutNote: Bool? = nil,
        checkin: Bool? = nil,
        checkinDay: String? = nil
    ) {
        self.health = health
        self.restHaptics = restHaptics
        self.crown = crown
        self.lang = lang
        self.weighIn = weighIn
        self.lastBw = lastBw
        self.show = show
        self.effort = effort
        self.autoHolds = autoHolds
        self.accent = accent
        self.onAccent = onAccent
        self.forgotten = forgotten
        self.workoutNote = workoutNote
        self.checkin = checkin
        self.checkinDay = checkinDay
    }
    // HexGym: fim
}

/// When "Still training?" comes and how long it waits for an answer (lib/forgotten-workout.js).
public struct ForgottenSettings: Codable, Equatable {
    /// Minutes without a set before asking; 0: never asks, never ends by itself.
    public var askMin: Double?
    /// Minutes the question waits before the workout finishes by itself.
    public var graceMin: Double?
    /// Leaving the gym asks at once (the phone's gym reminder, set up and switched on).
    public var leaveGym: Bool?

    // HexGym: inits públicos
    public init(askMin: Double? = nil, graceMin: Double? = nil, leaveGym: Bool? = nil) {
        self.askMin = askMin
        self.graceMin = graceMin
        self.leaveGym = leaveGym
    }
    // HexGym: fim
}

/// What a workout screen shows. Each nil means its default.
public struct WatchShow: Codable, Equatable {
    /// The exercise's animation (on).
    public var clip: Bool?
    /// The heart rate (on).
    public var hr: Bool?
    /// What was lifted last time (on).
    public var last: Bool?
    /// Calories so far (on).
    public var kcal: Bool?
    /// The next exercise on the rest screen (on).
    public var next: Bool?
    /// The heart-rate zones page, from the age in Apple Health (on). Off: the age is not used.
    public var zones: Bool?
    /// The rest as a ring with the countdown ("ring", default) or the countdown alone ("plain").
    public var rest: String?

    public var showClip: Bool { clip ?? true }
    public var showHr: Bool { hr ?? true }
    public var showLast: Bool { last ?? true }
    public var showKcal: Bool { kcal ?? true }
    public var showNext: Bool { next ?? true }
    public var showZones: Bool { zones ?? true }
    public var restRing: Bool { rest != "plain" }

    // HexGym: inits públicos
    public init(
        clip: Bool? = nil,
        hr: Bool? = nil,
        last: Bool? = nil,
        kcal: Bool? = nil,
        next: Bool? = nil,
        zones: Bool? = nil,
        rest: String? = nil
    ) {
        self.clip = clip
        self.hr = hr
        self.last = last
        self.kcal = kcal
        self.next = next
        self.zones = zones
        self.rest = rest
    }
    // HexGym: fim
}
