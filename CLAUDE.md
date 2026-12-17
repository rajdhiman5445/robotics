# Robotics Wiki: notes for Claude

A personal reading library built with Astro. `content/` is the source of truth: folders become navigator menus and `.md` files become pages. See `README.md` and `ARCHITECTURE.md` for how routing works.

- Run `npm run build` after changes. It must succeed.
- Keep this repo on a Linux filesystem (it lives at `/mnt/data/Personal_Projects/Robotics`). On the NTFS drive `/mnt/Storage`, Vite fails with `Missing "./page-ssr.js"` because NTFS alternate data streams make `node_modules/astro:scripts` look like a real path.
- Don't edit, move or rename existing content outside `content/dsa/` unless asked.
- Don't commit `node_modules/`, `dist/`, `.astro/` or `.vercel/`.

## Course notes

When writing or fixing course notes, follow `guides/MASTER_PROMPT_STUDY_NOTES.md` (content) and `guides/MARKDOWN_FORMATTING_GUIDE.md` (formatting, plus the checks in its §10). The rules people break most often here:

- Inline math is `$…$` and display math is `$$…$$`. `\(…\)` and `\[…\]` show up as raw text.
- No `#` title line, because the title comes from the frontmatter. No math in headings.
- No `|` inside math in table cells; write `\lVert…\rVert`.
- Every `.md` under `content/` is published, so keep guides and drafts out of it.

## DSA section (`content/dsa/`)

Interview prep in Python, grouped by pattern. Lists like the NeetCode 150 and the Blind 75 are a source of good problems, not a fixed syllabus, so don't name them on the pages. Claude writes the content. The user reads it and solves the problems on LeetCode.

```
content/dsa/
  index.md                 roadmap: one table row per pattern, in learning order
  how-to-think.md          the 6-step checklist
  progress.md              dated log of recaps, under "## Log"
  patterns/<pattern-slug>/
    index.md               the pattern lesson
    <problem-slug>.md      one page per problem
```

Code support: `src/lib/dsa.ts` (problem list and **Continue**, computed at build time), `src/pages/dsa/index.astro` (landing page), and DSA-scoped CSS at the end of `src/styles/global.css`.

### Problem page format

Frontmatter, in this order:

```yaml
title: Two Sum
description: Easy · Arrays & Hashing
order: 3                     # position in the pattern's ladder
tags: [dsa, <pattern-slug>, <difficulty>]   # written as a block list, like the rest of the site
pattern: <pattern-slug>
difficulty: easy | medium | hard
source: core                 # core = part of the ladder; custom = added by the user
leetcode: https://leetcode.com/problems/<slug>/
status: todo                 # todo | solved
last_reviewed:               # empty, or YYYY-MM-DD
```

Body, in order:

1. `**Gist:**` 1–2 lines in our own words. Never copy LeetCode's problem statement.
2. `**Constraints that matter:**` what the input size implies about the complexity needed.
3. `**Example:**` a small example worked by hand.
4. `> Open [LeetCode N](url) and try for 15–20 minutes before opening anything below.`
5. Eight `<details>` blocks with plain `<summary>` labels (never headings inside them), and blank lines around the markdown inside each: `Hint 1: brute force`, `Hint 2: the bottleneck`, `Hint 3: the pattern`, `Key insight`, `Approach and dry run` (with a table), `Python solution` (`class Solution` with LeetCode's signature, plus time and space complexity), `Edge cases to test`, `Other valid approaches` (brute → better → optimal).
6. `## Where I tripped`, empty until recaps add bullets.

Don't use `$` in prose: remark-math would treat it as math.

Before committing new content, extract every Python solution and run it against its page's example and edge cases. Every one must pass.

### Recaps

When the user sends a line like:

```
recap: <problem> | <pattern> | <time> | tripped: <what> | insight: <line>
```

1. Find the problem page under `content/dsa/patterns/` by matching its title, ignoring case.
2. Set `status: solved` and set `last_reviewed:` to today's date (`YYYY-MM-DD`, local time).
3. Under `## Where I tripped`, append `- YYYY-MM-DD: <tripped text>`. Keep earlier bullets: a problem can be recapped more than once.
4. In `content/dsa/progress.md`, under `## Log`, remove the `_No recaps yet._` placeholder if it's there, then append:
   `- YYYY-MM-DD · [<Problem>](<page href>) · <pattern> · <time> · tripped: <what> · insight: <line>`
5. If no page matches (for example, a custom problem), create one in the format above, in `content/dsa/patterns/<pattern-slug>/`. Use `source: custom`, set `order` to one more than the folder's highest, and write the full hints and solution. Then apply steps 2–4.
6. Run `npm run build`, then commit only those files with the message `dsa: recap <problem>`.

### "Generate next pattern"

1. Take the first row of the roadmap table in `content/dsa/index.md` that has no link.
2. Create `content/dsa/patterns/<pattern-slug>/index.md`. Set `order` to the pattern's roadmap number. Use the same lesson sections as Arrays & Hashing: Intuition, Signals in the question, a worked example traced in a table (not one of the ladder problems), Templates (commented Python), Variants, Common mistakes, and a Problem ladder table with links.
3. Choose the ladder: usually 5–15 classic problems for the pattern, ordered easy to hard so each one adds a single new idea. Well-known lists (NeetCode 150, Blind 75) are a good starting point, but swap or add problems where that teaches the pattern better. Create one problem page per problem, in the format above, and list the chosen problems in the summary so the user can change them.
4. Turn the pattern's roadmap row into a link to `/dsa/patterns/<pattern-slug>/overview/`.
5. Test every solution, run `npm run build`, and summarize the change for the user.
