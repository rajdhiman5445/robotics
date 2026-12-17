---
title: Product of Array Except Self
description: Medium · Arrays & Hashing · NeetCode 150
order: 7
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/product-of-array-except-self/
status: todo
last_reviewed:
---

**Gist:** For each position, output the product of all the other elements, without using division and in O(n) time.

**Constraints that matter:** up to 10⁵ numbers, so O(n²) is out. Division is banned, and it would break on zeros anyway. Every product fits in a 32-bit integer. The follow-up asks for O(1) extra space, not counting the output array.

**Example:** `[2, 3, 4, 5]` → `[60, 40, 30, 24]`.

> Open [LeetCode 238](https://leetcode.com/problems/product-of-array-except-self/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each `i`, multiply together every `nums[j]` with `j != i`. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The product of everything except position i is (the product of everything to its left) × (the product of everything to its right). Neighbouring positions share almost all of that work, yet the brute force recomputes it each time.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Prefix and suffix precomputation: running products built from the left and from the right.

</details>

<details>
<summary>Key insight</summary>

`answer[i] = left_product(i) × right_product(i)`. Fill in the left products in one pass, then multiply in the right products in a reverse pass, keeping the right product in a single running variable.

</details>

<details>
<summary>Approach and dry run</summary>

1. Left to right: `answer[i]` = the product of everything before `i`. Start a running `left` at 1.
2. Right to left: multiply `answer[i]` by `right`, the product of everything after `i`. Start `right` at 1.

Dry run on `[2, 3, 4, 5]`:

| i | product left of i | product right of i | answer[i] |
|---|---|---|---|
| 0 | 1 | 3·4·5 = 60 | 60 |
| 1 | 2 | 4·5 = 20 | 40 |
| 2 | 2·3 = 6 | 5 | 30 |
| 3 | 2·3·4 = 24 | 1 | 24 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def productExceptSelf(self, nums: List[int]) -> List[int]:
        n = len(nums)
        answer = [1] * n

        left = 1
        for i in range(n):              # answer[i] = product of nums[:i]
            answer[i] = left
            left *= nums[i]

        right = 1
        for i in range(n - 1, -1, -1):  # times the product of nums[i+1:]
            answer[i] *= right
            right *= nums[i]

        return answer
```

**Time:** O(n), two passes. **Space:** O(1) extra, because the output array doesn't count.

</details>

<details>
<summary>Edge cases to test</summary>

- One zero: `[1, 0, 3]` → `[0, 3, 0]`.
- Two zeros: `[0, 2, 0]` → `[0, 0, 0]`.
- Negative numbers: `[-1, 2, -3]` → `[-6, 3, -2]`.
- The minimum length of 2: `[4, 5]` → `[5, 4]`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Brute force:** O(n²).
2. **Total ÷ element:** not allowed, and it divides by zero.
3. **Separate prefix and suffix arrays:** O(n) time, O(n) extra space.
4. **Prefix into the output, plus a running suffix (optimal):** the solution above. O(n) time, O(1) extra space.

</details>

## Where I tripped
