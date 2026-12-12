# MATRIX-BR-E01 protocol, revision 0.1

**Question.** Can a public lattice observer detect a defined local-law violation? Can its trace identify the modeled origin?

**Model and null.** For a binary torus, let `s_i(t)` count occupied cells in the 3×3 neighborhood including cell `i`. Repair sets `X_i(t+1) = 1` if `s_i(t)/9 < τ`. For all other cells, the noise rule sets zero with probability `p(1 − s_i(t)/9)`. The remaining cells retain their previous value. Under this closed law there are zero repair violations.

**Alternative and controls.** Use four matched worlds per seed. A is the closed control. B receives R+2-authorized interventions through the scheduler. C executes a resident rule with the same schedule and effect. D receives sham events and takes the ordinary transition. Events occur after the ordinary update on transitions from ticks 10, 20, …, 90. Each B/C event sets up to four previously repair-eligible cells to zero, chosen uniformly without replacement by a tick-keyed matched target stream. A missed opportunity is a scheduled event with no eligible cells. D executes the target selection without changing the state.

**Fixed inputs.** `configs/e01.json` declares seed blocks 0–7 for development and 1000–1031 for holdout, `N = 64`, `T = 100`, initial Bernoulli occupancy 0.55, `τ = 0.8` and `p = 0.01`. Root and engine ratios are 1 and children are disabled. The initial condition and noise are matched inside each block. PCG64 and the reference versions are fixed by the lock. The machine-readable protocol and detector are in the package.

**Prediction and acceptance.** For each public transition, count the cells satisfying both `s_i(t)/9 < τ` and `X_i(t+1) = 0`. The score `S` sums those counts over time. Predict a violation exactly when `S > 0`. Before data collection, the expected result was `S = 0` in A/D with exactly identical traces, and equal B/C traces with `S` equal to actual overrides in each block. B/C must be positive in every opportunity-positive block. There must be at least one such block in the experiment. A/B must differ whenever an override occurred. A separate scalar implementation checks all arms on development seeds 0, 3, 7 and holdout seeds 1000, 1015, 1031. If event accounting or a control fails, retain the result. A dataset with no opportunity fails the acceptance gate.

**Uncertainty.** For each arm the unit of analysis is a seed block. Report detection and opportunity rates and 95% Wilson score intervals, with a separate rate conditional on an opportunity. Correlated cells, ticks and paired arms contribute no extra independent observations. Exact equality and count checks are invariants. Since B and C have pairwise identical traces, a trace-only deterministic origin classifier would give the same answer to both members. Under balanced priors the source accuracy is at most 50%.

## Freeze and reveal

1. Prepare writes `freeze.json` with the normalized configuration, source revision (when supplied), protocol, detector, scientific source and runtime hashes. It writes the salted assignment commitment before simulating the block data. The operator's assignment and audit are in `private/`. `dataset_seal.json` binds the public dataset and private logs at the end of preparation.
2. The predictor receives only `public/` and writes `predictions.json` and `predictions.sha256`. The output binds the public dataset and detector.
3. Reveal checks the prediction receipt and recomputes predictions before unsealing the operator's mapping. It checks every scheduled event against the recorded eligible cells and resulting lattice. It writes `revealed/report.json` with the salt, mapping and receipts, and `revealed/normalized.json` with stable metrics independent of the assignment randomness and wall time.
4. Verify recomputes the receipt chain, predictions, event checks, paired results and report. Any changed data, predictions, assignment or normalized report that conflicts with the original receipts fails verification.

## Label leakage audit

The manifest has only a schema version and shuffled IDs. Sample IDs are random 128-bit hex strings from a separate salted assignment namespace. The ID pool, association, and presentation use separate draws. Trace files have fixed fields, dtypes, order, shapes, timestamps and equal byte sizes. The published copies are created in presentation order. There is no block key, hidden state, command type, seed, noise parameter, audit, provenance label or mapping in the public directory. The test suite also invokes the predictor from a directory containing only those public files.

Exact matches are visible in the traces by design. A process with access to the private directory can read the mapping. The commitments establish consistency against retained receipts and stage order in this workflow. A party able to replace the entire record has filesystem authority over those receipts. Replays use fresh assignment salts and IDs while the decoded scientific result is reproducible in the locked environment.
