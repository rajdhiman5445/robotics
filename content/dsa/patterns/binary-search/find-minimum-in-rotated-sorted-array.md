---
title: Find Minimum in Rotated Sorted Array
description: Medium · Binary Search
order: 4
tags:
  - dsa
  - binary-search
  - medium
pattern: binary-search
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/
status: todo
last_reviewed:
---

**Gist:** A sorted array of distinct values has been rotated: some prefix was moved to the end. Find the smallest value in O(log n).

**Constraints that matter:** up to 5000 numbers, and O(log n) is required, so a linear scan doesn't count.

**Example:** `[4, 5, 6, 7, 0, 1, 2]` → `0`. `[11, 13, 15, 17]` → `11` (not rotated at all, or rotated all the way around).

> Open [LeetCode 153](https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

`min(nums)`, or scan for the one place where a value drops. That's O(n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Compare `nums[mid]` with the **last** element. If `nums[mid]` is bigger, the drop (and the minimum) must lie to the right of `mid`. Otherwise `mid` is already in the low part.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Binary search for a boundary: the first index whose value is ≤ the last element.

</details>

<details>
<summary>Key insight</summary>

The condition `nums[i] <= nums[-1]` is false for the high part and true for the low part. Its first true index is the minimum.

</details>

<details>
<summary>Approach and dry run</summary>

`lo = 0`, `hi = n - 1`. While `lo < hi`: if `nums[mid] > nums[hi]`, set `lo = mid + 1`. Otherwise set `hi = mid`.

Dry run on `[4, 5, 6, 7, 0, 1, 2]`:

| lo | hi | mid | nums[mid] vs nums[hi] | action |
|---|---|---|---|---|
| 0 | 6 | 3 | 7 > 2 | lo = 4 |
| 4 | 6 | 5 | 1 ≤ 2 | hi = 5 |
| 4 | 5 | 4 | 0 ≤ 1 | hi = 4 |
| 4 | 4 | — | — | return nums[4] = **0** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def findMin(self, nums: List[int]) -> int:
        lo, hi = 0, len(nums) - 1
        while lo < hi:
            mid = (lo + hi) // 2
            if nums[mid] > nums[hi]:
                lo = mid + 1        # the minimum is strictly to the right
            else:
                hi = mid            # mid might be the minimum
        return nums[lo]
```

**Time:** O(log n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Not rotated: `[1, 2, 3]` → `1`.
- Rotated by one: `[3, 1, 2]` → `1`.
- Two elements: `[2, 1]` → `1`.
- One element → itself.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Linear scan:** O(n).
2. **Compare with `nums[0]`:** this works, but needs a special case for arrays that aren't rotated. Comparing with `nums[hi]` avoids that.
3. **Boundary binary search (optimal):** the solution above.

</details>

## Where I tripped
