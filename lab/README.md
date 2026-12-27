# MATRIX Φ · Interactive laboratory

[Český průvodce](README.cs.md) · [Model and assumptions](MODEL.md) · [Reference output](reference.json) · [Source map](PROVENANCE.md)

Start with one question. If two identical networks receive exactly the same random inputs, how long does it take a single changed bit to affect their next outputs?

## Use MATRIX in ChatGPT

If your account has access to the private **MATRIX Φ** plugin, open [Plugins](https://chatgpt.com/plugins), connect MATRIX Φ if needed, then select it with `@` in a chat. Try either prompt.

> `@MATRIX Φ` Flip the bit at node 11 and compare the result with a change to the diagnostics alone. When do the copies first differ?

> `@MATRIX Φ` Help me compare two configurations of the same model. Keep the model version fixed and change one setting.

The first prompt runs a fixed replay directly in chat. The second gives you a link to the [configuration benchmark](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=en&mode=configs). Keep that tab open. Copy its single prompt into a fresh chat for each contestant, with no plugin or tools enabled. Paste the replies back into the original tab and score them together.

**Without plugin access**, open the [public benchmark](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=en&mode=models) or [hypothesis lab](https://matrix-omega-a.slopedgate6.chatgpt.site/experiments?lang=en) directly. After scoring, review the exported JSON for private notes, then attach it to a new chat. Ask “Which result supports my prediction, and what remains uncertain?”

## Replay the release

Use Node.js 24. From this directory, the following commands work offline with no installed packages.

```sh
node scripts/reproduce.mjs
node --test tests/*.test.mjs scripts/*.test.mjs
node scripts/tests.mjs
```

The first command asserts fixed reference values, then prints JSON. It covers both the trajectory and the controls. The tests also exercise input handling, scoring, import, isolation and replay. The last command checks a 360-step restart against uninterrupted advancement, verifies pause and resume, and checks four interventions. Extremely small diagnostics and last-place differences can depend on the math library. Compare decisions, counts and intervals before comparing raw floating-point strings.

## Use the interface

Install the locked packages once. Then run the local web server on the loopback interface.

```sh
npm ci
npm run build
npm run preview
```

Open the URL Vite prints, normally [127.0.0.1:4173](http://127.0.0.1:4173/). For development, use `npm run dev`. Append the paths below to the printed address. Use `?lang=cs` for Czech on the public pages.

| Local path | Try this |
|---|---|
| `/?experiment=bit&node=11` | Step through the two copies. Watch the first three matching outputs and the divergence at step four. |
| `/observatory` | Follow a fresh world. Pause, step, inspect the laws, level labels and observer scores, then test a copy. This Czech interface keeps the world in this page's memory. Reloading starts over. |
| `/benchmark` | Give the same prompt to 2–6 models in separate, fresh sessions. Paste the replies and record versions and constraints. The page makes no model API calls. |
| `/benchmark?mode=configs` | Keep one model fixed and vary its settings. Designate the primary pair before inspecting scores. |
| `/experiments` | Select a hypothesis, outcome, threshold, intervention and series size. Save the plan, run the series and export a JSON report or step-level CSV. |
| `/experiments?mode=data` | Enter two numeric columns of paired measurements. Each row must represent a separate pair. Interpret the sign test with the median and the tie count. |

The local Teri panel describes the hosted observer workflow. A local copy cannot contact the owner's account or continue a hosted run. The visitor supplies any external AI responses. Review notes and exports for sensitive data before sharing them.

## Read the two experiments separately

The fixed replay starts at step 48 and observes 48 more steps. Node 11 gives 583 differing node-steps out of 1,152. The series uses 16 different starting seeds and a 12-step warm-up. It measures each pair for 24 steps. Both use common random numbers within a pair.

| H1.0 intervention in B | Outcome | Estimated mean | Approximate 95% interval |
|---|---|---:|---:|
| Flip bit 11 | Differing node-steps | 20.9201% | 15.1933% to 26.6470% |
| Disable memory feedback | Mean Φ(B) − Φ(A) | +0.000196 | −0.000908 to +0.001300 |
| Replace generated bits with fair random bits | Differing node-steps | 49.7504% | 49.1586% to 50.3423% |
| Shift diagnostic values only | Differing node-steps | 0% | Zero variance |

The first result exceeds the example threshold of 10%. The second leaves the direction uncertain. The last is an exact agreement check. The unit for the interval is one paired simulation. These published inputs are for verification and exploration. Repeating them does not create independent evidence.

The P1.0 check uses two synthetic constant forecasts and the paired-data check uses fictional observations. Neither is a result for a named AI or an empirical dataset. For a new study, freeze the protocol, primary comparison and stopping rule, reserve fresh starts or collect independent measurements, and report all attempted comparisons.
