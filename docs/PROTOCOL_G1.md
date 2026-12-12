# G1 v1 • Three-layer engineering diagnostics

MATRIX-BR-002, 2026-12-12. Baseline engineering definitions of D3 and e0/e1. Passing these tests validates the specified classical implementation, not a physical hierarchy.

## Research question and conditions

Can the same observable lattice history result from a stateful layer and from a single effective rule with finite input history? Does removing that history lead to a detectable difference under matched forcing?

The [fixed profile](../configs/three_layers.json) has a 32 × 32 torus, Bernoulli initial density 0.55 and 24 host intervals. Each interval spans r = 2 scheduler ticks and k = 4 local transitions. All three clocks start at zero. No child, resident action or rule override is enabled.

* R+2 supplies a binary input u[t] at each zero-based host boundary. Environment **e0** is quiet. **e1** pulses at 2, 7, 8, 15 and 20.
* R+1 starts empty. One bit expires per elapsed scheduler tick. At the boundary the new unsigned eight-bit mode is h[t] = floor(h[t−1] / 2^r) + 128 u[t]. The law is held throughout the next interval. The mode cannot exceed 255.
* R0 uses the original synchronous transition with threshold 0.42 and damage parameter p[t] = 0.16 + 0.8 h[t]/256. For pre-step occupied fraction q in a wrapped 3 × 3 neighborhood, repair to one if q < 0.42. Otherwise set the cell to zero if `U < p[t](1−q)`, retaining its previous value in all other cases. U is the existing local tick-keyed PCG64 array. The hidden input modulates the law within its valid range.
* **D3** is a flat reference given only the external script, clock ratios, initial grid and matched noise tape. At local transition n it computes t = floor(n/k), then sums 2^(7−jr) over scripted pulses at t−j with 0 ≤ jr ≤ 7. It evaluates the scalar lattice oracle. It never reads the R+1 code, live law or host audit. A memoryless comparator keeps only j = 0.
* By induction, each pulse occupies a different bit after the shift. Expired terms are exactly zero. Hence the finite sum equals h[t] for any legal script and fixed ratios. The matched noise, initial state and equal threshold give equal successor grids, then equal records under any shared deterministic readout. A disagreement falsifies this implementation of equivalence. Equal records cannot identify the implementation. A difference from the memoryless rule only distinguishes that narrower comparator.

## Inputs and measurements

The observer receives one fixed-name trace with consecutive **local** ticks, constant repair threshold and measured binary grids, and a versioned sample manifest. Clean and noisy views are tested separately. The saved public folder contains only the configured channel. Administrator files contain truth, scripted inputs, clocks, RNG metadata and recovery data. Readout draws once per frame and cell from a distinct seed namespace. Zero flips to one with probability 0.01 and one flips to zero with probability 0.03. Adjacent pairs reuse the same measured middle frame. These are passive measurements. The dashboard roles and local files assume a trusted operator.

For both environments use paired seeds 2000–2003 in development and 3000–3015 once frozen for fresh verification. The CLI profile seed is replaced with each block seed. Do not select blocks on outcomes. No E01 held-out inputs are used. This is a deterministic implementation comparison with known labels, without blind attribution or fitted parameters.

## Decision rule fixed before verification

* H0 for the memoryless comparison is path equality under matched inputs. Reject exact equality on any cell difference. Require no such difference in e0 and at least one divergent e1 block as a sensitivity check. Require e1 and quiet trajectories to agree up to and including the frame just before the first pulse and differ in at least one later frame across the batch.
* For every block require exact D3 equality of the mode sequence, raw grids, ideal observations and noisy observations, and zero clean repair violations. Require a nonzero readout error and a change of h after pulse removal in e1. Report apparent noisy repair violations separately without assigning them to hidden interventions.
* Require an exact checkpoint restart after eight host intervals in e1, where a second pulse is pending. Compare all saved bytes including sensor trace, hidden history, audit and controller snapshot against a direct run. Recompute the entire batch for verification. A failure is retained, and any changed protocol needs new verification inputs.
* Record binary32 versus binary64 full-trajectory cell differences on a matched tape. Compute occupancy, threshold, probability and draws in binary32 for the sensitivity arm. This descriptive comparison has no agreement cutoff. A targeted near-threshold fixture checks that the diagnostic can expose rounding. Exact replay refers to the pinned runtime and binary64 path.
* Report counts, cell discrepancies and first divergence by paired seed. Give Wilson 95% intervals for fractions of seed blocks with a difference, treating blocks as independent draws for that descriptive summary. Cells and ticks within a trajectory are dependent. Exact assertions use no fitted tolerance or significance threshold. The master criterion is conjunction of the required checks.

Only original software and compact receipts belong in Git. Raw per-block outputs stay in the local run directory. The results describe synthetic classical dynamics and give no evidence about physical reality.
