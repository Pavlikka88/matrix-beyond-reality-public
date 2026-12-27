# Reproduction guide for edition 2.0.0

For MATRIX Φ, see the [laboratory procedure](lab/README.md), [mathematical definitions](lab/MODEL.md) and [source record](lab/PROVENANCE.md). From the repository root, run `node lab/scripts/reproduce.mjs` with Node.js 24 to regenerate the reference checks. The public website may change after archiving.

## Verify the distribution

Start in a newly extracted software directory. The supplied SHA256SUMS.txt lists every distribution file except itself. Check it before installation with `sha256sum -c SHA256SUMS.txt` where available. For PowerShell use the following check.

```powershell
Get-Content SHA256SUMS.txt | ForEach-Object {
  $expected, $file = $_ -split '  ', 2
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) { throw $file }
}
```

## Original three-layer simulator · Python package 0.1.0

Install uv and use a local writable directory. Network access is needed to fetch missing packages. Use new paths for every output. The revision argument below identifies the exported baseline and is supplied as a label. The software does not require Git.

### Install and test

```sh
uv sync --locked --extra dashboard
uv run --locked --extra dashboard pytest -q
```

## Split the three-layer run at host tick 8

```sh
uv run --locked --extra dashboard matrix-reality layers run --config configs/three_layers.json --host-steps 8 --out runs/first
uv run --locked --extra dashboard matrix-reality layers resume --run runs/first --out runs/universe
uv run --locked --extra dashboard matrix-reality layers verify --run runs/universe
```

Expect 24 host, 48 scheduler and 96 lattice ticks. Run `uv run --locked --extra dashboard matrix-reality dashboard` and choose **Universe** to inspect saved sensor data.

## Use all four modes

```sh
uv run --locked --extra dashboard matrix-reality scientist run --seed 811 --steps 7 --out runs/prefix
uv run --locked --extra dashboard matrix-reality scientist resume --run runs/prefix --out runs/auto
uv run --locked --extra dashboard matrix-reality scientist verify --run runs/auto
uv run --locked --extra dashboard matrix-reality scientist run --mode GUIDED --focus triplet --seed 813 --out runs/guided
uv run --locked --extra dashboard matrix-reality scientist verify --run runs/guided
uv run --locked --extra dashboard matrix-reality scientist run --mode BLIND_PARALLEL --seed 814 --out runs/blind
uv run --locked --extra dashboard matrix-reality scientist verify --run runs/blind
uv run --locked --extra dashboard matrix-reality scientist reveal --run runs/auto --out runs/auto/disclosure
uv run --locked --extra dashboard matrix-reality scientist collaborate --seed 812 --run runs/auto --disclosure runs/auto/disclosure --out runs/peer
uv run --locked --extra dashboard matrix-reality scientist verify --run runs/peer
uv run --locked --extra dashboard matrix-reality scientist pair --branch matched --seed 815 --out runs/matched
uv run --locked --extra dashboard matrix-reality scientist pair --branch independent --seed 815 --out runs/independent
```

Default four-topic notebooks finish after 24 experiments at local tick 72. Guided work uses six batches on one topic. The new collaborative notebook imports only forecasts from a disclosed study. The blind example tests software functionality. It supplies no independent human submission.

## Run the three benchmark protocols

```sh
uv run --locked --extra dashboard matrix-reality experiment prepare --config configs/e01.json --revision dbfa50b51e95e5aa646c904df7ac6a9ffb7cff6e --out runs/e01
uv run --locked --extra dashboard matrix-reality experiment predict --public runs/e01/public --out runs/e01/predictions.json
uv run --locked --extra dashboard matrix-reality experiment reveal --run runs/e01
uv run --locked --extra dashboard matrix-reality experiment verify --run runs/e01
uv run --locked --extra dashboard matrix-reality g1 run --config configs/three_layers.json --revision dbfa50b51e95e5aa646c904df7ac6a9ffb7cff6e --out runs/g1
uv run --locked --extra dashboard matrix-reality g1 verify --run runs/g1
uv run --locked --extra dashboard matrix-reality scientist benchmark --revision dbfa50b51e95e5aa646c904df7ac6a9ffb7cff6e --out runs/sci
uv run --locked --extra dashboard matrix-reality scientist replay --run runs/sci
```

These commands run the known 32 E01, 16 G1 and 12 SCI blocks. For shorter preflights add `--development` to prepare, g1 run and scientist benchmark. See the [E01](docs/PROTOCOL_E01.md), [G1](docs/PROTOCOL_G1.md) and [SCI](docs/PROTOCOL_SCI.md) protocols. For blind workflow practice separate the E01 participant from all operator files.

The [reference summaries](examples/results/) preserve the original measurements and historical provenance. The E01 normalized results can agree despite new salts. Compare G1 trajectories and control counts separately from the revision label. Fresh SCI ticket entropy can change randomized actions, report digests and scores. The replay command checks the complete **new** study against itself. Original assignments and replay secrets are excluded.

The historical SCI receipt identifies the original protocol before removal of administrative references. Its hash is retained for provenance. Use SHA256SUMS.txt to check the distributed protocol. The scientific definitions and source modules are unchanged. The hybrid failed the prespecified superiority test (7 wins, 5 losses, p = 0.774414). The twelve blocks are the independent units.
