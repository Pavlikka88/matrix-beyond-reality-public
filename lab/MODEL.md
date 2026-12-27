# How relationships and memory shape a binary network

## The claim under test

MATRIX Φ asks whether a network can change its future interactions by measuring its own past. In the Ω-A implementation, shared information affects **which** neighbour a node selects. A memory of joint changes in network structure and prediction depth affects **whether** it copies that neighbour. The resulting bits change the measurements used at the next step.

This is a constructive example of a feedback loop inspired by Theory Φ. Its rules make the loop possible. Its consequences can be measured by running two copies with the same random inputs and changing one rule or one bit. The numerical choices below are modelling assumptions. A derivation from first principles and a test against an independent physical system remain open.

Ω-A runs one network. The three coupled layers and internal scientist of the earlier v0.1.0 simulator are a separate experiment in this repository. The network, its measurements and the observer described here have different roles within a single experiment.

## A reproducible observation

Run this from the `lab` directory with Node.js.

```sh
node --input-type=module -e "
import {replay} from './lib/replay.mjs'
for (const kind of ['bit', 'sigma']) {
  const r = replay(kind, 11)
  console.log(kind, r.firstDifference, r.differentBits, r.comparedBits)
}"
```

| Change in copy B | First subsequent disagreement | Differing node-steps |
| --- | --- | --- |
| Flip the most recent bit at node 11 | +4 | 583 of 1,152 |
| Shift three diagnostic values | None | 0 of 1,152 |

Both pairs start at step 48 of the reference run with seed 423001. The count excludes the intervention itself. In the first pair, the two copies produce identical new bits for three steps while their histories still differ. The first visible disagreement arrives on the fourth step. Each node can disagree repeatedly, so the 1,152 comparisons are dependent. These numbers describe **one initial state**.

## How a step works

### 1. Set the initial conditions

[initial in omega.mjs](lib/omega.mjs) builds 24 histories of 48 binary values. Each block of six nodes starts with one template history and five copies perturbed at a nominal bit-flip rate of 15%. The template values vary by seed. The perturbation pattern uses a separate, fixed sequence across seeds.

The four starting families, the binary alphabet, the window length and the clock are imposed. Subsequent links, component memberships, forecasts and differences between trajectories are calculated. A later group can persist, split or merge under a chosen threshold. Its presence alone cannot establish that structure arose from an unstructured beginning.

### 2. Measure the state

[measure and selfModel in phi.mjs](lib/phi.mjs) use only the histories available before the next update.

* **Pair weight** $I_{ij}$ is the empirical mutual information of two aligned histories in bits. With only 48 observations, even independent histories can yield positive estimates. This symmetric quantity supplies no direction of causation.
* **Structure** Φ is the mean of all 276 pair weights, including zeros. Components join edges of at least 0.10 bit. The [replay](lib/replay.mjs) draws baseline edges from 0.007 bit for visibility. The [map coordinates](app/constellation.jsx) have no role in the dynamics.
* **Forecast depth** starts at one. A node initially predicts its most recent bit. It forms an error sequence by taking the XOR of consecutive bits. If adjacent errors share at least 0.10 bit of information, the last error modifies the forecast and the procedure repeats on the errors, up to depth five. The network average is R.

### 3. Generate all 24 new bits synchronously

For each node, [step](lib/phi.mjs) draws one other node with probability proportional to $I_{ij}^3 + 0.00005$. The small positive offset keeps every other node eligible. The probability of using that neighbour's current bit is

$$
C_t = 0.68 + 0.21 \tanh(2000 M_t).
$$

Otherwise the node uses its own forecast. The selected bit flips with probability 0.10. All nodes read the same pre-update state. Each history then drops its oldest entry and appends the new bit.

### 4. Write memory for the next step

After measuring the updated network, the process variable multiplies the two fractional changes. Memory starts at zero and the default decay rate is $\lambda = 0.03$ per step.

$$
\Omega_t = \frac{\Phi_t-\Phi_{t-1}}{\Phi_{t-1}}
            \frac{R_t-R_{t-1}}{R_{t-1}},
\qquad
M_t = e^{-\lambda}M_{t-1} +
      \Phi_t\Omega_t \frac{1-e^{-\lambda}}{\lambda}.
$$

Ω is undefined at initialization or with a zero denominator. It can be positive during simultaneous decline as well as growth. An unchanged R gives zero Ω even when Φ changes. The update for M assumes a constant input over one step. At zero decay its input term reduces to ΦΩ. At the next step the nodes use these updated weights, forecasts and memory alongside their current bits and fresh random draws.

## Which parts of the theory are measured?

The [law catalogue](lib/laws.mjs) records 14 definitions, their interpretation and open assumptions. The following calculations complete the measurement chain after Φ, R, Ω and M. They can change the displayed diagnostics without changing future bits.

| Quantity | Implementation and interpretation |
| --- | --- |
| Q, Γ, Π, Ψ, Θ | Start with the list (Φ, Ω, M). At each stage divide the squared product of all current entries by the sum of their powers, then append the result. The successive powers are 2, 4, 5, 6 and 7. A vanishing denominator leaves the result undefined. Signed logarithms preserve information about very small values. |
| ρ | Root mean square of the 276 weights. This proxy measures concentration at fixed Φ. The broader theory's proposed consistency relation still needs an independent definition and test. |
| ΔΣ, L | The two proposed prescriptions give $(\rho^2-\rho_0^2)/2$ and $\ln(\rho/\rho_0)$ respectively. For positive values they are related by $\Delta\Sigma=\rho_0^2(e^{2L}-1)/2$. The simulator keeps them separate. |
| ΙΩΤΑ | Starts at zero and moves toward $A_t=1+\Theta_t\Delta\Sigma_t\rho_t$ by the rule $J_t=A_t+(J_{t-1}-A_t)/e$, writing J for ΙΩΤΑ. Even zero correction produces $1-e^{-t}$. The observatory tracks the signed residual separately. |

The interpretive names of these quantities do not establish meaning, awareness or unity. The network has no physical geometry or calibrated time scale. It does not solve a continuum field equation.

## What the observer can see

[advance in omega.mjs](lib/omega.mjs) records predictions before each update and scores them afterward. It compares the node predictor with repeating the previous bit and with a majority vote among the other 23 nodes. A separate observer tracks the error rate of each node with weight 0.05 on the latest error. This gives a probability forecast scored by squared error. The observer's estimates never enter the transition.

The [R0–R12 catalogue](lib/levels.mjs) maps ideas to possible tests. R0–R4 cover traces, regulation, self-modelling, error estimates and revision. R5 lacks a transition criterion. R6–R9 raise questions about collective estimates, adaptation, memory and network conditions. R10–R12 concern communication, mutual influence and a proposed endpoint. A forecast depth of three does not certify R3. No continuous sequence of qualifying tests is established here.

[Teri](app/panels.jsx) is an external observer role. On request an observer can review a snapshot, inspect the rules and compare temporary copies. The automatic consistency checks use the simulator itself. There is no continuously running language model inside the network.

## Four ways to test a question

**Paired intervention.** [experiment](lib/omega.mjs) leaves the source state untouched. Copies A and B consume equal random draws. B alone receives one of four changes.

| Intervention | What changes | What it tests |
| --- | --- | --- |
| `bit` | Flip the last bit once and recompute measurements. | Sensitivity to a local perturbation. |
| `memory` | Fix copying probability at 0.68 while memory continues to update. | Contribution of the feedback path. |
| `noise` | Generate fresh fair bits in B at every step. | A broad comparison with random output. |
| `sigma` | Shift ΔΣ, L and ΙΩΤΑ once. | Negative control. Any later bit or Φ disagreement contradicts the intended separation. |

**Hypothesis series H1.0.** [Choose the plan](lib/trial-protocol.mjs) before inspecting outcomes. [Run](lib/trials.mjs) 8, 16 or 32 pairs with 12 warm-up steps and 12, 24 or 48 measured steps. Choose either the percentage of differing node-steps or the time average of Φ(B) minus Φ(A). The approximate two-sided 95% Student interval uses **one summary per pair**. A directional decision requires the interval to lie entirely on one side of the chosen threshold. Zero variance or a failed diagnostic control in a control run leaves the decision uncertain. The shared perturbation pattern, small samples and repeated searches limit inference.

**AI forecasting P1.0.** [The benchmark](lib/benchmark.mjs) gives two to six contestants the same partial observations from 12 new network starts after 12 warm-up steps. Each predicts the probability of a disagreement between copies for each of the four targets with the highest source weights per case, exactly three steps after a source flip. Score 48 probabilities by mean squared error (Brier score, lower is better). Compare against constant forecasts of 0 and 0.5. Only A and B receive a primary comparison, using paired case losses **A minus B**. A decision requires at least one disagreement, an absolute gap of at least 0.01 and an approximate 95% interval excluding zero. Model identity, tool use and response budgets are self-reported. [Recomputing a report](lib/benchmark-import.mjs) checks consistency. A ranking in this task cannot establish general intelligence.

**External paired measurements.** [The sign test](lib/paired.mjs) takes up to 500 independent A/B pairs. It counts positive and negative B minus A differences, omits ties for the exact two-sided binomial test and includes ties in the reported median. Its null assigns equal probability to either sign among non-ties. The decision uses $p<0.05$. Repeated steps from one trajectory would violate the independence assumption.

## A stronger next test

A change in bits establishes sensitivity. To claim a benefit from memory, specify a performance measure in advance, compare feedback with a fixed copying probability and a control matched for average copying, and evaluate on reserved starts with independently varied initial perturbations. Report failures as well as successes. A physical claim would additionally need an independently measurable prediction that distinguishes the theory from competing explanations.
