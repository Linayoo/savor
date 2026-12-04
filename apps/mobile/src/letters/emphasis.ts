// Emphasis in a letter's paragraph (issue #7). The model sometimes writes
// Markdown emphasis; only *text* and **text** are shown, as italics. The
// text inside can't start or end with a space, so "2 * 3 * 4" and a lone
// asterisk stay as written. Nothing else of Markdown is read.
export type Segment = { text: string; italic: boolean };

const EMPHASIS = /(\*\*?)(?=[^\s*])([^*\n]*?[^\s*])\1/g;

export function emphasisSegments(paragraph: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of paragraph.matchAll(EMPHASIS)) {
    if (match.index > last) {
      segments.push({
        text: paragraph.slice(last, match.index),
        italic: false,
      });
    }
    segments.push({ text: match[2], italic: true });
    last = match.index + match[0].length;
  }
  if (last < paragraph.length) {
    segments.push({ text: paragraph.slice(last), italic: false });
  }
  return segments;
}
