---
title: Evaluate Reverse Polish Notation
description: Medium · Stack
order: 3
tags:
  - dsa
  - stack
  - medium
pattern: stack
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/evaluate-reverse-polish-notation/
status: todo
last_reviewed:
---

**Gist:** Evaluate an arithmetic expression written in postfix form, where each operator comes after its two operands. Division truncates toward zero.

**Constraints that matter:** up to 10⁴ tokens. One pass is expected. The traps are operand order and how integer division behaves.

**Example:** `["4", "13", "5", "/", "+"]` → `6`, because it means 4 + (13 / 5) = 4 + 2.

> Open [LeetCode 150](https://leetcode.com/problems/evaluate-reverse-polish-notation/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Repeatedly find the first operator, combine the two numbers just before it, and splice the result back into the list. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Each operator always uses the two **most recent** values that haven't been used yet. You don't need to search for them.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Stack: push numbers, and pop two values for each operator.

</details>

<details>
<summary>Key insight</summary>

On an operator, pop `b`, then `a`, and push `a op b`. The order matters for `-` and `/`.

</details>

<details>
<summary>Approach and dry run</summary>

| token | action | stack after |
|---|---|---|
| 4 | push | [4] |
| 13 | push | [4, 13] |
| 5 | push | [4, 13, 5] |
| / | b = 5, a = 13, push trunc(13 / 5) = 2 | [4, 2] |
| + | b = 2, a = 4, push 6 | [6] |

The answer is the single value left: **6**.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def evalRPN(self, tokens: List[str]) -> int:
        stack = []
        for tok in tokens:
            if tok in {"+", "-", "*", "/"}:
                b = stack.pop()
                a = stack.pop()
                if tok == "+":
                    stack.append(a + b)
                elif tok == "-":
                    stack.append(a - b)
                elif tok == "*":
                    stack.append(a * b)
                else:
                    stack.append(int(a / b))   # truncate toward zero, not floor
            else:
                stack.append(int(tok))
        return stack[0]
```

**Time:** O(n). **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- Negative division: `["-7", "2", "/"]` → `-3`. Python's `//` would give `-4`.
- Operand order: `["3", "5", "-"]` → `-2`, not `2`.
- Negative number tokens, like `"-11"`: check for an operator by exact match, not by the first character.
- A single number: `["42"]` → `42`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Splice the list repeatedly:** O(n²).
2. **Recursion from the end:** the last token is the root operator. Recursively evaluate its right operand, then its left. O(n), and elegant.
3. **Stack (optimal):** the solution above. O(n).

</details>

## Where I tripped
