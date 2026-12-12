"""Observations carry a lattice pair, a clock tick and the repair threshold."""

from dataclasses import dataclass

import numpy as np

from .randomness import generator, key


@dataclass(frozen=True, slots=True)
class Observation:
    tick: int
    tau: float
    before: np.ndarray
    after: np.ndarray

    @classmethod
    def capture(cls, tick, tau, before, after):
        left, right = before.copy(), after.copy()
        left.flags.writeable = False
        right.flags.writeable = False
        return cls(tick, tau, left, right)

    def occupancy(self):
        return float(self.after.mean())

    def sample(self, count, sample_seed):
        """Exploratory cell sampling has a separate, observer-supplied seed."""
        rng = generator(key("observer", sample_seed), self.tick)
        indices = np.sort(rng.choice(self.after.size, count, replace=False))
        return indices, self.after.ravel()[indices]
