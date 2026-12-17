---
title: Daily Temperatures
description: Medium · Stack
order: 5
tags:
  - dsa
  - stack
  - medium
pattern: stack
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/daily-temperatures/
status: todo
last_reviewed:
---

**Gist:** For each day, how many days do you wait until a strictly warmer day? Use 0 if no warmer day comes.

**Constraints that matter:** up to 10⁵ days, so scanning forward from every day is O(n²), too slow. You need O(n).

**Example:** `[30, 38, 32, 31, 35, 40]` → `[1, 4, 2, 1, 1, 0]`.

> Open [LeetCode 739](https://leetcode.com/problems/daily-temperatures/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each day, scan forward until a warmer day appears. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

When a warm day arrives, it answers **several** earlier days at once: every unanswered day that was colder. Keep the unanswered days somewhere you can check from the most recent backwards.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A monotonic stack of indices whose temperatures decrease toward the top: the "next greater element" pattern.

</details>

<details>
<summary>Key insight</summary>

When today is warmer than the day on top of the stack, pop that day. Its answer is `today - that_day`. Keep popping, then push today.

</details>

<details>
<summary>Approach and dry run</summary>

Dry run on `[30, 38, 32, 31, 35, 40]`:

| i | temp | pops (answer = i − j) | stack after (temps) |
|---|---|---|---|
| 0 | 30 | — | [30] |
| 1 | 38 | day 0: 1 | [38] |
| 2 | 32 | — | [38, 32] |
| 3 | 31 | — | [38, 32, 31] |
| 4 | 35 | day 3: 1, day 2: 2 | [38, 35] |
| 5 | 40 | day 4: 1, day 1: 4 | [40] |

Day 5 is left on the stack, so its answer stays 0.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def dailyTemperatures(self, temperatures: List[int]) -> List[int]:
        answer = [0] * len(temperatures)
        stack = []                           # indices of days still waiting
        for i, t in enumerate(temperatures):
            while stack and temperatures[stack[-1]] < t:
                j = stack.pop()
                answer[j] = i - j
            stack.append(i)
        return answer
```

**Time:** O(n). Each day is pushed and popped once. **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- Strictly decreasing temperatures → all zeros.
- Equal temperatures aren't warmer: `[30, 30]` → `[0, 0]`. Use `<`, not `<=`.
- Strictly increasing temperatures → all ones, except a 0 at the end.
- A single day → `[0]`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Scan forward from each day:** O(n²).
2. **Backward scan with jumps:** go right to left, and use the answers already computed to jump ahead (`j += answer[j]`). O(n) amortised, with O(1) extra space.
3. **Monotonic stack (optimal):** the solution above. O(n).

</details>

## Where I tripped
