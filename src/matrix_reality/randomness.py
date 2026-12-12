"""Stable, domain-separated PCG64 keys without shared or global generator state."""

import hashlib
import json
import re
import struct

import numpy as np


def key(*parts):
    material = json.dumps(parts, ensure_ascii=True, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(material.encode("ascii")).hexdigest()


def valid_key(value):
    if not isinstance(value, str) or re.fullmatch(r"[a-f0-9]{64}", value) is None:
        raise ValueError("Expected a canonical 256-bit key")
    return value


def generator(random_key, *coordinates):
    entropy = struct.unpack("<8I", bytes.fromhex(key("matrix-pcg64-v1", random_key, *coordinates)))
    return np.random.Generator(np.random.PCG64(np.random.SeedSequence(entropy)))
