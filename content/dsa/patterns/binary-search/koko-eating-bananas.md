---
title: Koko Eating Bananas
description: Medium · Binary Search
order: 3
tags:
  - dsa
  - binary-search
  - medium
pattern: binary-search
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/koko-eating-bananas/
status: todo
last_reviewed:
---

**Gist:** There are piles of bananas and `h` hours. Each hour Koko picks one pile and eats up to `k` bananas from it. If the pile has fewer, she finishes it and waits out the hour. Find the smallest whole-number speed `k` that lets her finish everything within `h` hours.

**Constraints that matter:** up to 10⁴ piles of up to 10⁹ bananas each. Trying every speed from 1 upward could take 10⁹ tries. The search space is huge, but checking one speed costs only O(n).

**Example:** `piles = [3, 6, 7, 11]`, `h = 8` → `4`.

> Open [LeetCode 875](https://leetcode.com/problems/koko-eating-bananas/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Try `k = 1, 2, 3, …` and, for each, compute the hours: the sum of `ceil(pile / k)`. Stop at the first `k` that fits. That's O(max(pile) · n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

If speed `k` works, every faster speed also works. The answers flip from "too slow" to "fine" exactly once as `k` grows, so you don't have to try them in order.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Binary search on the answer, over speeds from 1 to `max(piles)`.

</details>

<details>
<summary>Key insight</summary>

`feasible(k)` = the sum of `ceil(p / k)` is ≤ `h`, and it's monotonic in `k`. Binary-search for the smallest feasible `k`.

</details>

<details>
<summary>Approach and dry run</summary>

`lo = 1`, `hi = max(piles)`. Halve the range with "first true" searching.

Dry run on `[3, 6, 7, 11]`, `h = 8`:

| lo | hi | mid (k) | hours = Σ ceil(p / k) | feasible? | action |
|---|---|---|---|---|---|
| 1 | 11 | 6 | 1 + 1 + 2 + 2 = 6 | yes | hi = 6 |
| 1 | 6 | 3 | 1 + 2 + 3 + 4 = 10 | no | lo = 4 |
| 4 | 6 | 5 | 1 + 2 + 2 + 3 = 8 | yes | hi = 5 |
| 4 | 5 | 4 | 1 + 2 + 2 + 3 = 8 | yes | hi = 4 |
| 4 | 4 | — | — | — | the answer is **4** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def minEatingSpeed(self, piles: List[int], h: int) -> int:
        def hours(k: int) -> int:
            return sum((p + k - 1) // k for p in piles)   # integer ceil(p / k)

        lo, hi = 1, max(piles)
        while lo < hi:
            mid = (lo + hi) // 2
            if hours(mid) <= h:
                hi = mid          # mid works; maybe something smaller does too
            else:
                lo = mid + 1
        return lo
```

**Time:** O(n log M), where M is the largest pile. **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- `h` equals the number of piles: the answer is `max(piles)`.
- `h` is huge: the answer is 1.
- A single pile: `[1000000000]`, `h = 2` → `500000000`.
- Use integer ceiling division, not floats, to avoid precision problems with large values.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Linear search over speeds:** O(M · n).
2. **Better bounds:** start `lo` at `ceil(sum / h)`. That shrinks the range but is still O(n log M).
3. **Binary search on the answer (optimal):** the solution above.

</details>

## Where I tripped
