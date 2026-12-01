import test from 'brittle'
import { XPathRequest } from '../index.js'

// A stand-in for a structure type (mycelium-xpath-physical's, here none):
// records in slices of two, a physical query a slice; what it ran is kept.
const RECORDS = ['r1', 'r2', 'r3', 'r4', 'r5']
const standIn = () => {
  const ran = []
  return {
    ran,
    physical: { type: 'stand-in' },
    next: set => (set.reached === 'end' ? null : `slice from ${set.reached ?? 0}`),
    took: (set, text, result) => {
      const from = set.reached ?? 0
      const nodes = result.found
      const reached = from + nodes.length >= RECORDS.length ? 'end' : from + nodes.length
      return { nodes, stopped: [], reached, done: reached === 'end', full: true }
    },
    run: text => {
      ran.push(text)
      const from = Number(text.split(' ').at(-1))
      return { found: RECORDS.slice(from, from + 2).map(n => ({ path: n, value: n })), stopped: [] }
    }
  }
}

test('XPathRequest: made, nothing read; its slices fetched as the reading needs them', async (t) => {
  const s = standIn()
  const r = await XPathRequest.make({ query: 'topic/*', mode: 'logical', layer: 'l' }, s)
  t.alike([s.ran, r.history().queries, r.history().read, r.history().ended], [[], [], 0, null], 'made: no query run, nothing read, not ended')
  t.alike((await r.take(3)).map(x => x.value), ['r1', 'r2', 'r3'], 'three taken')
  t.is(s.ran.length, 2, 'two slices fetched for three')
  t.alike(r.history().queries.map(q => [q.physical, q.from, q.count, q.ms, q.fixes]), [['slice from 0', null, 2, null, false], ['slice from 2', '2', 2, null, false]], 'each physical query in its history: its text, where it read from as text, how many it gave; no time where nothing measured')
  t.is(r.history().read, 3, 'how many were read')
  t.alike(r.complete().ended, 'left', 'completed before its end: left')
  t.is(r.complete().ended, 'left', 'complete again: the same')
})

test('XPathRequest: fixed first, by its own queries; read to its end; observed and measured', async (t) => {
  const s = standIn()
  const seen = []
  const observe = async (line, fn, measured) => { seen.push(line); const out = await fn(); measured(7); return out }
  const r = await XPathRequest.make({ query: 'topic/*', mode: 'logical' }, { ...s, observe }, async query => { await query('latest'); return 1795400000005 })
  t.is(r.metadata().fixed, 1795400000005, 'fixed')
  t.alike(r.history().queries[0], { physical: 'latest', from: null, count: 0, ms: 7, fixes: true }, 'the fixing query its history\'s first (the stand-in finds nothing for it)')
  t.alike((await r.all()).length, 5, 'read to its end')
  t.alike(seen.map(l => l.physical), ['latest', 'slice from 0', 'slice from 2', 'slice from 4'], 'each physical query observed, its line made from its entry')
  t.alike(seen[0], { logical: 'topic/*', mode: 'logical', type: 'stand-in', from: null, physical: 'latest', fixes: true }, 'a line: the request\'s facts, the entry\'s')
  const h = r.complete()
  t.alike([h.read, h.ended, h.queries.every(q => q.ms === 7)], [5, 'read', true], 'complete: read to its end; each query timed')
  t.alike({ ...h, queries: null }, { query: 'topic/*', mode: 'logical', type: 'stand-in', layer: null, ascending: false, fixed: 1795400000005, queries: null, read: 5, ended: 'read' }, 'its history, whole')
})

test('XPathRequest: its references and its stops as its maker gives them', async (t) => {
  const s = standIn()
  const r = await XPathRequest.make({ query: 'topic/*' }, { ...s, refOf: async n => ({ at: n.path, kind: 'value', value: n.value }), stopOf: x => ({ at: x.path }) })
  t.alike(await r.iterateNext(), { at: 'r1', kind: 'value', value: 'r1' }, 'the maker\'s reference')
  t.alike(r.stopped(), [], 'no stop')
  const refs = []
  for await (const ref of r) refs.push(ref.at)
  t.alike(refs, ['r2', 'r3', 'r4', 'r5'], 'iterated on from where it was')
  t.is(await r.iterateNext(), null, 'at its end: null')
})
