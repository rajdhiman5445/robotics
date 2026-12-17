---
title: Binary Search
description: Halve the search space each step, on a sorted array or on the answer itself.
order: 5
tags:
  - dsa
  - binary-search
  - pattern
---

## Intuition

If you can look at the middle of a range and decide which half **cannot** contain the answer, you can throw that half away. Repeating that takes O(log n) steps: about 17 for 10⁵ items, and 30 for 10⁹.

The array doesn't have to be literally sorted. What you need is a **monotonic yes/no question**: false, false, …, false, true, true, …, true. Binary search finds the boundary. That question can be about an index ("is `nums[mid] >= target`?") or about a candidate answer ("can Koko finish if she eats `k` bananas an hour?").

## Signals in the question

- The input is sorted, or sorted and then rotated.
- An O(log n) requirement, or a value range up to about 10⁹ that's too big to scan.
- "Find the minimum k such that…" or "the maximum value that still works": search over the answer.
- A check that's cheap for one candidate and monotonic as the candidate grows.

## Worked example: search insert position

Find where `4` belongs in sorted `[1, 3, 5, 6]`, which is the first index whose value is ≥ 4. (This one isn't in the ladder.)

The yes/no question is `nums[i] >= 4`: answers F, F, T, T. We want the first T.

| lo | hi | mid | nums[mid] | ≥ 4? | action |
|---|---|---|---|---|---|
| 0 | 4 | 2 | 5 | yes | hi = 2 (mid might be the answer) |
| 0 | 2 | 1 | 3 | no | lo = 2 |
| 2 | 2 | — | — | — | lo == hi, so the answer is **2** |

```python
def lower_bound(nums: list[int], target: int) -> int:
    lo, hi = 0, len(nums)            # half-open range [lo, hi)
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] >= target:      # "yes": the answer is mid or to its left
            hi = mid
        else:
            lo = mid + 1
    return lo                        # the first index where the condition is true
```

## Templates

```python
# 1. Exact match (classic)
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

# 2. First index where ok(i) is true (the boundary)
lo, hi = 0, len(nums)
while lo < hi:
    mid = (lo + hi) // 2
    if ok(mid):
        hi = mid
    else:
        lo = mid + 1
# lo is the first true index (len(nums) if none)

# 3. Search on the answer: the smallest value that works
lo, hi = smallest_possible, largest_possible
while lo < hi:
    mid = (lo + hi) // 2
    if feasible(mid):                # monotonic: if mid works, so does anything larger
        hi = mid
    else:
        lo = mid + 1
return lo
```

## Variants

- **Rotated arrays:** at each step, at least one half is sorted. Check which one, then whether the target lies inside it.
- **2-D matrix:** treat a row-major sorted matrix as a single array: `row, col = divmod(mid, cols)`.
- **Search on time or keys:** the latest timestamp ≤ t is an "upper bound minus one" search.
- **Partition search:** for the median of two arrays, binary-search the cut point in the smaller array.

## Common mistakes

- **Infinite loops:** with `lo < hi` and `hi = mid`, always use `lo = mid + 1`, never `lo = mid`.
- **Mixing range conventions:** pick closed `[lo, hi]` with `<=`, or half-open `[lo, hi)` with `<`, and stay consistent.
- **The wrong search space when searching on the answer:** the bounds must include every possible answer.
- **A non-monotonic condition.** If the yes/no answers don't flip exactly once, binary search gives garbage.

## Problem ladder

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Binary Search](/dsa/patterns/binary-search/binary-search/) | Easy | The exact-match template |
| 2 | [Search a 2D Matrix](/dsa/patterns/binary-search/search-a-2d-matrix/) | Medium | Index mapping |
| 3 | [Koko Eating Bananas](/dsa/patterns/binary-search/koko-eating-bananas/) | Medium | Search on the answer |
| 4 | [Find Minimum in Rotated Sorted Array](/dsa/patterns/binary-search/find-minimum-in-rotated-sorted-array/) | Medium | Boundary in a rotated array |
| 5 | [Search in Rotated Sorted Array](/dsa/patterns/binary-search/search-in-rotated-sorted-array/) | Medium | Find the sorted half |
| 6 | [Time Based Key-Value Store](/dsa/patterns/binary-search/time-based-key-value-store/) | Medium | Last value ≤ t |
| 7 | [Median of Two Sorted Arrays](/dsa/patterns/binary-search/median-of-two-sorted-arrays/) | Hard | Partition search |
