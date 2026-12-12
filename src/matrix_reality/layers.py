"""Three-layer profile. Only R0 sensor readings cross the public boundary."""

from dataclasses import asdict, dataclass
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from .checkpoint import load_checkpoint, save_checkpoint
from .engine import MetaController, ratio
from .files import digest_file, digest_json, new_directory, read_json, runtime, write_json
from .model import Law, fields, integer, probability
from .randomness import generator, key
from .trace import Trace, load_trace, write_trace

SAMPLE = "public/samples/trace-01.npz"
ENGINE = "environment"
ROOT = "lattice"


@dataclass(frozen=True, slots=True)
class Scenario:
    """A fixed experiment horizon bounds both the history and its replay."""

    schema_version: int = 1
    seed: int = 20261212
    host_ticks: int = 24
    pulse_ticks: tuple[int, ...] = (2, 7, 8, 15, 20)
    engine_ratio: int = 2
    root_ratio: int = 2
    size: int = 32
    density: float = 0.55
    threshold: float = 0.42
    base_noise: float = 0.16
    gain: float = 0.8
    false_positive: float = 0.01
    false_negative: float = 0.03

    def __post_init__(self):
        integer(self.schema_version, "scenario version", 1, 1)
        integer(self.seed, "seed", 0, 2**64 - 1)
        integer(self.host_ticks, "host ticks", 1, 1000)
        ratio(self.engine_ratio)
        ratio(self.root_ratio)
        integer(self.host_ticks * self.stride, "total R0 ticks", 1, 1000)
        integer(self.size, "size", 3, 128)
        if type(self.pulse_ticks) is not tuple or len(self.pulse_ticks) > self.host_ticks:
            raise ValueError("Invalid pulse schedule")
        for tick in self.pulse_ticks:
            integer(tick, "pulse tick", 0, self.host_ticks - 1)
        if tuple(sorted(set(self.pulse_ticks))) != self.pulse_ticks:
            raise ValueError("Pulse ticks must be sorted and unique")
        for name in (
            "density",
            "threshold",
            "base_noise",
            "gain",
            "false_positive",
            "false_negative",
        ):
            probability(getattr(self, name), name)
        probability(self.base_noise + self.gain, "maximum noise")

    @property
    def stride(self):
        return self.engine_ratio * self.root_ratio

    @classmethod
    def parse(cls, data):
        fields(data, *cls.__dataclass_fields__)
        if type(data["pulse_ticks"]) is not list:
            raise ValueError("Pulse ticks must be an array")
        return cls(**{**data, "pulse_ticks": tuple(data["pulse_ticks"])})


def readout(truth: Trace, scenario: Scenario) -> Trace:
    """One draw per cell and local frame, shared across adjacent observed pairs."""
    measured = truth.grids.copy()
    sensor_key = key("matrix-g1-sensor-v1", scenario.seed)
    if scenario.false_positive or scenario.false_negative:
        for tick, grid in zip(truth.ticks, measured, strict=True):
            draws = generator(sensor_key, int(tick)).random(grid.shape)
            rates = np.where(grid == 0, scenario.false_positive, scenario.false_negative)
            grid ^= draws < rates
    ticks = truth.ticks.copy()
    ticks.flags.writeable = measured.flags.writeable = False
    return Trace(ticks, truth.tau, measured)


@dataclass(slots=True)
class Environment:
    """R+1 state sampled at the beginning of each scheduling interval."""

    tick: int = 0
    mode: int = 0

    def drive(self, tick, pulse):
        elapsed = tick - self.tick
        self.mode = (self.mode >> elapsed) + 128 * pulse
        self.tick = tick
        return self.mode


class LayerSession:
    """Trusted operator state. The live controller never enters a sensor record."""

    def __init__(self, scenario: Scenario):
        self.scenario = scenario
        self.environment = Environment()
        self.controller = MetaController()
        self.controller.create_engine(ENGINE, scenario.engine_ratio)
        self.controller.add_world(
            ENGINE,
            ROOT,
            size=scenario.size,
            density=scenario.density,
            law=Law(scenario.threshold, scenario.base_noise),
            seed=scenario.seed,
            clock_ratio=scenario.root_ratio,
        )
        self.timeline = []
        self._grids = [self.world.grid()]

    @property
    def world(self):
        return self.controller.world(ENGINE, ROOT)

    def advance(self, steps=None):
        s = self.scenario
        remaining = s.host_ticks - self.controller.host_tick
        steps = integer(remaining if steps is None else steps, "host steps", 1, remaining)
        for _ in range(steps):
            host = self.controller.host_tick
            pulse = int(host in s.pulse_ticks)
            # R+1 forgets one bit per elapsed scheduler tick. Hold the resulting
            # R0 law constant until the next complete R+2 boundary.
            mode = self.environment.drive(self.controller.engine(ENGINE).tick, pulse)
            law = Law(s.threshold, s.base_noise + s.gain * (mode / 256))
            self.controller.set_law(ENGINE, ROOT, law)
            frames = self.controller.advance(1, capture=True)[f"{ENGINE}/{ROOT}"]
            self._grids.extend(frame.after for frame in frames)
            self.timeline.append(
                {
                    "host": host,
                    "pulse": pulse,
                    "mode": mode,
                    "noise": law.noise,
                    "engine_end": self.controller.engine(ENGINE).tick,
                    "root_end": self.world.tick,
                }
            )

    def truth(self):
        return Trace(
            np.arange(len(self._grids), dtype="<i4"), self.scenario.threshold, np.stack(self._grids)
        )

    def summary(self):
        return {
            "R+2": self.controller.host_tick,
            "R+1": self.controller.engine(ENGINE).tick,
            "R0": self.world.tick,
            "mode": self.environment.mode,
            "state_sha256": self.world.state_digest(),
        }

    def save(self, out):
        if not self.timeline:
            raise ValueError("Advance at least one host tick before saving")
        with new_directory(out) as directory:
            truth = self.truth()
            (directory / "public" / "samples").mkdir(parents=True)
            write_trace(directory / SAMPLE, readout(truth, self.scenario))
            write_json(
                directory / "public" / "manifest.json",
                {"schema_version": 1, "samples": ["trace-01"]},
            )
            write_trace(directory / "truth.npz", truth)
            save_checkpoint(self.controller, directory / "checkpoint")
            write_json(
                directory / "layers.json",
                {
                    "scenario": asdict(self.scenario),
                    "runtime": runtime(),
                    "timeline": self.timeline,
                    "environment": asdict(self.environment),
                    "summary": self.summary(),
                    "files": file_hashes(directory),
                },
                pretty=True,
            )
        return self.summary()


def file_hashes(directory):
    """Cover the complete regular-file set, including unexpected public additions."""
    if directory.is_symlink() or directory.is_junction() or not directory.is_dir():
        raise ValueError("Expected a run directory")
    result = {}
    total = 0
    for index, entry in enumerate(directory.rglob("*")):
        relative = entry.relative_to(directory)
        if (
            index >= 1024
            or len(relative.parts) > 6
            or entry.is_symlink()
            or entry.is_junction()
            or not (entry.is_file() or entry.is_dir())
        ):
            raise ValueError("Unexpected entry in run")
        if entry.is_file():
            total += entry.stat().st_size
            if total > 128 * 1024**2:
                raise ValueError("Run exceeds verification budget")
            result[relative.as_posix()] = digest_file(entry, 20 * 1024**2)
    return result


def restore(run: Path) -> LayerSession:
    """Replay from origin before using the persisted controller and hidden state."""
    record = read_json(run / "layers.json", 512 * 1024)
    scenario = Scenario.parse(record["scenario"])
    steps = integer(record["summary"]["R+2"], "completed steps", 1, scenario.host_ticks)
    replay = LayerSession(scenario)
    replay.advance(steps)
    with TemporaryDirectory() as temp:
        expected = Path(temp) / "expected"
        replay.save(expected)
        if file_hashes(run) != file_hashes(expected):
            raise ValueError("Three-layer replay mismatch")
    replay.controller = load_checkpoint(run / "checkpoint")
    replay.environment = Environment(**record["environment"])
    replay.timeline = record["timeline"]
    replay._grids = list(load_trace(run / "truth.npz").grids)
    return replay


def execute(args):
    if args.stage == "run":
        session = LayerSession(Scenario.parse(read_json(args.config, 65536)))
    else:
        session = restore(args.run)
        if args.stage == "verify":
            return {
                "status": "PASS",
                **session.summary(),
                "run_sha256": digest_json(file_hashes(args.run)),
            }
    session.advance(args.host_steps)
    return session.save(args.out)
