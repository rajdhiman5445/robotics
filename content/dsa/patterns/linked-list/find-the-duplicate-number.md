---
title: Find the Duplicate Number
description: Medium · Linked List
order: 8
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/find-the-duplicate-number/
status: todo
last_reviewed:
---

**Gist:** An array of `n + 1` integers contains only values from 1 to `n`, so at least one value repeats. Exactly one value is repeated (possibly several times). Find it without modifying the array, using O(1) extra space.

**Constraints that matter:** up to 10⁵ numbers. No sorting (that would modify the array) and no hash set (that's O(n) space) leaves very few options.

**Example:** `[1, 3, 4, 2, 2]` → `2`. `[3, 1, 3, 4, 2]` → `3`.

> Open [LeetCode 287](https://leetcode.com/problems/find-the-duplicate-number/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

A set of seen values is O(n) space. Sorting a copy is O(n) space. Comparing every pair is O(n²) time. Each one breaks a rule.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Every value is a valid index. Treat index `i` as a node whose `next` is `nums[i]`. Two indices hold the duplicate value, so two arrows point into the same node. What shape does that create?

</details>

<details>
<summary>Hint 3: the pattern</summary>

An array as a linked list, plus Floyd's algorithm for finding where a cycle starts.

</details>

<details>
<summary>Key insight</summary>

The duplicate value is the node where the cycle begins. Find a meeting point with fast and slow pointers, then restart one pointer from the start and move both one step at a time. They meet at the cycle's entrance.

</details>

<details>
<summary>Approach and dry run</summary>

`[1, 3, 4, 2, 2]` gives `0 → 1 → 3 → 2 → 4 → 2 → 4 …`, a cycle between 2 and 4 that's entered at 2.

Phase 1: `slow` moves one step and `fast` two steps, both starting at 0.

| iteration | slow | fast |
|---|---|---|
| 1 | 1 | 3 |
| 2 | 3 | 4 |
| 3 | 2 | 4 |
| 4 | 4 | 4, so they meet |

Phase 2: restart `slow` at 0, leave `fast` at 4, and move both one step at a time.

| step | slow | fast |
|---|---|---|
| 1 | 1 | 2 |
| 2 | 3 | 4 |
| 3 | 2 | 2, so they meet: the duplicate is **2** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def findDuplicate(self, nums: List[int]) -> int:
        slow = fast = 0
        while True:                    # phase 1: find a meeting point inside the cycle
            slow = nums[slow]
            fast = nums[nums[fast]]
            if slow == fast:
                break
        slow = 0
        while slow != fast:            # phase 2: walk to the cycle's entrance
            slow = nums[slow]
            fast = nums[fast]
        return slow
```

**Time:** O(n). **Space:** O(1). The array is never modified.

</details>

<details>
<summary>Edge cases to test</summary>

- The duplicate appears many times: `[2, 2, 2, 2, 2]` → `2`.
- The smallest input: `[1, 1]` → `1`.
- The duplicate is the largest value: `[1, 4, 4, 2, 4]` → `4`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **A set of seen values:** O(n) space.
2. **Sort a copy:** O(n) space.
3. **Binary search on the value:** count how many values are ≤ mid. If there are more than mid, the duplicate is ≤ mid. O(n log n) time, O(1) space.
4. **Floyd's cycle detection (optimal):** the solution above. O(n) time, O(1) space.

</details>

## Where I tripped
