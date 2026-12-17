---
title: Two Pointers
description: Two indices that move toward each other (or together), so each step rules out a whole group of answers.
order: 2
tags:
  - dsa
  - two-pointers
  - pattern
---

## Intuition

A brute force over pairs tries every `(i, j)`: O(n²). Two pointers does better when the data has structure, usually because it's **sorted** or **symmetric**, that tells you which pointer to move.

Put one pointer at each end. Look at the two values and ask: "Could the pair I'm skipping possibly be better?" If sorting guarantees it can't be, move that pointer. Each step throws away a whole row or column of the pair grid, so you finish in O(n).

The other shape is two pointers moving the **same** direction: a slow "write" pointer and a fast "read" pointer, used to filter or compact an array in place.

## Signals in the question

- The input is sorted, or you're allowed to sort it.
- You need a pair (or triple) with some sum, difference or comparison.
- Something about palindromes or symmetry: compare the two ends.
- "In place" with O(1) extra space: remove, deduplicate or partition.
- The answer depends on the left and right boundaries, like the width between two walls.

## Worked example: squares of a sorted array

Given sorted `[-4, -1, 0, 3, 10]`, return the squares in sorted order. (This one isn't in the ladder.)

**Brute force:** square every value, then sort. That's O(n log n).

**Two pointers:** the largest square is always at one of the two ends, because the biggest absolute values sit there. Fill the output from the back.

| left | right | compare | write | output (filled from the back) |
|---|---|---|---|---|
| −4 | 10 | 16 vs 100 | 100 | [_, _, _, _, 100] |
| −4 | 3 | 16 vs 9 | 16 | [_, _, _, 16, 100] |
| −1 | 3 | 1 vs 9 | 9 | [_, _, 9, 16, 100] |
| −1 | 0 | 1 vs 0 | 1 | [_, 1, 9, 16, 100] |
| 0 | 0 | the pointers meet | 0 | [0, 1, 9, 16, 100] |

```python
def sorted_squares(nums: list[int]) -> list[int]:
    n = len(nums)
    out = [0] * n
    left, right = 0, n - 1
    for write in range(n - 1, -1, -1):        # fill from the largest down
        if abs(nums[left]) > abs(nums[right]):
            out[write] = nums[left] ** 2
            left += 1
        else:
            out[write] = nums[right] ** 2
            right -= 1
    return out
```

## Templates

```python
# 1. Opposite ends: pairs in sorted data
left, right = 0, len(nums) - 1
while left < right:
    s = nums[left] + nums[right]
    if s == target:
        ...                     # found it (or record it and move both)
    elif s < target:
        left += 1               # need bigger: only moving left can help
    else:
        right -= 1              # need smaller: only moving right can help

# 2. Same direction: compact in place (keep the elements that pass a test)
write = 0
for read in range(len(nums)):
    if keep(nums[read]):
        nums[write] = nums[read]
        write += 1
# nums[:write] is the result

# 3. Fix one, two-pointer the rest (triples)
nums.sort()
for i in range(len(nums)):
    if i > 0 and nums[i] == nums[i - 1]:
        continue                # skip duplicate anchors
    left, right = i + 1, len(nums) - 1
    ...                         # template 1 on nums[i+1:]
```

## Variants

- **Palindrome checks:** compare `s[left]` and `s[right]`, moving inward and skipping characters you've been told to ignore.
- **k-Sum:** sort, fix k − 2 elements with loops, then two-pointer the last pair. 3Sum is O(n²).
- **Greedy boundary moves:** for areas between walls, always move the shorter side. The taller side can't do better with a narrower gap.
- **Prefix and suffix maximums:** "trapped water" needs the tallest wall on each side, which two pointers can track on the fly.

## Common mistakes

- **Forgetting to sort** before using opposite-end pointers on unsorted data.
- **Duplicate answers** in 3Sum: skip equal values for the anchor and after finding a match.
- **`left <= right` vs `left < right`:** pairs need two distinct indices, so use `<`.
- **Moving the wrong pointer.** Write down why the pair you're skipping can't be the answer before you move.

## Problem ladder

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Valid Palindrome](/dsa/patterns/two-pointers/valid-palindrome/) | Easy | Opposite ends with skipping |
| 2 | [Two Sum II: Input Array Is Sorted](/dsa/patterns/two-pointers/two-sum-ii-input-array-is-sorted/) | Medium | The sorted-pair template |
| 3 | [3Sum](/dsa/patterns/two-pointers/3sum/) | Medium | Fix one, pair the rest, skip duplicates |
| 4 | [Container With Most Water](/dsa/patterns/two-pointers/container-with-most-water/) | Medium | A greedy rule for which side to move |
| 5 | [Trapping Rain Water](/dsa/patterns/two-pointers/trapping-rain-water/) | Hard | Tracking the maximum on each side |
