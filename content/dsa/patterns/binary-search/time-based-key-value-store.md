---
title: Time Based Key-Value Store
description: Medium · Binary Search
order: 6
tags:
  - dsa
  - binary-search
  - medium
pattern: binary-search
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/time-based-key-value-store/
status: todo
last_reviewed:
---

**Gist:** Design a store with `set(key, value, timestamp)` and `get(key, timestamp)`. `get` returns the value that was set most recently at or before that timestamp, or `""` if there is none. Timestamps for `set` arrive in increasing order.

**Constraints that matter:** up to 2 × 10⁵ calls. A linear scan of a key's history on every `get` can be too slow. The increasing timestamps mean each key's history is already sorted.

**Example:** set("k", "a", 1), set("k", "b", 4) → get("k", 3) = `"a"`, get("k", 4) = `"b"`, get("k", 0) = `""`.

> Open [LeetCode 981](https://leetcode.com/problems/time-based-key-value-store/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Keep a list of `(timestamp, value)` pairs per key, and scan it backwards on each `get`. That's O(n) per `get`.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Each key's list is appended in increasing timestamp order, so it's sorted. "The last entry with timestamp ≤ t" is a boundary search.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A hash map from each key to its sorted history, plus binary search for the last timestamp ≤ t.

</details>

<details>
<summary>Key insight</summary>

Find the first index whose timestamp is > t. The entry just before it is the answer, if there is one.

</details>

<details>
<summary>Approach and dry run</summary>

The history for `"k"` is `[(1, "a"), (4, "b"), (7, "c")]`. Here's get("k", 5):

| lo | hi | mid | timestamp | > 5? | action |
|---|---|---|---|---|---|
| 0 | 3 | 1 | 4 | no | lo = 2 |
| 2 | 3 | 2 | 7 | yes | hi = 2 |
| 2 | 2 | — | — | — | the first > 5 is index 2, so the answer is index 1, **"b"** |

</details>

<details>
<summary>Python solution</summary>

```python
from collections import defaultdict

class TimeMap:
    def __init__(self):
        self.store = defaultdict(list)          # key -> [(timestamp, value)], sorted

    def set(self, key: str, value: str, timestamp: int) -> None:
        self.store[key].append((timestamp, value))

    def get(self, key: str, timestamp: int) -> str:
        history = self.store.get(key, [])
        lo, hi = 0, len(history)
        while lo < hi:                          # the first index with time > timestamp
            mid = (lo + hi) // 2
            if history[mid][0] > timestamp:
                hi = mid
            else:
                lo = mid + 1
        return history[lo - 1][1] if lo > 0 else ""
```

**Time:** O(1) for `set` and O(log n) for `get`. **Space:** O(total sets).

</details>

<details>
<summary>Edge cases to test</summary>

- A `get` before the first set for that key → `""`.
- An unknown key → `""`.
- A `get` exactly at a stored timestamp returns that value.
- A `get` far in the future returns the latest value.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Backward scan:** O(n) per `get`.
2. **`bisect`:** `i = bisect.bisect_right(history, (timestamp, chr(127)))`. Concise, but the tuple trick is fiddly to explain.
3. **Hash map plus a hand-written binary search (optimal):** the solution above.

</details>

## Where I tripped
