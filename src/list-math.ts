import type { Text } from "@codemirror/state";
import type { MathDelimiterMatch } from "./parser";

const itemPrefix = /^[\t ]*(?:[-+*]|\d{1,9}[.)])[\t ]+/;

function columns(prefix: string): number {
  let width = 0;
  for (const c of prefix) width += c === "\t" ? 4 - width % 4 : 1;
  return width;
}

function indent(line: string): number {
  return columns(line.match(/^[\t ]*/)?.[0] ?? "");
}

/** A display spanning lines can replace the list item's content, but not its marker. */
export function isListDisplay(doc: Text, match: MathDelimiterMatch): boolean {
  if (!match.display) return false;
  const start = doc.lineAt(match.from);
  const end = doc.lineAt(match.to);
  const prefix = start.text.slice(0, match.from - start.from);
  if (!prefix || end.text.slice(match.to - end.from).trim()) return false;

  const width = columns(prefix);
  let marker = itemPrefix.exec(prefix)?.[0];
  if (marker !== prefix) {
    if (prefix.trim()) return false;
    // Find the containing item, allowing blank lines in loose lists. Four
    // extra columns beyond its content indent would be indented code.
    for (let n = start.number - 1; n > 0; n--) {
      const line = doc.line(n).text;
      if (!line.trim() || indent(line) >= width) continue;
      marker = itemPrefix.exec(line)?.[0];
      break;
    }
    if (!marker || width < columns(marker) || width >= columns(marker) + 4) return false;
  }

  const contentIndent = columns(marker);
  for (let n = start.number + 1; n <= end.number; n++) {
    const line = doc.line(n).text;
    if (line.trim() && indent(line) < contentIndent) return false;
  }
  return true;
}
