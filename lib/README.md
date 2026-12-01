# lib/

The parts of mycelium-xpath, a file each, imported by its `index.js`.

| file | |
|---|---|
| `nodeset.js` | The node set: what a query answers, logical; its reading, a batch at a time, each by a physical query. |
| `query.js` | A query: standard XPath's forward part, phase 1 (README.md): steps by name, `*` and `.`; filters on a node's leaves; name(), starts-with(), contains(). |
| `request.js` | The `XPathRequest`, made from a query, fulfilled as it is read, its history in it; the `XPathIterator`. |
| `xpath.js` | Navigate a tree by path. |
