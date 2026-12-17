---
title: 3Sum
description: Medium · Two Pointers
order: 3
tags:
  - dsa
  - two-pointers
  - medium
pattern: two-pointers
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/3sum/
status: todo
last_reviewed:
---

**Gist:** Find every distinct triple of values (at three different positions) that sums to zero. The same triple of values must not appear twice in the output.

**Constraints that matter:** up to 3000 numbers. O(n³) is about 4.5 × 10⁹ operations, too slow, while O(n²) is about 9 × 10⁶, which is fine. Removing duplicates is the real difficulty.

**Example:** `[-1, 0, 1, 2, -1, -4]` → `[[-1, -1, 2], [-1, 0, 1]]`.

> Open [LeetCode 15](https://leetcode.com/problems/3sum/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Three nested loops over `i < j < k`. Add each zero-sum triple to a set as a sorted tuple to remove duplicates. That's O(n³).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Fix the first number `a`. The rest of the problem is "find pairs summing to `-a`", which is Two Sum II if the array is sorted.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Sort, fix one anchor, then run opposite-end two pointers on the rest. Skip equal values to avoid duplicate triples.

</details>

<details>
<summary>Key insight</summary>

After sorting, duplicate triples come from equal neighbours. Skip an anchor equal to the previous anchor, and after each match move `left` past equal values.

</details>

<details>
<summary>Approach and dry run</summary>

Sort. For each `i`, skip it if `nums[i] == nums[i-1]`, and stop early once `nums[i] > 0`. Set `left = i + 1`, `right = n - 1` and two-pointer for the sum `-nums[i]`. On a match, record it, move both pointers, and keep moving `left` while it equals the previous value.

Sorted: `[-4, -1, -1, 0, 1, 2]`

| i (anchor) | left, right | sum | action |
|---|---|---|---|
| 0 (−4) | −1, 2 | −3 | too small, left++ … no triple found |
| 1 (−1) | −1, 2 | 0 | **record [−1, −1, 2]**, move both |
| 1 (−1) | 0, 1 | 0 | **record [−1, 0, 1]**, move both, and they cross |
| 2 (−1) | — | — | skipped: same as the previous anchor |
| 3 (0) | 1, 2 | 3 | too big … no triple found |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def threeSum(self, nums: List[int]) -> List[List[int]]:
        nums.sort()
        result = []
        for i in range(len(nums) - 2):
            if nums[i] > 0:
                break                      # every remaining value is positive
            if i > 0 and nums[i] == nums[i - 1]:
                continue                   # duplicate anchor
            left, right = i + 1, len(nums) - 1
            while left < right:
                s = nums[i] + nums[left] + nums[right]
                if s < 0:
                    left += 1
                elif s > 0:
                    right -= 1
                else:
                    result.append([nums[i], nums[left], nums[right]])
                    left += 1
                    right -= 1
                    while left < right and nums[left] == nums[left - 1]:
                        left += 1          # duplicate second value
        return result
```

**Time:** O(n²). **Space:** O(1) extra, apart from the sort and the output.

</details>

<details>
<summary>Edge cases to test</summary>

- All zeros: `[0, 0, 0, 0]` → `[[0, 0, 0]]`, exactly once.
- No answer: `[1, 2, -2, -1]` → `[]`.
- Fewer than three numbers → `[]`.
- Many duplicates: `[-2, 0, 0, 2, 2]` → `[[-2, 0, 2]]`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Triple loop plus a set:** O(n³).
2. **Hash set per anchor:** for each `i`, run Two Sum with a set over the rest. O(n²) time, but removing duplicates is messier.
3. **Sort plus two pointers (optimal):** the solution above. O(n²) time, O(1) extra space.

</details>

## Where I tripped
