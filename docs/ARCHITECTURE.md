# Architecture

| Level | Component | Responsibility |
|---|---|---|
| R+2 | `MetaController` | Validates operations and resource use, expresses clock and law changes at host boundaries, and holds the global audit sequence. |
| R+1 | `RealityEngine` | Owns a distinct set of R0 roots and a scheduler counter. R+2 can operate several engines. |
| R0 | `Universe` | Owns its lattice, law, local tick, keyed streams and pending interventions. A separate resident mechanism can select an internal override. |
| R−1 | `ChildSimulator` | Runs a separate lattice and noise stream after a fixed local birth criterion. It has depth one and no return channel. |

During each host tick, visit engines in sorted ID order. For each of its engine substeps, visit its active roots in sorted ID order, then run each root's local substeps in ascending order. Each root transition applies the baseline, performs the authorized or resident action if scheduled, records the public frame, and checks its child broker. If the broker creates a child on that transition, the child takes its first batch of substeps immediately. A root pause also freezes its child. A prospective budget check covers the entire request before the scheduler advances.

The scalar oracle and production transition implement simultaneous toroidal 3×3 repair and damage. Explicit external events enter the root from the scheduler, while a resident rule triggers from the root clock. Both select sorted eligible target indices from a dedicated tick-keyed stream. Sham performs selection and leaves the baseline output intact.

SHA-256 derives separate namespaces for initial state, local physics, intervention targets, observer sampling, assignment, forking, and children. PCG64 uses NumPy SeedSequence with documented integer encoding and each local tick as the cursor. Unrelated world's state, scheduler ordering across engines, and observer calls cannot advance a world's generators. A named matching group shares the expected streams across E01 arms.

At a host boundary, a matched fork copies the complete root including its policy, queues and child state. A distinct identity accompanies the same dynamics. An independent fork starts from the same lattice and gets separate future root and child streams. `world.state_digest()` binds dynamical fields and excludes branch identity and audit history. `world.identity_digest(engine_id)` binds the identity and lineage as well.

Checkpoint directories are versioned, hashed snapshots written by staging and rename. JSON contains law and clock state, RNG keys, policy queues, child metadata, lineage and audit. Fixed-name numeric arrays are in NPZ. Loading validates the version, exact numerical runtime, budget, archive layout, array dtypes and byte sizes, counters, policy ranges and hashes. The loader never deserializes Python objects.

An `Observation` contains detached arrays for two adjacent frames, local tick and τ. A trace uses the projection of that API rather than a serialization of the live root. Roles in the localhost interface are workflow views within a trusted process. They do not provide isolation against a user with filesystem access or arbitrary Python.

## Python operation

```python
from matrix_reality.engine import ChildRule, MetaController
from matrix_reality.model import Law

meta = MetaController()
meta.create_engine("laboratory", clock_ratio=2)
meta.add_world(
    "laboratory",
    "root",
    size=16,
    seed=7,
    density=0.55,
    law=Law(0.8, 0.01),
    child_rule=ChildRule(spawn_tick=2, ratio=2),
)
meta.schedule("laboratory", "root", tick=1, count=4)
observations = meta.advance(2, capture=True)
print(observations["laboratory/root"][0].occupancy(), meta.tree())
```

The default caps are size 128, 1,000 host, root or child ticks, 16 live roots, 32 live lattices including children, 100,000 accumulated lattice steps, and 256 MiB of arrays. Local config can tighten these caps. Each engine schedules 1–8 rounds per host tick, and each root advances 1–8 substeps per round. The implementation uses bounded single-process runs. E01 generates one paired block at a time and stores the public dataset on disk.

## Internal R0 laboratory

The [scientist](SCIENTIST.md) uses the same three-layer session as G1 with 1:1:1 clocks. Its surrounding 18 × 18 world advances three ticks per accepted batch. The investigator sees its local tick, a 3 × 3 population count, slot limits and detached data from reset specimens. This lets two investigators test the same basal law without one changing the other's samples. The pulse train still changes the ambient lattice. The [protocol](PROTOCOL_SCI.md) defines which parameters each specimen shares.

The operator loads a single fixed [decision program](../src/matrix_reality/science/scientist.js) into a fresh QuickJS-NG realm per decision. The locked dependency is `quickjs-ng==0.18.0.2`. Each context limits heap to 12 MiB, stack to 384 KiB and CPU time per call to one second. Each JSON message is bounded at 64 KiB. No native callbacks, file or network bindings are installed. The [guest wrapper](../src/matrix_reality/science/guest.py) removes clocks and dynamic constructors and checks available capabilities. Only the detached research history, instrument view, strategy and explicitly imported peer predictions can inform the next decision.

The [broker](../src/matrix_reality/science/lab.py) validates a closed request with a single-use ticket before drawing any samples. Independent physical, assignment, ticket and test streams keep rejected requests from changing future physics. The [study](../src/matrix_reality/science/study.py) hashes each proposal before execution and chains the response to it. Restoration first replays the actions against the simulator, then reconstructs the scientist's decisions. The [evaluator](../src/matrix_reality/science/evaluate.py) has separate privileges and rejects unfinished studies. [Exchange](../src/matrix_reality/science/exchange.py) compares sealed blind studies and restricts imported knowledge to forecast arrays in a new collaborative study.
