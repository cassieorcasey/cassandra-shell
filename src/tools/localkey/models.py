from dataclasses import dataclass, field

from .entropy import EntropyReport as EntropyReport


@dataclass(frozen=True, kw_only=True)
class Request:
    minimum_bits: float = 60
    target_bits: float | None = None
    strict: bool = False


@dataclass(frozen=True)
class ClassLimit:
    name: str
    min_count: int = 0
    max_count: int | None = None


@dataclass(frozen=True)
class RandomRequest(Request):
    length: int | None = None
    min_length: int = 1
    max_length: int = 256
    enabled_classes: tuple[str, ...] | None = None
    required_classes: tuple[str, ...] | None = None
    exclude_ambiguous: bool = False
    forbidden_characters: str = ""
    alphabet: str | None = None
    class_limits: tuple[ClassLimit, ...] = field(default=(), kw_only=True)


@dataclass(frozen=True)
class PhraseRequest(Request):
    words: int | None = None
    min_words: int = 1
    max_words: int = 32
    wordlist_id: str = "eff"
    separator: str = "-"
    capitalization: str = "none"
    output_max_chars: int | None = None


@dataclass(frozen=True)
class GenerationPlan:
    mode: str
    effective_length: int
    entropy: EntropyReport
    target_bits: float | None
    minimum_bits: float
    pool_size: int
    sampling_strategy: str = field(default="unspecified", kw_only=True)

    @property
    def minimum_margin_bits(self) -> float:
        return self.entropy.final_bits - self.minimum_bits

    @property
    def target_margin_bits(self) -> float | None:
        if self.target_bits is None:
            return None
        return self.entropy.final_bits - self.target_bits

    @property
    def accepted(self) -> bool:
        return self.entropy.final_bits >= self.minimum_bits

    @property
    def strength(self) -> str:
        bits = self.entropy.final_bits
        return "weak" if bits < 60 else "fair" if bits < 80 else "strong"


@dataclass(frozen=True)
class GenerationResult:
    value: str = field(repr=False)
    plan: GenerationPlan
