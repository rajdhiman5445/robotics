---
title: Binary Search
description: Easy · Binary Search
order: 1
tags:
  - dsa
  - binary-search
  - easy
pattern: binary-search
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/binary-search/
status: todo
last_reviewed:
---

**Gist:** Given a sorted list of distinct integers, return the index of `target`, or −1 if it isn't there. It must run in O(log n).

**Constraints that matter:** up to 10⁴ numbers. A linear scan would pass, but the problem requires O(log n). This is the template every later problem builds on.

**Example:** `nums = [-1, 0, 3, 5, 9, 12]`, `target = 9` → `4`. `target = 2` → `-1`.

> Open [LeetCode 704](https://leetcode.com/problems/binary-search/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Scan from the left until you find the target. That's O(n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The scan ignores the sorting. One comparison with the middle element tells you which half the target must be in.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Binary search, the exact-match template.

</details>

<details>
<summary>Key insight</summary>

Keep a range `[lo, hi]` that must contain the target if it exists, and halve it with each comparison.

</details>

<details>
<summary>Approach and dry run</summary>

Dry run on `[-1, 0, 3, 5, 9, 12]`, `target = 9`:

| lo | hi | mid | nums[mid] | action |
|---|---|---|---|---|
| 0 | 5 | 2 | 3 | 3 < 9, so lo = 3 |
| 3 | 5 | 4 | 9 | **found**, return 4 |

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
            if nums[mid] < target:
                lo = mid + 1
            else:
                hi = mid - 1
        return -1
```

**Time:** O(log n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- One element, present or absent.
- The target is smaller than everything, or larger than everything.
- The target is at index 0 or at the last index.
- In languages with fixed-size integers, write `mid = lo + (hi - lo) // 2` to avoid overflow. Python doesn't need it, but say it in interviews.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Linear scan:** O(n).
2. **The standard library:** `bisect.bisect_left`, then check that position. O(log n), and fine in practice, but interviews want you to write it yourself.
3. **Iterative binary search (optimal):** the solution above. A recursive version is O(log n) stack space.

</details>

## Where I tripped
