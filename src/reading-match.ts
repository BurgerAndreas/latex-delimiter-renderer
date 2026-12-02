import type { MathDelimiterMatch } from "./parser";

const punctuation = /^[!-/:-@[-`{-~]$/;

/** Match against DOM text in source order. Markdown may consume emphasis
 * markers, unescape punctuation, and strip indentation at soft/hard breaks.
 * Offsets always refer to the DOM; MathJax receives the untouched source. */
export function findRenderedRange(text: string, match: MathDelimiterMatch, after: number):
  { from: number; to: number } | null {
  const open = match.display ? "[" : "(";
  const close = match.display ? "]" : ")";
  const source = match.source;
  for (let from = text.indexOf(open, after); from !== -1; from = text.indexOf(open, from + 1)) {
    let at = from + 1;
    let i = 0;
    for (; i < source.length; i++) {
      const c = source.charAt(i);
      if (c === "\n") {
        while (/[\t ]/.test(source.charAt(i + 1))) i++;
        while (/[\t \r\n]/.test(text.charAt(at))) at++;
      } else if (c === "\\" && punctuation.test(source.charAt(i + 1)) &&
        !text.startsWith(source.slice(i, i + 2), at) && text[at] === source[i + 1]) {
        at++;
        i++;
      } else if (c === text[at]) {
        at++;
      } else if (c !== "_" && c !== "*") {
        break;
      }
    }
    if (i === source.length && text[at] === close) return { from, to: at + 1 };
  }
  return null;
}
