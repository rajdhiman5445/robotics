---
title: Two Sum
description: Easy · Arrays & Hashing · NeetCode 150
order: 3
tags:
  - dsa
  - arrays-hashing
  - easy
pattern: arrays-hashing
difficulty: easy
source: nc150
leetcode: https://leetcode.com/problems/two-sum/
status: todo
last_reviewed:
---

**Gist:** Find the positions of two different elements whose values add up to a target. Exactly one such pair exists.

**Constraints that matter:** up to 10⁴ numbers, and the follow-up asks for better than O(n²), so aim for O(n). The answer is a pair of indices, so sorting would lose the original positions unless you carry them along.

**Example:** `nums = [3, 8, 5, 2]`, `target = 7` → `[2, 3]`, because 5 + 2 = 7.

> Open [LeetCode 1](https://leetcode.com/problems/two-sum/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Try every pair `i < j` and return the first one that sums to the target. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Once you fix `x`, you aren't looking for just any number. You need one specific value, `target - x`. The inner loop is a slow search for that one value.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: a dict from each value to its index, filled in as you go.

</details>

<details>
<summary>Key insight</summary>

For each `x`, look up `target - x` among the earlier values before storing `x` itself.

</details>

<details>
<summary>Approach and dry run</summary>

Walk the list with its index. Compute `need = target - x`. If `need` is already in the map, you've found the pair: return `[map[need], i]`. Otherwise store `x → i` and continue. Checking before storing means an element never pairs with itself.

Dry run on `[3, 8, 5, 2]`, `target = 7`:

| i | x | need | need in map? | map after |
|---|---|---|---|---|
| 0 | 3 | 4 | no | {3: 0} |
| 1 | 8 | −1 | no | {3: 0, 8: 1} |
| 2 | 5 | 2 | no | {3: 0, 8: 1, 5: 2} |
| 3 | 2 | 5 | **yes, at 2** | return `[2, 3]` |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        index_of = {}
        for i, x in enumerate(nums):
            need = target - x
            if need in index_of:
                return [index_of[need], i]
            index_of[x] = i
        return []  # not reached: a pair is guaranteed
```

**Time:** O(n). **Space:** O(n) for the map.

</details>

<details>
<summary>Edge cases to test</summary>

- A pair of equal values: `[3, 3]`, `target = 6` → `[0, 1]`. This works only because you check before inserting.
- Half the target alone isn't a pair: `[3, 2, 4]`, `target = 6` → `[1, 2]`, not `[0, 0]`.
- Negative numbers: `[-3, 4, 3, 90]`, `target = 0` → `[0, 2]`.
- The pair is the first two elements, or the last two.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Brute force:** all pairs. O(n²) time, O(1) space.
2. **Sort plus two pointers:** sort `(value, index)` pairs, then move pointers inward from both ends. O(n log n) time, O(n) space. You'll meet this again in Two Pointers.
3. **One-pass hash map (optimal):** the solution above. O(n) time, O(n) space.

</details>

## Where I tripped
