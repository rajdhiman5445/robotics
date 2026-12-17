---
title: Group Anagrams
description: Medium · Arrays & Hashing · NeetCode 150
order: 4
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/group-anagrams/
status: todo
last_reviewed:
---

**Gist:** Given a list of words, bundle together the words that are rearrangements of each other. Return the groups in any order.

**Constraints that matter:** up to 10⁴ words of up to 100 lowercase letters each. Comparing every pair of words is O(n² · k), too slow. Each word needs to find its group in one step, giving O(n · k log k) or O(n · k).

**Example:** `["tea", "ate", "tan", "nat", "bat"]` → `[["tea", "ate"], ["tan", "nat"], ["bat"]]`.

> Open [LeetCode 49](https://leetcode.com/problems/group-anagrams/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each word, compare it with one word from every existing group using the Valid Anagram check. Join the first group that matches, or start a new one. That's O(n² · k) in the worst case.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

You keep comparing words with each other. What if each word could compute a label on its own, one that's identical for all of its anagrams and different for everything else?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: grouping. A dict maps a canonical key to the list of words with that key.

</details>

<details>
<summary>Key insight</summary>

A word's sorted letters (or its tuple of 26 letter counts) form a key that all its anagrams share.

</details>

<details>
<summary>Approach and dry run</summary>

For each word, build its key by sorting its letters, then append the word to `groups[key]`. At the end, return the dict's values.

Dry run:

| word | key | groups after |
|---|---|---|
| tea | aet | {aet: [tea]} |
| ate | aet | {aet: [tea, ate]} |
| tan | ant | {aet: [tea, ate], ant: [tan]} |
| nat | ant | {aet: [tea, ate], ant: [tan, nat]} |
| bat | abt | {…, abt: [bat]} |

</details>

<details>
<summary>Python solution</summary>

```python
from collections import defaultdict

class Solution:
    def groupAnagrams(self, strs: List[str]) -> List[List[str]]:
        groups = defaultdict(list)
        for word in strs:
            key = "".join(sorted(word))   # or tuple(sorted(word))
            groups[key].append(word)
        return list(groups.values())
```

**Time:** O(n · k log k), sorting each word of length k. **Space:** O(n · k) for the groups.

</details>

<details>
<summary>Edge cases to test</summary>

- The empty string: `[""]` → `[[""]]`. Its key is `""`, which is fine.
- A single word: `["a"]` → `[["a"]]`.
- Different lengths, similar letters: `["ab", "aab"]` are not anagrams, and their keys differ.
- Every word an anagram of the others, so there's one big group.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Pairwise comparison:** O(n² · k).
2. **Sorted-letters key:** the solution above. O(n · k log k).
3. **Count-tuple key (optimal):** build a 26-slot count for each word and use `tuple(counts)` as the key. O(n · k) time. Lists can't be dict keys, which is why it has to be a tuple.

</details>

## Where I tripped
