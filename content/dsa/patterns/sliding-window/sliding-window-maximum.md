---
title: Sliding Window Maximum
description: Hard · Sliding Window
order: 6
tags:
  - dsa
  - sliding-window
  - hard
pattern: sliding-window
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/sliding-window-maximum/
status: todo
last_reviewed:
---

**Gist:** Slide a window of size `k` across the array from left to right, and report the largest value in each position of the window.

**Constraints that matter:** up to 10⁵ numbers, with `k` up to n. Rescanning each window is O(n · k), which can be about 10¹⁰. A heap gives O(n log n). The target is O(n).

**Example:** `nums = [1, 3, -1, -3, 5, 3, 6, 7]`, `k = 3` → `[3, 3, 5, 5, 6, 7]`.

> Open [LeetCode 239](https://leetcode.com/problems/sliding-window-maximum/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each window, take `max(nums[i:i+k])`. That's O(n · k).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

When a new value arrives, every smaller value before it in the window can **never** be the maximum again: it leaves earlier and is smaller. So why keep it at all?

</details>

<details>
<summary>Hint 3: the pattern</summary>

A sliding window with a **monotonic deque**: indices whose values decrease from front to back.

</details>

<details>
<summary>Key insight</summary>

Keep a deque of indices with decreasing values. Pop smaller values from the back when a new value arrives, and pop the front when it slides out of the window. The front is always the window's maximum.

</details>

<details>
<summary>Approach and dry run</summary>

For each `i`: pop from the back while `nums[back] <= nums[i]`, then append `i`. If the front index is `<= i - k`, pop it from the front. Once `i >= k - 1`, record `nums[front]`.

Dry run on `[1, 3, -1, -3, 5, 3, 6, 7]`, `k = 3`, with the deque shown as values:

| i | value | deque after | window max |
|---|---|---|---|
| 0 | 1 | [1] | — |
| 1 | 3 | [3] (1 popped) | — |
| 2 | −1 | [3, −1] | 3 |
| 3 | −3 | [3, −1, −3] | 3 |
| 4 | 5 | [5] (all popped) | 5 |
| 5 | 3 | [5, 3] | 5 |
| 6 | 6 | [6] | 6 |
| 7 | 7 | [7] | 7 |

</details>

<details>
<summary>Python solution</summary>

```python
from collections import deque

class Solution:
    def maxSlidingWindow(self, nums: List[int], k: int) -> List[int]:
        dq = deque()                 # indices; their values decrease front to back
        result = []
        for i, x in enumerate(nums):
            while dq and nums[dq[-1]] <= x:
                dq.pop()             # smaller values can never be the maximum again
            dq.append(i)
            if dq[0] <= i - k:
                dq.popleft()         # the front slid out of the window
            if i >= k - 1:
                result.append(nums[dq[0]])
        return result
```

**Time:** O(n). Each index is pushed and popped at most once. **Space:** O(k).

</details>

<details>
<summary>Edge cases to test</summary>

- `k = 1`: the output equals the input.
- `k = n`: one value, the overall maximum.
- Decreasing input: `[5, 4, 3, 2]`, `k = 2` → `[5, 4, 3]`. The deque grows, then the front expires.
- Duplicates: `[2, 2, 2]`, `k = 2` → `[2, 2]`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Rescan each window:** O(n · k).
2. **Max-heap of (−value, index):** lazily discard tops that are outside the window. O(n log n).
3. **Block prefix and suffix maximums:** split the array into blocks of size k. Each window's maximum is `max(suffix[i], prefix[i + k - 1])`. O(n), with no deque.
4. **Monotonic deque (optimal):** the solution above. O(n).

</details>

## Where I tripped
