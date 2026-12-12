"""Recompute the paired E01 controls, scores and uncertainty after unsealing."""

from math import sqrt

import numpy as np

from .detector import eligible
from .model import fields, integer
from .trace import load_trace

ARMS = ("A", "B", "C", "D")
EVENT_TICKS = tuple(range(10, 100, 10))
MAX_TARGETS = 4
SOURCES = {"B": "external", "C": "internal", "D": "sham"}


def wilson(successes, trials):
    if trials == 0:
        return {"count": successes, "blocks": trials, "rate": None, "wilson_95": None}
    z = 1.959963984540054
    rate = successes / trials
    scale = 1 + z**2 / trials
    center = (rate + z**2 / (2 * trials)) / scale
    half = z * sqrt(rate * (1 - rate) / trials + z**2 / (4 * trials**2)) / scale
    return {
        "count": successes,
        "blocks": trials,
        "rate": rate,
        "wilson_95": [
            0.0 if successes == 0 else max(0.0, center - half),
            1.0 if successes == trials else min(1.0, center + half),
        ],
    }


def scalar_score(grids, tau):
    """Independent scalar detector for the predeclared fixtures."""
    size = grids.shape[1]
    score = 0
    for before, after in zip(grids[:-1], grids[1:], strict=True):
        previous = before.tolist()
        for row, column in zip(*np.where(after == 0), strict=True):
            y, x = int(row), int(column)
            ys = ((y - 1) % size, y, (y + 1) % size)
            xs = ((x - 1) % size, x, (x + 1) % size)
            count = sum(previous[ry][cx] for ry in ys for cx in xs)
            score += count / 9 < tau
    return score


def _measure_events(arm, trace, records):
    if arm == "A" and records == []:
        return {"opportunity_events": 0, "missed": 0, "overridden": 0}
    if type(records) is not list or arm not in SOURCES or len(records) != len(EVENT_TICKS):
        raise ValueError("Unexpected event log shape")
    opportunity_events, missed, overridden = 0, 0, 0
    for tick, record in zip(EVENT_TICKS, records, strict=True):
        fields(record, "tick", "source", "eligible", "targets", "overridden")
        integer(record["tick"], "logged event tick", tick, tick)
        if record["source"] != SOURCES[arm]:
            raise ValueError("Unexpected intervention source")
        repaired = eligible(trace.grids[tick : tick + 1], trace.tau).ravel()
        eligible_count = int(repaired.sum())
        count = min(MAX_TARGETS, eligible_count)
        integer(record["eligible"], "eligible count", eligible_count, eligible_count)
        targets = record["targets"]
        if (
            type(targets) is not list
            or len(targets) != count
            or any(type(cell) is not int or not 0 <= cell < repaired.size for cell in targets)
            or targets != sorted(set(targets))
            or any(not repaired[cell] for cell in targets)
        ):
            raise ValueError("Invalid eligible targets")
        expected_overrides = count if arm != "D" else 0
        integer(record["overridden"], "overridden count", expected_overrides, expected_overrides)
        violations = np.flatnonzero(repaired & (trace.grids[tick + 1].ravel() == 0)).tolist()
        if violations != (targets if arm != "D" else []):
            raise ValueError("Logged overrides disagree with public transitions")
        opportunity_events += count > 0
        missed += count == 0
        overridden += expected_overrides
    return {"opportunity_events": opportunity_events, "missed": missed, "overridden": overridden}


def _same_trace(left, right):
    return (
        left.tau == right.tau
        and np.array_equal(left.ticks, right.ticks)
        and np.array_equal(left.grids, right.grids)
    )


def evaluate(public, mapping, events, predictions, seeds, fixture_seeds):
    assignments = {}
    for sample in mapping:
        fields(sample, "seed", "arm", "id")
        seed, arm, sample_id = sample["seed"], sample["arm"], sample["id"]
        if (
            seed not in seeds
            or type(seed) is not int
            or arm not in ARMS
            or (seed, arm) in assignments
        ):
            raise ValueError("Invalid block assignment")
        assignments[seed, arm] = sample_id
    assigned = list(assignments.values())
    if (
        set(assigned) != set(predictions)
        or len(assigned) != 4 * len(seeds)
        or set(events) != set(assigned)
    ):
        raise ValueError("Assignments must cover the sealed dataset exactly")

    results = {arm: [] for arm in ARMS}
    matched, fixtures = [], []
    for seed in seeds:
        traces = {}
        for arm in ARMS:
            sample_id = assignments[seed, arm]
            trace = load_trace(public / "samples" / (sample_id + ".npz"), full_e01=True)
            traces[arm] = trace
            sample_events = _measure_events(arm, trace, events[sample_id])
            score = predictions[sample_id]["S"]
            if seed in fixture_seeds:
                oracle = scalar_score(trace.grids, trace.tau)
                fixtures.append(
                    {"seed": seed, "arm": arm, "S": oracle, "equals_detector": oracle == score}
                )
            results[arm].append(
                {
                    "seed": seed,
                    "S": score,
                    "violation": score > 0,
                    **sample_events,
                }
            )
        matched.append(
            {
                "seed": seed,
                "A_D_equal": _same_trace(traces["A"], traces["D"]),
                "B_C_equal": _same_trace(traces["B"], traces["C"]),
                "A_B_equal": _same_trace(traces["A"], traces["B"]),
                "B_C_events_equal": all(
                    {name: v for name, v in left.items() if name != "source"}
                    == {name: v for name, v in right.items() if name != "source"}
                    for left, right in zip(
                        events[assignments[seed, "B"]], events[assignments[seed, "C"]], strict=True
                    )
                ),
            }
        )

    rates = {}
    for arm, blocks in results.items():
        opportunities = [block for block in blocks if block["opportunity_events"] > 0]
        rates[arm] = {
            "detected": wilson(sum(block["violation"] for block in blocks), len(seeds)),
            "opportunity": wilson(len(opportunities), len(seeds)) if arm != "A" else None,
            "detected_given_opportunity": (
                wilson(sum(block["violation"] for block in opportunities), len(opportunities))
                if arm != "A"
                else None
            ),
            "S_total": sum(block["S"] for block in blocks),
            "overrides": sum(block["overridden"] for block in blocks),
            "opportunity_events": sum(block["opportunity_events"] for block in blocks),
            "missed_events": sum(block["missed"] for block in blocks),
        }

    checks = {
        "A_D_zero": all(block["S"] == 0 for arm in ("A", "D") for block in results[arm]),
        "B_C_scores_equal_actual_overrides": all(
            block["S"] == block["overridden"] for arm in ("B", "C") for block in results[arm]
        ),
        "B_C_positive_when_overridden": all(
            block["S"] > 0 for arm in ("B", "C") for block in results[arm] if block["overridden"]
        ),
        "A_D_exact_trace_equality": all(block["A_D_equal"] for block in matched),
        "B_C_exact_trace_equality": all(block["B_C_equal"] for block in matched),
        "B_C_exact_event_equivalence": all(block["B_C_events_equal"] for block in matched),
        "A_B_differ_in_every_overridden_block": all(
            not pair["A_B_equal"]
            for pair, block in zip(matched, results["B"], strict=True)
            if block["overridden"]
        ),
        "scalar_fixture_agreement": all(fixture["equals_detector"] for fixture in fixtures),
        "has_opportunity": rates["B"]["opportunity"]["count"] > 0,
    }
    return {
        "status": "PASS" if all(checks.values()) else "FAIL",
        "blocks": len(seeds),
        "checks": checks,
        "rates": rates,
        "per_seed": results,
        "paired": matched,
        "scalar_fixtures": fixtures,
        "source_attribution": "B and C have identical public traces when their effective rules match.",
    }
