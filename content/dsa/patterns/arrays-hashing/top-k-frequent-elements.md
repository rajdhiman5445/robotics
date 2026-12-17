---
title: Top K Frequent Elements
description: Medium · Arrays & Hashing · NeetCode 150
order: 5
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/top-k-frequent-elements/
status: todo
last_reviewed:
---

**Gist:** Return the `k` values that occur most often in a list, in any order. The answer is guaranteed to be unique.

**Constraints that matter:** up to 10⁵ numbers, and the follow-up asks for better than O(n log n). Counting is already O(n). The real work is picking the top k without sorting everything.

**Example:** `nums = [4, 4, 4, 6, 6, 9]`, `k = 2` → `[4, 6]`.

> Open [LeetCode 347](https://leetcode.com/problems/top-k-frequent-elements/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Count each value, sort the distinct values by count in descending order, and take the first `k`. That's O(n log n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Sorting puts every distinct value in order, but you only need the top k. Also, the counts are small integers: no count can be bigger than `n`. How can you use that?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: count with a dict, then bucket the values by their frequency. (A heap of size k also works. Heaps get their own pattern later.)

</details>

<details>
<summary>Key insight</summary>

Every frequency is an integer from 1 to n, so put each value into a bucket indexed by its count and scan the buckets from high to low.

</details>

<details>
<summary>Approach and dry run</summary>

1. Count each value.
2. Make `n + 1` empty buckets and put each value into `buckets[count]`.
3. Walk the buckets from index `n` down to 1, collecting values until you have `k`.

Dry run on `[4, 4, 4, 6, 6, 9]`, `k = 2`:

- Counts: `{4: 3, 6: 2, 9: 1}`
- Buckets: index 1 → [9], index 2 → [6], index 3 → [4], all others empty.

| bucket index | values | result after |
|---|---|---|
| 6, 5, 4 | — | [] |
| 3 | [4] | [4] |
| 2 | [6] | [4, 6], which is k values, so return |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def topKFrequent(self, nums: List[int], k: int) -> List[int]:
        count = {}
        for x in nums:
            count[x] = count.get(x, 0) + 1

        buckets = [[] for _ in range(len(nums) + 1)]   # index = frequency
        for x, c in count.items():
            buckets[c].append(x)

        result = []
        for c in range(len(buckets) - 1, 0, -1):
            for x in buckets[c]:
                result.append(x)
                if len(result) == k:
                    return result
        return result
```

**Time:** O(n). **Space:** O(n) for the counts and the buckets.

</details>

<details>
<summary>Edge cases to test</summary>

- `k` equals the number of distinct values, so every value is returned.
- Every element the same: `[7, 7, 7]`, `k = 1` → `[7]`.
- Negative numbers: values are dict keys, so negatives work fine.
- Make the bucket list `n + 1` long: a value can occur n times.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Sort by count:** O(n log n).
2. **Heap:** `heapq.nlargest(k, count, key=count.get)`. O(n log k), which is good when k is much smaller than n.
3. **Bucket sort (optimal):** the solution above. O(n) time, O(n) space.

</details>

## Where I tripped
