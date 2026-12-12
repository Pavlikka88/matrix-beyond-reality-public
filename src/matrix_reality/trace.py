"""Recorded public observations and fixed-layout trace files."""

from dataclasses import dataclass

import numpy as np

from .files import read_arrays
from .model import probability
from .observer import Observation

TRACE_LIMIT = 1001 * (128**2 + 4) + 8


@dataclass(frozen=True, slots=True)
class Trace:
    ticks: np.ndarray
    tau: float
    grids: np.ndarray

    def observation(self, index):
        return Observation.capture(
            int(self.ticks[index]),
            self.tau,
            self.grids[index],
            self.grids[index + 1],
        )


def from_observations(frames):
    if not frames:
        raise ValueError("Expected at least one transition")
    grids = np.stack([frames[0].before, *(frame.after for frame in frames)])
    ticks = np.arange(frames[0].tick, frames[0].tick + len(frames) + 1, dtype="<i4")
    tau = frames[0].tau
    for index, frame in enumerate(frames):
        if (
            frame.tick != ticks[index]
            or frame.tau != tau
            or not np.array_equal(frame.before, grids[index])
        ):
            raise ValueError("Trace requires contiguous frames and a constant repair threshold")
    return Trace(ticks, tau, grids)


def write_trace(path, trace):
    np.savez(
        path,
        allow_pickle=False,
        ticks=trace.ticks,
        tau=np.asarray([trace.tau], dtype="<f8"),
        grids=trace.grids,
    )


def load_trace(path, *, full_e01=False):
    def valid_grid_shape(shape):
        return (
            len(shape) == 3
            and 2 <= shape[0] <= 1001
            and 3 <= shape[1] == shape[2] <= 128
            and (not full_e01 or shape == (101, 64, 64))
        )

    arrays = read_arrays(
        path,
        {
            "ticks": ("<i4", lambda shape: len(shape) == 1 and 2 <= shape[0] <= 1001),
            "tau": ("<f8", lambda shape: shape == (1,)),
            "grids": ("u1", valid_grid_shape),
        },
        TRACE_LIMIT,
    )
    ticks, grids = arrays["ticks"], arrays["grids"]
    tau = probability(float(arrays["tau"][0]), "tau")
    if (
        len(ticks) != len(grids)
        or not 0 <= ticks[0] < ticks[-1] <= 1000
        or (np.diff(ticks) != 1).any()
        or (grids > 1).any()
        or (full_e01 and (ticks[0] != 0 or tau != 0.8))
    ):
        raise ValueError("Invalid trace contents")
    return Trace(ticks, tau, grids)
