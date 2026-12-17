---
title: Linked List Cycle
description: Easy · Linked List
order: 3
tags:
  - dsa
  - linked-list
  - easy
pattern: linked-list
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/linked-list-cycle/
status: todo
last_reviewed:
---

**Gist:** Does following the `next` pointers from the head ever loop back to a node you've already visited?

**Constraints that matter:** up to 10⁴ nodes. A set of visited nodes is O(n) space. The follow-up asks for O(1) space.

**Example:** `3 → 2 → 0 → -4`, where `-4` points back to `2` → `True`.

> Open [LeetCode 141](https://leetcode.com/problems/linked-list-cycle/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Walk the list, storing each node (the node itself, not its value) in a set. If you meet one that's already in the set, there's a cycle. That's O(n) space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Picture two runners on a circular track, one twice as fast. If the track loops, the fast runner eventually laps the slow one. If it doesn't loop, the fast runner simply reaches the end.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Fast and slow pointers (Floyd's cycle detection).

</details>

<details>
<summary>Key insight</summary>

Move `slow` one step and `fast` two steps. They meet if and only if there's a cycle.

</details>

<details>
<summary>Approach and dry run</summary>

On `3 → 2 → 0 → -4 → (back to 2)`:

| step | slow | fast |
|---|---|---|
| 0 | 3 | 3 |
| 1 | 2 | 0 |
| 2 | 0 | 2 |
| 3 | −4 | −4, so they **meet**: `True` |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def hasCycle(self, head: Optional[ListNode]) -> bool:
        slow = fast = head
        while fast and fast.next:
            slow = slow.next
            fast = fast.next.next
            if slow is fast:
                return True
        return False
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- The empty list → `False`.
- A single node pointing to itself → `True`.
- A single node with no cycle → `False`.
- The cycle goes back to the head.

</details>

<details>
<summary>Other valid approaches</summary>

1. **A set of visited nodes:** O(n) time, O(n) space.
2. **Floyd's fast and slow pointers (optimal):** the solution above. O(1) space.

</details>

## Where I tripped
