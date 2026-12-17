---
title: Reverse Linked List
description: Easy · Linked List
order: 1
tags:
  - dsa
  - linked-list
  - easy
pattern: linked-list
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/reverse-linked-list/
status: todo
last_reviewed:
---

**Gist:** Reverse a singly linked list and return the new head.

**Constraints that matter:** up to 5000 nodes. O(n) time is a given. The point is O(1) extra space, done in place, without copying the values into an array.

**Example:** `1 → 2 → 3 → None` becomes `3 → 2 → 1 → None`.

> Open [LeetCode 206](https://leetcode.com/problems/reverse-linked-list/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Copy the values into a list, then walk the linked list again, writing the values back in reverse. That's O(n) time but O(n) space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You don't need to move any values. Each node just needs its arrow turned around to point at the previous node. What must you remember so you don't lose the rest of the list while you do that?

</details>

<details>
<summary>Hint 3: the pattern</summary>

In-place reversal with `prev`, `curr` and a saved `next`.

</details>

<details>
<summary>Key insight</summary>

Save `curr.next`, point `curr.next` back at `prev`, then step `prev` and `curr` forward.

</details>

<details>
<summary>Approach and dry run</summary>

| step | prev | curr | saved next | after the rewire |
|---|---|---|---|---|
| 1 | None | 1 | 2 | 1 → None |
| 2 | 1 | 2 | 3 | 2 → 1 → None |
| 3 | 2 | 3 | None | 3 → 2 → 1 → None |
| end | 3 | None | — | return 3 |

</details>

<details>
<summary>Python solution</summary>

```python
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next

class Solution:
    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:
        prev, curr = None, head
        while curr:
            nxt = curr.next
            curr.next = prev
            prev, curr = curr, nxt
        return prev
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- The empty list → `None`.
- A single node → that same node.
- Two nodes: check that the old head now points to `None`, so there's no cycle.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Copy the values:** O(n) space.
2. **Recursion:** reverse the rest, then do `head.next.next = head; head.next = None`. O(n) time, but O(n) stack space.
3. **Iterative pointers (optimal):** the solution above. O(1) space.

</details>

## Where I tripped
