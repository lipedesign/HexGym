/* Algebra of the merge, checked on generated histories (fast-check, shrinking to the smallest
 * failing case). sync-fuzz.test.js drives whole devices against a server model on fixed seeds;
 * this file asks what any two or three copies must satisfy whatever the transport did, because
 * that is what "nothing is ever lost" rests on when a watch, a phone, a phone that was offline
 * and the server meet in whatever order the network allows:
 *
 *   - the order two copies meet in does not matter (merge(A, B) = merge(B, A)),
 *   - meeting a copy again changes nothing (merge(M, A) = M once M has A in it),
 *   - three copies end up the same whichever pair meets first,
 *   - and every workout and weigh-in logged anywhere is in the result unless a delete of it
 *     came later, with the sets of the device that edited it last.
 *
 * The copies are made the way the store makes them (useStore update: a mutation, then
 * stampChange), from one common base, on clocks that never tie.
 *
 * One known limit (HexGym #176): an entry deleted on one copy and edited on two others, before
 * and after the delete in different fields, comes back with or without the earlier edit depending
 * on the order. The generated histories never reach it (their edits share one field); the fixed
 * tests under "a known limit" pin what each order gives today.
 */
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { mergeStates, stampChange, stampWorkout } from './sync-merge.js'

const clone = o => JSON.parse(JSON.stringify(o))
const EXS = ['bench', 'squat', 'dead', 'row']
const DAYS = ['2026-10-01', '2026-10-02', '2026-10-03']
const base = () => ({
  unit: 'kg', workouts: [
    { id: 'w0', d: '2026-09-30', start: 1000, end: 2000, entries: [{ id: 'bench', sets: [{ w: 60, r: 5 }] }] },
  ], routines: [{ id: 'r0', name: 'Push', ex: [{ id: 'bench', sets: 3 }] }], customEx: [], bodyweight: [{ d: '2026-09-30', w: 80, t: 1 }],
  week: {}, dayPlan: {}, queue: null, restSec: 90, exNotes: {}, favEx: [], gymCards: [], equipProfiles: [], exWeights: {}, barWeights: {}, _ts: 10,
})

// One user action on a copy, as an op the generator can describe and shrink.
const op = fc.oneof(
  fc.record({ k: fc.constant('add'), ex: fc.constantFrom(...EXS), d: fc.constantFrom(...DAYS), w: fc.integer({ min: 20, max: 200 }), r: fc.integer({ min: 1, max: 12 }) }),
  fc.record({ k: fc.constant('set'), pick: fc.nat(), w: fc.integer({ min: 20, max: 200 }), r: fc.integer({ min: 1, max: 12 }) }),
  fc.record({ k: fc.constant('fix'), pick: fc.nat(), w: fc.integer({ min: 20, max: 200 }) }),
  fc.record({ k: fc.constant('del'), pick: fc.nat() }),
  fc.record({ k: fc.constant('weigh'), d: fc.constantFrom(...DAYS), w: fc.integer({ min: 600, max: 1000 }).map(x => x / 10) }),
  fc.record({ k: fc.constant('routine'), sets: fc.integer({ min: 1, max: 6 }) }),
)

// Applies ops on device `dev` (0, 1, 2) and returns the copy. Device clocks interleave (time t on
// device i is 10·t + i) so no two changes ever carry the same stamp.
function play(S0, ops, dev, log) {
  let S = clone(S0)
  ops.forEach((o, i) => {
    const prev = S
    const next = clone(prev)
    const wall = 100000 + (i + 1) * 30 + dev * 10 + dev
    const W = next.workouts
    if (o.k === 'add') {
      const id = `w${dev}-${i}`
      W.push({ id, d: o.d, start: wall - 50, end: wall, entries: [{ id: o.ex, sets: [{ w: o.w, r: o.r }] }] })
      log.push({ dev, k: 'add', id, t: wall })
    } else if ((o.k === 'set' || o.k === 'fix' || o.k === 'del') && W.length) {
      const w = W[o.pick % W.length]
      if (o.k === 'del') { next.workouts = W.filter(x => x !== w); log.push({ dev, k: 'del', id: w.id, t: wall }) }
      else {
        if (o.k === 'set') w.entries[0].sets.push({ w: o.w, r: o.r })
        else w.entries[0].sets[0].w = o.w
        stampWorkout(w, wall)
        log.push({ dev, k: 'edit', id: w.id, t: wall })
      }
    } else if (o.k === 'weigh') {
      next.bodyweight = [...next.bodyweight.filter(b => b.d !== o.d), { d: o.d, w: o.w, t: wall }]
    } else if (o.k === 'routine') {
      next.routines[0].ex[0].sets = o.sets
    } else return
    next._ts = stampChange(prev, next, wall)
    S = next
  })
  return S
}

// What the user sees of a copy: the data, without the bookkeeping that legitimately differs.
const view = S => ({
  workouts: [...(S.workouts || [])].map(w => ({ id: w.id, d: w.d, entries: w.entries })).sort((a, b) => a.id.localeCompare(b.id)),
  bodyweight: [...(S.bodyweight || [])].map(b => ({ d: b.d, w: b.w })).sort((a, b) => a.d.localeCompare(b.d)),
  routines: (S.routines || []).map(r => ({ id: r.id, name: r.name, ex: r.ex })),
})
const merge = (a, b) => mergeStates(clone(a), clone(b))
const RUNS = { numRuns: Number(process.env.PROPERTY_RUNS) || 150 }
const histories = n => fc.array(fc.array(op, { maxLength: 8 }), { minLength: n, maxLength: n })

describe('merging copies of one account', () => {
  it('the order two copies meet in does not matter', () => {
    fc.assert(fc.property(histories(2), ([oa, ob]) => {
      const A = play(base(), oa, 0, []), B = play(base(), ob, 1, [])
      expect(view(merge(A, B))).toEqual(view(merge(B, A)))
    }), RUNS)
  })

  it('meeting a copy a second time changes nothing', () => {
    fc.assert(fc.property(histories(2), ([oa, ob]) => {
      const A = play(base(), oa, 0, []), B = play(base(), ob, 1, [])
      const M = merge(A, B)
      expect(view(merge(M, A))).toEqual(view(M))
      expect(view(merge(B, M))).toEqual(view(M))
      expect(view(merge(A, A))).toEqual(view(A))
    }), RUNS)
  })

  it('watch, phone and server end up the same whichever two meet first', () => {
    fc.assert(fc.property(histories(3), ([oa, ob, oc]) => {
      const [A, B, C] = [oa, ob, oc].map((o, i) => play(base(), o, i, []))
      const left = view(merge(merge(A, B), C))
      expect(view(merge(A, merge(B, C)))).toEqual(left)
      expect(view(merge(merge(C, A), B))).toEqual(left)
    }), RUNS)
  })

  // Found by CI (seed 159381305): one copy deletes w0, one edits it before that, one "edits" it
  // after without changing anything. The empty save re-stamped w0, so it outlived the delete, but
  // with the first copy's sets or the base's depending on which two copies met first.
  it('a save that changed nothing does not bring a deleted workout back with someone else\'s edit', () => {
    const ops = [
      [{ k: 'weigh', d: '2026-10-01', w: 60 }, { k: 'del', pick: 0 }],
      [{ k: 'fix', pick: 0, w: 20 }],
      [{ k: 'routine', sets: 1 }, { k: 'fix', pick: 0, w: 60 }],
    ]
    const [A, B, C] = ops.map((o, i) => play(base(), o, i, []))
    const left = view(merge(merge(A, B), C))
    expect(view(merge(A, merge(B, C)))).toEqual(left)
    expect(view(merge(merge(C, A), B))).toEqual(left)
    expect(left.workouts.find(w => w.id === 'w0')).toBeUndefined()
  })

  // HexGym #159 (seed 1184131091, after 94 cases): the same empty save, reached another way. A
  // deletes w0 at 100060, B sets its first set to 174 at 100041 and then "sets" it to 174 again at
  // 100071, C adds a set at 100052. The second save re-stamped w0 past the delete, and w0 came back
  // with C's sets in two orders and with B's in the third. Now that save is no edit: both versions
  // are older than the delete, and w0 stays deleted whichever two copies meet first.
  it('a second save of the same weight does not outlive a delete either (#159)', () => {
    const ops = [
      [{ k: 'routine', sets: 1 }, { k: 'del', pick: 0 }],
      [{ k: 'fix', pick: 0, w: 174 }, { k: 'fix', pick: 0, w: 174 }],
      [{ k: 'set', pick: 0, w: 20, r: 1 }],
    ]
    const [A, B, C] = ops.map((o, i) => play(base(), o, i, []))
    for (const M of [merge(merge(A, B), C), merge(A, merge(B, C)), merge(merge(C, A), B)]) {
      expect(view(M).workouts.find(w => w.id === 'w0')).toBeUndefined()
      expect(M.deleted.workouts.w0).toBe(100060)
    }
  })

  // A known limit, kept on purpose until HexGym #176 decides it. An entry merged field by field
  // (a workout, a routine) that one copy deletes, one copy edited before the delete and another
  // copy edited after it, in a different field, comes back because of the later edit (an edit made
  // after a delete keeps the entry), but the earlier edit is in it or not depending on which two
  // copies meet first: the delete drops the earlier version, fields and all, when it meets that one
  // first, while the two versions merged first keep the earlier field and the delete can no longer
  // take it out. No rule over the document as it is gives one answer in every order. Every copy
  // still ends up the same once the copies meet (the server's, with a server); only what it holds
  // depends on the order. These tests pin what each order gives today, so a change shows up here.
  // The generated property above cannot reach this: its edits all touch the same field.
  describe('a known limit: deleted on one copy, edited on two others in different fields', () => {
    // One change on a copy, the way useStore update makes it: a mutation, then stampChange.
    const change = (S, wall, fn) => { const next = clone(S); fn(next); next._ts = stampChange(S, next, wall); return next }
    const orders = (A, B, C) => ({ 'AB.C': merge(merge(A, B), C), 'A.BC': merge(A, merge(B, C)), 'CA.B': merge(merge(C, A), B) })

    it('a workout: the watch\'s set before the delete, the iPad\'s note after it', () => {
      const S0 = base()
      // The phone deletes w0 at 100060 (a first change moves its clock there).
      const A = change(change(S0, 100030, s => { s.restSec = 120 }), 100060, s => { s.workouts = s.workouts.filter(w => w.id !== 'w0') })
      // The iPad, offline, writes a note on w0 at 100071, after the delete it never saw.
      const B = change(S0, 100071, s => { const w = s.workouts[0]; w.note = 'felt heavy'; stampWorkout(w, 100071) })
      // The watch, offline, adds a set to w0 at 100052, before the delete it never saw.
      const C = change(S0, 100052, s => { const w = s.workouts[0]; w.entries[0].sets.push({ w: 20, r: 1 }); stampWorkout(w, 100052) })
      const got = Object.fromEntries(Object.entries(orders(A, B, C)).map(([k, M]) => {
        const w = M.workouts.find(x => x.id === 'w0')
        return [k, w && { sets: w.entries[0].sets, note: w.note }]
      }))
      const withSet = { sets: [{ w: 60, r: 5 }, { w: 20, r: 1 }], note: 'felt heavy' }
      expect(got).toEqual({
        'AB.C': withSet,                                                  // B kept w0, then C's sets won by their stamp
        'A.BC': withSet,                                                  // B and C merged first, the delete came too late
        'CA.B': { sets: [{ w: 60, r: 5 }], note: 'felt heavy' },          // the delete dropped C's version, B's came back alone
      })
    })

    it('a routine: its sets changed before the delete, its name after it', () => {
      const S0 = base()
      const A = change(change(S0, 100030, s => { s.restSec = 120 }), 100060, s => { s.routines = s.routines.filter(r => r.id !== 'r0') })
      const B = change(S0, 100071, s => { s.routines[0].name = 'Push A' })
      const C = change(S0, 100052, s => { s.routines[0].ex[0].sets = 5 })
      const got = Object.fromEntries(Object.entries(orders(A, B, C)).map(([k, M]) => [k, view(M).routines]))
      expect(got).toEqual({
        'AB.C': [{ id: 'r0', name: 'Push A', ex: [{ id: 'bench', sets: 5 }] }],
        'A.BC': [{ id: 'r0', name: 'Push A', ex: [{ id: 'bench', sets: 5 }] }],
        'CA.B': [{ id: 'r0', name: 'Push A', ex: [{ id: 'bench', sets: 3 }] }],
      })
    })
  })

  it('nothing logged anywhere is lost unless it was deleted after its last edit', () => {
    fc.assert(fc.property(histories(3), ([oa, ob, oc]) => {
      const logs = [[], [], []]
      const copies = [oa, ob, oc].map((o, i) => play(base(), o, i, logs[i]))
      const M = view(merge(merge(copies[0], copies[1]), copies[2]))
      const ids = new Set(M.workouts.map(w => w.id))
      const all = logs.flat()
      const deleted = new Set(all.filter(e => e.k === 'del').map(e => e.id))
      // Every workout some device logged and no device deleted is there.
      for (const e of all) if (e.k === 'add' && !deleted.has(e.id)) expect(ids.has(e.id), `${e.id} was logged on device ${e.dev} and is gone`).toBe(true)
      // The base workout too, unless a device deleted it.
      if (!deleted.has('w0')) expect(ids.has('w0')).toBe(true)
      // A workout only one device ever touched comes out exactly as that device left it.
      for (const w of M.workouts) {
        const touched = new Set(all.filter(e => e.id === w.id).map(e => e.dev))
        if (touched.size === 1) {
          const [dev] = touched
          const own = view(copies[dev]).workouts.find(x => x.id === w.id)
          if (own) expect(w).toEqual(own)
        }
      }
      // No duplicates: one workout per id, one weigh-in per day.
      expect(new Set(M.workouts.map(w => w.id)).size).toBe(M.workouts.length)
      expect(new Set(M.bodyweight.map(b => b.d)).size).toBe(M.bodyweight.length)
    }), RUNS)
  })

  it('a delete wins over every edit made before it, on any device', () => {
    fc.assert(fc.property(histories(3), ([oa, ob, oc]) => {
      const logs = [[], [], []]
      const copies = [oa, ob, oc].map((o, i) => play(base(), o, i, logs[i]))
      const M = view(merge(copies[2], merge(copies[0], copies[1])))
      const all = logs.flat()
      for (const d of all.filter(e => e.k === 'del')) {
        const later = all.some(e => e.id === d.id && e.k !== 'del' && e.t > d.t)
        if (!later) expect(M.workouts.some(w => w.id === d.id), `${d.id} deleted on device ${d.dev} came back`).toBe(false)
      }
    }), RUNS)
  })

  it('a weigh-in keeps the value entered last for its day, whichever device entered it', () => {
    fc.assert(fc.property(histories(2), ([oa, ob]) => {
      const A = play(base(), oa, 0, []), B = play(base(), ob, 1, [])
      const M = view(merge(A, B))
      for (const b of M.bodyweight) {
        const cands = [A, B].flatMap(S => S.bodyweight.filter(x => x.d === b.d))
        const last = cands.reduce((p, x) => (x.t > p.t ? x : p))
        expect(b.w).toBe(last.w)
      }
    }), RUNS)
  })
})
