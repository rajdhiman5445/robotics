---
title: Reverse Nodes in k-Group
description: Hard · Linked List
order: 11
tags:
  - dsa
  - linked-list
  - hard
pattern: linked-list
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/reverse-nodes-in-k-group/
status: todo
last_reviewed:
---

**Gist:** Reverse the list in consecutive groups of `k` nodes. A final group with fewer than `k` nodes stays as it is. Rewire the nodes; don't swap values.

**Constraints that matter:** up to 5000 nodes. The follow-up asks for O(1) extra space, so no stack or array of nodes.

**Example:** `1 → 2 → 3 → 4 → 5`, `k = 2` → `2 → 1 → 4 → 3 → 5`.

> Open [LeetCode 25](https://leetcode.com/problems/reverse-nodes-in-k-group/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Copy the nodes into an array, reverse each full block of k, and relink everything. That's O(n) time and O(n) space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Each group is just "Reverse Linked List" on k nodes. The tricky part is reconnecting: the node before the group must point to the group's new first node, and the group's new last node must point to whatever comes after it.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A dummy head, a `group_prev` pointer, and in-place reversal of each segment, stitched back together.

</details>

<details>
<summary>Key insight</summary>

First check that k nodes remain. Reverse them with `prev` starting at the node **after** the group, so the reversed group links to the rest automatically. Then point `group_prev` at the new first node and move `group_prev` to the group's old first node, which is now its last.

</details>

<details>
<summary>Approach and dry run</summary>

`dummy → 1 → 2 → 3 → 4 → 5`, `k = 2`:

| group | before | after the stitch | group_prev moves to |
|---|---|---|---|
| [1, 2] | dummy → 1 → 2 → 3 | dummy → 2 → 1 → 3 | 1 |
| [3, 4] | 1 → 3 → 4 → 5 | 1 → 4 → 3 → 5 | 3 |
| [5] | only 1 node left (< k) | stop | — |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def reverseKGroup(self, head: Optional[ListNode], k: int) -> Optional[ListNode]:
        dummy = ListNode(0, head)
        group_prev = dummy
        while True:
            # find the k-th node of this group
            kth = group_prev
            for _ in range(k):
                kth = kth.next
                if not kth:
                    return dummy.next          # fewer than k nodes left
            group_next = kth.next
            # reverse the group so it ends up pointing at group_next
            prev, curr = group_next, group_prev.next
            while curr is not group_next:
                curr.next, prev, curr = prev, curr, curr.next
            # stitch: group_prev now points at the new first node (kth)
            first = group_prev.next            # the old first node, now the group's last
            group_prev.next = kth
            group_prev = first
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- `k = 1`: nothing changes.
- `k` equals the length: the whole list is reversed.
- A length that's an exact multiple of k, so there's no leftover group.
- `k` greater than the length: nothing changes.

</details>

<details>
<summary>Other valid approaches</summary>

1. **An array of nodes:** O(n) space.
2. **Recursion:** reverse the first k nodes, then recurse on the rest. O(n / k) stack space.
3. **Iterative with a dummy (optimal):** the solution above. O(1) space.

</details>

## Where I tripped
