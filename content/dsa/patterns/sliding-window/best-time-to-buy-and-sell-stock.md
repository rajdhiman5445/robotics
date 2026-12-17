---
title: Best Time to Buy and Sell Stock
description: Easy · Sliding Window
order: 1
tags:
  - dsa
  - sliding-window
  - easy
pattern: sliding-window
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/best-time-to-buy-and-sell-stock/
status: todo
last_reviewed:
---

**Gist:** Given daily prices, choose one day to buy and a **later** day to sell to maximise profit. Return the best profit, or 0 if every trade loses money.

**Constraints that matter:** up to 10⁵ days, so trying every buy/sell pair (O(n²)) is too slow. You need one pass.

**Example:** `[7, 1, 5, 3, 6, 4]` → `5`: buy at 1, sell at 6.

> Open [LeetCode 121](https://leetcode.com/problems/best-time-to-buy-and-sell-stock/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For every buy day `i` and later sell day `j`, compute `prices[j] - prices[i]` and keep the maximum. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

For a fixed sell day, the best buy day is simply the cheapest day before it. You keep searching for that minimum again and again.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Sliding window: the left edge is the cheapest price so far and the right edge is today. (It's also "keep a running minimum".)

</details>

<details>
<summary>Key insight</summary>

Walk through the days once, keeping the lowest price seen so far. Today's best profit is today's price minus that minimum.

</details>

<details>
<summary>Approach and dry run</summary>

Keep `min_price` and `best`. For each price, update `best = max(best, price - min_price)`, then `min_price = min(min_price, price)`.

Dry run on `[7, 1, 5, 3, 6, 4]`:

| day | price | min so far (before today) | profit if sold today | best |
|---|---|---|---|---|
| 0 | 7 | — | — | 0 |
| 1 | 1 | 7 | −6 | 0 |
| 2 | 5 | 1 | 4 | 4 |
| 3 | 3 | 1 | 2 | 4 |
| 4 | 6 | 1 | 5 | **5** |
| 5 | 4 | 1 | 3 | 5 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def maxProfit(self, prices: List[int]) -> int:
        min_price = float("inf")
        best = 0
        for price in prices:
            best = max(best, price - min_price)
            min_price = min(min_price, price)
        return best
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Prices only go down: `[7, 6, 4, 3, 1]` → `0`.
- A single day → `0`.
- The minimum comes after the maximum: `[2, 4, 1]` → `2`. The trap is to answer max − min = 3.
- Every price the same → `0`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every pair:** O(n²).
2. **Two pointers:** `left` is the buy day and `right` the sell day. When `prices[right] < prices[left]`, jump `left` to `right`. Same O(n) idea, written as a window.
3. **Running minimum (optimal):** the solution above. O(n) time, O(1) space.

</details>

## Where I tripped
