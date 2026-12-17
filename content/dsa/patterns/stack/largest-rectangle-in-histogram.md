---
title: Largest Rectangle in Histogram
description: Hard · Stack
order: 7
tags:
  - dsa
  - stack
  - hard
pattern: stack
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/largest-rectangle-in-histogram/
status: todo
last_reviewed:
---

**Gist:** Bars of width 1 stand side by side with the given heights. Find the area of the largest rectangle that fits entirely inside the bars.

**Constraints that matter:** up to 10⁵ bars, so checking every pair of edges (O(n²)) is too slow. You need O(n).

**Example:** `[2, 1, 5, 6, 2, 3]` → `10`, from the bars of height 5 and 6, using height 5 over width 2.

> Open [LeetCode 84](https://leetcode.com/problems/largest-rectangle-in-histogram/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For every bar, expand left and right while the neighbours are at least as tall. Its rectangle is `height × width`. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Each bar's best rectangle spans from its previous smaller bar to its next smaller bar. Those are "next smaller element" lookups, which a monotonic stack answers for every bar in one pass.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A monotonic stack of indices with increasing heights. When a shorter bar arrives, pop the taller bars and compute their rectangles.

</details>

<details>
<summary>Key insight</summary>

When bar `i` pops bar `j`, then `i` is `j`'s right boundary and the new stack top is its left boundary, so the width is `i - top - 1`.

</details>

<details>
<summary>Approach and dry run</summary>

Append a sentinel height 0 so every bar gets popped at the end. For each `i`: while the top is taller than `heights[i]`, pop `j` and compute `heights[j] * (i - left - 1)`, where `left` is the new top, or −1 if the stack is empty.

Dry run on `[2, 1, 5, 6, 2, 3]` plus the sentinel 0:

| i (h) | pops: height × width | stack after (heights) | best |
|---|---|---|---|
| 0 (2) | — | [2] | 0 |
| 1 (1) | 2 × 1 = 2 | [1] | 2 |
| 2 (5) | — | [1, 5] | 2 |
| 3 (6) | — | [1, 5, 6] | 2 |
| 4 (2) | 6 × 1 = 6, 5 × 2 = 10 | [1, 2] | **10** |
| 5 (3) | — | [1, 2, 3] | 10 |
| 6 (0) | 3 × 1, 2 × 4 = 8, 1 × 6 = 6 | [0] | 10 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def largestRectangleArea(self, heights: List[int]) -> int:
        stack = []                        # indices; their heights increase upward
        best = 0
        for i, h in enumerate(heights + [0]):        # the sentinel flushes the stack
            while stack and heights[stack[-1]] > h:
                j = stack.pop()
                left = stack[-1] if stack else -1
                best = max(best, heights[j] * (i - left - 1))
            stack.append(i)
        return best
```

`heights[stack[-1]]` never reads the sentinel's index, because index n is pushed only at the very end and never compared afterwards.

**Time:** O(n). **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- A single bar: `[4]` → `4`.
- Increasing heights: `[1, 2, 3, 4, 5]` → `9` (3 × 3). Everything is popped by the sentinel.
- All equal heights: `[3, 3, 3]` → `9`.
- A zero height splits the histogram: `[2, 0, 2]` → `2`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Expand from every bar:** O(n²).
2. **Divide and conquer on the minimum:** the best rectangle either uses the shortest bar at full width, or lies entirely to its left or right. O(n log n) on average, O(n²) in the worst case.
3. **Two passes for the previous and next smaller bar:** build `left[]` and `right[]` with stacks, then take the best `h × (right - left - 1)`. O(n), easy to explain.
4. **One-pass monotonic stack (optimal):** the solution above.

</details>

## Where I tripped
