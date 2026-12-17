---
title: Car Fleet
description: Medium · Stack
order: 6
tags:
  - dsa
  - stack
  - medium
pattern: stack
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/car-fleet/
status: todo
last_reviewed:
---

**Gist:** Cars drive along a one-lane road toward a target, each with its own start position and speed. A faster car that catches a slower one must slow down and move with it as a "fleet". How many fleets arrive at the target?

**Constraints that matter:** up to 10⁵ cars. Simulating time step by step is hopeless. Sorting (O(n log n)) plus one pass is the goal.

**Example:** `target = 12`, `position = [10, 8, 0, 5, 3]`, `speed = [2, 4, 1, 1, 3]` → `3`.

> Open [LeetCode 853](https://leetcode.com/problems/car-fleet/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Simulate: advance every car in small time steps, merge cars that meet, and count the groups that reach the target. It's slow and imprecise.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You don't need the moment cars meet, only whether they do. Compute each car's arrival time if it were alone: `(target - pos) / speed`. A car behind can only catch cars ahead of it.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Sort by position from closest to the target to farthest, then collapse with a stack of fleet arrival times.

</details>

<details>
<summary>Key insight</summary>

Process cars from front to back. If a car's solo arrival time is ≤ the fleet in front of it, it joins that fleet. Otherwise it starts a new, slower fleet.

</details>

<details>
<summary>Approach and dry run</summary>

Sort the cars by position in descending order. For each one, compute its time. If the time is greater than the stack's top, push it as a new fleet. Otherwise it merges, so don't push. The answer is the stack's size.

Dry run (`target = 12`):

| position | speed | solo time | stack top before | result | stack |
|---|---|---|---|---|---|
| 10 | 2 | 1 | — | new fleet | [1] |
| 8 | 4 | 1 | 1 | joins (1 ≤ 1) | [1] |
| 5 | 1 | 7 | 1 | new fleet | [1, 7] |
| 3 | 3 | 3 | 7 | joins (3 ≤ 7) | [1, 7] |
| 0 | 1 | 12 | 7 | new fleet | [1, 7, 12] |

The answer is 3 fleets.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def carFleet(self, target: int, position: List[int], speed: List[int]) -> int:
        cars = sorted(zip(position, speed), reverse=True)   # closest to the target first
        stack = []                                          # arrival time of each fleet
        for pos, spd in cars:
            time = (target - pos) / spd
            if not stack or time > stack[-1]:
                stack.append(time)                          # can't catch the fleet ahead
        return len(stack)
```

**Time:** O(n log n) for the sort. **Space:** O(n).

</details>

<details>
<summary>Edge cases to test</summary>

- A single car → `1`.
- Every car catches up into one fleet: `target = 10`, `position = [0, 4, 2]`, `speed = [2, 1, 3]` → `1`.
- Cars that tie exactly join the same fleet. Use `>`, not `>=`, for a new fleet.
- Cars already in order with no catching: each is its own fleet.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Time-step simulation:** slow and imprecise.
2. **Sort plus a stack (optimal):** the solution above.
3. **Sort plus one variable:** you only ever compare with the top, so a single `slowest_time` variable and a counter work just as well. O(1) extra space after the sort.

</details>

## Where I tripped
