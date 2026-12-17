---
title: Arrays & Hashing
description: Trade memory for speed. A set or dict answers "have I seen this?" in constant time.
order: 1
tags:
  - dsa
  - arrays-hashing
  - pattern
---

## Intuition

Most slow array solutions are slow for one reason: for every element, they search the rest of the array for something. That's a loop inside a loop, O(n²).

A hash table (Python's `set` and `dict`) replaces that inner search with a lookup that takes about constant time on average. You pay O(n) extra memory to remember what you've seen, and in return one pass over the data is often enough.

Hash tables answer four kinds of question. Almost every problem in this pattern is one of them:

| Question | Tool | Example |
|---|---|---|
| Have I seen this value? | `set` | Is there a duplicate? |
| How many times does each value occur? | `dict` / `Counter` | Are two strings anagrams? |
| Where did I see this value? | `dict` value → index | Which earlier element completes the pair? |
| Which items belong together? | `dict` key → list | Group the words that share the same letters. |

## Signals in the question

- The brute force is "for each element, look through the others".
- The question is about counts, frequencies, duplicates or uniqueness.
- Order doesn't matter, or it only matters through an index you can store.
- "Find two elements that…": for each element you know exactly what partner you need.
- Things need to be grouped by a shared property.
- The constraints say n is up to about 10⁵, so O(n²) is too slow, while O(n) memory is fine.

## Worked example: first unique character

Find the index of the first character that appears exactly once in `"swiss"`. (This one isn't in the ladder below, so nothing is spoiled.)

**Brute force:** for each character, scan the whole string to count it. That's O(n²).

**With hashing:** pass 1 counts every character, and pass 2 returns the first one whose count is 1. That's O(n).

Pass 1, counting:

| i | char | counts after this step |
|---|---|---|
| 0 | s | {s: 1} |
| 1 | w | {s: 1, w: 1} |
| 2 | i | {s: 1, w: 1, i: 1} |
| 3 | s | {s: 2, w: 1, i: 1} |
| 4 | s | {s: 3, w: 1, i: 1} |

Pass 2, the first character with count 1:

| i | char | count | unique? |
|---|---|---|---|
| 0 | s | 3 | no |
| 1 | w | 1 | **yes, return 1** |

```python
def first_unique(s: str) -> int:
    counts = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    for i, ch in enumerate(s):
        if counts[ch] == 1:
            return i
    return -1
```

## Templates

```python
from collections import Counter, defaultdict

# 1. Membership: "have I seen this?"
seen = set()
for x in nums:
    if x in seen:          # O(1) average lookup
        ...                # found a repeat
    seen.add(x)

# 2. Frequency: "how many of each?"
counts = Counter(nums)     # or: counts[x] = counts.get(x, 0) + 1
most_common = counts.most_common(k)

# 3. Value -> index: "where is my partner?"
index_of = {}
for i, x in enumerate(nums):
    partner = target - x   # whatever this element needs
    if partner in index_of:
        return [index_of[partner], i]
    index_of[x] = i        # store AFTER checking, so x can't pair with itself

# 4. Grouping: "which items share a key?"
groups = defaultdict(list)
for item in items:
    key = make_key(item)   # must be hashable: str, int, tuple (not list!)
    groups[key].append(item)
result = list(groups.values())
```

## Variants

- **Fixed alphabet:** when the input is only `a`–`z`, a 26-slot list works instead of a dict. It's faster and its O(1) space is easy to argue.
- **Canonical keys:** to group things that are "the same up to rearrangement", map each one to a standard form, such as sorted letters or a tuple of counts.
- **Prefix and suffix products or sums:** precompute running totals from the left and the right, then combine them. The same "remember work you already did" idea, without a hash table.
- **Sequence starts:** with a set of values, start work only at the values where `x - 1` is missing, so each run is walked exactly once.
- **Encoding:** to pack data unambiguously, store lengths up front instead of searching for a safe delimiter.

## Common mistakes

- **Using a list for lookups.** `x in my_list` is O(n). Use a set.
- **Unhashable keys.** Lists can't be dict keys or set members. Convert them with `tuple(...)`.
- **Pairing an element with itself.** In "find a partner" problems, check the map before you insert the current element.
- **Forgetting the counts.** `set(s) == set(t)` ignores how many times each letter appears. Compare counts.
- **Saying "O(1)" with no caveat.** Hash lookups are O(1) on average, O(n) in the worst case. Say "average" in interviews.
- **Iterating the list instead of the set** when duplicates would repeat expensive work.

## Problem ladder

Solve them in order. Each one adds a single new idea to the last.

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Contains Duplicate](/dsa/patterns/arrays-hashing/contains-duplicate/) | Easy | Membership with a set |
| 2 | [Valid Anagram](/dsa/patterns/arrays-hashing/valid-anagram/) | Easy | Frequency counting |
| 3 | [Two Sum](/dsa/patterns/arrays-hashing/two-sum/) | Easy | Value → index lookup |
| 4 | [Group Anagrams](/dsa/patterns/arrays-hashing/group-anagrams/) | Medium | Grouping by a canonical key |
| 5 | [Top K Frequent Elements](/dsa/patterns/arrays-hashing/top-k-frequent-elements/) | Medium | Counting, then bucketing by count |
| 6 | [Encode and Decode Strings](/dsa/patterns/arrays-hashing/encode-and-decode-strings/) | Medium | Unambiguous encoding |
| 7 | [Product of Array Except Self](/dsa/patterns/arrays-hashing/product-of-array-except-self/) | Medium | Prefix and suffix precomputation |
| 8 | [Valid Sudoku](/dsa/patterns/arrays-hashing/valid-sudoku/) | Medium | Several sets keyed by position |
| 9 | [Longest Consecutive Sequence](/dsa/patterns/arrays-hashing/longest-consecutive-sequence/) | Medium | Set lookups that start only at sequence starts |
