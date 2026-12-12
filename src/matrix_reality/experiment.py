"""E01 orchestration and a persisted prepare → predict → reveal ceremony."""

import os
import re
import secrets
from pathlib import Path
from shutil import copyfile
from time import perf_counter

from .blinded import compute_predictions, dataset_hash, detector_hash, opaque_id, public_manifest
from .engine import MetaController, OverrideRule
from .evaluation import ARMS, EVENT_TICKS, MAX_TARGETS, evaluate
from .files import (
    canonical,
    digest_file,
    digest_json,
    new_directory,
    read_json,
    regular_file,
    runtime,
    write_json,
)
from .model import Law, Limits, fields
from .randomness import generator, key
from .trace import from_observations, write_trace

DEVELOPMENT = tuple(range(8))
HOLDOUT = tuple(range(1000, 1032))
ASSIGNMENT_SEED = 89173
PACKAGE = Path(__file__).parent
PROTOCOL = PACKAGE / "protocol_e01.json"
PUBLIC_TIMESTAMP = 946684800


def _config(path):
    data = read_json(path, 65_536)
    prescribed = {
        "schema_version": 1,
        "experiment_id": "MATRIX-BR-E01",
        "grid": {
            "size": 64,
            "initial_density": 0.55,
            "threshold": 0.8,
            "noise": 0.01,
            "topology": "torus",
        },
        "horizon": 100,
        "clocks": {
            "engine_steps_per_host_tick": 1,
            "world_steps_per_engine_tick": 1,
            "child_steps_per_parent_tick": 1,
        },
        "seeds": {
            "development": list(DEVELOPMENT),
            "holdout": list(HOLDOUT),
            "assignment_seed": ASSIGNMENT_SEED,
        },
        "arms": list(ARMS),
        "intervention": {
            "transition_ticks": list(EVENT_TICKS),
            "max_cells_per_event": MAX_TARGETS,
            "target": "repair_eligible",
            "timing": "post_baseline_transition",
        },
        "observer": {"view": "full_lattice_pair", "detector": "repair_violation", "threshold": 0},
        "children": {"enabled": False, "max_depth": 1, "max_per_root": 1},
        "limits": {name: getattr(Limits(), name) for name in Limits.__dataclass_fields__},
    }
    if canonical(data) != canonical(prescribed):
        raise ValueError("Config does not match the fixed E01 revision 0.1")
    return data


def _source_hash():
    return digest_json(
        {
            name: digest_file(PACKAGE / name, 512 * 1024)
            for name in (
                "model.py",
                "randomness.py",
                "engine.py",
                "observer.py",
                "trace.py",
                "files.py",
                "detector.py",
                "evaluation.py",
                "blinded.py",
                "experiment.py",
            )
        }
    )


def _assign(seeds, salt):
    namespace = key("e01-assignment", ASSIGNMENT_SEED, salt)
    ids_rng = generator(namespace, "opaque-ids")
    number = 4 * len(seeds)
    ids = sorted({ids_rng.bytes(16).hex() for _ in range(number)})
    if len(ids) != number:
        raise ValueError("Opaque ID collision. Prepare again with fresh assignment randomness.")
    association = generator(namespace, "association").permutation(number)
    permutation = generator(namespace, "presentation").permutation(number)
    mapping = [
        {"seed": seed, "arm": arm, "id": ids[index]}
        for (seed, arm), index in zip(
            ((seed, arm) for seed in seeds for arm in ARMS),
            association,
            strict=True,
        )
    ]
    return mapping, [ids[index] for index in permutation]


def _simulate_block(config, seed):
    controller = MetaController(Limits(**config["limits"]))
    controller.create_engine("laboratory", config["clocks"]["engine_steps_per_host_tick"])
    grid = config["grid"]
    for arm in ARMS:
        controller.add_world(
            "laboratory",
            arm.lower(),
            size=grid["size"],
            law=Law(grid["threshold"], grid["noise"]),
            seed=seed,
            density=grid["initial_density"],
            match_group="paired",
            clock_ratio=config["clocks"]["world_steps_per_engine_tick"],
            resident_rule=OverrideRule(EVENT_TICKS, MAX_TARGETS) if arm == "C" else None,
        )
    for tick in EVENT_TICKS:
        controller.schedule("laboratory", "b", tick, MAX_TARGETS)
        controller.schedule("laboratory", "d", tick, MAX_TARGETS, sham=True)
    observations = controller.advance(config["horizon"], capture=True)
    traces = {arm: from_observations(observations[f"laboratory/{arm.lower()}"]) for arm in ARMS}
    events = {arm: [] for arm in ARMS}
    for record in controller.audit():
        if record["operation"] == "intervention":
            events[record["world"].upper()].append(record["data"])
    return traces, events


def prepare(config_path, out, *, development=False, revision=None):
    started = perf_counter()
    config = _config(config_path)
    if revision is not None and re.fullmatch(r"[a-f0-9]{40}", revision) is None:
        raise ValueError("Expected a complete source commit SHA")
    split = "development" if development else "holdout"
    seeds = DEVELOPMENT if development else HOLDOUT
    estimated = 4 * len(seeds) * (101 * (64**2 + 4) + 8)
    if estimated > config["limits"]["max_stored_array_bytes"]:
        raise ValueError("Dataset exceeds the storage budget")
    salt = secrets.token_hex(32)
    mapping, presentation = _assign(seeds, salt)
    assignment = {"salt": salt, "mapping": mapping}
    environment = runtime()
    freeze = {
        "protocol_sha256": digest_file(PROTOCOL),
        "config": config,
        "config_sha256": digest_json(config),
        "runtime": environment,
        "environment_sha256": digest_json(environment),
        "detector_sha256": detector_hash(),
        "scientific_source_sha256": _source_hash(),
        "source_revision": revision,
        "split": split,
        "selected_seeds": list(seeds),
    }
    with new_directory(out) as run:
        private, public = run / "private", run / "public"
        staging = private / "staging"
        staging.mkdir(parents=True)
        write_json(run / "freeze.json", freeze)
        write_json(private / "assignment.json", assignment)
        write_json(
            run / "assignment_commitment.json",
            {
                "freeze_sha256": digest_file(run / "freeze.json"),
                "assignment_sha256": digest_json(assignment),
            },
        )
        ids = {(item["seed"], item["arm"]): item["id"] for item in mapping}
        event_log = {}
        for seed in seeds:
            traces, events = _simulate_block(config, seed)
            for arm, trace in traces.items():
                sample_id = ids[seed, arm]
                write_trace(staging / (sample_id + ".npz"), trace)
                event_log[sample_id] = events[arm]
        samples = public / "samples"
        samples.mkdir(parents=True)
        for sample_id in presentation:
            filename = sample_id + ".npz"
            sample = samples / filename
            copyfile(staging / filename, sample)
            (staging / filename).unlink()
            os.utime(sample, (PUBLIC_TIMESTAMP, PUBLIC_TIMESTAMP))
        staging.rmdir()
        write_json(public / "manifest.json", {"schema_version": 1, "samples": presentation})
        os.utime(public / "manifest.json", (PUBLIC_TIMESTAMP, PUBLIC_TIMESTAMP))
        if len({file.stat().st_size for file in samples.iterdir()}) != 1:
            raise ValueError("Public serialization produced nonuniform file sizes")
        write_json(private / "events.json", event_log)
        seal = {
            "assignment_record_sha256": digest_file(run / "assignment_commitment.json"),
            "dataset_sha256": dataset_hash(public, public_manifest(public)),
            "private_events_sha256": digest_file(private / "events.json"),
            "prepare_wall_seconds": round(perf_counter() - started, 6),
        }
        write_json(run / "dataset_seal.json", seal)
    return seal


def _checked_inputs(run):
    freeze_path = run / "freeze.json"
    freeze = read_json(freeze_path)
    commitment_path = run / "assignment_commitment.json"
    commitment = fields(read_json(commitment_path), "freeze_sha256", "assignment_sha256")
    seal = fields(
        read_json(run / "dataset_seal.json"),
        "assignment_record_sha256",
        "dataset_sha256",
        "private_events_sha256",
        "prepare_wall_seconds",
    )
    if (
        digest_file(freeze_path) != commitment["freeze_sha256"]
        or digest_file(commitment_path) != seal["assignment_record_sha256"]
        or freeze["protocol_sha256"] != digest_file(PROTOCOL)
        or freeze["detector_sha256"] != detector_hash()
        or freeze["scientific_source_sha256"] != _source_hash()
        or freeze["config_sha256"] != digest_json(freeze["config"])
        or freeze["environment_sha256"] != digest_json(runtime())
        or freeze["runtime"] != runtime()
    ):
        raise ValueError("Frozen plan, code or environment does not match")
    if freeze["split"] not in ("development", "holdout"):
        raise ValueError("Invalid experiment split")
    expected_seeds = DEVELOPMENT if freeze["split"] == "development" else HOLDOUT
    if freeze["selected_seeds"] != list(expected_seeds):
        raise ValueError("Invalid frozen seed inventory")

    receipt = regular_file(run / "predictions.sha256", 128).read_text(encoding="ascii").strip()
    predicted_path = run / "predictions.json"
    if receipt != digest_file(predicted_path):
        raise ValueError("Prediction freeze hash mismatch")
    prediction = read_json(predicted_path)
    public = run / "public"
    manifest = public_manifest(public)
    if dataset_hash(public, manifest) != seal["dataset_sha256"]:
        raise ValueError("Public dataset hash mismatch")
    if canonical(prediction) != canonical(compute_predictions(public)):
        raise ValueError("Frozen predictions disagree with recomputation")
    return freeze, commitment, seal, receipt, prediction, expected_seeds, manifest


def _evaluation(run):
    freeze, commitment, seal, receipt, prediction, seeds, manifest = _checked_inputs(run)
    assignment = fields(read_json(run / "private" / "assignment.json"), "salt", "mapping")
    if digest_json(assignment) != commitment["assignment_sha256"]:
        raise ValueError("Assignment commitment mismatch")
    if (
        not isinstance(assignment["salt"], str)
        or re.fullmatch(r"[0-9a-f]{64}", assignment["salt"]) is None
    ):
        raise ValueError("Invalid assignment salt")
    mapping, presentation = _assign(seeds, assignment["salt"])
    if assignment["mapping"] != mapping or manifest["samples"] != presentation:
        raise ValueError("Assignment or presentation differs from sealed procedure")
    for row in mapping:
        opaque_id(row["id"])
    event_path = run / "private" / "events.json"
    if digest_file(event_path) != seal["private_events_sha256"]:
        raise ValueError("Private event log hash mismatch")
    fixtures = read_json(PROTOCOL)["fixture_seeds"][freeze["split"]]
    normalized = evaluate(
        run / "public",
        mapping,
        read_json(event_path),
        prediction["predictions"],
        seeds,
        fixtures,
    )
    normalized["provenance"] = {
        field: freeze[field]
        for field in (
            "split",
            "protocol_sha256",
            "config_sha256",
            "detector_sha256",
            "scientific_source_sha256",
            "runtime",
            "environment_sha256",
        )
    }
    frozen_receipts = {
        "freeze_sha256": commitment["freeze_sha256"],
        "assignment_sha256": commitment["assignment_sha256"],
        "dataset_sha256": seal["dataset_sha256"],
        "private_events_sha256": seal["private_events_sha256"],
        "predictions_sha256": receipt,
    }
    return {
        "normalized": normalized,
        "source_revision": freeze["source_revision"],
        "receipts": frozen_receipts,
        "assignment_reveal": assignment,
        "prepare_wall_seconds": seal["prepare_wall_seconds"],
    }


def reveal(run):
    run = Path(run)
    with new_directory(run / "revealed") as directory:
        report = _evaluation(run)
        write_json(directory / "report.json", report, pretty=True)
        write_json(directory / "normalized.json", report["normalized"], pretty=True)
    return report


def verify(run):
    run = Path(run)
    expected = _evaluation(run)
    if canonical(read_json(run / "revealed" / "report.json")) != canonical(expected) or canonical(
        read_json(run / "revealed" / "normalized.json")
    ) != canonical(expected["normalized"]):
        raise ValueError("Revealed report differs from independently recomputed evaluation")
    return expected
