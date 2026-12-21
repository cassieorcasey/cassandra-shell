from . import generators
from .errors import BelowMinimumEntropy, GenerationExhausted
from .models import GenerationResult, PhraseRequest, RandomRequest
from .planner import prepare


def generate(request: RandomRequest | PhraseRequest) -> GenerationResult:
    prepared = prepare(request)
    p = prepared.plan
    if not p.accepted:
        raise BelowMinimumEntropy("Entropi di bawah ambang minimum.")
    try:
        source = generators._DEFAULT_RNG
        if isinstance(request, PhraseRequest):
            assert isinstance(prepared.pool, tuple)
            value = generators.phrase(
                prepared.pool,
                p.effective_length,
                request.separator,
                request.capitalization == "random-initial",
                source,
            )
        else:
            assert isinstance(prepared.pool, str)
            value = generators.sample(
                prepared.pool, prepared.groups, p.effective_length, source
            )
    except Exception:
        raise GenerationExhausted(
            "Generasi gagal. Periksa sumber acak atau aturan."
        ) from None
    return GenerationResult(value, p)
