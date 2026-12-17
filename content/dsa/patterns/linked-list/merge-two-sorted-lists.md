---
title: Merge Two Sorted Lists
description: Easy · Linked List
order: 2
tags:
  - dsa
  - linked-list
  - easy
pattern: linked-list
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/merge-two-sorted-lists/
status: todo
last_reviewed:
---

**Gist:** Splice two sorted linked lists together into one sorted list, reusing their nodes, and return its head.

**Constraints that matter:** up to 50 nodes each. Efficiency isn't the issue. Clean pointer handling is, especially choosing the head.

**Example:** `1 → 3 → 5` and `2 → 3 → 6` → `1 → 2 → 3 → 3 → 5 → 6`.

> Open [LeetCode 21](https://leetcode.com/problems/merge-two-sorted-lists/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Collect every value, sort, and build a new list. That's O((m + n) log(m + n)), and it doesn't reuse the nodes.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Both lists are already sorted, so the next node of the result is always one of the two current heads. The awkward part is the very first node. How can you avoid special-casing it?

</details>

<details>
<summary>Hint 3: the pattern</summary>

A dummy head, with a `tail` pointer that keeps extending.

</details>

<details>
<summary>Key insight</summary>

Attach the smaller of the two heads to `tail` and advance that list. When one list runs out, attach the rest of the other.

</details>

<details>
<summary>Approach and dry run</summary>

| list1 head | list2 head | pick | merged so far |
|---|---|---|---|
| 1 | 2 | 1 | 1 |
| 3 | 2 | 2 | 1, 2 |
| 3 | 3 | 3 (from list1, on a tie) | 1, 2, 3 |
| 5 | 3 | 3 | 1, 2, 3, 3 |
| 5 | 6 | 5 | 1, 2, 3, 3, 5 |
| None | 6 | attach the rest | 1, 2, 3, 3, 5, 6 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def mergeTwoLists(self, list1: Optional[ListNode], list2: Optional[ListNode]) -> Optional[ListNode]:
        dummy = tail = ListNode()
        while list1 and list2:
            if list1.val <= list2.val:
                tail.next, list1 = list1, list1.next
            else:
                tail.next, list2 = list2, list2.next
            tail = tail.next
        tail.next = list1 or list2
        return dummy.next
```

**Time:** O(m + n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- One or both lists empty.
- Every value in one list is smaller than every value in the other.
- Equal values in both lists.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Collect, sort and rebuild:** O(N log N).
2. **Recursion:** return the smaller head, with its `.next` set to the merge of the rest. O(m + n) time, O(m + n) stack space.
3. **Dummy head, iterative (optimal):** the solution above.

</details>

## Where I tripped
