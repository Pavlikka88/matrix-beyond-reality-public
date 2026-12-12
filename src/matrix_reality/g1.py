"""Prespecified G1 controls for the three-layer profile. All labels are operator-only."""

import re
from dataclasses import asdict, replace
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from .detector import detect
from .evaluation import wilson
from .files import digest_file, digest_json, new_directory, read_json, runtime, write_json
from .layers import LayerSession, Scenario, file_hashes, readout, restore
from .model import Law, scalar_step, step
from .randomness import generator
from .trace import Trace

DEVELOPMENT = tuple(range(2000, 2004))
VERIFICATION = tuple(range(3000, 3016))
SPLIT = 8


def effective_mode(scenario, local_tick):
    """Flat D3 response from the finite input history at the R0 clock."""
    host = local_tick // scenario.stride
    return sum(
        1 << (7 - age)
        for pulse in scenario.pulse_ticks
        if 0 <= (age := (host - pulse) * scenario.engine_ratio) <= 7
    )


def float32_step(grid, law, noise):
    counts = np.zeros_like(grid)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            counts += np.roll(grid, (dy, dx), axis=(0, 1))
    q = counts.astype(np.float32) / np.float32(9)
    damage = noise.astype(np.float32) < np.float32(law.noise) * (np.float32(1) - q)
    return np.where(q < np.float32(law.threshold), 1, np.where(damage, 0, grid)).astype(np.uint8)


def alternatives(scenario, initial, noise_key):
    """Replay the same random field with no reference to the running hierarchy."""
    d3, memoryless, low = [initial], [initial], [initial]
    modes = []
    for tick in range(scenario.host_ticks * scenario.stride):
        noise = generator(noise_key, tick).random(initial.shape)
        code = effective_mode(scenario, tick)
        modes.append(code)
        law = Law(scenario.threshold, scenario.base_noise + scenario.gain * code / 256)
        present = int(tick // scenario.stride in scenario.pulse_ticks)
        short_law = Law(scenario.threshold, scenario.base_noise + scenario.gain * present / 2)
        d3.append(scalar_step(d3[-1], law, noise))
        memoryless.append(step(memoryless[-1], short_law, noise))
        low.append(float32_step(low[-1], law, noise))
    return modes, np.stack(d3), np.stack(memoryless), np.stack(low)


def difference(left, right):
    changed = left != right
    frames = np.flatnonzero(changed.any(axis=(1, 2)))
    return {"cells": int(changed.sum()), "first_frame": int(frames[0]) if frames.size else None}


def _restart(scenario, direct, folder):
    partial = LayerSession(scenario)
    partial.advance(SPLIT)
    partial.save(folder / "prefix")
    restarted = restore(folder / "prefix")
    restarted.advance()
    restarted.save(folder / "resumed")
    return file_hashes(direct) == file_hashes(folder / "resumed")


def _condition(scenario, folder):
    session = LayerSession(scenario)
    modes, d3, short, low = alternatives(scenario, session.world.grid(), session.world.noise_key)
    session.advance()
    session.save(folder)
    truth = session.truth()
    measured = readout(truth, scenario)
    ideal = replace(scenario, false_positive=0.0, false_negative=0.0)
    reference = Trace(truth.ticks, truth.tau, d3)
    sensor = difference(truth.grids, measured.grids)
    memoryless = difference(truth.grids, short)
    precision = difference(truth.grids, low)
    clean_s = detect(truth.grids, truth.tau)["S"]
    checks = {
        "mode": modes == [row["mode"] for row in session.timeline for _ in range(scenario.stride)],
        "d3": np.array_equal(d3, truth.grids),
        "ideal": np.array_equal(readout(reference, ideal).grids, truth.grids),
        "noisy": np.array_equal(readout(reference, scenario).grids, measured.grids),
        "clean_repair": clean_s == 0,
        "sensor_response": sensor["cells"] > 0,
    }
    if scenario.pulse_ticks:
        checks["memory_tail"] = any(
            row["mode"] > 0 and not row["pulse"] for row in session.timeline
        )
    else:
        checks["quiet"] = not any(modes) and memoryless["cells"] == 0
    np.savez(
        folder.with_suffix(".npz"),
        allow_pickle=False,
        d3=d3,
        memoryless=short,
        binary32=low,
        modes=np.asarray(modes, dtype=np.uint8),
    )
    return truth.grids, {
        "checks": checks,
        "memoryless": memoryless,
        "binary32": precision,
        "sensor": sensor,
        "d3": difference(truth.grids, d3),
        "clean_S": clean_s,
        "sensor_S": detect(measured.grids, measured.tau)["S"],
    }


def _block(profile, seed, folder):
    driven = replace(profile, seed=seed)
    quiet = replace(driven, pulse_ticks=())
    a, e0 = _condition(quiet, folder / "e0")
    b, e1 = _condition(driven, folder / "e1")
    split = driven.pulse_ticks[0] * driven.stride + 1
    checks = {
        "before_pulse": np.array_equal(a[:split], b[:split]),
        "restart": _restart(driven, folder / "e1", folder),
        "e0": all(e0["checks"].values()),
        "e1": all(e1["checks"].values()),
    }
    return {"seed": seed, "checks": checks, "drive": difference(a, b), "e0": e0, "e1": e1}


def summarize(blocks):
    count = len(blocks)
    result = {
        "all_controls": all(all(b["checks"].values()) for b in blocks),
        "drive": wilson(sum(b["drive"]["cells"] > 0 for b in blocks), count),
        "exact_restarts": sum(b["checks"]["restart"] for b in blocks),
    }
    for env in ("e0", "e1"):
        rows = [b[env] for b in blocks]
        result[env] = {
            "different_blocks": {
                arm: wilson(sum(row[arm]["cells"] > 0 for row in rows), count)
                for arm in ("d3", "memoryless", "binary32", "sensor")
            },
            "clean_S": sum(row["clean_S"] for row in rows),
            "sensor_S": sum(row["sensor_S"] for row in rows),
        }
    passed = (
        result["all_controls"]
        and result["drive"]["count"] > 0
        and result["e1"]["different_blocks"]["memoryless"]["count"] > 0
    )
    return {"status": "PASS" if passed else "FAIL", "blocks": count, **result}


def _sources():
    package = Path(__file__).parent
    return {
        name: digest_file(package / name)
        for name in (
            "__init__.py",
            "g1.py",
            "layers.py",
            "engine.py",
            "checkpoint.py",
            "model.py",
            "randomness.py",
            "observer.py",
            "trace.py",
            "detector.py",
            "evaluation.py",
            "files.py",
        )
    }


def run(profile, out, *, development, revision):
    if profile != Scenario():
        raise ValueError("G1 requires the fixed three-layer profile")
    if type(development) is not bool or not re.fullmatch("[0-9a-f]{40}", revision):
        raise ValueError("Specify a G1 split and full source commit SHA")
    seeds = DEVELOPMENT if development else VERIFICATION
    with new_directory(out) as directory:
        blocks = [_block(profile, seed, directory / str(seed)) for seed in seeds]
        summary = summarize(blocks)
        report = {
            "protocol": "MATRIX-BR-G1-v1",
            "development": development,
            "revision": revision,
            "sources": _sources(),
            "runtime": runtime(),
            "scenario": asdict(profile),
            "raw_sha256": digest_json(file_hashes(directory)),
            "blocks": blocks,
            "summary": summary,
        }
        write_json(directory / "report.json", report, pretty=True)
    return summary


def verify(directory):
    report = read_json(directory / "report.json", 256 * 1024)
    with TemporaryDirectory() as temp:
        expected = Path(temp) / "expected"
        result = run(
            Scenario.parse(report["scenario"]),
            expected,
            development=report["development"],
            revision=report["revision"],
        )
        if file_hashes(directory) != file_hashes(expected):
            raise ValueError("G1 replay mismatch")
    return result
