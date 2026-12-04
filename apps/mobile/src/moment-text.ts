// A moment's words as they're kept (issue #6): no whitespace or blank lines
// at either end, and at most one blank line between paragraphs. Applied when
// keeping or editing; moments already saved stay as they are.
export function normalizeMomentText(text: string): string {
  return (
    text
      .replace(/\r\n?/g, "\n")
      // A line of only spaces counts as blank
      .replace(/\n[ \t]*(?=\n)/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}
