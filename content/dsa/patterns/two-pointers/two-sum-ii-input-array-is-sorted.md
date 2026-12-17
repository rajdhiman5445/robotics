---
title: "Two Sum II: Input Array Is Sorted"
description: Medium · Two Pointers
order: 2
tags:
  - dsa
  - two-pointers
  - medium
pattern: two-pointers
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/
status: todo
last_reviewed:
---

**Gist:** The array is sorted in increasing order. Find the two positions whose values add up to the target (exactly one answer exists), and return them **1-indexed**, using only O(1) extra space.

**Constraints that matter:** up to 3 × 10⁴ numbers. The O(1)-space requirement rules out the hash map from Two Sum, so the sorted order has to do the work.

**Example:** `numbers = [1, 3, 4, 6, 8]`, `target = 10` → `[3, 4]`, because 4 + 6 = 10.

> Open [LeetCode 167](https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Try every pair: O(n²). Or, for each element, binary-search for `target - x`: O(n log n), O(1) space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Look at the smallest and largest values together. If their sum is too big, can the largest value pair with anything else to make the target? It's already paired with the smallest possible partner.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Two pointers from opposite ends of the sorted array.

</details>

<details>
<summary>Key insight</summary>

If the sum is too small, the left value is too small for every remaining partner, so move `left` right. If the sum is too big, move `right` left.

</details>

<details>
<summary>Approach and dry run</summary>

Start with `left = 0`, `right = n - 1`. Compare `numbers[left] + numbers[right]` with the target and move the pointer that can fix it. Return `[left + 1, right + 1]` on a match.

Dry run on `[1, 3, 4, 6, 8]`, `target = 10`:

| left | right | sum | action |
|---|---|---|---|
| 0 (1) | 4 (8) | 9 | too small, move left |
| 1 (3) | 4 (8) | 11 | too big, move right |
| 1 (3) | 3 (6) | 9 | too small, move left |
| 2 (4) | 3 (6) | 10 | **match**, return `[3, 4]` |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def twoSum(self, numbers: List[int], target: int) -> List[int]:
        left, right = 0, len(numbers) - 1
        while left < right:
            s = numbers[left] + numbers[right]
            if s == target:
                return [left + 1, right + 1]   # 1-indexed
            if s < target:
                left += 1
            else:
                right -= 1
        return []  # not reached: an answer is guaranteed
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Negative numbers: `[-3, -1, 0, 2]`, `target = -4` → `[1, 2]`.
- Duplicates forming the answer: `[2, 2, 7]`, `target = 4` → `[1, 2]`.
- The answer uses both ends.
- Forgetting the +1 for 1-indexing is the most common bug.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Brute force:** O(n²).
2. **Hash map from Two Sum:** O(n) time, but O(n) space, which breaks the requirement.
3. **Binary search for each complement:** O(n log n) time, O(1) space.
4. **Two pointers (optimal):** the solution above. O(n) time, O(1) space.

</details>

## Where I tripped
