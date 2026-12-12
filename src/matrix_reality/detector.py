"""Frozen E01 detector. Its inputs are a public lattice sequence and threshold."""

import numpy as np


def eligible(before, tau):
    wrapped = np.pad(before, ((0, 0), (1, 1), (1, 1)), mode="wrap")
    windows = np.lib.stride_tricks.sliding_window_view(wrapped, (3, 3), axis=(1, 2))
    return windows.sum(axis=(-2, -1), dtype=np.uint8) / 9 < tau


def violation_curve(grids, tau):
    # Keep temporary storage bounded even for the longest dashboard traces.
    batches = []
    for first in range(0, len(grids) - 1, 32):
        last = min(len(grids) - 1, first + 32)
        violations = eligible(grids[first:last], tau) & (grids[first + 1 : last + 1] == 0)
        batches.append(violations.sum(axis=(1, 2), dtype=np.int64))
    return np.concatenate(batches)


def detect(grids, tau):
    score = int(violation_curve(grids, tau).sum())
    return {"S": score, "violation": score > 0}
