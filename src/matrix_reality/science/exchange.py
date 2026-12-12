"""Cross-replication, anonymous challenge packets and forecast-only peer exchange."""

from dataclasses import replace

from ..files import digest_json, new_directory, read_json, write_json
from ..model import fields
from ..randomness import key, valid_key
from .evaluate import checked_peer, evaluate, score
from .lab import INSTRUMENTS, Case, Plan
from .study import Study, validate_peer


def collaborate(seed, source, disclosure, rounds):
    forecasts, origin = checked_peer(source, disclosure)
    return Study(
        Case.draw(seed), Plan("COLLABORATIVE", rounds=rounds), peer=forecasts, origin=origin
    )


def paired(case, branch, rounds, policies=("hybrid", "symbolic")):
    if branch not in ("matched", "independent"):
        raise ValueError("Invalid replication branch")
    other = (
        case
        if branch == "matched"
        else replace(case, seed=int(key("sci-fork-v1", case.seed)[:16], 16))
    )
    # No solver sees a comparison, a peer prediction or a mechanism label.
    left = Study(case, Plan("BLIND_PARALLEL", policies[0], rounds))
    right = Study(other, Plan("BLIND_PARALLEL", policies[1], rounds))
    left.advance()
    right.advance()
    return left, right


def pair_receipt(left, right):
    if not all(s.complete and s.plan.mode == "BLIND_PARALLEL" for s in (left, right)):
        raise ValueError("Both blind reports must be sealed")
    a, b = left.notebook(), right.notebook()
    receipts = [a["sha256"], b["sha256"]]
    return {
        "reports": receipts,
        "joint_sha256": digest_json(receipts),
        "same_design": [
            (e["request"]["instrument"], e["request"]["setting"]) for e in a["record"]["events"]
        ]
        == [(e["request"]["instrument"], e["request"]["setting"]) for e in b["record"]["events"]],
        "agreement": {
            f: a["record"]["findings"][f]["leading"] == b["record"]["findings"][f]["leading"]
            for f in INSTRUMENTS
        },
    }


def save_pair(case, branch, rounds, out):
    left, right = paired(case, branch, rounds)
    receipt = pair_receipt(left, right)
    with new_directory(out) as directory:
        left.save(directory / "first")
        right.save(directory / "second")
        write_json(directory / "receipt.json", receipt, pretty=True)
    return receipt


def _packet(study, commitment):
    if study.plan.mode != "BLIND_PARALLEL" or not study.complete:
        raise ValueError("Expected a complete blind notebook")
    note = study.notebook()
    rec = note["record"]
    return {
        "version": 1,
        "preregistration_sha256": valid_key(commitment),
        "scientist_sha256": note["sha256"],
        "questions": {f: v["question"] for f, v in rec["findings"].items()},
        "measurements": [
            {
                "instrument": e["request"]["instrument"],
                "setting": e["request"]["setting"],
                **e["response"],
            }
            for e in rec["events"]
        ],
    }


def challenge(study, commitment, out):
    packet = _packet(study, commitment)
    with new_directory(out) as directory:
        write_json(directory / "packet.json", packet, pretty=True)
    return {"packet_sha256": digest_json(packet)}


def compare(study, packet, submission, out):
    data = fields(read_json(submission, 32768), "packet_sha256", "preregistration", "predictions")
    reg = fields(data["preregistration"], "hypothesis", "falsifier", "method", "nonce")
    if any(type(s) is not str or not s.strip() or len(s) > 2048 for s in reg.values()):
        raise ValueError("Invalid analyst preregistration")
    actual = digest_json(read_json(packet, 128 * 1024))
    if actual != digest_json(_packet(study, digest_json(reg))) or data["packet_sha256"] != actual:
        raise ValueError("Blind packet or preregistration mismatch")
    forecasts = validate_peer(data["predictions"])
    # Both immutable digests precede the generation of any test outcomes.
    seals = {
        "packet": actual,
        "analyst": digest_json(data),
        "scientist": study.notebook()["sha256"],
    }
    with new_directory(out) as directory:
        write_json(directory / "receipts.json", seals)
        scientist = evaluate(study)["topics"]
        result = {
            f: {
                "scientist": scientist[f]["log_loss"],
                "analyst": score(study.broker.case, f, forecasts[f])["log_loss"],
            }
            for f in INSTRUMENTS
        }
        write_json(directory / "comparison.json", result, pretty=True)
    return result
