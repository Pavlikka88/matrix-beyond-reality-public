"""Scheduler and explicit authority boundaries for R+2, R+1, R0 and R−1."""

import hashlib
import re
from copy import deepcopy
from dataclasses import asdict, dataclass, field

import numpy as np

from .model import Law, Limits, binary_grid, integer, probability, step, transition
from .observer import Observation
from .randomness import generator, key

MAX_RATIO = 8
MAX_AUDIT_RECORDS = 20_000


def identifier(value):
    if not isinstance(value, str) or re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,31}", value) is None:
        raise ValueError(
            "ID must contain 1–32 lower-case ASCII letters, digits, dashes or underscores"
        )
    return value


def ratio(value):
    return integer(value, "clock ratio", 1, MAX_RATIO)


@dataclass(frozen=True, slots=True)
class ChildRule:
    spawn_tick: int
    size: int = 8
    ratio: int = 1
    density: float = 0.55
    law: Law = Law(0.8, 0.01)

    def __post_init__(self):
        integer(self.spawn_tick, "spawn_tick", 1, 1000)
        integer(self.size, "child size", 3, 128)
        ratio(self.ratio)
        object.__setattr__(self, "density", probability(self.density, "child density"))
        if not isinstance(self.law, Law):
            raise ValueError("Child requires a validated Law")


@dataclass(frozen=True, slots=True)
class OverrideRule:
    ticks: tuple[int, ...]
    count: int

    def __post_init__(self):
        if not isinstance(self.ticks, tuple):
            raise ValueError("Override ticks must be a tuple")
        for tick in self.ticks:
            integer(tick, "override tick", 0, 999)
        if tuple(sorted(set(self.ticks))) != self.ticks:
            raise ValueError("Override ticks must be sorted and unique")
        integer(self.count, "override count", 1, 128**2)


@dataclass(frozen=True, slots=True)
class Event:
    mode: str
    count: int

    def __post_init__(self):
        if self.mode not in ("external", "sham"):
            raise ValueError("Expected an external or sham event")
        integer(self.count, "event count", 1, 128**2)


def _initial_grid(size, density, random_key):
    return (generator(random_key, "initial").random((size, size)) < density).astype(np.uint8)


def _array_digest(grid):
    return hashlib.sha256(grid.tobytes(order="C")).hexdigest()


@dataclass(slots=True)
class ChildSimulator:
    """A fixed-depth process with its own lattice and no return channel."""

    _grid: np.ndarray
    law: Law
    noise_key: str
    tick: int = 0

    def advance(self, capture):
        before = self._grid
        noise = generator(self.noise_key, self.tick).random(before.shape)
        self._grid = step(before, self.law, noise)
        tick = self.tick
        self.tick += 1
        if capture:
            return Observation.capture(tick, self.law.threshold, before, self._grid)
        return None

    def grid(self):
        return self._grid.copy()

    def _dynamics(self):
        return (_array_digest(self._grid), asdict(self.law), self.noise_key, self.tick)


@dataclass(slots=True)
class Universe:
    name: str
    _grid: np.ndarray
    law: Law
    noise_key: str
    target_key: str
    child_key: str
    clock_ratio: int
    child_rule: ChildRule | None
    resident_rule: OverrideRule | None
    tick: int = 0
    paused: bool = False
    pending: dict[int, Event] = field(default_factory=dict)
    child: ChildSimulator | None = None
    lineage: dict | None = None

    def grid(self):
        """Return a detached lattice for inspection."""
        return self._grid.copy()

    def state_digest(self):
        """Hash complete per-root dynamics independently of branch names and history."""
        child_rule = asdict(self.child_rule) if self.child_rule else None
        resident_rule = asdict(self.resident_rule) if self.resident_rule else None
        events = [(tick, asdict(event)) for tick, event in sorted(self.pending.items())]
        child = self.child._dynamics() if self.child else None
        return key(
            "world-dynamics-v1",
            _array_digest(self._grid),
            asdict(self.law),
            self.noise_key,
            self.target_key,
            self.child_key,
            self.clock_ratio,
            child_rule,
            resident_rule,
            self.tick,
            self.paused,
            events,
            child,
        )

    def identity_digest(self, engine_name):
        return key("world-identity-v1", engine_name, self.name, self.lineage, self.state_digest())

    def _resident_intervention(self):
        if self.resident_rule and self.tick in self.resident_rule.ticks:
            return ("internal", self.resident_rule.count)
        return None

    def _apply_intervention(self, output, repaired, source, count):
        eligible = np.flatnonzero(repaired)
        rng = generator(self.target_key, self.tick)
        targets = np.sort(rng.choice(eligible, min(count, eligible.size), replace=False))
        if source != "sham":
            output.ravel()[targets] = 0
        return {
            "tick": self.tick,
            "source": source,
            "eligible": len(eligible),
            "targets": targets.tolist(),
            "overridden": len(targets) if source != "sham" else 0,
        }

    def _advance(self, granted, capture):
        before = self._grid
        noise = generator(self.noise_key, self.tick).random(before.shape)
        next_grid, repaired = transition(before, self.law, noise)
        action = (granted.mode, granted.count) if granted else self._resident_intervention()
        event = self._apply_intervention(next_grid, repaired, *action) if action else None
        observation = (
            Observation.capture(self.tick, self.law.threshold, before, next_grid)
            if capture
            else None
        )
        self._grid = next_grid
        self.tick += 1
        return observation, event

    def _branch(self, new_name, engine_name, mode):
        branch = deepcopy(self)
        branch.name = new_name
        branch.lineage = {"parent": self.name, "tick": self.tick, "mode": mode}
        if mode == "independent":
            coordinates = ("fork", engine_name, new_name, self.tick)
            branch.noise_key = key(self.noise_key, *coordinates, "noise")
            branch.target_key = key(self.target_key, *coordinates, "targets")
            branch.child_key = key(self.child_key, *coordinates, "child")
            if branch.child:
                branch.child.noise_key = key(branch.child.noise_key, *coordinates, "child-noise")
        return branch


@dataclass(slots=True)
class RealityEngine:
    name: str
    clock_ratio: int
    tick: int = 0
    _worlds: dict[str, Universe] = field(default_factory=dict)


class MetaController:
    """Single-threaded R+2 control plane. Commands take effect at host tick boundaries."""

    def __init__(self, limits=None):
        self.limits = Limits() if limits is None else limits
        if not isinstance(self.limits, Limits):
            raise ValueError("Expected validated Limits")
        self.host_tick = 0
        self.world_steps = 0
        self._engines: dict[str, RealityEngine] = {}
        self._audit: list[dict] = []

    def _require_audit(self, additional=1):
        if len(self._audit) + additional > MAX_AUDIT_RECORDS:
            raise ValueError("Audit budget exceeded")

    def _record(self, operation, engine, world=None, **data):
        self._audit.append(
            {
                "seq": len(self._audit) + 1,
                "host_tick": self.host_tick,
                "engine": engine,
                "world": world,
                "operation": operation,
                "data": data,
            }
        )

    def audit(self):
        return deepcopy(self._audit)

    def engine(self, name):
        if name not in self._engines:
            raise ValueError(f"Unknown engine: {name}")
        return self._engines[name]

    def world(self, engine, name):
        worlds = self.engine(engine)._worlds
        if name not in worlds:
            raise ValueError(f"Unknown world: {engine}/{name}")
        return worlds[name]

    def _roots(self):
        for engine_name, engine in sorted(self._engines.items()):
            for world in sorted(engine._worlds.values(), key=lambda item: item.name):
                yield engine_name, engine, world

    def _inventory(self):
        roots = [world for _, _, world in self._roots()]
        children = [world.child for world in roots if world.child is not None]
        return (
            len(roots),
            len(roots) + len(children),
            sum(world._grid.nbytes for world in roots + children),
        )

    def _validate_inventory(self, roots, live, array_bytes):
        if roots > self.limits.max_live_root_worlds or live > self.limits.max_total_live_worlds:
            raise ValueError("Live universe budget exceeded")
        if array_bytes > self.limits.max_stored_array_bytes:
            raise ValueError("Array budget exceeded")

    def create_engine(self, name, clock_ratio=1):
        identifier(name)
        ratio(clock_ratio)
        if name in self._engines or len(self._engines) >= self.limits.max_live_root_worlds:
            raise ValueError("Engine already exists or engine budget exceeded")
        self._require_audit()
        self._engines[name] = RealityEngine(name, clock_ratio)
        self._record("create_engine", name, ratio=clock_ratio)

    def add_world(
        self,
        engine,
        name,
        *,
        size,
        law,
        seed,
        density,
        clock_ratio=1,
        match_group=None,
        child_rule=None,
        resident_rule=None,
        initial=None,
    ):
        container = self.engine(engine)
        identifier(name)
        ratio(clock_ratio)
        integer(size, "size", 3, self.limits.max_grid_size)
        integer(seed, "seed", 0, 2**64 - 1)
        density = probability(density, "initial density")
        if not isinstance(law, Law) or name in container._worlds:
            raise ValueError("Expected a validated Law and a new local world ID")
        if child_rule is not None:
            if not isinstance(child_rule, ChildRule):
                raise ValueError("Expected a ChildRule")
            integer(child_rule.size, "child size", 3, self.limits.max_grid_size)
            integer(child_rule.spawn_tick, "spawn tick", 1, self.limits.max_ticks)
        if resident_rule is not None:
            if not isinstance(resident_rule, OverrideRule):
                raise ValueError("Expected an OverrideRule")
            if any(tick >= self.limits.max_ticks for tick in resident_rule.ticks):
                raise ValueError("Resident event exceeds world horizon")
            integer(resident_rule.count, "resident count", 1, size**2)
        roots, live, stored = self._inventory()
        self._validate_inventory(roots + 1, live + 1, stored + size**2)
        self._require_audit()
        identity = ("world", engine, name)
        if match_group is not None:
            identity = ("matched-group", identifier(match_group))
        root_key = key("model-v1", seed, identity)
        if initial is None:
            grid = _initial_grid(size, density, root_key)
        else:
            binary_grid(initial)
            if initial.shape != (size, size):
                raise ValueError("Initial shape does not match configured size")
            grid = initial.astype(np.uint8, copy=True)
        container._worlds[name] = Universe(
            name,
            grid,
            law,
            key(root_key, "noise"),
            key(root_key, "targets"),
            key(root_key, "child"),
            clock_ratio,
            child_rule,
            resident_rule,
        )
        self._record("create_world", engine, name, size=size, ratio=clock_ratio)

    def schedule(self, engine, name, tick, count, *, sham=False):
        world = self.world(engine, name)
        integer(tick, "event tick", world.tick, self.limits.max_ticks - 1)
        integer(count, "event count", 1, world._grid.size)
        if type(sham) is not bool:
            raise ValueError("sham must be a boolean")
        if tick in world.pending or (world.resident_rule and tick in world.resident_rule.ticks):
            raise ValueError("A transition can have at most one event")
        self._require_audit()
        event = Event("sham" if sham else "external", count)
        world.pending[tick] = event
        self._record("schedule", engine, name, tick=tick, count=count, mode=event.mode)

    def set_engine_ratio(self, engine, value):
        container = self.engine(engine)
        ratio(value)
        self._require_audit()
        container.clock_ratio = value
        self._record("engine_clock", engine, ratio=value)

    def set_world_ratio(self, engine, name, value):
        world = self.world(engine, name)
        ratio(value)
        self._require_audit()
        world.clock_ratio = value
        self._record("world_clock", engine, name, ratio=value)

    def set_law(self, engine, name, law):
        world = self.world(engine, name)
        if not isinstance(law, Law):
            raise ValueError("Expected a validated Law")
        self._require_audit()
        world.law = law
        self._record("law", engine, name, tick=world.tick, **asdict(law))

    def set_paused(self, engine, name, paused):
        world = self.world(engine, name)
        if type(paused) is not bool:
            raise ValueError("paused must be a boolean")
        self._require_audit()
        world.paused = paused
        self._record("pause" if paused else "resume", engine, name, tick=world.tick)

    def fork(self, engine, name, new_name, mode):
        world = self.world(engine, name)
        identifier(new_name)
        if mode not in ("matched", "independent") or new_name in self.engine(engine)._worlds:
            raise ValueError("Expected a new local ID and matched or independent mode")
        roots, live, stored = self._inventory()
        self._validate_inventory(
            roots + 1,
            live + 1 + (world.child is not None),
            stored + world._grid.nbytes + (world.child._grid.nbytes if world.child else 0),
        )
        self._require_audit()
        self.engine(engine)._worlds[new_name] = world._branch(new_name, engine, mode)
        self._record("fork", engine, new_name, **self.world(engine, new_name).lineage)

    def _preflight(self, host_steps, capture):
        integer(host_steps, "host steps", 1, self.limits.max_ticks - self.host_tick)
        if type(capture) is not bool:
            raise ValueError("capture must be a boolean")
        roots, live, stored = self._inventory()
        steps, captured_bytes, events = 0, 0, 0
        for _, engine, world in self._roots():
            if world.paused:
                continue
            local = host_steps * engine.clock_ratio * world.clock_ratio
            end = world.tick + local
            integer(end, "planned root tick", 0, self.limits.max_ticks)
            steps += local
            captured_bytes += 2 * world._grid.nbytes * local
            events += sum(world.tick <= tick < end for tick in world.pending)
            if world.resident_rule:
                events += sum(world.tick <= tick < end for tick in world.resident_rule.ticks)
            rule = world.child_rule
            if rule is None:
                continue
            child_steps = local * rule.ratio if world.child else 0
            child_tick = world.child.tick if world.child else 0
            if world.child is None and world.tick < rule.spawn_tick <= end:
                live += 1
                stored += rule.size**2
                events += 1
                child_steps = (end - rule.spawn_tick + 1) * rule.ratio
            integer(child_tick + child_steps, "planned child tick", 0, self.limits.max_ticks)
            steps += child_steps
            captured_bytes += 2 * rule.size**2 * child_steps
        self._validate_inventory(roots, live, stored + (captured_bytes if capture else 0))
        self._require_audit(events)
        if self.world_steps + steps > self.limits.max_world_steps:
            raise ValueError("World step budget exceeded")

    def _broker_child(self, engine_name, world):
        rule = world.child_rule
        if rule is None or world.child is not None or world.tick != rule.spawn_tick:
            return
        child_key = key(world.child_key, "child", 0)
        grid = _initial_grid(rule.size, rule.density, child_key)
        world.child = ChildSimulator(grid, rule.law, key(child_key, "noise"))
        self._record("create_child", engine_name, world.name, parent_tick=world.tick)

    def _world_step(self, engine_name, world, captured, capture):
        path = f"{engine_name}/{world.name}"
        granted = world.pending.pop(world.tick, None)
        frame, event = world._advance(granted, capture)
        self.world_steps += 1
        if capture:
            captured.setdefault(path, []).append(frame)
        if event is not None:
            self._record("intervention", engine_name, world.name, **event)
        self._broker_child(engine_name, world)
        if world.child is not None:
            for _ in range(world.child_rule.ratio):
                frame = world.child.advance(capture)
                self.world_steps += 1
                if capture:
                    captured.setdefault(path + "/child", []).append(frame)

    def advance(self, host_steps=1, *, capture=False):
        """Advance whole host ticks with sorted IDs and ascending local substeps."""
        self._preflight(host_steps, capture)
        captured = {}
        for _ in range(host_steps):
            for engine_name, engine in sorted(self._engines.items()):
                for _ in range(engine.clock_ratio):
                    for _, world in sorted(engine._worlds.items()):
                        if not world.paused:
                            for _ in range(world.clock_ratio):
                                self._world_step(engine_name, world, captured, capture)
                    engine.tick += 1
            self.host_tick += 1
        return captured

    def tree(self):
        return {
            "host_tick": self.host_tick,
            "world_steps": self.world_steps,
            "engines": [
                {
                    "id": name,
                    "tick": engine.tick,
                    "ratio": engine.clock_ratio,
                    "worlds": [
                        {
                            "id": world.name,
                            "tick": world.tick,
                            "ratio": world.clock_ratio,
                            "paused": world.paused,
                            "lineage": deepcopy(world.lineage),
                            "law": asdict(world.law),
                            "child": (
                                {"tick": world.child.tick, "ratio": world.child_rule.ratio}
                                if world.child
                                else None
                            ),
                        }
                        for _, world in sorted(engine._worlds.items())
                    ],
                }
                for name, engine in sorted(self._engines.items())
            ],
        }
