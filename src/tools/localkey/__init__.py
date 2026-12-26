"""LocalKey | Chipper 1.1"""

from .engine import generate
from .generators import Result, random_password
from .models import (
    ClassLimit,
    EntropyReport,
    GenerationPlan,
    GenerationResult,
    PhraseRequest,
    RandomRequest,
)
from .planner import plan

__version__ = "1.1.0"
__all__ = [
    "Result",
    "random_password",
    "RandomRequest",
    "ClassLimit",
    "PhraseRequest",
    "EntropyReport",
    "GenerationPlan",
    "GenerationResult",
    "generate",
    "plan",
]
