class PolicyError(ValueError):
    maximum_bits: float | None = None

    def __init__(self, message: str = "", *, reason_code: str | None = None):
        super().__init__(message)
        self.reason_code = reason_code


class InvalidPolicy(PolicyError):
    pass


class UnsatisfiablePolicy(PolicyError):
    def __init__(
        self,
        message: str,
        maximum_bits: float | None = None,
        *,
        reason_code: str | None = None,
    ):
        super().__init__(message, reason_code=reason_code)
        self.maximum_bits = maximum_bits


class BelowMinimumEntropy(PolicyError):
    pass


class ResourceError(RuntimeError):
    def __init__(self, message: str = "", *, reason_code: str | None = None):
        super().__init__(message)
        self.reason_code = reason_code


class GenerationExhausted(RuntimeError):
    pass
