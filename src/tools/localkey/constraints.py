"""Deterministic exact counting and unranking, with an operation-local budget."""

from dataclasses import dataclass

from .errors import ResourceError

Counts = tuple[int, ...]
State = tuple[int, Counts, Counts]

STATE_CAP = 50_000
TRANSITION_CAP = 200_000


@dataclass(frozen=True)
class NormalizedPolicy:
    groups: tuple[str, ...]
    sizes: Counts
    mins: Counts
    maxs: Counts


class Counter:
    def __init__(
        self,
        policy: NormalizedPolicy,
        *,
        state_cap: int = STATE_CAP,
        transition_cap: int = TRANSITION_CAP,
    ) -> None:
        self.policy = policy
        self.state_cap = state_cap
        self.transition_cap = transition_cap
        self.memo: dict[State, int] = {}
        self.transitions = 0

    def root(self, length: int) -> State:
        return self.normalize(length, self.policy.mins, self.policy.maxs)

    def normalize(self, r: int, lo: Counts, hi: Counts) -> State:
        return (
            r,
            lo,
            tuple(
                min(h, r) if a else 0
                for h, a in zip(hi, self.policy.sizes, strict=True)
            ),
        )

    def children(self, state: State) -> list[tuple[int, State]]:
        r, lo, hi = state
        if r == 0:
            return []
        return [
            (
                i,
                self.normalize(
                    r - 1,
                    lo[:i] + (max(0, lo[i] - 1),) + lo[i + 1 :],
                    hi[:i] + (hi[i] - 1,) + hi[i + 1 :],
                ),
            )
            for i, a in enumerate(self.policy.sizes)
            if a and hi[i] > 0
        ]

    @staticmethod
    def feasible(state: State) -> bool:
        r, lo, hi = state
        return sum(lo) <= r <= sum(hi) and all(
            lower <= upper for lower, upper in zip(lo, hi, strict=True)
        )

    @staticmethod
    def budget_error() -> ResourceError:
        return ResourceError(
            "Batas komputasi aturan terlampaui.",
            reason_code="constraint_budget_exceeded",
        )

    def count(self, root: State) -> int:
        # Post-order DFS, no recursion. Shared suffix states are evaluated once.
        stack: list[tuple[State, list[tuple[int, State]] | None]] = [(root, None)]
        while stack:
            state, children = stack.pop()
            if state in self.memo:
                continue
            if len(self.memo) >= self.state_cap:
                raise self.budget_error()
            if not self.feasible(state):
                self.memo[state] = 0
            elif state[0] == 0:
                self.memo[state] = 1
            elif children is not None:
                self.memo[state] = sum(
                    self.policy.sizes[i] * self.memo[child] for i, child in children
                )
            else:
                children = self.children(state)
                self.transitions += len(children)
                if self.transitions > self.transition_cap:
                    raise self.budget_error()
                stack.append((state, children))
                stack.extend(
                    (child, None) for _, child in children if child not in self.memo
                )
        return self.memo[root]

    def unrank(self, root: State, rank: int) -> str:
        if type(rank) is not int or not 0 <= rank < self.memo[root]:
            raise ValueError("Rank tidak valid.")
        chars = []
        state = root
        while state[0]:
            for i, child in self.children(state):
                suffix = self.memo[child]
                block = self.policy.sizes[i] * suffix
                if rank >= block:
                    rank -= block
                    continue
                index, rank = divmod(rank, suffix)
                chars.append(self.policy.groups[i][index])
                state = child
                break
            else:
                raise ValueError("State tidak valid.")
        return "".join(chars)
