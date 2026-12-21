from dataclasses import dataclass

from .entropy import report
from .errors import InvalidPolicy, UnsatisfiablePolicy
from .models import GenerationPlan, PhraseRequest, RandomRequest
from .policy import bounds, random_pool, thresholds, validate_phrase
from .wordlists import load_words


@dataclass
class Prepared:
    plan: GenerationPlan
    pool: str | tuple[str, ...]
    groups: list[frozenset[str]]


def prepare(r: RandomRequest | PhraseRequest) -> Prepared:
    if not isinstance(r, (RandomRequest, PhraseRequest)):
        raise InvalidPolicy("Mode tidak valid.")
    minimum = thresholds(r)
    target = r.target_bits
    pool: str | tuple[str, ...]
    if isinstance(r, RandomRequest):
        fixed = 20 if r.length is None and target is None else r.length
        bounds(r.min_length, r.max_length, 256, fixed, target)
        pool, groups = random_pool(r)
        low, high = max(r.min_length, len(groups)), r.max_length
        mode, case = "random", False
    else:
        fixed = r.words
        bounds(r.min_words, r.max_words, 32, fixed, target)
        validate_phrase(r)
        if fixed is None and target is None:
            target = max(80.0, minimum)
        pool, groups = load_words(), []
        low, high = r.min_words, r.max_words
        if r.output_max_chars is not None:
            high = min(high, (r.output_max_chars + 1) // (max(map(len, pool)) + 1))
        mode, case = "phrase", r.capitalization == "random-initial"
    if low > high or (fixed is not None and not low <= fixed <= high):
        raise UnsatisfiablePolicy(
            "Panjang tidak cukup untuk kelas wajib atau kata terpanjang."
        )
    sizes = [len(group) for group in groups]
    maximum = None
    for length in [fixed] if fixed is not None else range(low, high + 1):
        entropy = report(mode, len(pool), sizes, length, case)
        maximum = entropy.final_bits
        if target is None or maximum >= target:
            return Prepared(
                GenerationPlan(mode, length, entropy, target, minimum, len(pool)),
                pool,
                groups,
            )
    raise UnsatisfiablePolicy("Target melampaui batas kebijakan.", maximum)


def plan(request: RandomRequest | PhraseRequest) -> GenerationPlan:
    return prepare(request).plan
