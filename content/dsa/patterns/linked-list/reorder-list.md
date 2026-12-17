---
title: Reorder List
description: Medium · Linked List
order: 4
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/reorder-list/
status: todo
last_reviewed:
---

**Gist:** Rearrange `L0 → L1 → … → Ln` in place into `L0 → Ln → L1 → Ln-1 → L2 → …`, alternating from the front and the back. Rewire the nodes; don't change their values.

**Constraints that matter:** up to 5 × 10⁴ nodes, ideally with O(1) extra space. Copying the nodes into an array works, but uses O(n) space.

**Example:** `1 → 2 → 3 → 4 → 5` becomes `1 → 5 → 2 → 4 → 3`.

> Open [LeetCode 143](https://leetcode.com/problems/reorder-list/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Put the nodes into an array, then relink them with two indices moving inward. That's O(n) time and O(n) space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You need to walk the second half **backwards**, which a singly linked list can't do. What if the second half were reversed first?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Three list templates in a row: find the middle (fast and slow), reverse the second half, then merge the two halves alternately.

</details>

<details>
<summary>Key insight</summary>

The result interleaves the first half with the reversed second half.

</details>

<details>
<summary>Approach and dry run</summary>

1. Find the middle with slow and fast pointers. For `1 2 3 4 5`, `slow` stops at `3`.
2. Cut after the middle, then reverse the second half: `4 → 5` becomes `5 → 4`.
3. Alternate: take one node from the first half, then one from the second.

| first half | reversed second half | woven result |
|---|---|---|
| 1 → 2 → 3 | 5 → 4 | 1 → 5 → 2 → 4 → 3 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def reorderList(self, head: Optional[ListNode]) -> None:
        if not head or not head.next:
            return
        # 1. find the middle
        slow, fast = head, head
        while fast.next and fast.next.next:
            slow, fast = slow.next, fast.next.next
        # 2. reverse the second half, cutting it off from the first
        prev, curr = None, slow.next
        slow.next = None
        while curr:
            curr.next, prev, curr = prev, curr, curr.next
        # 3. weave the halves together
        first, second = head, prev
        while second:
            n1, n2 = first.next, second.next
            first.next = second
            second.next = n1
            first, second = n1, n2
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- One or two nodes: nothing changes.
- An even length: `1 2 3 4` → `1 4 2 3`.
- An odd length: `1 2 3 4 5` → `1 5 2 4 3`.
- Check that the final node points to `None`, so you haven't created a cycle.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Array of nodes plus two indices:** O(n) space. Simple and reliable.
2. **Stack of the second half:** O(n) space.
3. **Middle, reverse, merge (optimal):** the solution above. O(1) space.

</details>

## Where I tripped
