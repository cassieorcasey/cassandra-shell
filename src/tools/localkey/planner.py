from dataclasses import dataclass

from .constraints import Counter, State
from .entropy import report, report_count
from .errors import InvalidPolicy, ResourceError, UnsatisfiablePolicy
from .models import GenerationPlan, PhraseRequest, RandomRequest
from .policy import bounds, normalize_random, thresholds, validate_phrase
from .wordlists import load_words


@dataclass
class Prepared:
    plan: GenerationPlan
    pool: str | tuple[str, ...]
    counter: Counter | None = None
    root: State | None = None


def prepare_random(r: RandomRequest, minimum: float) -> Prepared:
    target = r.target_bits
    fixed = 20 if r.length is None and target is None else r.length
    bounds(r.min_length, r.max_length, 256, fixed, target)
    policy = normalize_random(r)
    pool = "".join(policy.groups)
    low = max(r.min_length, sum(policy.mins))
    high = min(r.max_length, sum(policy.maxs))
    if low > high or (fixed is not None and not low <= fixed <= high):
        raise UnsatisfiablePolicy(
            "Panjang tidak sesuai aturan kelas.", reason_code="conflicting_quota"
        )
    counter = Counter(policy)
    maximum = None
    try:
        for length in [fixed] if fixed is not None else range(low, high + 1):
            root = counter.root(length)
            count = counter.count(root)
            if not count:
                continue
            entropy = report_count(len(pool), length, count)
            bits = entropy.final_bits
            maximum = bits if maximum is None else max(maximum, bits)
            if target is None or bits >= target:
                p = GenerationPlan(
                    "random",
                    length,
                    entropy,
                    target,
                    minimum,
                    len(pool),
                    sampling_strategy="exact-unrank",
                )
                return Prepared(p, pool, counter, root)
    except MemoryError:
        raise ResourceError("Memori tidak cukup.") from None
    raise UnsatisfiablePolicy(
        "Target atau panjang tidak sesuai aturan.",
        maximum,
        reason_code="target_unreachable" if target is not None else "conflicting_quota",
    )


def prepare(r: RandomRequest | PhraseRequest) -> Prepared:
    if not isinstance(r, (RandomRequest, PhraseRequest)):
        raise InvalidPolicy("Mode tidak valid.")
    minimum = thresholds(r)
    if isinstance(r, RandomRequest):
        return prepare_random(r, minimum)
    target = r.target_bits
    fixed = r.words
    bounds(r.min_words, r.max_words, 32, fixed, target)
    validate_phrase(r)
    if fixed is None and target is None:
        target = max(80.0, minimum)
    pool = load_words()
    low, high = r.min_words, r.max_words
    if r.output_max_chars is not None:
        high = min(high, (r.output_max_chars + 1) // (max(map(len, pool)) + 1))
    if low > high or (fixed is not None and not low <= fixed <= high):
        raise UnsatisfiablePolicy("Panjang tidak cukup untuk kata terpanjang.")
    maximum = None
    for length in [fixed] if fixed is not None else range(low, high + 1):
        entropy = report(
            "phrase", len(pool), [], length, r.capitalization == "random-initial"
        )
        maximum = entropy.final_bits
        if target is None or maximum >= target:
            return Prepared(
                GenerationPlan(
                    "phrase",
                    length,
                    entropy,
                    target,
                    minimum,
                    len(pool),
                    sampling_strategy="independent-words",
                ),
                pool,
            )
    raise UnsatisfiablePolicy(
        "Target melampaui batas kebijakan.", maximum, reason_code="target_unreachable"
    )


def plan(request: RandomRequest | PhraseRequest) -> GenerationPlan:
    return prepare(request).plan
