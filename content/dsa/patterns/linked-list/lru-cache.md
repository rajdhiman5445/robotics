---
title: LRU Cache
description: Medium · Linked List
order: 9
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/lru-cache/
status: todo
last_reviewed:
---

**Gist:** Build a cache with a fixed capacity. `get(key)` returns the value or −1. `put(key, value)` inserts or updates. When the cache is full, evict the **least recently used** key. Both operations must be O(1).

**Constraints that matter:** up to 2 × 10⁵ calls, and both operations must be O(1). Scanning for the oldest key, or moving an item inside a Python list, is O(n).

**Example:** with capacity 2: put(1, 1), put(2, 2), get(1) → 1, put(3, 3) evicts key 2, get(2) → −1.

> Open [LeetCode 146](https://leetcode.com/problems/lru-cache/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Use a dict for the values and a list for the recency order. Every access removes the key from the list and appends it again: O(n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You need to **find** a key in O(1), which a hash map does, and **move** it to the most-recent end in O(1), which a doubly linked list does when you already hold the node. What if the map stored the nodes?

</details>

<details>
<summary>Hint 3: the pattern</summary>

A hash map from key to node, plus a doubly linked list ordered by recency, with sentinel nodes at both ends.

</details>

<details>
<summary>Key insight</summary>

Every `get` or `put` moves the node to the front. Eviction removes the node just before the tail sentinel, the least recently used one.

</details>

<details>
<summary>Approach and dry run</summary>

With capacity 2, the list runs from most recent on the left to least recent on the right:

| operation | list after | map keys | returns |
|---|---|---|---|
| put(1, 1) | [1] | {1} | — |
| put(2, 2) | [2, 1] | {1, 2} | — |
| get(1) | [1, 2] | {1, 2} | 1 |
| put(3, 3) | [3, 1] (2 evicted) | {1, 3} | — |
| get(2) | [3, 1] | {1, 3} | −1 |

</details>

<details>
<summary>Python solution</summary>

```python
class DNode:
    def __init__(self, key=0, val=0):
        self.key, self.val = key, val
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.map = {}                              # key -> DNode
        self.head, self.tail = DNode(), DNode()    # sentinels: head = most recent side
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node: DNode) -> None:
        node.prev.next, node.next.prev = node.next, node.prev

    def _add_front(self, node: DNode) -> None:
        node.prev, node.next = self.head, self.head.next
        self.head.next.prev = node
        self.head.next = node

    def get(self, key: int) -> int:
        if key not in self.map:
            return -1
        node = self.map[key]
        self._remove(node)
        self._add_front(node)
        return node.val

    def put(self, key: int, value: int) -> None:
        if key in self.map:
            self._remove(self.map[key])
        node = DNode(key, value)
        self.map[key] = node
        self._add_front(node)
        if len(self.map) > self.cap:
            lru = self.tail.prev
            self._remove(lru)
            del self.map[lru.key]                  # this is why nodes store their key
```

**Time:** O(1) per operation. **Space:** O(capacity).

</details>

<details>
<summary>Edge cases to test</summary>

- Updating an existing key refreshes its recency and must not evict anything.
- Capacity 1.
- `get` on a missing key → −1, with no change to the order.
- `get` makes a key the most recent, so a different key gets evicted next.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Dict plus a list:** O(n) per operation.
2. **`collections.OrderedDict`:** `move_to_end(key)` and `popitem(last=False)` give O(1). Great in practice, but interviewers usually want the data structure built by hand.
3. **Hash map plus a doubly linked list (optimal):** the solution above.

</details>

## Where I tripped
