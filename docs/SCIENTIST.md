# Operating the R0 scientist

The scientist chooses a question, records predictions and a falsifier, requests a measurement, revises its beliefs and selects its next action. It has four instruments and a fixed library of candidate laws. The default hybrid strategy also learns a response curve from observations. It runs locally with no model service or language model.

## Follow one investigation

From the repository root, start the loopback dashboard.

```sh
uv sync --locked --extra dashboard
uv run --locked --extra dashboard matrix-reality dashboard
```


Open the local dashboard and select **R0 scientist**.

1. Choose **Administrator** and open **Experiment settings**. Keep **AUTONOMOUS**, **hybrid** and six batches per instrument for a 24-experiment study. Choose **New scientist**.
2. Select **One experiment** to advance by three local ticks or **Run automatically** to continue until the budget runs out. The current question, predictions and budget update as each measurement arrives.
3. **Pause** holds the in-memory study. Use **Save and pause** before closing the session. To continue, select its saved name under **Notebook** and choose **Resume checkpoint**. Completion saves the notebook automatically.
4. In **Observer**, choose a hypothesis to inspect the response curve, uncertainty, null, evidence and next question. Expand **Measurement history** for predictions and counts. **Research notebook** contains the full record. Keep the operator view private. Only use **Reveal operator evaluation** once the blind comparison, if any, is closed.

For a concrete example see the [sealed research summary](../examples/results/sci_example.json). At setting 0 the scientist found 3 failed repairs among 36 cells. At setting 7 it found 24. A new measurement at 0 again gave 3. It classified an increasing response. Several mechanisms could produce that curve. The example is separate from the benchmark.

## Run and recover from the terminal

Use each output name once. Use a short local directory if file synchronisation interferes. The following commands work from the project root with the locked environment.

```sh
uv sync --locked
uv run --locked matrix-reality scientist run --seed 811 --steps 7 --out runs/sci-prefix
uv run --locked matrix-reality scientist resume --run runs/sci-prefix --out runs/study
uv run --locked matrix-reality scientist verify --run runs/study
uv run --locked matrix-reality scientist reveal --run runs/study --out runs/study/disclosure
```

The prefix ends at tick 21. The completed study ends at tick 72. Choose `--rounds` between 3 and 12 per instrument. `--steps` counts additional batches. With `--stop-file PATH`, creating the file stops the loop before the next batch. Resume into a new directory without the flag or with a fresh stop path. Use short prefixes for durable checkpoints during a run.

- `observer/notebook.json` contains the agenda, hash chain, measurements, uncertainty, rejected or retained nulls, inconclusive outcomes, limitations and follow-up questions. The stored SHA-256 covers the canonical record. Retain the digest independently.
- `operator/checkpoint.json` contains the hidden assignment, replay material and runtime provenance. Keep it private. Preserve both directories for restoration. Verification replays the actions without the guest first, then rebuilds and compares the decision history and state.
- `disclosure/evaluation.json` holds post-seal test scores for the operator. Run `reveal` only on a complete notebook. Never give these files to a blind participant.

## Choose a mode

| Mode | Who sets the question | Available evidence |
|---|---|---|
| AUTONOMOUS | The scientist ranks feasible questions using information, novelty and cost. | Its own observations and prior model library |
| GUIDED | The operator selects one neutral topic. The scientist chooses probes. | Six batches by default for that topic |
| BLIND_PARALLEL | The scientist works independently of another investigator. | Its own observations until both reports are sealed |
| COLLABORATIVE | A new scientist can challenge a disclosed study. | Its own history plus marked peer forecasts, with origin recorded by the operator |

```sh
uv run --locked matrix-reality scientist run --mode GUIDED --focus triplet --seed 813 --out runs/guided
uv run --locked matrix-reality scientist run --mode BLIND_PARALLEL --seed 814 --out runs/blind
uv run --locked matrix-reality scientist collaborate --seed 812 --run runs/study --disclosure runs/study/disclosure --out runs/peer
uv run --locked matrix-reality scientist pair --branch matched --seed 815 --out runs/matched
uv run --locked matrix-reality scientist pair --branch independent --seed 815 --out runs/independent
```

The choices for `--focus` are `patch` (local damage), `repair` (repair violations), `pulse` (response to history) and `triplet` (third-order parity). For `run`, select `--policy passive`, `random`, `symbolic` or `hybrid`. Collaboration requires a verified disclosure covering all four topics. Its imported evidence stays marked and cannot enter a fresh blind study through this interface.

A pair uses separate hybrid and symbolic investigators. They receive the same law and budget. Matched branches share physical samples for the same instrument, ordinal and setting. Independent branches use new random streams. Their chosen designs may differ. The operator compares leading models only after sealing both reports. See `first/`, `second/` and `receipt.json` in the pair directory.

## Blind comparison with an outside analyst

Use a fresh, undisclosed blind study. Agree on the four questions, instrument definitions and equal measurement budget before any exchange. The analyst commits to a JSON object with exactly four nonempty strings, `hypothesis`, `falsifier`, `method` and `nonce`, up to 2,048 characters each. Use a fresh private nonce. For every object digest use SHA-256 over [canonical JSON](../src/matrix_reality/files.py) with sorted keys, compact separators, ASCII escapes and no trailing newline. Archive the lowercase hex commitment before releasing measurements.

```sh
uv run --locked matrix-reality scientist challenge --run runs/blind --commitment "$commitment" --out runs/challenge
uv run --locked matrix-reality scientist compare --run runs/blind --packet runs/challenge/packet.json --submission analyst.json --out runs/comparison
```

Set the shell variable `$commitment` to the 64-character digest before running `challenge`. Only `packet.json` is intended for authorized exchange. It gives the same measurements, questions and commitments, without the scientist's conclusions. The analyst returns `analyst.json` with exactly three fields. Wait for this file before running `compare`.

- `packet_sha256` is the canonical digest returned by `challenge`.
- `preregistration` is the original four-field object, including its nonce.
- `predictions` maps each of the four instrument names to eight numeric probabilities from 0 to 1 in setting order 0 through 7. Setting 4 is held out.

The operator keeps `receipts.json` and `comparison.json`. Both predictions are sealed before scoring fresh outcomes. This compares forecasts on shared data. The local protocol cannot authenticate an analyst, prove the time of a commitment, enforce external compute limits or prevent a privileged operator from disclosing results early. There is no automatic external transmission.

## Repeat the checks

```sh
uv run --locked --extra dashboard pytest
uv run --locked matrix-reality scientist benchmark --development --revision dbfa50b51e95e5aa646c904df7ac6a9ffb7cff6e --out runs/sci-dev
uv run --locked matrix-reality scientist replay --run runs/sci-dev
```


For the original experiment use the retained complete raw run directory if available to the operator. A fresh public run uses new output directories and new ticket entropy. See [protocol](PROTOCOL_SCI.md), [results](../examples/results/sci_v1.json) and [receipts](../examples/results/sci_receipts.json).
