import { docs, getDocBySlug, type DocEntry } from './wiki';

/** Problem pages are DSA docs that carry a `pattern` in their frontmatter. */
export function getDsaProblems(): DocEntry[] {
  const patternOrder = (doc: DocEntry) =>
    getDocBySlug([...doc.folderSlug, 'overview'])?.order ?? 999;

  return docs
    .filter((doc) => doc.section === 'dsa' && !doc.isIndex && doc.pattern)
    .sort(
      (a, b) =>
        patternOrder(a) - patternOrder(b) ||
        a.folderSlug.join('/').localeCompare(b.folderSlug.join('/')) ||
        a.order - b.order ||
        a.title.localeCompare(b.title),
    );
}

/** First problem still marked `status: todo`, in roadmap order. Computed at build time. */
export function getDsaContinue(): DocEntry | undefined {
  return getDsaProblems().find((doc) => doc.status !== 'solved');
}
