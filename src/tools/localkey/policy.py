import math

from .constraints import NormalizedPolicy
from .errors import InvalidPolicy, UnsatisfiablePolicy
from .generators import AMBIGUOUS, DIGITS, LOWERCASE, SYMBOLS, UPPERCASE
from .models import ClassLimit, PhraseRequest, RandomRequest, Request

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
        raise UnsatisfiablePolicy(
            "Alfabet atau kelas wajib kosong.", reason_code="empty_class"
        )
    return pool, groups


def normalize_random(r: RandomRequest) -> NormalizedPolicy:
    limits: dict[str, ClassLimit] = {}
    if not isinstance(r.class_limits, tuple):
        raise InvalidPolicy("Aturan kelas tidak valid.", reason_code="invalid_quota")
    for limit in r.class_limits:
        if (
            not isinstance(limit, ClassLimit)
            or not isinstance(limit.name, str)
            or limit.name not in CLASSES
            or limit.name in limits
            or type(limit.min_count) is not int
            or not 0 <= limit.min_count <= 256
            or (
                limit.max_count is not None
                and (
                    type(limit.max_count) is not int
                    or not limit.min_count <= limit.max_count <= 256
                )
            )
        ):
            raise InvalidPolicy(
                "Aturan kelas tidak valid.", reason_code="invalid_quota"
            )
        limits[limit.name] = limit
    pool, required = random_pool(r)
    groups = tuple("".join(c for c in pool if c in chars) for chars in CLASSES.values())
    mins: list[int] = []
    maxs: list[int] = []
    for name, group in zip(CLASSES, groups, strict=True):
        limit = limits.get(name, ClassLimit(name))
        low = max(limit.min_count, int(any(set(group) == req for req in required)))
        high = limit.max_count if limit.max_count is not None else 256
        if not group and low:
            raise UnsatisfiablePolicy(
                "Kelas minimum kosong.", reason_code="empty_class"
            )
        if low > high:
            raise UnsatisfiablePolicy(
                "Aturan kelas bertentangan.", reason_code="conflicting_quota"
            )
        mins.append(low)
        maxs.append(high if group else 0)
    return NormalizedPolicy(groups, tuple(map(len, groups)), tuple(mins), tuple(maxs))


def validate_phrase(r: PhraseRequest) -> None:
    check(r.wordlist_id == "eff" and r.capitalization in ("none", "random-initial"))
    s = r.separator
    check(isinstance(s, str) and len(s) == 1 and " " <= s <= "~" and not s.isalpha())
    check(
        r.output_max_chars is None
        or (type(r.output_max_chars) is int and r.output_max_chars > 0)
    )
