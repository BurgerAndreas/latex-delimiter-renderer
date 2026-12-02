import assert from "node:assert/strict";
import test from "node:test";
import { Text } from "@codemirror/state";
import { isListDisplay } from "../src/list-math";
import { findMathDelimiters } from "../src/parser";
import { findRenderedRange } from "../src/reading-match";

function listDisplay(...lines: string[]): boolean {
  const [formula] = findMathDelimiters(lines.join("\n"));
  return isListDisplay(Text.of(lines), formula);
}

test("multiline displays keep the list prefix outside the replacement", () => {
  assert.ok(listDisplay("1. Derivation", "   \\[", "   a", "   \\]"));
  assert.ok(listDisplay("2. Derivation", "", "   \\[", "   a", "   \\]"));
  assert.ok(listDisplay("- parent", "  10. \\[", "      a", "      \\]"));
  assert.ok(listDisplay("- item", "\t\\[", "\ta", "\t\\]"));
});

test("rejects unrelated indentation, code, partial lines and outdents", () => {
  assert.ok(!listDisplay("paragraph", "   \\[a", "   b\\]"));
  assert.ok(!listDisplay("- item", "      \\[a", "      b\\]"));
  assert.ok(!listDisplay("- prose \\[a", "  b\\]"));
  assert.ok(!listDisplay("- \\[a", "  b\\] prose"));
  assert.ok(!listDisplay("- \\[a", "- b\\]"));
});

test("matches Reading View text but retains original KL subscripts and TeX escapes", () => {
  const [formula] = findMathDelimiters(String.raw`1. Derivation
   \[
   D_{\mathrm{KL}}(Q\|P_\theta)=\sum_x\,Q_X(x).
   \]`);
  // Obsidian strips list indentation, consumes emphasis underscores, and
  // unescapes punctuation. Some configurations use <br> without a text LF.
  for (const br of ["\n", "", " "]) {
    const visible = `[${br}D{\\mathrm{KL}}(Q|P\\theta)=\\sum_x,Q_X(x).${br}]`;
    const text = `Derivation [p. 11]:\n${visible} [p. 3]`;
    const range = findRenderedRange(text, formula, 0);
    assert.ok(range);
    assert.equal(text.slice(range.from, range.to), visible);
    assert.equal(findRenderedRange(text, formula, range.to), null);
  }
  assert.ok(formula.source.includes(String.raw`Q\|P_\theta`));
});

test("never matches across a paragraph, list item or code boundary", () => {
  const [formula] = findMathDelimiters(String.raw`\[a_b\]`);
  assert.equal(findRenderedRange("[a\0b]", formula, 0), null);
});
