---
title: Contains Duplicate
description: Easy · Arrays & Hashing · NeetCode 150
order: 1
tags:
  - dsa
  - arrays-hashing
  - easy
pattern: arrays-hashing
difficulty: easy
source: nc150
leetcode: https://leetcode.com/problems/contains-duplicate/
status: todo
last_reviewed:
---

**Gist:** Given a list of integers, say whether any value appears more than once.

**Constraints that matter:** up to 10⁵ numbers. Checking every pair is about 5 × 10⁹ comparisons, far too slow, so aim for O(n) or O(n log n).

**Example:** `[3, 1, 4, 1]` → `True`, because 1 appears twice. `[2, 7, 5]` → `False`.

> Open [LeetCode 217](https://leetcode.com/problems/contains-duplicate/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Compare every pair `i < j` and return `True` on a match. It's correct, but O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

For each new number, you rescan everything before it to ask the same question: "have I seen this before?" What structure answers that question instantly?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: membership with a set.

</details>

<details>
<summary>Key insight</summary>

A set answers "seen before?" in O(1) on average, so a single pass is enough.

</details>

<details>
<summary>Approach and dry run</summary>

Walk the list once, keeping a set of the values seen so far. If the current value is already in the set, return `True`. Otherwise add it. If the loop finishes, there's no duplicate.

Dry run on `[3, 1, 4, 1]`:

| step | x | x in seen? | seen after |
|---|---|---|---|
| 1 | 3 | no | {3} |
| 2 | 1 | no | {3, 1} |
| 3 | 4 | no | {3, 1, 4} |
| 4 | 1 | **yes** | return `True` |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def containsDuplicate(self, nums: List[int]) -> bool:
        seen = set()
        for x in nums:
            if x in seen:
                return True
            seen.add(x)
        return False
```

**Time:** O(n), one pass with O(1) average set operations. **Space:** O(n) for the set.

</details>

<details>
<summary>Edge cases to test</summary>

- A single element: `[5]` → `False`.
- Every element the same: `[2, 2, 2]` → `True`.
- Negative numbers and zero: `[-1, 0, -1]` → `True`.
- The duplicate is the last element, so the loop must reach the end.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Brute force:** compare all pairs. O(n²) time, O(1) space.
2. **Sort, then compare neighbours:** duplicates end up next to each other. O(n log n) time, and O(1) extra space if sorting in place is allowed.
3. **Set (optimal):** the solution above. O(n) time, O(n) space. The one-liner `len(set(nums)) != len(nums)` has the same complexity but can't stop early.

</details>

## Where I tripped
