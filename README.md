# MATRIX — Beyond Reality

**Edition 2.0.0** · [Zenodo · DOI 10.5281/zenodo.25699904](https://doi.org/10.5281/zenodo.25699904) · [Open the lab](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=en) · [Česky](lab/README.cs.md) · [Equations](lab/MODEL.md) · [Reproduce the results](REPRODUCIBILITY.md)

Can changing one bit alter the future of a network? In the [reference example](https://matrix-omega-a.slopedgate6.chatgpt.site/?experiment=bit&node=11&lang=en) the two copies produce identical new bits for three steps. At step four they diverge. Over 48 steps they differ in 583 of 1,152 node comparisons. Try changing the diagnostic values alone. All 1,152 outputs stay equal.

## MATRIX Φ in ChatGPT

The `@MATRIX Φ` plugin is currently private. If you have access, select it in ChatGPT to replay a network experiment, ask about the rules or set up an AI benchmark. Try `@MATRIX Φ Flip the bit at node 11. When do the two copies first differ?`

Anyone can use the [public lab](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=en) and [AI benchmark](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=en) without the plugin. The benchmark scores replies in the browser. You can bring the exported JSON into a chat for interpretation. [Chat examples](lab/README.md#use-matrix-in-chatgpt) · [Český návod](lab/README.cs.md#matrix-v-chatu)

## How MATRIX Φ works

The current laboratory implements a proposed connection between relationships, prediction and memory. Each of 24 nodes carries 48 bits of history. Shared information shapes the choice of neighbour. The network’s memory affects how often a node copies that neighbour. The resulting bits change the next measurements.

```mermaid
flowchart TD
    H[Recent bit histories] --> W[Pair weights and forecasts]
    W --> M[Change in structure and forecast depth]
    M --> P[Memory]
    W --> B[Next 24 bits]
    P --> B
    B --> H
```

The update rules and four starting families are explicit assumptions. The trajectories, changing components and response to interventions are computed. [The model guide](lab/MODEL.md) identifies which quantities influence the next step, which are diagnostics and which ideas still require tests. The R0–R12 labels describe proposed observational criteria. A successful run establishes behavior under these rules. The origin of the rules and their applicability to physical reality remain open research questions.

| Question | Where to start |
|---|---|
| How long does one perturbation persist? | [Replay a matched pair](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=en) |
| Can a model forecast the effect of an intervention? | [Compare AI models or settings](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=en) |
| Does an effect exceed a chosen threshold? | [Run a hypothesis series](https://matrix-omega-a.slopedgate6.chatgpt.site/experiments?lang=en) |
| Do external measurements tend to move in one direction? | [Test paired data](https://matrix-omega-a.slopedgate6.chatgpt.site/experiments?mode=data&lang=en) |
| Can a bounded scientist infer the source of a change? | [Study the original three-layer simulator](docs/SCIENTIST.md) |

## Reproduce the laboratory

With Node.js 24, run the following command at the repository root. No package installation, model account or API key is required.

```sh
node lab/scripts/reproduce.mjs
```

Compare the output with [reference.json](lab/reference.json). To run the interface and a fresh local observatory, follow the [installation guide](lab/README.md). [Source provenance](lab/PROVENANCE.md) identifies the archived site revision and portable adaptations.

In the 16-pair demonstration the bit intervention changed 20.92% of subsequent values. Removing memory feedback changed individual trajectories, yet the 95% interval for its effect on mean Φ crossed zero. Both findings matter. The demonstration uses known inputs. The included AI scoring checks use synthetic forecasts.

## Original three-layer simulator and internal investigator

This second edition keeps the first model independently runnable. It asks a different question about inference under limited observation. Its scientist and the Φ network do not share a simulation state.

MATRIX — Beyond Reality is a classical computational laboratory inspired by Daniel Pavlica’s Theory Φ. Three coupled levels and a bounded investigator make it possible to test causal identifiability, relational structure, shared information and the limits of inference. E01 detected violations in 27 of 32 blocks for each active source, with identical observations across sources. G1 reproduced the hierarchical trajectory with a finite-history rule in all 16 blocks. In SCI-v1 the hybrid investigator showed no significant advantage over active symbolic inference across 12 paired blocks (two-sided sign test p = 0.774414). The simulation provides no empirical confirmation of Theory Φ. MIT covers original software. CC BY 4.0 covers original documentation, the accompanying paper and released result summaries.

### Run the Python dashboard

Install [uv](https://docs.astral.sh/uv/getting-started/installation/). Extract the software ZIP, enter its top directory and use CPython 3.12. The reference environment used 3.12.14.

```sh
uv sync --locked --extra dashboard
uv run --locked --extra dashboard matrix-reality dashboard
```

Open [the dashboard](http://127.0.0.1:8501). In **Universe**, select **Administrator** and **Run three layers**. Inspect the lattice at different host ticks. The controller (R+2) drives the scheduler (R+1), whose memory changes the lattice dynamics (R0). The default three-layer profile disables child worlds.

To watch an investigation, select **R0 scientist**, **Administrator**, **New scientist**, then **Run automatically**. Use **Save and pause** before closing an unfinished session. The **Observer** view exposes measurements and forecasts. Keep the dashboard on loopback.

### Explore the experiments

- [Research guide](docs/SCIENTIST.md) covers autonomous, guided, blind parallel and collaborative modes. SCI-0 isolates measurement, SCI-1 supplies symbolic controls, SCI-2 adds adaptive learning and SCI-3 compares separate investigators.
- [Reproduction commands](REPRODUCIBILITY.md) run the CLI, restart checks, four modes and three protocols. The reported [example](examples/results/sci_example.json) records one investigator's decisions.
- [Architecture](docs/ARCHITECTURE.md), [limitations](docs/LIMITATIONS.md), [scientific context](docs/CONTEXT.md) and [licence scope](LICENSES.md).

## Citation

Pavlica, D. (2026). *MATRIX — Beyond Reality: Relational Dynamics, Memory and the Interactive Φ Laboratory* (Version 2.0.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25699904

[GitHub release](https://github.com/Pavlikka88/matrix-beyond-reality-public/releases/tag/v2.0.0) · [Archived source ZIP](https://zenodo.org/records/25699904/files/Pavlikka88/matrix-beyond-reality-public-v2.0.0.zip?download=1)

[All software versions](https://doi.org/10.5281/zenodo.25135053) share a concept DOI. See [CITATION.cff](CITATION.cff), [licence scope](LICENSES.md) and the [change history](CHANGELOG.md).

The [first software edition](https://doi.org/10.5281/zenodo.25135054) covers version 0.1.0. Its [companion preprint](https://doi.org/10.5281/zenodo.25135096) describes that earlier study. It predates the interactive Φ laboratory.

The following publications provide the conceptual background.

- Pavlica, D. (2026). The Language of Φ: Relations, Memory, and the Limits of Distinguishability. 2.0. Zenodo. https://doi.org/10.5281/zenodo.24431172
- Pavlica, D., & Chodounský, M. (2026). The Language of Φ: Relations, Process and Memory. 1.0. Zenodo. https://doi.org/10.5281/zenodo.23853695
- Pavlica, D. (2026). Evidence and reproducibility boundaries in a multi-domain research programme motivated by Theory Φ. 1.0. Zenodo. https://doi.org/10.5281/zenodo.23943896
- Pavlica, D. (2026). Global bounds, conditional subcritical Hopf bifurcation and local memory readout in a regularized processing–memory feedback model. 2.0. Zenodo. https://doi.org/10.5281/zenodo.24194998
