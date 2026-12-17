---
title: Copy List with Random Pointer
description: Medium · Linked List
order: 6
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/copy-list-with-random-pointer/
status: todo
last_reviewed:
---

**Gist:** Each node has a `next` pointer and a `random` pointer, which can point to any node or to None. Build a completely separate deep copy with the same structure.

**Constraints that matter:** up to 1000 nodes. Linear time is expected. The difficulty is that a `random` pointer may point to a node you haven't copied yet.

**Example:** `A(random → C) → B(random → A) → C(random → None)`. The copy has the same shape, and none of its pointers lead back into the original.

> Open [LeetCode 138](https://leetcode.com/problems/copy-list-with-random-pointer/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Copy the `next` chain first. Then, for each node's `random`, find the target's position by walking the original from the head, and walk the copy the same number of steps. That's O(n²).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

For every original node, you keep needing "its copy". Store that relationship once, instead of finding it by counting positions.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A hash map from each original node to its copy, filled in two passes.

</details>

<details>
<summary>Key insight</summary>

Pass 1 creates a copy of every node and maps original → copy. Pass 2 sets `copy.next = map[orig.next]` and `copy.random = map[orig.random]`.

</details>

<details>
<summary>Approach and dry run</summary>

| pass | node | action |
|---|---|---|
| 1 | A, B, C | create A′, B′, C′; map {A: A′, B: B′, C: C′, None: None} |
| 2 | A | A′.next = B′, A′.random = C′ |
| 2 | B | B′.next = C′, B′.random = A′ |
| 2 | C | C′.next = None, C′.random = None |

</details>

<details>
<summary>Python solution</summary>

```python
# class Node:
#     def __init__(self, x: int, next: 'Node' = None, random: 'Node' = None):
#         self.val = int(x)
#         self.next = next
#         self.random = random

class Solution:
    def copyRandomList(self, head: 'Optional[Node]') -> 'Optional[Node]':
        copy = {None: None}
        node = head
        while node:                              # pass 1: create the copies
            copy[node] = Node(node.val)
            node = node.next
        node = head
        while node:                              # pass 2: wire the pointers
            copy[node].next = copy[node.next]
            copy[node].random = copy[node.random]
            node = node.next
        return copy[head]
```

**Time:** O(n). **Space:** O(n) for the map.

</details>

<details>
<summary>Edge cases to test</summary>

- The empty list → None. The `{None: None}` entry handles it.
- A `random` pointer that points to its own node.
- Every `random` is None.
- Duplicate values: key the map by node, never by value.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Position lookups:** O(n²).
2. **Hash map, two passes:** the solution above. O(n) time and space.
3. **Interleaving (O(1) extra space):** insert each copy right after its original (A → A′ → B → B′), set `copy.random = orig.random.next`, then separate the two lists.

</details>

## Where I tripped
