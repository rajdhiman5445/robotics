---
title: Longest Consecutive Sequence
description: Medium · Arrays & Hashing · NeetCode 150
order: 9
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/longest-consecutive-sequence/
status: todo
last_reviewed:
---

**Gist:** Given unsorted integers, find the length of the longest run of consecutive values (such as 4, 5, 6, 7) that all appear in the list. It must run in O(n).

**Constraints that matter:** up to 10⁵ numbers, with values between −10⁹ and 10⁹. Sorting at O(n log n) would pass in practice, but the problem asks for O(n). The values are far too spread out for a counting array.

**Example:** `[10, 4, 20, 1, 3, 2]` → `4`, from the run 1, 2, 3, 4.

> Open [LeetCode 128](https://leetcode.com/problems/longest-consecutive-sequence/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Sort the numbers, then walk through them, counting runs where each value is the previous one plus 1, and skipping duplicates. That's O(n log n). Without sorting, you could count upward from every number by searching the list for x + 1, x + 2 and so on, which is O(n²) or worse.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Put the numbers in a set so each lookup is O(1). Counting upward from every number still repeats work: starting at 2, you recount the 3 and 4 you already counted from 1. Which numbers are actually worth starting from?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: a set, and you only start counting at the beginning of a sequence.

</details>

<details>
<summary>Key insight</summary>

Start counting at `x` only if `x - 1` is not in the set. Then each number is part of exactly one upward walk.

</details>

<details>
<summary>Approach and dry run</summary>

Build `num_set`. For each `x` in the **set**: if `x - 1` is in the set, skip it, because `x` isn't a start. Otherwise count upward while `x + length` is in the set, and update the best.

Dry run on `{10, 4, 20, 1, 3, 2}`:

| x | x − 1 in set? | start? | run | best |
|---|---|---|---|---|
| 10 | no | yes | 10 → length 1 | 1 |
| 4 | yes (3) | skip | — | 1 |
| 20 | no | yes | 20 → length 1 | 1 |
| 1 | no | yes | 1, 2, 3, 4 → length 4 | **4** |
| 3 | yes | skip | — | 4 |
| 2 | yes | skip | — | 4 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def longestConsecutive(self, nums: List[int]) -> int:
        num_set = set(nums)
        best = 0
        for x in num_set:              # the set, not nums (see the edge cases)
            if x - 1 not in num_set:   # x starts a sequence
                length = 1
                while x + length in num_set:
                    length += 1
                best = max(best, length)
        return best
```

**Time:** O(n). The `while` loop runs at most n times in total across all starts. **Space:** O(n) for the set.

</details>

<details>
<summary>Edge cases to test</summary>

- An empty list: `[]` → `0`.
- Duplicates: `[1, 2, 2, 3]` → `3`.
- Many copies of a start: `[1, 1, 1, …, 2, 3, …, k]`. Looping over `nums` instead of the set redoes the walk for every copy of 1, which is O(n²). LeetCode has a test that times out on exactly this.
- Negative numbers: `[-1, 0, 1]` → `3`.
- A single element → `1`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Upward search without a set:** O(n²) or worse.
2. **Sort and scan:** O(n log n) time, O(1) extra space if sorting in place. Simple and often fine in practice.
3. **Union-find:** join `x` with `x + 1` and track component sizes. O(n α(n)), and more code.
4. **Set with sequence starts (optimal):** the solution above. O(n) time, O(n) space.

</details>

## Where I tripped
