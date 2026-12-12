import numpy as np
import pytest

from matrix_reality.model import Law, scalar_step, step
from matrix_reality.randomness import generator, key


@pytest.mark.parametrize("size", [3, 4, 8])
@pytest.mark.parametrize("seed", [0, 7, 37])
@pytest.mark.parametrize("tau,p", [(0, 0), (1, 1), (0.8, 0.01), (4 / 9, 0.8)])
def test_vector_matches_scalar_and_does_not_mutate(size, seed, tau, p):
    rng = generator(key("test", seed))
    initial = rng.integers(0, 2, size=(size, size), dtype=np.uint8)
    original = initial.copy()
    initial.flags.writeable = False
    noise = rng.random(initial.shape)
    output = step(initial, Law(tau, p), noise)
    np.testing.assert_array_equal(output, scalar_step(initial, Law(tau, p), noise))
    np.testing.assert_array_equal(initial, original)
    assert output.dtype == np.uint8 and set(output.ravel()) <= {0, 1}
    assert not np.shares_memory(initial, output)


def test_periodic_boundary_threshold_equality_and_repair_precedence():
    grid = np.zeros((4, 4), dtype=np.uint8)
    grid[-1, -1] = 1
    noise = np.zeros(grid.shape)
    assert step(grid, Law(1 / 9, 0), noise)[0, 0] == 0
    assert step(grid, Law(1 / 9, 0), noise)[1, 1] == 1
    assert step(grid, Law(1 / 9, 1), noise)[-1, -1] == 0
    assert step(grid, Law(float(np.nextafter(1 / 9, 1)), 1), noise)[-1, -1] == 1


@pytest.mark.parametrize("tau,p", [(True, 0), (-1, 0), (1, 2), (float("nan"), 0), (0, "0.5")])
def test_invalid_law_values(tau, p):
    with pytest.raises(ValueError):
        Law(tau, p)


@pytest.mark.parametrize(
    "grid,noise",
    [
        (np.ones((2, 2), dtype=np.uint8), np.zeros((2, 2))),
        (np.ones((3, 4), dtype=np.uint8), np.zeros((3, 4))),
        (np.ones((3, 3)), np.zeros((3, 3))),
        (np.full((3, 3), 2, dtype=np.uint8), np.zeros((3, 3))),
        (np.ones((3, 3), dtype=np.uint8), np.zeros((3, 4))),
        (np.ones((3, 3), dtype=np.uint8), np.ones((3, 3))),
        (np.ones((3, 3), dtype=np.uint8), np.full((3, 3), float("inf"))),
    ],
)
def test_both_transitions_validate_inputs(grid, noise):
    for advance in (step, scalar_step):
        with pytest.raises(ValueError):
            advance(grid, Law(0.8, 0.01), noise)
