---
title: Search in Rotated Sorted Array
description: Medium · Binary Search
order: 5
tags:
  - dsa
  - binary-search
  - medium
pattern: binary-search
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/search-in-rotated-sorted-array/
status: todo
last_reviewed:
---

**Gist:** A sorted array of distinct values was rotated at some unknown point. Return the index of `target`, or −1, in O(log n).

**Constraints that matter:** up to 5000 numbers, and O(log n) is required.

**Example:** `[4, 5, 6, 7, 0, 1, 2]`, `target = 0` → `4`. `target = 3` → `-1`.

> Open [LeetCode 33](https://leetcode.com/problems/search-in-rotated-sorted-array/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Linear scan: O(n). Or find the rotation point with the previous problem, then binary-search the correct side: O(log n), in two passes.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Wherever `mid` lands, at least one of the halves `[lo, mid]` and `[mid, hi]` is properly sorted. For a sorted half, you can check in O(1) whether the target lies inside it.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A one-pass binary search: work out which half is sorted, then whether the target is in it.

</details>

<details>
<summary>Key insight</summary>

If `nums[lo] <= nums[mid]`, the left half is sorted. Go left exactly when `nums[lo] <= target < nums[mid]`. Otherwise the right half is sorted, so use the mirror-image test.

</details>

<details>
<summary>Approach and dry run</summary>

Dry run on `[4, 5, 6, 7, 0, 1, 2]`, `target = 0`:

| lo | hi | mid | value | sorted half | target inside it? | action |
|---|---|---|---|---|---|---|
| 0 | 6 | 3 | 7 | left [4..7] | 0 in [4, 7)? no | lo = 4 |
| 4 | 6 | 5 | 1 | left [0..1] | 0 in [0, 1)? yes | hi = 4 |
| 4 | 4 | 4 | 0 | — | — | **found**, return 4 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def search(self, nums: List[int], target: int) -> int:
        lo, hi = 0, len(nums) - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            if nums[mid] == target:
                return mid
            if nums[lo] <= nums[mid]:                # the left half is sorted
                if nums[lo] <= target < nums[mid]:
                    hi = mid - 1
                else:
                    lo = mid + 1
            else:                                    # the right half is sorted
                if nums[mid] < target <= nums[hi]:
                    lo = mid + 1
                else:
                    hi = mid - 1
        return -1
```

**Time:** O(log n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Not rotated: a plain binary search must still work.
- Two elements, `[3, 1]`, searching for 1 and for 3. This needs `<=` in `nums[lo] <= nums[mid]`, because `lo == mid` is possible.
- A single element, matching or not.
- The target is at the rotation point.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Linear scan:** O(n).
2. **Find the pivot, then search one side:** two O(log n) passes. Easier to get right.
3. **One pass with a sorted-half check (optimal):** the solution above.

</details>

## Where I tripped
