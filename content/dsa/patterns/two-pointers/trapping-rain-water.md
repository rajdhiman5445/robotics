---
title: Trapping Rain Water
description: Hard · Two Pointers
order: 5
tags:
  - dsa
  - two-pointers
  - hard
pattern: two-pointers
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/trapping-rain-water/
status: todo
last_reviewed:
---

**Gist:** The bars of an elevation map have the given heights and width 1. How much rainwater collects between them?

**Constraints that matter:** up to 2 × 10⁴ bars. Scanning left and right from every bar is O(n²). Aim for O(n) time, and ideally O(1) space.

**Example:** `[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]` → `6`.

> Open [LeetCode 42](https://leetcode.com/problems/trapping-rain-water/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each bar, find the tallest bar to its left and the tallest to its right. The water above it is `min(maxLeft, maxRight) - height`, if that's positive. Scanning for both maxima from every bar is O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You recompute the left and right maximums for every bar. They're running maximums, so prefix and suffix arrays give O(n) time with O(n) space. Do you really need both exact values, or only the smaller of the two?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Two pointers from opposite ends, tracking the running maximum on each side.

</details>

<details>
<summary>Key insight</summary>

If `leftMax < rightMax`, the water at `left` is limited by `leftMax` (there's a taller wall somewhere on the right), so you can settle `left` now and move it.

</details>

<details>
<summary>Approach and dry run</summary>

Keep `left`, `right`, `leftMax` and `rightMax`. Always process the side with the smaller maximum: update that side's maximum, add `max - height` of water, and move the pointer inward.

Dry run on `[3, 0, 2, 0, 4]` (the answer is 7):

| left | right | leftMax | rightMax | process | water added | total |
|---|---|---|---|---|---|---|
| 0 | 4 | 3 | 4 | left (3 < 4) | 3 − 3 = 0 | 0 |
| 1 | 4 | 3 | 4 | left | 3 − 0 = 3 | 3 |
| 2 | 4 | 3 | 4 | left | 3 − 2 = 1 | 4 |
| 3 | 4 | 3 | 4 | left | 3 − 0 = 3 | 7 |
| 4 | 4 | — | — | the pointers meet | — | **7** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def trap(self, height: List[int]) -> int:
        left, right = 0, len(height) - 1
        left_max = right_max = 0
        water = 0
        while left < right:
            if height[left] < height[right]:
                left_max = max(left_max, height[left])
                water += left_max - height[left]
                left += 1
            else:
                right_max = max(right_max, height[right])
                water += right_max - height[right]
                right -= 1
        return water
```

Comparing the current heights works the same way as comparing the maxima: the side with the lower bar has a taller wall waiting on the other side.

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Fewer than 3 bars → `0`.
- Strictly increasing or decreasing heights → `0`.
- A flat floor: `[2, 0, 0, 2]` → `4`.
- Valleys inside valleys: `[4, 2, 0, 3, 2, 5]` → `9`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Scan both sides from every bar:** O(n²).
2. **Prefix and suffix maximum arrays:** O(n) time, O(n) space. The easiest correct solution to explain.
3. **Monotonic stack:** add water in horizontal layers as bars pop. O(n) time, O(n) space.
4. **Two pointers (optimal):** the solution above. O(n) time, O(1) space.

</details>

## Where I tripped
