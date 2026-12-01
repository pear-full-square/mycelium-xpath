# test/

The tests of mycelium-xpath, a section per file, each test by its name.

## `tree.json`

Shared by the tests, not a test itself.

## `query.test.js`

- query: steps by name, * and .
- query: what is found is references, nothing of them read
- query: a document goes on below its node
- query: a filter compares a leaf
- query: a filter asks whether a leaf is there, by a path too
- query: a position: the n-th of the nodes selected under the same parent, from 1; last()
- query: and, or, not, several in a row
- query: name(), starts-with(), contains()
- query: it goes on after a filter
- query: where it must stop, with what is left
- query: a document read once, a stop asked once
- query: each round through step, to be measured
- query: match replaces exact matching of a name
- query: name gives a document's key its name in a query and in a path
- query: async children and documents
- query: without document and stop, a tree of names only
- query: position() and last() compared, numbers added and taken off: a range of the nodes selected under a parent; nothing read
- query: what is not a query, and what is not of this phase

## `xpath.test.js`

- select: plain steps
- select: * steps
- select: exact by default, match for the boundary
- async children

## `request.test.js`

- XPathRequest: made, nothing read; its slices fetched as the reading needs them
- XPathRequest: fixed first, by its own queries; read to its end; observed and measured
- XPathRequest: its references and its stops as its maker gives them
