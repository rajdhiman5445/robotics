---
title: Min Stack
description: Medium · Stack
order: 2
tags:
  - dsa
  - stack
  - medium
pattern: stack
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/min-stack/
status: todo
last_reviewed:
---

**Gist:** Design a stack that supports `push`, `pop`, `top` and `getMin`, the smallest element currently in the stack, all in O(1).

**Constraints that matter:** up to 3 × 10⁴ calls, and every operation must be O(1). Scanning for the minimum is O(n) per call, which isn't allowed.

**Example:** push 5, push 2, push 7 → `getMin` = 2. pop → `getMin` = 2. pop → `getMin` = 5.

> Open [LeetCode 155](https://leetcode.com/problems/min-stack/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Use a normal list and compute `min(stack)` on every `getMin`. That's O(n) per call.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Keeping one "current minimum" variable fails on `pop`: if you pop the minimum, what's the new one? The answer depends on what was below it, which is exactly the minimum at the time it was pushed.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Stack of pairs: store each value together with the minimum of everything at or below it.

</details>

<details>
<summary>Key insight</summary>

Each entry remembers `min(value, previous entry's min)`, so after any pop, the new top already knows the current minimum.

</details>

<details>
<summary>Approach and dry run</summary>

`push(x)`: append `(x, min(x, top_min))`. `pop`: pop. `top`: the top's value. `getMin`: the top's minimum.

| operation | stack after (value, min) | returns |
|---|---|---|
| push 5 | [(5, 5)] | — |
| push 2 | [(5, 5), (2, 2)] | — |
| push 7 | [(5, 5), (2, 2), (7, 2)] | — |
| getMin | unchanged | 2 |
| pop | [(5, 5), (2, 2)] | — |
| getMin | unchanged | 2 |
| pop | [(5, 5)] | — |
| getMin | unchanged | 5 |

</details>

<details>
<summary>Python solution</summary>

```python
class MinStack:
    def __init__(self):
        self.stack = []                  # (value, min of this entry and everything below)

    def push(self, val: int) -> None:
        current_min = min(val, self.stack[-1][1]) if self.stack else val
        self.stack.append((val, current_min))

    def pop(self) -> None:
        self.stack.pop()

    def top(self) -> int:
        return self.stack[-1][0]

    def getMin(self) -> int:
        return self.stack[-1][1]
```

**Time:** O(1) for every operation. **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- Pushing duplicates of the minimum, then popping one: the minimum must stay the same.
- Negative values.
- `getMin` after popping back down to a single element.
- Strictly decreasing pushes, so every push is a new minimum.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Scan for the minimum:** O(n) `getMin`.
2. **Two stacks:** a main stack, plus a min stack that is pushed only when `val <= current min` and popped when the popped value equals the current min. O(1), and it uses less space when the minimum rarely changes.
3. **Pairs in one stack (optimal and simplest):** the solution above.

</details>

## Where I tripped
