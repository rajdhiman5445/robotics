---
title: Container With Most Water
description: Medium · Two Pointers
order: 4
tags:
  - dsa
  - two-pointers
  - medium
pattern: two-pointers
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/container-with-most-water/
status: todo
last_reviewed:
---

**Gist:** Vertical lines stand at each index with the given heights. Pick two lines that, together with the x-axis, hold the most water. The area is the width times the shorter line.

**Constraints that matter:** up to 10⁵ lines, so the O(n²) check of every pair is too slow. You need O(n).

**Example:** `[1, 8, 6, 2, 5, 4, 8, 3, 7]` → `49`, from lines 1 and 8 (heights 8 and 7, width 7).

> Open [LeetCode 11](https://leetcode.com/problems/container-with-most-water/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Compute `min(h[i], h[j]) * (j - i)` for every pair. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Start with the widest container. Every other container is narrower, so it can only win with a taller short side. If you move the **taller** line inward, the short side stays the same or gets shorter, so it can never help.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Two pointers from opposite ends, with a greedy rule for which one to move.

</details>

<details>
<summary>Key insight</summary>

Always move the pointer at the shorter line. The shorter line has already been paired with its best possible partner, the farthest one.

</details>

<details>
<summary>Approach and dry run</summary>

`left = 0`, `right = n - 1`. Record the area, then move whichever side is shorter. Stop when they meet.

Dry run on `[1, 8, 6, 2, 5, 4, 8, 3, 7]`:

| left (h) | right (h) | area | best | move |
|---|---|---|---|---|
| 0 (1) | 8 (7) | 1 × 8 = 8 | 8 | left (shorter) |
| 1 (8) | 8 (7) | 7 × 7 = 49 | 49 | right |
| 1 (8) | 7 (3) | 3 × 6 = 18 | 49 | right |
| 1 (8) | 6 (8) | 8 × 5 = 40 | 49 | either, say right |
| … | … | smaller | 49 | … |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def maxArea(self, height: List[int]) -> int:
        left, right = 0, len(height) - 1
        best = 0
        while left < right:
            area = min(height[left], height[right]) * (right - left)
            best = max(best, area)
            if height[left] < height[right]:
                left += 1
            else:
                right -= 1
        return best
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Two lines: `[1, 1]` → `1`.
- Strictly increasing heights: `[1, 2, 3, 4, 5]` → `6`, from heights 2 and 4 or from 3 and 5.
- Equal heights at both ends: moving either pointer is fine.
- Zero heights: `[0, 0, 5]` → `0`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every pair:** O(n²).
2. **Two pointers with the greedy move (optimal):** the solution above. O(n) time, O(1) space.

Be ready to argue why the greedy move is safe: everything you skip pairs the shorter line with something nearer, so it has a smaller width and its height is capped by that same short line.

</details>

## Where I tripped
