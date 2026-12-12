"""Prediction entry point. The only run data read here are public manifest and samples."""

import re
from pathlib import Path

from . import detector
from .files import digest_file, digest_json, read_json, write_bytes, write_json
from .model import fields, integer
from .trace import TRACE_LIMIT, load_trace


def opaque_id(value):
    if not isinstance(value, str) or re.fullmatch(r"[a-f0-9]{32}", value) is None:
        raise ValueError("Invalid opaque sample ID")
    return value


def detector_hash():
    return digest_file(Path(detector.__file__), 128 * 1024)


def public_manifest(public):
    manifest = fields(read_json(public / "manifest.json", 32_768), "schema_version", "samples")
    integer(manifest["schema_version"], "public schema", 1, 1)
    if (
        type(manifest["samples"]) is not list
        or len(manifest["samples"]) not in (32, 128)
        or len(set(opaque_id(item) for item in manifest["samples"])) != len(manifest["samples"])
    ):
        raise ValueError("Invalid public sample inventory")
    samples = public / "samples"
    expected = {sample_id + ".npz" for sample_id in manifest["samples"]}
    if public.is_symlink() or samples.is_symlink() or not samples.is_dir():
        raise ValueError("Invalid public data directory")
    if {item.name for item in public.iterdir()} != {"manifest.json", "samples"}:
        raise ValueError("Unexpected public metadata")
    if {item.name for item in samples.iterdir()} != expected:
        raise ValueError("Public files do not match manifest")
    return manifest


def dataset_hash(public, manifest):
    return digest_json(
        {
            "manifest_sha256": digest_file(public / "manifest.json", 32_768),
            "files": [
                [
                    sample_id,
                    digest_file(public / "samples" / (sample_id + ".npz"), TRACE_LIMIT + 4096),
                ]
                for sample_id in manifest["samples"]
            ],
        }
    )


def compute_predictions(public):
    public = Path(public)
    manifest = public_manifest(public)
    dataset = dataset_hash(public, manifest)
    predictions = {}
    for sample_id in manifest["samples"]:
        trace = load_trace(public / "samples" / (sample_id + ".npz"), full_e01=True)
        predictions[sample_id] = detector.detect(trace.grids, trace.tau)
    return {
        "schema_version": 1,
        "dataset_sha256": dataset,
        "detector_sha256": detector_hash(),
        "predictions": predictions,
    }


def predict(public, out):
    public, out = Path(public).resolve(), Path(out).absolute()
    if out.resolve().is_relative_to(public):
        raise ValueError("Write predictions outside the public directory")
    receipt = out.with_suffix(".sha256")
    if receipt == out or receipt.exists() or receipt.is_symlink():
        raise ValueError("Prediction receipt must use a new filename")
    result = compute_predictions(public)
    if out.exists():
        if read_json(out) != result:
            raise ValueError("Existing unsealed predictions differ from recomputation")
    else:
        write_json(out, result)
    checksum = digest_file(out)
    write_bytes(receipt, (checksum + "\n").encode("ascii"))
    return checksum
