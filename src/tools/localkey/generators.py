"""Generator password. Semua keacakan proyek ini lewat sini."""

from __future__ import annotations

import secrets
import string
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Protocol

from . import entropy

LOWERCASE = string.ascii_lowercase  # 26
UPPERCASE = string.ascii_uppercase  # 26
DIGITS = string.digits  # 10
SYMBOLS = string.punctuation  # 32

# Karakter yang mudah tertukar saat dibaca atau diketik ulang.
AMBIGUOUS = frozenset("0Oo1lI|")


class RandomSource(Protocol):
    """Apa pun yang punya `.choice(seq)`.

    Produksi: secrets.SystemRandom (CSPRNG dari OS).
    Tes: random.Random(seed) agar hasil bisa diulang. Jangan pernah pakai
    random.Random di luar tes.
    """

    def choice(self, seq: Sequence[str]) -> str: ...


_DEFAULT_RNG: RandomSource = secrets.SystemRandom()


@dataclass(frozen=True)
class Result:
    # repr=False: password tidak ikut tercetak bila objek di-print atau di-log.
    value: str = field(repr=False)
    entropy_bits: float

    @property
    def strength(self) -> str:
        return entropy.strength_label(self.entropy_bits)


def random_password(
    length: int = 20,
    *,
    lowercase: bool = True,
    uppercase: bool = True,
    digits: bool = True,
    symbols: bool = True,
    require_each: bool = True,
    exclude_ambiguous: bool = False,
    rng: RandomSource | None = None,
    max_attempts: int = 10_000,
) -> Result:
    """Password acak penuh.

    Jika `require_each` aktif, password dijamin memuat minimal satu karakter
    dari tiap kelas yang aktif. Caranya rejection sampling: buat kandidat
    acak, buang jika tidak lolos, ulangi. Posisi karakter wajib tetap acak,
    dan entropinya dihitung eksak dari jumlah string yang valid.

    Jika `exclude_ambiguous` aktif, karakter di AMBIGUOUS dibuang dari setiap
    kelas sebelum memilih. Entropi dihitung dari ukuran kelas setelah dibuang.
    """
    if (
        type(length) is not int
        or not 1 <= length <= 256
        or type(max_attempts) is not int
        or not 1 <= max_attempts <= 10000
    ):
        raise ValueError("Batas panjang atau percobaan tidak valid")
    enabled = [
        cls
        for cls, on in (
            (LOWERCASE, lowercase),
            (UPPERCASE, uppercase),
            (DIGITS, digits),
            (SYMBOLS, symbols),
        )
        if on
    ]
    if exclude_ambiguous:
        enabled = [_without_ambiguous(cls) for cls in enabled]
    if not enabled:
        raise ValueError("Minimal satu jenis karakter harus aktif.")
    if length < 1:
        raise ValueError("Panjang minimal 1.")
    if require_each and length < len(enabled):
        raise ValueError(
            f"Panjang {length} terlalu pendek untuk {len(enabled)} jenis karakter."
        )

    source = _DEFAULT_RNG if rng is None else rng
    alphabet = "".join(enabled)
    class_sets = [frozenset(cls) for cls in enabled]

    candidate = sample(
        alphabet, class_sets if require_each else [], length, source, max_attempts
    )
    if require_each:
        bits = entropy.rule_constrained_entropy([len(c) for c in enabled], length)
    else:
        bits = entropy.charset_entropy(len(alphabet), length)
    return Result(candidate, bits)


def _without_ambiguous(chars: str) -> str:
    return "".join(c for c in chars if c not in AMBIGUOUS)


def _covers_all(candidate: str, class_sets: list[frozenset[str]]) -> bool:
    chars = set(candidate)
    return all(chars & cls for cls in class_sets)


def sample(
    alphabet: str,
    required: list[frozenset[str]],
    length: int,
    source: RandomSource,
    attempts: int = 10000,
) -> str:
    for _ in range(attempts):
        candidate = "".join(source.choice(alphabet) for _ in range(length))
        if _covers_all(candidate, required):
            return candidate
    raise RuntimeError("Batas percobaan tercapai.")


def draw_rank(total: int) -> int:
    return secrets.randbelow(total)


def phrase(
    words: tuple[str, ...],
    length: int,
    separator: str,
    capitalize: bool,
    source: RandomSource,
) -> str:
    result = []
    for _ in range(length):
        word = source.choice(words)
        if capitalize and source.choice("01") == "1":
            word = word.capitalize()
        result.append(word)
    return separator.join(result)
