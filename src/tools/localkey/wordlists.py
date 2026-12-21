import hashlib
import json
import re
from importlib.resources import files

from .errors import ResourceError

DIGEST = "88b84a5109d7f8973c6e964e024cfe8578d7f23a34a5d159577f6f2bec44071f"


def load_words() -> tuple[str, ...]:
    try:
        root = files("localkey").joinpath("data").joinpath("wordlists")
        meta = json.loads(root.joinpath("metadata.json").read_bytes())
        raw = root.joinpath("eff.txt").read_bytes()
        if hashlib.sha256(raw).hexdigest() != DIGEST:
            raise ValueError
        words = tuple(raw.decode("ascii").splitlines())
        if (
            len(words) != 7776
            or len(set(words)) != len(words)
            or not all(re.fullmatch("[a-z]+", w) for w in words)
            or meta["wordlist_id"] != "eff"
            or meta["sha256"] != DIGEST
            or meta["word_count"] != len(words)
            or meta["max_word_length"] != max(map(len, words))
        ):
            raise ValueError
        return words
    except (OSError, KeyError, TypeError, ValueError) as exc:
        raise ResourceError("Daftar kata tidak tersedia atau rusak.") from exc
