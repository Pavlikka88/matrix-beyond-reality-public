# Source and reproduction record

The software edition is 2.0.0. It contains two independently runnable experiments. Each experiment keeps its own internal version labels to preserve replay and import compatibility.

| Component | Origin and boundaries |
|---|---|
| Three-layer simulation and scientist | Public repository at `053ca935a2f7217109291c7007a13ba2a6f53653`. Python package 0.1.0, configurations, tests, lock and original results preserved. |
| MATRIX Φ | Public site edition 4 from 27 December 2026, source revision `cd133aa075bf977b28dc2e82031a4a4e5b933176`. The [live interface](https://matrix-omega-a.slopedgate6.chatgpt.site/) can change. Use this archive to reproduce the recorded behavior. |
| Model and observations | Ω-A 1.0.0. See [phi.mjs](lib/phi.mjs), [omega.mjs](lib/omega.mjs), [replay.mjs](lib/replay.mjs) and [the equations](MODEL.md). |
| Protocols | P1.0 forecast benchmark, H1.0 matched hypotheses, paired measurements and their import checks. |
| Portable interface | New Vite entry point and local adapter. The browser runs a fresh world and resets on reload. Only the local observatory redirects the two UI clients to the in-memory implementation. |

## What was preserved

[Source manifest](source-manifest.json) lists paths copied from the site and their SHA-256 digests in this archive. Simulation kernels, random sequences, interventions, protocols, scoring, import logic, public pages and original regression tests are unchanged. Bibliographic source notes retain titles and explanations. The export removes 17 source URLs from the law and level catalogues and displays their titles as text in the observatory. These presentation changes do not affect calculations.

The TypeScript page wrappers, access checks, service routes, storage code, schema and empty migration document the hosting boundary. They depend on the original platform, including trusted identity headers, server bindings and framework routing. The local build runs from [local.jsx](local.jsx) and does not start these services. The archived routes are implementation references. Do not expose them as standalone endpoints that trust client-supplied identity headers.

The distribution excludes account configuration, live state, database contents, private research runs, user submissions, credentials, deployment tooling and generated dependencies. The interface includes no remote model or plugin access. A locally displayed Teri prompt can be used with an independently supplied snapshot.

## Verification

Run the [new laboratory checks](README.md) and [historical reproduction commands](../REPRODUCIBILITY.md) independently. The [release checksums](../SHA256SUMS.txt) identify the source distribution. They cover files, not archive compression or third-party packages.

The public inputs verify software behavior. They are unsuitable as fresh confirmatory samples. The archived simulations have no shared clock, state, causal channel or pooled sample. Agreement between them would require a separately defined comparison.
