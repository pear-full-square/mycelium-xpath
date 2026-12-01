// XPathRequest and XPathIterator: what a query hands back, and how it is
// read (haiccing/base-docs-xpath, "Single access point", "The result").
//
// XPathRequest: made from a logical query, fulfilled by its processing as
// it is read. It says what was asked and how that is translated to its
// storage (its metadata), and it holds, privately, the way to get more of
// it: a reference it calls itself. It is where logical and physical meet;
// nothing of the physical side is a reader's to do. It holds its whole
// history, from the query it is made from to its last extraction: each
// physical query run for it, the first the one that fixes it where it
// is fixed, how many were read, how it ended. Internal: never a request
// record. Pure: what it records it is handed (a physical query's time is
// measured by who observes it).
//
// XPathIterator: the reading of a node sequence (the standard's iterator
// form): the next node asked for. The request reads through one, its own.
//
//   await XPathRequest.make(logical, options, fix)
//     logical   { query, mode, layer, ascending }: the request
//     options   { physical, next, took, run, address, observe, refOf, stopOf }
//       physical  { type, ... }: its storage's structure type and what its
//                 generator needs ({ type: 'tree' } when none is given)
//       next, took         the structure type's (mycelium-xpath-physical)
//       run(text)          a physical query executed: { found, stopped }
//       address(set, path) a stored path as its logical address
//       observe(entry, fn, measured)  optional: each physical query run
//                 through it (its history entry, to be logged; measured(ms)
//                 gives the history the time it took)
//       refOf(node)        a node found as the maker's reference (async;
//                          the node itself when none: { path, stored,
//                          node } or { path, stored, value })
//       stopOf(stop)       where it stopped, as the maker says it
//     fix(query)  optional: the request fixed (a topic at its latest
//                 offset), by physical queries run through
//                 query(text, from): the fixed moment returned; its
//                 queries the history's first, fixes true
//   request.iterateNext()  the next reference, null at the end
//   request.take(n), request.all()   the next n, every one left
//   request.stopped()      where it stopped at a shortcut, so far
//   request.metadata()     { logical, physical, fixed, reached, done, last }
//   request.history()      { query, mode, type, layer, ascending, fixed,
//                          queries: [{ physical, from, count, ms, fixes }],
//                          read, ended }: ended null until complete()
//   request.complete()     its reading ended: 'read' (to its end) or 'left';
//                          its history returned
//   for await (const ref of request)
import { nodeset, reader } from './nodeset.js'

// what a reading is at, as text: its shape is the structure type's
const textOf = v => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v))

export class XPathRequest {
  #set
  #more
  #address
  #refOf
  #stopOf
  #observe
  #last = null
  #queries = []
  #read = 0
  #ended = null
  #iterator
  #run
  constructor (logical, { physical = { type: 'tree' }, fixed = null, next, took, run, address = (set, path) => path, observe = null, refOf = node => node, stopOf = stop => stop } = {}) {
    this.#set = nodeset(logical, physical, fixed)
    this.#address = address
    this.#refOf = refOf
    this.#stopOf = stopOf
    this.#observe = observe
    this.#run = text => { this.#last = text; return run(text) }
    const reading = reader(this.#set, { next, took, run: this.#run, observe: (event, fn) => this.#query(event, fn) })
    // the reference to get more: called by the request itself, when its
    // reading crosses the end of what it holds
    this.#more = () => reading.more()
    this.#iterator = new XPathIterator(i => this.#at(i))
  }

  static async make (logical, options, fix = null) {
    const request = new XPathRequest(logical, options)
    if (fix) request.#set.fixed = await fix((text, from = null) => request.#query({ from, physical: text, fixes: true }, () => request.#run(text)))
    return request
  }

  // a physical query run for it: its history entry, observed (logged,
  // measured) where an observer is given
  async #query ({ from, physical, fixes = false }, fn) {
    const entry = { physical, from: textOf(from), count: 0, ms: null, fixes }
    this.#queries.push(entry)
    const result = this.#observe ? await this.#observe(this.#lineOf(entry), fn, ms => { entry.ms = ms }) : await fn()
    entry.count = result.found.length
    return result
  }

  // an entry as a line's facts: the request's, then the entry's
  #lineOf (entry) {
    const { query, mode } = this.#set.logical
    return { logical: query, mode, type: this.#set.physical.type, from: entry.from, physical: entry.physical, ...(entry.fixes ? { fixes: true } : {}) }
  }

  metadata () {
    const { logical, physical, fixed, reached, done } = this.#set
    return { logical, physical, fixed, reached, done, last: this.#last }
  }

  stopped () { return this.#set.stopped.map(this.#stopOf) }

  // (the node at a position of it, fetched when it is not held yet: its
  // iterator's one way in; undefined past its end)
  async #at (i) {
    while (i >= this.#set.nodes.length && !this.#set.done) await this.#more()
    if (i >= this.#set.nodes.length) return undefined
    const { path, ...rest } = this.#set.nodes[i]
    return this.#refOf({ path: this.#address(this.#set, path), stored: path, ...rest })
  }

  async iterateNext () {
    const ref = await this.#iterator.iterateNext()
    if (ref !== null) this.#read++
    return ref
  }

  async take (n) {
    const out = []
    for (let ref; out.length < n && (ref = await this.iterateNext()) !== null;) out.push(ref)
    return out
  }

  all () { return this.take(Infinity) }

  async * [Symbol.asyncIterator] () {
    for (let ref; (ref = await this.iterateNext()) !== null;) yield ref
  }

  history () {
    const { logical, physical, fixed } = this.#set
    return { query: logical.query, mode: logical.mode, type: physical.type, layer: logical.layer ?? null, ascending: Boolean(logical.ascending), fixed, queries: this.#queries.map(q => ({ ...q })), read: this.#read, ended: this.#ended }
  }

  complete () {
    if (this.#ended === null) this.#ended = this.#set.done && this.#iterator.at >= this.#set.nodes.length ? 'read' : 'left'
    return this.history()
  }
}

export class XPathIterator {
  #at
  #i = 0
  constructor (at) { this.#at = at }

  get at () { return this.#i }

  async iterateNext () {
    const node = await this.#at(this.#i)
    if (node === undefined) return null
    this.#i++
    return node
  }

  async take (n) {
    const out = []
    for (let node; out.length < n && (node = await this.iterateNext()) !== null;) out.push(node)
    return out
  }

  all () { return this.take(Infinity) }

  async * [Symbol.asyncIterator] () {
    for (let node; (node = await this.iterateNext()) !== null;) yield node
  }
}
