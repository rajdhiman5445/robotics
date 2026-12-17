---
title: Valid Parentheses
description: Easy · Stack
order: 1
tags:
  - dsa
  - stack
  - easy
pattern: stack
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/valid-parentheses/
status: todo
last_reviewed:
---

**Gist:** A string contains only the brackets `()[]{}`. Is every opener closed by the same type, in the right order?

**Constraints that matter:** length up to 10⁴. One pass is easy. The point is to handle nesting correctly.

**Example:** `"([]{})"` → `True`. `"([)]"` → `False`, because the `]` arrives while `(` is still the innermost open bracket.

> Open [LeetCode 20](https://leetcode.com/problems/valid-parentheses/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Repeatedly delete adjacent pairs `"()"`, `"[]"` and `"{}"` until nothing changes, then check whether the string is empty. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

A closer must match the **most recent** opener that is still open. Which data structure gives you "the most recent unfinished thing" in O(1)?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Stack: matching pairs.

</details>

<details>
<summary>Key insight</summary>

Push openers. On a closer, the top of the stack must be its matching opener. At the end, the stack must be empty.

</details>

<details>
<summary>Approach and dry run</summary>

For each character: if it's an opener, push it. If it's a closer, pop and compare. A mismatch, or an empty stack, means `False`. Return whether the stack ended up empty.

Dry run on `"([)]"`:

| char | action | stack after |
|---|---|---|
| ( | push | [(] |
| [ | push | [(, [] |
| ) | pop `[`, but it needed `(` | **return `False`** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def isValid(self, s: str) -> bool:
        pairs = {")": "(", "]": "[", "}": "{"}
        stack = []
        for ch in s:
            if ch in pairs:
                if not stack or stack.pop() != pairs[ch]:
                    return False
            else:
                stack.append(ch)
        return not stack
```

**Time:** O(n). **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- It starts with a closer: `")("` → `False`. Don't pop an empty stack.
- Leftover openers: `"(("` → `False`.
- Odd length is always `False`, a cheap early exit.
- Deep nesting: `"{[()]}"` → `True`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Repeatedly delete pairs:** O(n²).
2. **Stack (optimal):** the solution above. O(n) time, O(n) space.

A counter alone only works when there's a single bracket type.

</details>

## Where I tripped
