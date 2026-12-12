"""Trusted side of the R0 lab. The guest sees only an instrument menu and receipts."""

from dataclasses import dataclass

import numpy as np

from ..engine import MetaController, OverrideRule
from ..layers import Environment, LayerSession, Scenario
from ..model import Law, fields, integer, step
from ..randomness import generator, key, valid_key

INSTRUMENTS = ("patch", "repair", "pulse", "triplet")
SETTINGS = (0, 1, 2, 3, 5, 6, 7)  # 4 is reserved for the evaluator
REPAIRS = ("closed", "sham", "external", "resident", "rising", "falling")
MEMORIES = ("hidden", "effective", "nonlinear", "instant")
BATCH = 36
TICKS = 3
POLICIES = ("passive", "random", "symbolic", "hybrid")
MODES = ("AUTONOMOUS", "GUIDED", "BLIND_PARALLEL", "COLLABORATIVE")


@dataclass(frozen=True, slots=True)
class Case:
    """Operator-only assignment. The physical tape is independent of the mechanism labels."""

    seed: int
    threshold_count: int
    damage: int  # percent
    repair: str
    memory: str
    mask: int

    def __post_init__(self):
        integer(self.seed, "seed", 0, 2**64 - 1)
        if integer(self.threshold_count, "threshold", 3, 7) not in (3, 5, 7):
            raise ValueError("Invalid threshold")
        integer(self.damage, "damage", 12, 96)
        integer(self.mask, "mask", 0, 7)
        if self.repair not in REPAIRS or self.memory not in MEMORIES:
            raise ValueError("Unknown specimen")

    @classmethod
    def draw(cls, seed):
        rng = generator(key("sci-assignment-v1", seed), "law")
        return cls(
            seed,
            int(rng.choice([3, 5, 7])),
            int(rng.integers(12, 97)),
            str(rng.choice(REPAIRS)),
            str(rng.choice(MEMORIES)),
            int(rng.integers(8)),
        )


@dataclass(frozen=True, slots=True)
class Plan:
    mode: str = "AUTONOMOUS"
    policy: str = "hybrid"
    rounds: int = 6
    focus: str | None = None

    def __post_init__(self):
        if self.mode not in MODES or self.policy not in POLICIES:
            raise ValueError("Unknown research mode or policy")
        integer(self.rounds, "rounds per instrument", 3, 12)
        if self.focus is not None and self.focus not in INSTRUMENTS:
            raise ValueError("Expected a neutral instrument question")
        if (self.mode == "GUIDED") != (self.focus is not None):
            raise ValueError("Only guided work takes a neutral focus")

    @property
    def topics(self):
        return (self.focus,) if self.focus else INSTRUMENTS

    @property
    def budget(self):
        return len(self.topics) * self.rounds


def _repair_count(case, setting, tape):
    # A reset, all-eligible lattice gives an exact intervention opportunity.
    variant = case.repair
    count = {"rising": 3 + 3 * setting, "falling": 24 - 3 * setting}.get(variant, 9)
    internal = variant in ("resident", "falling")
    meta = MetaController()
    meta.create_engine("bench")
    meta.add_world(
        "bench",
        "sample",
        size=6,
        seed=int(tape[:16], 16),
        density=0,
        law=Law(0.8, 0),
        resident_rule=OverrideRule((0,), count) if internal else None,
    )
    if not internal and variant != "closed":
        meta.schedule("bench", "sample", 0, count, sham=variant == "sham")
    meta.advance()
    return BATCH - int(meta.world("bench", "sample").grid().sum())


def _pulse_damage(case, setting):
    inputs = [(setting >> i) & 1 for i in (2, 1, 0)]
    if case.memory == "effective":
        code = sum((32 << i) * bit for i, bit in enumerate(inputs))
    elif case.memory == "instant":
        code = 128 * inputs[-1]
    else:
        env = Environment()
        for i, bit in enumerate(inputs):
            env.drive(i, bit)
        code = env.mode
    boost = 0.16 if case.memory == "nonlinear" and inputs[0] and inputs[2] else 0
    return 0.08 + 0.8 * code / 256 + boost


def specimen(case, instrument, setting, tape):
    """36 local trials, or one exact 36-cell intervention count. No metadata in results."""
    if instrument == "repair":
        return _repair_count(case, setting, tape)
    rng = generator(tape, "trials")
    if instrument == "triplet":
        parity = (setting & case.mask).bit_count() % 2
        p = 0.5 if case.mask == 0 else (0.85 if parity else 0.15)
        a, b = rng.integers(0, 2, size=(2, BATCH))
        c = a ^ b ^ (rng.random(BATCH) < p)
        return int((a ^ b ^ c).sum())
    if instrument == "patch":
        count = setting + 1
        law = Law(case.threshold_count / 9, case.damage / 100)
    elif instrument == "pulse":
        count = 1
        law = Law(0, _pulse_damage(case, setting))
    else:
        raise ValueError("Unknown instrument")
    # Each toroidal tile has a live centre with exactly count occupied sites in its 3x3 window.
    tile = np.zeros(9, dtype=np.uint8)
    tile[[4, 0, 1, 2, 3, 5, 6, 7, 8][:count]] = 1
    grid = np.tile(tile.reshape(3, 3), (6, 6))
    result = step(grid, law, rng.random(grid.shape))
    return BATCH - int(result[1::3, 1::3].sum())


class Broker:
    """An accepted action consumes one local slot. Invalid requests are pure failures."""

    def __init__(self, case: Case, plan: Plan, ticket_key: str):
        self.case = case
        self.plan = plan
        self._key = valid_key(ticket_key)
        self._used = {topic: 0 for topic in plan.topics}
        # The lab specimens measure the same basal law as the enclosing lattice.
        # Its ambient trajectory additionally responds to the three-layer pulse train.
        base = case.damage / 100
        self._session = LayerSession(
            Scenario(
                seed=case.seed,
                engine_ratio=1,
                root_ratio=1,
                threshold=case.threshold_count / 9,
                base_noise=base,
                gain=min(0.8, 1 - base),
                host_ticks=144,
                size=18,
            )
        )
        self.stopped = False

    @property
    def tick(self):
        return self._session.world.tick

    @property
    def remaining(self):
        return self.plan.budget - sum(self._used.values())

    def observe(self):
        grid = self._session.world.grid()
        return {
            "version": 1,
            "ticket": key("sci-ticket-v1", self._key, self.tick)[:32],
            "tick": self.tick,
            "local_count": int(grid[7:10, 7:10].sum()),
            "settings": list(SETTINGS),
            "slots": {f: self.plan.rounds - n for f, n in self._used.items()},
            "remaining": self.remaining,
            "batch": BATCH,
            "tick_cost": TICKS,
        }

    def validate(self, request):
        fields(request, "version", "ticket", "tick", "instrument", "setting")
        f = request["instrument"]
        integer(request["version"], "interface", 1, 1)
        integer(request["tick"], "tick", self.tick, self.tick)
        x = integer(request["setting"], "setting", 0, 7)
        if (
            self.stopped
            or type(f) is not str
            or f not in self._used
            or self._used[f] >= self.plan.rounds
            or x not in SETTINGS
            or request["ticket"] != self.observe()["ticket"]
        ):
            raise ValueError("Request denied")

    def perform(self, request):
        self.validate(request)
        f, x = request["instrument"], request["setting"]
        # Match a setting at the same instrument ordinal, regardless of other topics.
        tape = key("sci-training-v1", self.case.seed, f, self._used[f], x)
        count = specimen(self.case, f, x, tape)
        self._session.advance(TICKS)
        self._used[f] += 1
        return {"tick": self.tick, "count": count, "cost": TICKS, "trials": BATCH}
