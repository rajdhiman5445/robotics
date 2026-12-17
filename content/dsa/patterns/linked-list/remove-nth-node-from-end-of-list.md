---
title: Remove Nth Node From End of List
description: Medium · Linked List
order: 5
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/remove-nth-node-from-end-of-list/
status: todo
last_reviewed:
---

**Gist:** Delete the n-th node counting from the end, and return the head. The follow-up asks you to do it in one pass.

**Constraints that matter:** up to 30 nodes, with `n` valid. Size doesn't matter. The challenge is one pass, and deleting the head cleanly.

**Example:** `1 → 2 → 3 → 4 → 5`, `n = 2` → `1 → 2 → 3 → 5`.

> Open [LeetCode 19](https://leetcode.com/problems/remove-nth-node-from-end-of-list/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Count the length `L` in one pass. Then walk to node `L - n` (the one before the target) and unlink the target. That's two passes.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

If two pointers start `n + 1` nodes apart and move together, then when the front one falls off the end, the back one is exactly one node before the target.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Two pointers with a fixed gap, plus a dummy head so removing the first node isn't a special case.

</details>

<details>
<summary>Key insight</summary>

Start both pointers at the dummy and advance `fast` by n + 1. Move both until `fast` is None. Then `slow.next` is the node to delete.

</details>

<details>
<summary>Approach and dry run</summary>

On `dummy → 1 → 2 → 3 → 4 → 5`, `n = 2`, advance `fast` 3 steps, to node 3:

| slow | fast |
|---|---|
| dummy | 3 |
| 1 | 4 |
| 2 | 5 |
| 3 | None, so stop |

`slow.next` is `4`, so unlink it: `3.next = 5`.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def removeNthFromEnd(self, head: Optional[ListNode], n: int) -> Optional[ListNode]:
        dummy = ListNode(0, head)
        slow = fast = dummy
        for _ in range(n + 1):
            fast = fast.next
        while fast:
            slow, fast = slow.next, fast.next
        slow.next = slow.next.next
        return dummy.next
```

**Time:** O(L), in one pass. **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Removing the head: `1 → 2`, `n = 2` → `2`. This is why the dummy helps.
- A single node: `1`, `n = 1` → empty.
- Removing the tail: `n = 1`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Count, then walk:** two passes, O(1) space. Perfectly fine in practice.
2. **Array of nodes:** O(L) space.
3. **Gap pointers with a dummy (optimal):** the solution above.

</details>

## Where I tripped
