class PolicyError(ValueError):
    maximum_bits: float | None = None


class InvalidPolicy(PolicyError):
    pass


class UnsatisfiablePolicy(PolicyError):
    def __init__(self, message: str, maximum_bits: float | None = None):
        super().__init__(message)
        self.maximum_bits = maximum_bits


class BelowMinimumEntropy(PolicyError):
    pass


class ResourceError(RuntimeError):
    pass


class GenerationExhausted(RuntimeError):
    pass
