import math

from .errors import InvalidPolicy, UnsatisfiablePolicy
from .generators import AMBIGUOUS, DIGITS, LOWERCASE, SYMBOLS, UPPERCASE
from .models import PhraseRequest, RandomRequest, Request

CLASSES = {
    "lowercase": LOWERCASE,
    "uppercase": UPPERCASE,
    "digits": DIGITS,
    "symbols": SYMBOLS,
}
ASCII = "".join(CLASSES.values())


def check(ok: bool) -> None:
    if not ok:
        raise InvalidPolicy("Periksa angka, batas, kelas, dan kombinasi opsi.")


def thresholds(r: Request) -> float:
    for value in (r.minimum_bits, r.target_bits):
        if value is None and r.minimum_bits is not None:
            continue
        check(
            type(value) in (float, int)
            and value is not None
            and 0 < value <= 1.7976931348623157e308
            and math.isfinite(value)
        )
    check(type(r.strict) is bool)
    minimum = max(80.0, r.minimum_bits) if r.strict else r.minimum_bits
    check(r.target_bits is None or r.target_bits >= minimum)
    return minimum


def bounds(
    low: int, high: int, limit: int, fixed: int | None, target: float | None
) -> None:
    check(type(low) is int and type(high) is int and 1 <= low <= high <= limit)
    if fixed is not None:
        check(type(fixed) is int and low <= fixed <= high and target is None)


def names(value: tuple[str, ...] | None, default: tuple[str, ...]) -> tuple[str, ...]:
    if value is None:
        return default
    check(
        isinstance(value, tuple)
        and all(isinstance(n, str) and n in CLASSES for n in value)
        and len(set(value)) == len(value)
    )
    return value


def random_pool(r: RandomRequest) -> tuple[str, list[frozenset[str]]]:
    check(
        type(r.exclude_ambiguous) is bool
        and isinstance(r.forbidden_characters, str)
        and all(c in ASCII for c in r.forbidden_characters)
    )
    if r.alphabet is None:
        enabled = names(r.enabled_classes, tuple(CLASSES))
        check(bool(enabled))
        chars = "".join(CLASSES[n] for n in enabled)
        required = names(r.required_classes, enabled)
    else:
        chars = r.alphabet
        check(
            r.enabled_classes is None
            and isinstance(chars, str)
            and 2 <= len(chars) <= 94
            and len(set(chars)) == len(chars)
            and all(c in ASCII for c in chars)
        )
        required = names(r.required_classes, ())
    excluded = set(r.forbidden_characters)
    if r.exclude_ambiguous:
        excluded.update(AMBIGUOUS)
    pool = "".join(c for c in chars if c not in excluded)
    groups = [frozenset(pool).intersection(CLASSES[n]) for n in required]
    if not pool or not all(groups):
        raise UnsatisfiablePolicy("Alfabet atau kelas wajib kosong.")
    return pool, groups


def validate_phrase(r: PhraseRequest) -> None:
    check(r.wordlist_id == "eff" and r.capitalization in ("none", "random-initial"))
    s = r.separator
    check(isinstance(s, str) and len(s) == 1 and " " <= s <= "~" and not s.isalpha())
    check(
        r.output_max_chars is None
        or (type(r.output_max_chars) is int and r.output_max_chars > 0)
    )
