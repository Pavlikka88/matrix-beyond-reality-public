"""Validated model inputs and a pure synchronous lattice transition."""

from dataclasses import dataclass
from math import isfinite

import numpy as np


def integer(value, name, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError(f"{name} must be an integer in [{minimum}, {maximum}]")
    return value


def probability(value, name):
    if type(value) not in (int, float) or not isfinite(value) or not 0 <= value <= 1:
        raise ValueError(f"{name} must be a finite number in [0, 1]")
    return float(value)


def fields(data, *names):
    if type(data) is not dict or data.keys() != set(names):
        raise ValueError(f"Expected fields: {', '.join(names)}")
    return data


@dataclass(frozen=True, slots=True)
class Law:
    threshold: float
    noise: float

    def __post_init__(self):
        object.__setattr__(self, "threshold", probability(self.threshold, "threshold"))
        object.__setattr__(self, "noise", probability(self.noise, "noise"))


@dataclass(frozen=True, slots=True)
class Limits:
    max_grid_size: int = 128
    max_ticks: int = 1000
    max_live_root_worlds: int = 16
    max_total_live_worlds: int = 32
    max_world_steps: int = 100_000
    max_stored_array_bytes: int = 256 * 1024**2

    def __post_init__(self):
        integer(self.max_grid_size, "max_grid_size", 3, 128)
        integer(self.max_ticks, "max_ticks", 1, 1000)
        integer(self.max_live_root_worlds, "max_live_root_worlds", 1, 16)
        integer(self.max_total_live_worlds, "max_total_live_worlds", 1, 32)
        integer(self.max_world_steps, "max_world_steps", 1, 100_000)
        integer(self.max_stored_array_bytes, "max_stored_array_bytes", 9, 256 * 1024**2)


def binary_grid(grid):
    if (
        not isinstance(grid, np.ndarray)
        or grid.ndim != 2
        or grid.shape[0] != grid.shape[1]
        or grid.shape[0] < 3
        or grid.dtype.kind not in "biu"
        or np.any((grid != 0) & (grid != 1))
    ):
        raise ValueError("Expected a square binary integer lattice of size at least 3")


def _validate_transition(grid, law, noise):
    binary_grid(grid)
    if not isinstance(law, Law):
        raise ValueError("Expected a validated Law")
    if (
        not isinstance(noise, np.ndarray)
        or noise.shape != grid.shape
        or noise.dtype.kind != "f"
        or not np.isfinite(noise).all()
        or np.any((noise < 0) | (noise >= 1))
    ):
        raise ValueError("Noise must be an equally shaped float array in [0, 1)")


def _neighborhood_counts(grid):
    counts = np.zeros(grid.shape, dtype=np.uint8)
    for row in (-1, 0, 1):
        for column in (-1, 0, 1):
            counts += np.roll(grid, (row, column), axis=(0, 1)).astype(np.uint8, copy=False)
    return counts


def transition(grid, law, noise):
    """Return the next grid and the pre-step repair mask used by explicit interventions."""
    _validate_transition(grid, law, noise)
    occupancy = _neighborhood_counts(grid) / 9
    repaired = occupancy < law.threshold
    damaged = noise < law.noise * (1 - occupancy)
    output = np.where(repaired, 1, np.where(damaged, 0, grid)).astype(np.uint8)
    return output, repaired


def step(grid, law, noise):
    return transition(grid, law, noise)[0]


def scalar_step(grid, law, noise):
    """Small independent reference for boundary, threshold and precedence tests."""
    _validate_transition(grid, law, noise)
    size = grid.shape[0]
    output = np.empty((size, size), dtype=np.uint8)
    for row in range(size):
        for column in range(size):
            count = sum(
                int(grid[(row + dy) % size, (column + dx) % size])
                for dy in (-1, 0, 1)
                for dx in (-1, 0, 1)
            )
            occupancy = count / 9
            if occupancy < law.threshold:
                output[row, column] = 1
            elif noise[row, column] < law.noise * (1 - occupancy):
                output[row, column] = 0
            else:
                output[row, column] = grid[row, column]
    return output
