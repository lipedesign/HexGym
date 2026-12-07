import Foundation

/*
 * The session screen's Overview (left of the set): every exercise with its work sets done, the
 * one on now marked, supersets under one heading. A tap on a row jumps there; that is a move on
 * the watch alone (the phone hears of it with the next set). Tested in OverviewTests.swift.
 */
public struct OverviewRow: Equatable {
    public var index: Int
    public var id: String
    public var name: String
    /// Work sets done and in all (warm-ups not counted, unless the exercise has nothing else).
    public var done: Int
    public var total: Int
    /// The exercise on the set page now.
    public var current: Bool
    /// Every set of it done.
    public var finished: Bool
    /// The first exercise of a superset (two or more neighbours sharing a group): the heading goes above it.
    public var supersetStart: Bool
    /// Part of a superset.
    public var inSuperset: Bool

    // HexGym: inits públicos
    public init(
        index: Int,
        id: String,
        name: String,
        done: Int,
        total: Int,
        current: Bool,
        finished: Bool,
        supersetStart: Bool,
        inSuperset: Bool
    ) {
        self.index = index
        self.id = id
        self.name = name
        self.done = done
        self.total = total
        self.current = current
        self.finished = finished
        self.supersetStart = supersetStart
        self.inSuperset = inSuperset
    }
    // HexGym: fim
}

public enum Overview {
    public static func rows(_ w: ActiveWorkout, current: Int) -> [OverviewRow] {
        let entries = w.entries
        return entries.enumerated().map { i, e in
            let work = e.sets.filter { !$0.warmup }
            let counted = work.isEmpty ? e.sets : work
            let grouped = inSuperset(entries, i)
            let first = grouped && (i == 0 || entries[i - 1].group != e.group)
            return OverviewRow(index: i, id: e.id, name: e.name,
                               done: counted.filter { $0.done }.count, total: counted.count,
                               current: i == current, finished: !e.sets.isEmpty && e.sets.allSatisfy { $0.done },
                               supersetStart: first, inSuperset: grouped)
        }
    }

    /// Whether exercise `i` is in a superset: a group shared with a neighbour (a group of one is not).
    public static func inSuperset(_ entries: [Entry], _ i: Int) -> Bool {
        guard entries.indices.contains(i), let g = entries[i].group else { return false }
        return (i > 0 && entries[i - 1].group == g) || (i + 1 < entries.count && entries[i + 1].group == g)
    }

    /// The other exercises of `i`'s superset, in order: the set page names them.
    public static func partners(_ entries: [Entry], _ i: Int) -> [String] {
        guard inSuperset(entries, i), let g = entries[i].group else { return [] }
        var lo = i, hi = i
        while lo > 0 && entries[lo - 1].group == g { lo -= 1 }
        while hi + 1 < entries.count && entries[hi + 1].group == g { hi += 1 }
        return (lo...hi).filter { $0 != i }.map { entries[$0].name }
    }

    /// Past the last exercise: every set is done or passed over, the Overview's Finish is next.
    public static func atEnd(_ s: SessionState) -> Bool {
        guard let w = s.workout else { return false }
        return s.entryIndex >= w.entries.count
    }
}
