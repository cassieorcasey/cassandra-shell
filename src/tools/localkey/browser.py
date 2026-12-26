"""Only explicit, non-secret metadata crosses the preview boundary."""

import json
from typing import Any

from . import ClassLimit, PhraseRequest, RandomRequest, generate, plan
from .errors import GenerationExhausted, InvalidPolicy, PolicyError, ResourceError


def dispatch(payload: str, issue: bool) -> dict[str, object]:
    try:
        options: dict[str, Any] = json.loads(payload)
        if not isinstance(options, dict):
            raise InvalidPolicy
        mode = options.pop("mode")
        if "minimum_bits" in options:
            raise InvalidPolicy
        for key in ("required_classes", "enabled_classes"):
            if key in options:
                if not isinstance(options[key], list):
                    raise InvalidPolicy
                options[key] = tuple(options[key])
        if "class_limits" in options:
            raw = options["class_limits"]
            if mode != "random" or not isinstance(raw, list):
                raise InvalidPolicy(reason_code="invalid_quota")
            limits = []
            for item in raw:
                if (
                    not isinstance(item, dict)
                    or "name" not in item
                    or not set(item) <= {"name", "min_count", "max_count"}
                ):
                    raise InvalidPolicy(reason_code="invalid_quota")
                limits.append(ClassLimit(**item))
            options["class_limits"] = tuple(limits)
        if any(v is None for v in options.values()):
            raise InvalidPolicy
        r: RandomRequest | PhraseRequest
        if mode == "random":
            r = RandomRequest(**options)
        elif mode == "phrase":
            r = PhraseRequest(**options)
        else:
            raise InvalidPolicy
        result = generate(r) if issue else None
        p = result.plan if result else plan(r)
        h = p.entropy
        response: dict[str, object] = dict(
            ok=p.accepted,
            kind="accepted" if p.accepted else "BelowMinimumEntropy",
            mode=p.mode,
            length=p.effective_length,
            entropyBits=h.final_bits,
            baseline=h.baseline_bits,
            penalty=h.constraint_penalty_bits,
            extra=h.randomization_bits,
            strength=p.strength,
            target=p.target_bits,
            minimum=p.minimum_bits,
            size=p.pool_size,
            strategy=p.sampling_strategy,
            minimumMarginBits=p.minimum_margin_bits,
            targetMarginBits=p.target_margin_bits,
            possibilities=str(h.possibilities),
            reason=None,
        )
        if result:
            response["value"] = result.value
        return response
    except PolicyError as exc:
        return dict(
            ok=False,
            kind=type(exc).__name__,
            maximum=exc.maximum_bits,
            reason=exc.reason_code,
        )
    except ResourceError as exc:
        return dict(ok=False, kind=type(exc).__name__, reason=exc.reason_code)
    except GenerationExhausted as exc:
        return dict(ok=False, kind=type(exc).__name__)
    except (TypeError, ValueError, KeyError):
        return dict(ok=False, kind="InvalidPolicy")
