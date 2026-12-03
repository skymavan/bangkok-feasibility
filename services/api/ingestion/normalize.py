"""Normalisation helpers for BMA attribute values."""

from __future__ import annotations

_THAI_DIGITS = str.maketrans("๐๑๒๓๔๕๖๗๘๙", "0123456789")


def normalize_zone_code(code: str | None) -> str | None:
    """'ย.๔-๒๑' -> 'ย.4-21'. The 2556 layer writes zone codes with Thai numerals."""
    if code is None:
        return None
    return code.translate(_THAI_DIGITS).strip()
