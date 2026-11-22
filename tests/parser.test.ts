import assert from "node:assert/strict";
import test from "node:test";
import {
  convertForObsidianRender,
  findMathDelimiters,
  findTableCellSource,
  highlightMathSource,
  isInsideInlineCodeText,
  normalizeDisplayMathSource,
  parseTableRow,
  unescapeMarkdownEscapes
} from "../src/parser";

test("finds inline and display delimiters", () => {
  assert.deepEqual(findMathDelimiters("A \\(x+1\\) B \\[y^2\\]"), [
    { from: 2, to: 9, source: "x+1", display: false },
    { from: 12, to: 19, source: "y^2", display: true }
  ]);
});

test("ignores escaped, empty, and multiline inline delimiters", () => {
  assert.deepEqual(findMathDelimiters("\\\\(no\\) \\(\\) \\(a\nb\\)"), []);
});

test("allows multiline display math", () => {
  assert.deepEqual(findMathDelimiters("\\[\na+b\n\\]"), [
    { from: 0, to: 9, source: "\na+b\n", display: true }
  ]);
});

test("converts delimiters for rendering without touching code", () => {
  const markdown = [
    "Inline \\(x\\).",
    "`literal \\(x\\)`",
    "```tex",
    "\\[not rendered\\]",
    "```",
    "\\[y\\]"
  ].join("\n");
  assert.equal(
    convertForObsidianRender(markdown),
    [
      "Inline $x$.",
      "`literal \\(x\\)`",
      "```tex",
      "\\[not rendered\\]",
      "```",
      "$$y$$"
    ].join("\n")
  );
});

test("parses markdown table rows into cell sources", () => {
  assert.deepEqual(parseTableRow("| a | b |"), ["a", "b"]);
  assert.deepEqual(parseTableRow(" | 字体类型 | LaTeX 命令 |"), [
    "字体类型",
    "LaTeX 命令"
  ]);
  assert.deepEqual(parseTableRow("| `a\\|b` | (x) |"), ["`a\\|b`", "(x)"]);
  assert.deepEqual(parseTableRow("| \\(a\\|b\\) | c |"), ["\\(a\\|b\\)", "c"]);
  assert.deepEqual(parseTableRow("| a | b"), ["a", "b"]);
  assert.equal(parseTableRow("plain text"), null);
});

test("unescapes markdown escapes for rendered text matching", () => {
  assert.equal(unescapeMarkdownEscapes("a\\|b"), "a|b");
  assert.equal(unescapeMarkdownEscapes("\\{x\\}"), "{x}");
  assert.equal(unescapeMarkdownEscapes("a\\*b\\_c"), "a*b_c");
  assert.equal(unescapeMarkdownEscapes("\\\\"), "\\");
  assert.equal(unescapeMarkdownEscapes("\\alpha + \\beta"), "\\alpha + \\beta");
  assert.equal(unescapeMarkdownEscapes("plain"), "plain");
});

test("normalizes display math source inside lists and quotes", () => {
  assert.equal(normalizeDisplayMathSource("\n  e = f\n  "), "\ne = f\n");
  assert.equal(normalizeDisplayMathSource("\n> i = j\n> "), "\ni = j\n");
  assert.equal(normalizeDisplayMathSource("\n> x\n> > y\n"), "\nx\ny\n");
  assert.equal(normalizeDisplayMathSource("\nE = mc^2\n"), "\nE = mc^2\n");
  assert.equal(normalizeDisplayMathSource("a = b"), "a = b");
});

test("maps rendered table cells back to their markdown source", () => {
  const lines = [
    "| 字体 | 效果 |",
    "| :--- | :--- |",
    "| 正体 | \\(\\mathrm{x}\\) |",
    "| 花体 | extra |"
  ];
  assert.equal(findTableCellSource(lines, 0, 1), "效果");
  assert.equal(findTableCellSource(lines, 1, 1), "\\(\\mathrm{x}\\)");
  assert.equal(findTableCellSource(lines, 2, 0), "花体");
  assert.equal(findTableCellSource(lines, 3, 0), null);
  assert.equal(findTableCellSource(lines, 1, 5), null);
  assert.equal(findTableCellSource([], 0, 0), null);
});

test("skips math that sits inside inline code", () => {
  const cell = "`\\(loss\\)` 和 \\(l\\)";
  const matches = findMathDelimiters(cell);
  assert.equal(matches.length, 2);
  assert.equal(isInsideInlineCodeText(cell, matches[0].from), true);
  assert.equal(isInsideInlineCodeText(cell, matches[1].from), false);
});

test("highlights LaTeX source with Obsidian math classes", () => {
  assert.deepEqual(
    highlightMathSource("x^2 + \\alpha = \\frac{1}{2}").map(
      (token) => `${token.from}:${token.to}:${token.className}`
    ),
    [
      "0:1:cm-variable-2",
      "1:2:cm-tag",
      "2:3:cm-number",
      "6:12:cm-tag",
      "15:20:cm-tag",
      "20:21:cm-bracket",
      "21:22:cm-number",
      "22:23:cm-bracket",
      "23:24:cm-bracket",
      "24:25:cm-number",
      "25:26:cm-bracket"
    ]
  );
  assert.deepEqual(highlightMathSource(""), []);
  assert.deepEqual(highlightMathSource("\\{a\\}"), [
    { from: 0, to: 2, className: "cm-tag" },
    { from: 2, to: 3, className: "cm-variable-2" },
    { from: 3, to: 5, className: "cm-tag" }
  ]);
});
