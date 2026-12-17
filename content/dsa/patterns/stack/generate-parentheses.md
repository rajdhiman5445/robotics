---
title: Generate Parentheses
description: Medium · Stack
order: 4
tags:
  - dsa
  - stack
  - medium
pattern: stack
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/generate-parentheses/
status: todo
last_reviewed:
---

**Gist:** Given `n`, list every string of `n` pairs of round brackets that is correctly balanced.

**Constraints that matter:** `n` is at most 8. The output grows like the Catalan numbers (1430 strings for n = 8), so exponential time is expected. What matters is not generating invalid strings and then throwing them away.

**Example:** `n = 3` → `["((()))", "(()())", "(())()", "()(())", "()()()"]`.

> Open [LeetCode 22](https://leetcode.com/problems/generate-parentheses/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Generate all 2²ⁿ strings of `(` and `)`, and keep the balanced ones, checked with a counter or a stack. That's O(2²ⁿ · n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Most strings go wrong early: a `)` with nothing open to close, or more than `n` openers. Can you refuse to build those prefixes in the first place?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Build the string one character at a time (backtracking), tracking how many brackets are open. This is the same counting idea a stack uses for matching.

</details>

<details>
<summary>Key insight</summary>

You may add `(` while `opened < n`, and `)` while `closed < opened`. Every string built under those two rules is valid.

</details>

<details>
<summary>Approach and dry run</summary>

Recurse with the current string, `opened` and `closed`. When the length reaches `2n`, record it.

The decision tree for `n = 2`:

| path so far | opened | closed | allowed next |
|---|---|---|---|
| "" | 0 | 0 | ( |
| ( | 1 | 0 | ( or ) |
| (( | 2 | 0 | ) |
| (() | 2 | 1 | ) → **(())** |
| () | 1 | 1 | ( |
| ()( | 2 | 1 | ) → **()()** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def generateParenthesis(self, n: int) -> List[str]:
        result = []
        path = []

        def build(opened: int, closed: int) -> None:
            if len(path) == 2 * n:
                result.append("".join(path))
                return
            if opened < n:
                path.append("(")
                build(opened + 1, closed)
                path.pop()
            if closed < opened:
                path.append(")")
                build(opened, closed + 1)
                path.pop()

        build(0, 0)
        return result
```

**Time:** O(4ⁿ / √n), the number of valid strings times their length. **Space:** O(n) for the recursion, not counting the output.

</details>

<details>
<summary>Edge cases to test</summary>

- `n = 1` → `["()"]`.
- `n = 3` gives exactly 5 strings, and `n = 4` gives 14 (Catalan numbers).
- No duplicates in the output.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Generate everything and filter:** O(2²ⁿ · n).
2. **Backtracking with counts (optimal):** the solution above.
3. **Closure-number recursion:** every valid string is `"(" + A + ")" + B` for smaller valid strings A and B. Correct, but less intuitive.

</details>

## Where I tripped
