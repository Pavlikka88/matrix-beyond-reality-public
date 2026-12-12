"""Versioned JSON plus NPZ serialization at a complete host tick boundary."""

from dataclasses import asdict
from pathlib import Path

import numpy as np

from . import __version__
from .engine import (
    MAX_AUDIT_RECORDS,
    MAX_RATIO,
    ChildRule,
    ChildSimulator,
    Event,
    MetaController,
    OverrideRule,
    RealityEngine,
    Universe,
    identifier,
    ratio,
)
from .files import (
    digest_file,
    digest_json,
    new_directory,
    read_arrays,
    read_json,
    runtime,
    write_json,
)
from .model import Law, Limits, binary_grid, fields, integer
from .randomness import valid_key

CHECKPOINT_FORMAT = 1
CHECKPOINT_LIMIT = 16 * 1024**2


def _pack(controller):
    arrays = {}
    engines = []
    for name, engine in sorted(controller._engines.items()):
        worlds = []
        for world_name, world in sorted(engine._worlds.items()):
            index = len(arrays)
            arrays[f"grid_{index}"] = world._grid
            child = None
            if world.child is not None:
                arrays[f"child_{index}"] = world.child._grid
                child = {"tick": world.child.tick, "noise_key": world.child.noise_key}
            worlds.append(
                {
                    "id": world_name,
                    "size": world._grid.shape[0],
                    "law": asdict(world.law),
                    "keys": {
                        "noise": world.noise_key,
                        "target": world.target_key,
                        "child": world.child_key,
                    },
                    "ratio": world.clock_ratio,
                    "tick": world.tick,
                    "paused": world.paused,
                    "child_rule": asdict(world.child_rule) if world.child_rule else None,
                    "resident_rule": asdict(world.resident_rule) if world.resident_rule else None,
                    "pending": [
                        {"tick": tick, **asdict(event)}
                        for tick, event in sorted(world.pending.items())
                    ],
                    "child": child,
                    "lineage": world.lineage,
                }
            )
        engines.append(
            {"id": name, "ratio": engine.clock_ratio, "tick": engine.tick, "worlds": worlds}
        )
    state = {
        "phase": "host_boundary",
        "host_tick": controller.host_tick,
        "world_steps": controller.world_steps,
        "limits": asdict(controller.limits),
        "engines": engines,
        "audit": controller.audit(),
    }
    return state, arrays


def save_checkpoint(controller, path):
    state, arrays = _pack(controller)
    with new_directory(path) as directory:
        archive = directory / "state.npz"
        np.savez(archive, allow_pickle=False, **arrays)
        payload = {
            "format_version": CHECKPOINT_FORMAT,
            "matrix_version": __version__,
            "runtime": runtime(),
            "arrays_sha256": digest_file(archive),
            "state": state,
        }
        write_json(
            directory / "checkpoint.json", {"payload": payload, "sha256": digest_json(payload)}
        )


def _law(data):
    return Law(**fields(data, "threshold", "noise"))


def child_rule(data):
    if data is None:
        return None
    fields(data, "spawn_tick", "size", "ratio", "density", "law")
    return ChildRule(
        data["spawn_tick"], data["size"], data["ratio"], data["density"], _law(data["law"])
    )


def resident_rule(data):
    if data is None:
        return None
    fields(data, "ticks", "count")
    if type(data["ticks"]) is not list:
        raise ValueError("Resident ticks must be an array")
    return OverrideRule(tuple(data["ticks"]), data["count"])


def _validate_lineage(world, engine):
    lineage = world.lineage
    if lineage is None:
        return
    fields(lineage, "parent", "tick", "mode")
    if lineage["mode"] not in ("matched", "independent"):
        raise ValueError("Invalid lineage mode")
    parent = engine._worlds.get(identifier(lineage["parent"]))
    if parent is None:
        raise ValueError("Unknown lineage parent")
    integer(lineage["tick"], "branch tick", 0, min(world.tick, parent.tick))
    visited = {world.name}
    while parent is not None:
        if parent.name in visited:
            raise ValueError("Cyclic lineage")
        visited.add(parent.name)
        parent = engine._worlds[parent.lineage["parent"]] if parent.lineage else None


def _specification(state):
    fields(state, "phase", "host_tick", "world_steps", "limits", "engines", "audit")
    if state["phase"] != "host_boundary" or type(state["engines"]) is not list:
        raise ValueError("Checkpoints must represent host boundaries")
    limits = Limits(**fields(state["limits"], *Limits.__dataclass_fields__))
    integer(len(state["engines"]), "engine count", 0, limits.max_live_root_worlds)
    specs = {}
    roots = 0
    for engine in state["engines"]:
        fields(engine, "id", "ratio", "tick", "worlds")
        if type(engine["worlds"]) is not list:
            raise ValueError("Expected a world array")
        for world in engine["worlds"]:
            fields(
                world,
                "id",
                "size",
                "law",
                "keys",
                "ratio",
                "tick",
                "paused",
                "child_rule",
                "resident_rule",
                "pending",
                "child",
                "lineage",
            )
            size = integer(world["size"], "size", 3, limits.max_grid_size)
            index = len(specs)
            roots += 1
            specs[f"grid_{index}"] = ("u1", lambda shape, size=size: shape == (size, size))
            if world["child"] is not None:
                rule = child_rule(world["child_rule"])
                if rule is None:
                    raise ValueError("Child requires a broker rule")
                size = integer(rule.size, "child size", 3, limits.max_grid_size)
                specs[f"child_{index}"] = ("u1", lambda shape, size=size: shape == (size, size))
            if roots > limits.max_live_root_worlds or len(specs) > limits.max_total_live_worlds:
                raise ValueError("Checkpoint exceeds universe limits")
    return limits, specs


def _restore_world(data, grid, child_grid, limits):
    binary_grid(grid)
    tick = integer(data["tick"], "local tick", 0, limits.max_ticks)
    fields(data["keys"], "noise", "target", "child")
    if type(data["paused"]) is not bool or type(data["pending"]) is not list:
        raise ValueError("Invalid pause or queue state")
    child_policy = child_rule(data["child_rule"])
    resident = resident_rule(data["resident_rule"])
    if resident:
        integer(resident.count, "resident count", 1, grid.size)
        if any(event_tick >= limits.max_ticks for event_tick in resident.ticks):
            raise ValueError("Resident event exceeds checkpoint horizon")
    pending = {}
    for item in data["pending"]:
        fields(item, "tick", "mode", "count")
        slot = integer(item["tick"], "pending tick", tick, limits.max_ticks - 1)
        if slot in pending or (resident and slot in resident.ticks):
            raise ValueError("Conflicting pending events")
        pending[slot] = Event(item["mode"], integer(item["count"], "event count", 1, grid.size))
    child = None
    if child_policy:
        integer(child_policy.spawn_tick, "spawn tick", 1, limits.max_ticks)
        integer(child_policy.size, "child size", 3, limits.max_grid_size)
        if (child_grid is not None) != (tick >= child_policy.spawn_tick):
            raise ValueError("Child presence is inconsistent with broker clock")
        if child_grid is not None:
            binary_grid(child_grid)
            fields(data["child"], "tick", "noise_key")
            child_tick = integer(data["child"]["tick"], "child tick", 1, limits.max_ticks)
            if child_tick != (tick - child_policy.spawn_tick + 1) * child_policy.ratio:
                raise ValueError("Child counter is inconsistent with parent clock")
            child = ChildSimulator(
                child_grid,
                child_policy.law,
                valid_key(data["child"]["noise_key"]),
                child_tick,
            )
    return Universe(
        identifier(data["id"]),
        grid,
        _law(data["law"]),
        valid_key(data["keys"]["noise"]),
        valid_key(data["keys"]["target"]),
        valid_key(data["keys"]["child"]),
        ratio(data["ratio"]),
        child_policy,
        resident,
        tick,
        data["paused"],
        pending,
        child,
        data["lineage"],
    )


def _restore_audit(controller, audit):
    operations = {
        "create_engine",
        "create_world",
        "create_child",
        "schedule",
        "engine_clock",
        "world_clock",
        "law",
        "pause",
        "resume",
        "fork",
        "intervention",
    }
    if type(audit) is not list or len(audit) > MAX_AUDIT_RECORDS:
        raise ValueError("Invalid audit length")
    previous_tick = 0
    for seq, record in enumerate(audit, 1):
        fields(record, "seq", "host_tick", "engine", "world", "operation", "data")
        integer(record["seq"], "audit sequence", seq, seq)
        previous_tick = integer(
            record["host_tick"], "audit tick", previous_tick, controller.host_tick
        )
        engine = controller.engine(identifier(record["engine"]))
        operation = record["operation"]
        if (
            type(operation) is not str
            or operation not in operations
            or type(record["data"]) is not dict
        ):
            raise ValueError("Invalid audit record")
        if operation in ("create_engine", "engine_clock"):
            if record["world"] is not None:
                raise ValueError("Engine command cannot reference a world")
        elif identifier(record["world"]) not in engine._worlds:
            raise ValueError("Unknown audit world")
    controller._audit = audit


def load_checkpoint(path):
    directory = Path(path)
    if directory.is_symlink() or not directory.is_dir():
        raise ValueError("Expected a checkpoint directory")
    envelope = read_json(directory / "checkpoint.json", CHECKPOINT_LIMIT)
    fields(envelope, "payload", "sha256")
    payload = fields(
        envelope["payload"],
        "format_version",
        "matrix_version",
        "runtime",
        "arrays_sha256",
        "state",
    )
    integer(payload["format_version"], "format version", CHECKPOINT_FORMAT, CHECKPOINT_FORMAT)
    if payload["matrix_version"] != __version__ or payload["runtime"] != runtime():
        raise ValueError("Checkpoint version or runtime is incompatible")
    if digest_json(payload) != envelope["sha256"]:
        raise ValueError("Checkpoint metadata hash mismatch")
    state = payload["state"]
    limits, specs = _specification(state)
    archive = directory / "state.npz"
    if digest_file(archive) != payload["arrays_sha256"]:
        raise ValueError("Checkpoint array hash mismatch")
    arrays = read_arrays(archive, specs, limits.max_stored_array_bytes)
    controller = MetaController(limits)
    controller.host_tick = integer(state["host_tick"], "host tick", 0, limits.max_ticks)
    controller.world_steps = integer(state["world_steps"], "world steps", 0, limits.max_world_steps)
    index = 0
    for data in state["engines"]:
        name = identifier(data["id"])
        if name in controller._engines:
            raise ValueError("Duplicate engine ID")
        tick = integer(data["tick"], "engine tick", 0, controller.host_tick * MAX_RATIO)
        engine = RealityEngine(name, ratio(data["ratio"]), tick)
        controller._engines[name] = engine
        for world_data in data["worlds"]:
            grid = arrays[f"grid_{index}"]
            child_grid = arrays.get(f"child_{index}")
            world = _restore_world(world_data, grid, child_grid, limits)
            if world.name in engine._worlds or world.tick > controller.world_steps:
                raise ValueError("Duplicate world ID or inconsistent clock")
            engine._worlds[world.name] = world
            index += 1 + (child_grid is not None)
        for world in engine._worlds.values():
            _validate_lineage(world, engine)
    _restore_audit(controller, state["audit"])
    return controller
