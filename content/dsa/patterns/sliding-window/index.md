---
title: Sliding Window
description: Grow and shrink a contiguous window instead of recomputing every subarray from scratch.
order: 3
tags:
  - dsa
  - sliding-window
  - pattern
---

## Intuition

Many problems ask about the best **contiguous** subarray or substring. There are O(n²) of them, and recomputing each from scratch costs even more.

A sliding window keeps one range `[left, right]` and its summary (a sum, a count of characters, a maximum). Moving `right` forward adds one element. Moving `left` forward removes one. Each element enters once and leaves once, so the whole scan is O(n).

There are two flavours:

- **Fixed size k:** add the element at `right` and remove the one at `right - k`.
- **Variable size:** grow `right` every step. While the window breaks the rule (or, for "shortest" problems, while it still satisfies it), shrink it from `left`.

## Signals in the question

- "Contiguous subarray" or "substring". Not a subsequence: those can skip elements, and a window can't.
- Longest, shortest, maximum or minimum *window* that satisfies a condition.
- A condition you can update incrementally as elements enter and leave: a sum, character counts, the number of distinct values.
- With variable windows, the condition is **monotonic**: if a window is valid, so are the smaller ones inside it (for "longest" problems), or the larger ones around it (for "shortest").

## Worked example: minimum size subarray sum

Find the length of the shortest contiguous subarray of `[2, 3, 1, 2, 4, 3]` whose sum is at least 7. (This one isn't in the ladder.)

**Brute force:** sum every subarray. That's O(n²).

**Sliding window:** grow `right`. While the sum is at least 7, record the length and shrink from `left`.

| right (added) | window | sum | ≥ 7? | shrink steps | best |
|---|---|---|---|---|---|
| 0 (2) | [2] | 2 | no | — | ∞ |
| 1 (3) | [2, 3] | 5 | no | — | ∞ |
| 2 (1) | [2, 3, 1] | 6 | no | — | ∞ |
| 3 (2) | [2, 3, 1, 2] | 8 | yes | record 4, drop 2 → sum 6 | 4 |
| 4 (4) | [3, 1, 2, 4] | 10 | yes | record 4, drop 3 → 7, record 3, drop 1 → 6 | 3 |
| 5 (3) | [2, 4, 3] | 9 | yes | record 3, drop 2 → 7, record 2, drop 4 → 3 | **2** |

```python
def min_subarray_len(target: int, nums: list[int]) -> int:
    best = float("inf")
    total = left = 0
    for right, x in enumerate(nums):
        total += x
        while total >= target:            # valid, so try to shrink
            best = min(best, right - left + 1)
            total -= nums[left]
            left += 1
    return 0 if best == float("inf") else best
```

## Templates

```python
from collections import defaultdict

# 1. Fixed size k
window = sum(nums[:k])
best = window
for right in range(k, len(nums)):
    window += nums[right] - nums[right - k]    # add one, drop one
    best = max(best, window)

# 2. Variable size: LONGEST valid window
counts = defaultdict(int)
left = 0
best = 0
for right, x in enumerate(s):
    counts[x] += 1
    while not valid(counts):                   # broken, so shrink until valid
        counts[s[left]] -= 1
        left += 1
    best = max(best, right - left + 1)         # record AFTER fixing

# 3. Variable size: SHORTEST valid window
left = 0
best = float("inf")
for right, x in enumerate(s):
    add(x)
    while valid():                             # valid, so record and shrink
        best = min(best, right - left + 1)
        remove(s[left])
        left += 1
```

## Variants

- **Counting "need vs have":** for "contains all of these characters", track how many required characters are fully satisfied, so the validity check is O(1).
- **Window maximum or minimum:** a plain counter can't tell you the maximum once it leaves the window. Use a monotonic deque.
- **Exactly K:** count windows with *at most* K, then subtract the count for at most K − 1.
- **Window plus a lenient check:** "replace at most k characters" means valid while `length - mostFrequent <= k`.

## Common mistakes

- **Using a window on non-contiguous problems,** where subsequences are allowed.
- **Negative numbers in sum windows.** With negatives, shrinking doesn't reliably reduce the sum, so the monotonic property breaks. Use prefix sums and a hash map instead.
- **Recording the answer before fixing the window** in "longest" problems, or after shrinking in "shortest" ones.
- **Off-by-one window length:** it's `right - left + 1`.

## Problem ladder

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Best Time to Buy and Sell Stock](/dsa/patterns/sliding-window/best-time-to-buy-and-sell-stock/) | Easy | Tracking the best left edge |
| 2 | [Longest Substring Without Repeating Characters](/dsa/patterns/sliding-window/longest-substring-without-repeating-characters/) | Medium | Longest valid window with a set |
| 3 | [Longest Repeating Character Replacement](/dsa/patterns/sliding-window/longest-repeating-character-replacement/) | Medium | A validity rule from counts |
| 4 | [Permutation in String](/dsa/patterns/sliding-window/permutation-in-string/) | Medium | Fixed window with counts |
| 5 | [Minimum Window Substring](/dsa/patterns/sliding-window/minimum-window-substring/) | Hard | Shortest valid window with need/have |
| 6 | [Sliding Window Maximum](/dsa/patterns/sliding-window/sliding-window-maximum/) | Hard | Monotonic deque |
