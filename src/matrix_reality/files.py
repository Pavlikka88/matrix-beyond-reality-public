"""Canonical JSON and bounded, pickle-free array archives."""

import hashlib
import json
import math
import os
import platform
import sys
import tempfile
import zipfile
from contextlib import contextmanager
from pathlib import Path

import numpy as np

MAX_ARRAY_BYTES = 256 * 1024**2


def canonical(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("ascii")


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def digest_json(data):
    return digest_bytes(canonical(data))


def digest_file(path, limit=MAX_ARRAY_BYTES):
    path = regular_file(path, limit)
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def runtime():
    return {
        "implementation": platform.python_implementation(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "system": platform.system(),
        "architecture": platform.machine().lower(),
        "byteorder": sys.byteorder,
    }


def regular_file(path, limit):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > limit:
        raise ValueError(f"Missing, unsafe or oversized file: {path}")
    return path


def _unique_pairs(pairs):
    data = {}
    for name, value in pairs:
        if name in data:
            raise ValueError(f"Duplicate JSON key: {name}")
        data[name] = value
    return data


def _reject_constant(value):
    raise ValueError(f"Invalid JSON number: {value}")


def read_json(path, limit=4 * 1024**2):
    path = regular_file(path, limit)
    return json.loads(
        path.read_text(encoding="utf-8"),
        object_pairs_hook=_unique_pairs,
        parse_constant=_reject_constant,
    )


def write_bytes(path, data):
    """Write a new file via a sibling temporary file and an atomic rename."""
    path = Path(path)
    if path.exists() or path.is_symlink():
        raise ValueError(f"Output already exists: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        except BaseException:
            stream.close()
            temporary.unlink(missing_ok=True)
            raise
    try:
        temporary.rename(path)
    finally:
        temporary.unlink(missing_ok=True)


def write_json(path, data, *, pretty=False):
    encoded = (
        json.dumps(data, sort_keys=True, indent=2, allow_nan=False).encode("ascii")
        if pretty
        else canonical(data)
    )
    write_bytes(path, encoded + b"\n")


@contextmanager
def new_directory(path):
    """Publish a complete new directory on the same filesystem."""
    path = Path(path).absolute()
    if path.exists() or path.is_symlink():
        raise ValueError(f"Output already exists: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f".{path.name}-", dir=path.parent) as holder:
        staging = Path(holder) / "data"
        staging.mkdir()
        yield staging
        staging.rename(path)


def read_arrays(path, specifications, max_bytes=MAX_ARRAY_BYTES):
    """Validate all lengths and headers before allocating any array."""
    path = regular_file(path, max_bytes + 1024**2)
    expected_names = {name + ".npy" for name in specifications}
    try:
        with zipfile.ZipFile(path) as archive:
            members = archive.infolist()
            if (
                len(members) != len(expected_names)
                or {member.filename for member in members} != expected_names
                or sum(member.file_size for member in members) > max_bytes + 4096 * len(members)
            ):
                raise ValueError("Unexpected or oversized NPZ members")
            headers = {}
            total = 0
            for name, (expected_dtype, valid_shape) in specifications.items():
                member = archive.getinfo(name + ".npy")
                if member.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                    raise ValueError("Unsupported NPZ compression")
                with archive.open(member) as stream:
                    if np.lib.format.read_magic(stream) != (1, 0):
                        raise ValueError("Unsupported NPY version")
                    shape, fortran_order, dtype = np.lib.format.read_array_header_1_0(
                        stream,
                        max_header_size=4096,
                    )
                    if dtype != np.dtype(expected_dtype) or fortran_order or not valid_shape(shape):
                        raise ValueError(f"Invalid shape or dtype for {name}")
                    data_size = math.prod(shape) * dtype.itemsize
                    if stream.tell() + data_size != member.file_size:
                        raise ValueError("Array length does not match header")
                    headers[name] = (stream.tell(), shape, dtype, data_size)
                    total += data_size
            if total > max_bytes:
                raise ValueError("Array budget exceeded")
            arrays = {}
            for name, (offset, shape, dtype, data_size) in headers.items():
                with archive.open(name + ".npy") as stream:
                    stream.seek(offset)
                    data = stream.read(data_size)
                    arrays[name] = np.frombuffer(data, dtype=dtype).reshape(shape).copy()
            return arrays
    except (zipfile.BadZipFile, EOFError, OverflowError) as error:
        raise ValueError("Invalid NPZ archive") from error
