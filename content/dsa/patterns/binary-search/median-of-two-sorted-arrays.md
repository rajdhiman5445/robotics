---
title: Median of Two Sorted Arrays
description: Hard · Binary Search
order: 7
tags:
  - dsa
  - binary-search
  - hard
pattern: binary-search
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/median-of-two-sorted-arrays/
status: todo
last_reviewed:
---

**Gist:** Given two sorted arrays, find the median of all their values combined, in O(log(m + n)).

**Constraints that matter:** up to 1000 values each. Merging is O(m + n), which would pass in practice, but the problem asks for logarithmic time, so you can't touch every element.

**Example:** `[1, 3]` and `[2]` → `2.0`. `[1, 2]` and `[3, 4]` → `2.5`.

> Open [LeetCode 4](https://leetcode.com/problems/median-of-two-sorted-arrays/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Merge the two arrays as in merge sort and take the middle. That's O(m + n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The median splits all the values into a left half and a right half. If you choose how many values the left half takes from array A, the number it takes from B is forced. So there's only one number to search for.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Binary search over the cut position in the **smaller** array.

</details>

<details>
<summary>Key insight</summary>

Cut A at `i` and B at `j = half - i`. The cut is correct when `A[i-1] <= B[j]` and `B[j-1] <= A[i]`. If `A[i-1]` is too big, move `i` left. Otherwise move it right.

</details>

<details>
<summary>Approach and dry run</summary>

Let A be the smaller array, and `half = (m + n + 1) // 2`. Binary-search `i` in `[0, m]` with `j = half - i`. Treat out-of-range neighbours as −∞ or +∞. When the cut is correct, the median is `max(leftA, leftB)` for an odd total, and the average of that and `min(rightA, rightB)` for an even total.

Dry run on A = `[1, 2]`, B = `[3, 4]`, so `half = 2`:

| lo | hi | i | j | A left / right | B left / right | correct? | action |
|---|---|---|---|---|---|---|---|
| 0 | 2 | 1 | 1 | 1 / 2 | 3 / 4 | B left 3 > A right 2 | lo = 2 |
| 2 | 2 | 2 | 0 | 2 / +∞ | −∞ / 3 | yes | median = (max(2, −∞) + min(+∞, 3)) / 2 = **2.5** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def findMedianSortedArrays(self, nums1: List[int], nums2: List[int]) -> float:
        A, B = nums1, nums2
        if len(A) > len(B):
            A, B = B, A                          # binary-search the smaller array
        m, n = len(A), len(B)
        half = (m + n + 1) // 2
        lo, hi = 0, m
        INF = float("inf")
        while lo <= hi:
            i = (lo + hi) // 2                   # values taken from A
            j = half - i                         # values taken from B
            a_left = A[i - 1] if i > 0 else -INF
            a_right = A[i] if i < m else INF
            b_left = B[j - 1] if j > 0 else -INF
            b_right = B[j] if j < n else INF
            if a_left <= b_right and b_left <= a_right:
                if (m + n) % 2:
                    return float(max(a_left, b_left))
                return (max(a_left, b_left) + min(a_right, b_right)) / 2
            if a_left > b_right:
                hi = i - 1                       # took too many from A
            else:
                lo = i + 1                       # took too few from A
        raise ValueError("inputs were not sorted")
```

**Time:** O(log(min(m, n))). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- One array is empty: `[]` and `[1, 2, 3]` → `2.0`.
- All of A is smaller than all of B, or the reverse.
- Total length odd versus even.
- Duplicates spanning both arrays: `[1, 1]` and `[1, 1]` → `1.0`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Merge fully:** O(m + n) time and space.
2. **Merge with two pointers until the middle:** O(m + n) time, O(1) space.
3. **k-th smallest by elimination:** discard k/2 values from one array each step. O(log(m + n)).
4. **Partition binary search (optimal):** the solution above.

</details>

## Where I tripped
