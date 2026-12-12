# MATRIX-SCI-v1 • Internal R0 benchmark

MATRIX-SCI-001, 12 December 2026. This is the protocol for the first local implementation of the bounded internal scientist. Freeze this file and the loaded modules in Git before verification seeds 6000–6011. Do development on 5000–5001. Preserve negative results. Any later change to the design needs a new revision and fresh evaluation inputs.

## Question and hypotheses

Can a resource-limited investigator predict unseen responses to local preparations, recognize indistinguishable mechanisms and replicate observations? Does combining a symbolic model library with a learned response surface improve predictive performance over active symbolic inference at equal cost?

The primary comparison uses paired seed blocks. H0 is that the probability of a lower mean test loss for the hybrid is one half among non-tied blocks. Use a two-sided exact sign test at 0.05. Call an advantage only if the mean difference (hybrid minus active symbolic) is negative, wins exceed losses and the test rejects. Report mean, sample SD, wins, losses and p. The other comparisons are descriptive. A software PASS requires replay, equal quotas, equal sealed records for equivalent models, distinct records for the two calibrated repair responses and reproduction of autonomous scores by the matched blind hybrid. It carries no performance guarantee.

## Experimental unit and masking

The trusted operator controls a classical three-layer universe, its specimen factory and an evaluator. Each notebook begins at local tick zero in a fresh 18 × 18 R0 lattice of density 0.55. The basal law is the sampled patch law. The [G1](PROTOCOL_G1.md) scheduler uses ratios 1 and 1, pulse ticks 2, 7, 8, 15, 20 and gain min(0.8, 1−basal damage). A local 3 × 3 population count can break ties. Experiments operate on reset specimens in R0. They consume real local simulated time without rewriting the surrounding grid. Only the operator receives origin, assignment, seeds, clock ratios and global state.

Each batch costs three local ticks and returns one count out of 36. A standard notebook has six batches on each of four instruments (24 batches, 72 ticks). Guided work gets the same six batches on its one question. The agent observes a versioned menu, local count, local tick, a fresh opaque ticket, per-topic slots, remaining budget, cost and batch size. Settings 0, 1, 2, 3, 5, 6, 7 are available. Setting 4 is denied. Each local specimen has an independent keyed training tape indexed by seed, instrument, within-instrument ordinal and setting. The evaluator generates a fresh, disjoint tape for each instrument and setting only after the notebook is sealed.

For each seed the operator draws a threshold count uniformly from 3, 5, 7 and an integer damage percent uniformly from 12 through 96 using the versioned PCG64 assignment stream. The nonzero parity mask is a draw from 0 through 7 with zero mapped to one. The following six matched conditions share the seed.

| Repair | Memory | Triplet |
|---|---|---|
| Closed | Instant | Fair |
| Sham | Instant | Fair |
| External | Stateful linear | Nonzero mask |
| Resident | Finite linear | Same mask |
| Increasing | Nonlinear | Same mask |
| Decreasing | Nonlinear | Same mask |

Each condition runs the passive, randomized, active symbolic and hybrid strategies. Two more hybrid notebooks run the external condition in guided triplet and blind parallel modes. This gives 26 notebooks and 606 batches per seed. The same ticket tape is used within a matched policy and seed. Random selection draws from the ticket, independently of physics. A new batch launch draws fresh ticket entropy. Replay retains this entropy privately. New randomized designs may differ. No assignment is fitted from the verification outcomes.

## Instruments and local falsifiers

1. **E-SCI-01, patch.** Set n = x + 1 live cells including the centre in each of 36 disjoint 3 × 3 tiles. Use the existing toroidal transition. The centre fails with probability zero below the threshold and p(1−n/9) otherwise. H0 protects every centre. Alternatives use all three threshold counts with rates from 0.12 to 0.96 in increments of 0.07. The true rate can be off-grid. A threshold design is identifiable when its protected/unprotected pattern separates it from both other thresholds and includes an unprotected setting. Record absolute count and rate errors only for identifiable designs with a parameter estimate, and disclose coverage.
2. **E-SCI-02, repair.** Use a fully repairable 6 × 6 lattice. Apply the existing scheduler or resident operation after the baseline. H0 gives no failures, as does a sham. Two different sources each override nine cells for every setting. Calibrated controls override 3 + 3x or 24 − 3x cells. The observation is one exact count. The two constant-response mechanisms induce identical conditional observations for every allowed action. Under equal prior odds, no observer of those records can beat chance at origin attribution. A distinct response signature identifies only a calibration curve.
3. **E-SCI-03, pulse.** Read x as three bits a,b,c in chronological order. Probe centre damage at population 1/9. Under H0 the parameter is 0.08 + 0.4c. The G1 shift register and a finite rule both give 0.08 + 0.1a + 0.2b + 0.4c. The positive control adds 0.16ac. Multiply these parameters by 8/9 for failure probabilities. Equivalent mechanisms are paired with the same noise. Assess opportunity to separate the nonlinear response and report false signatures on the linear controls.
4. **E-SCI-04, triplet.** Sample two independent fair bits and XOR them with an independent error bit to obtain the third. The sensor counts odd parity. H0 has probability 0.5. For a nonzero mask m use 0.85 when the parity of x AND m is odd and 0.15 otherwise. Pairwise marginals are fair and the signal is third order. Compare guided, autonomous and blind predictions. This is a classical parity task.

## Research and scoring rules

All strategies use the same finite model libraries and uniform within-library priors. They begin with reference setting 0 per instrument and reserve the last slot for replication on a previously used setting with fresh noise. Passive always uses 0. Random samples uniformly from eligible settings. Symbolic and hybrid policies prioritize a one-bit entropy reduction proxy, or entropy over distinct deterministic counts, with novelty and topic coverage bonuses per unit cost. The hybrid also prioritizes predictive SD, peer disagreement when present, and previous forecast error during replication. The question and two quantitative predictions are constructed from the current notebook before execution. [Executable selection rule](../src/matrix_reality/science/scientist.js).

For stochastic measurements use the binomial likelihood with common coefficients cancelled and a log floor of 1e−12. For exact counts use log weight 0 on a match and −1000 on a mismatch. The symbolic log Bayes factor compares a uniform mixture of alternatives to H0. Reject at ln(10), retain at −ln(10) or below, and otherwise report inconclusive. The hybrid adds an independently learned Beta(1/2,1/2) response at each stochastic setting. Its prior odds against the symbolic family are 1:9. Update the mixture using sequential predictive evidence. If the empirical family exceeds half the weight, flag model mismatch. Report posterior SD of the response probability, conditional symbolic confidence and empirical weight separately. A calibrated signature requires rejection, a distinctive leading model and symbolic posterior of at least 0.9. Otherwise abstain. There is no guest label for hidden origin.

The primary loss for each seed uses one copy of the external condition to avoid duplicate evidence. Average the binary log loss in nats over 36 cell outcomes, eight settings and four instruments with equal weights, clipping forecasts to [10⁻⁶, 1−10⁻⁶]. The exact repair count is scored as a cell fraction. Cells are not independent experimental units. Report Brier score, mean absolute gap between forecast and measured fraction, reserved-setting loss, replication loss, nonlinear loss, abstentions, false signatures and null results. For proportions use Wilson 95% intervals across seed blocks. Report the independently run blind and guided triplet losses. Benchmark replay regenerates and compares every file on the same recorded runtime. A separate action-only replay checks every specimen response without consulting the scientist.

## Scope of inference

The investigator is a bounded hybrid of Bayesian model selection and online nonparametric learning. Its instrument family, prior hypotheses, decision rules and budgets are engineered. It can select and refine questions within them. It has no language model, unrestricted tools, quantum interpretation or mandate to infer a physical hierarchy. A matching blind software run is a reproducibility check. A comparison with an external investigator requires an independently committed external submission and separate confirmation of who supplied it.
