import {
  editorLivePreviewField,
  finishRenderMath,
  loadMathJax,
  type MarkdownPostProcessorContext,
  Plugin,
  renderMath
} from "obsidian";
import { syntaxTree } from "@codemirror/language";
import { StateField, type EditorState } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType
} from "@codemirror/view";
import {
  findMathDelimiters,
  type MathDelimiterMatch
} from "./parser";
import { isListDisplay } from "./list-math";
import { findRenderedRange } from "./reading-match";

const READING_RENDER_MARKER = "data-latex-delimiter-renderer-section";

function renderFormula(source: string, display: boolean, blockHost = display): HTMLElement {
  const wrapper = blockHost ? createDiv() : createSpan();
  wrapper.className = blockHost
    ? "latex-delimiter-renderer latex-delimiter-renderer-block"
    : "latex-delimiter-renderer latex-delimiter-renderer-inline";
  wrapper.appendChild(renderMath(source, display));
  return wrapper;
}

type RenderedCharacter = { node: Text; offset: number };

function renderedCharacters(element: HTMLElement): {
  text: string;
  characters: Array<RenderedCharacter | undefined>;
} {
  let text = "";
  const characters: Array<RenderedCharacter | undefined> = [];

  function boundary(): void {
    text += "\u0000";
    characters.push(undefined);
  }

  function visit(node: Node): void {
    if (node.instanceOf(Text)) {
      for (let offset = 0; offset < node.data.length; offset++) {
        text += node.data[offset];
        characters.push({ node, offset });
      }
      return;
    }
    if (!node.instanceOf(HTMLElement)) return;
    if (node.matches("code, pre, .math, .MathJax, .latex-delimiter-renderer")) {
      boundary();
      return;
    }
    const block = node.matches("li, p, ul, ol");
    if (block) boundary();
    for (const child of Array.from(node.childNodes)) visit(child);
    if (block) boundary();
  }

  visit(element);
  return { text, characters };
}

async function renderReadingView(
  element: HTMLElement,
  context: MarkdownPostProcessorContext
): Promise<void> {
  if (element.closest(`[${READING_RENDER_MARKER}]`)) return;

  const section = context.getSectionInfo(element);
  if (!section) return;
  const source = section.text.split("\n").slice(section.lineStart, section.lineEnd + 1).join("\n");
  const matches = findMathDelimiters(source);
  if (matches.length === 0) return;

  const rendered = renderedCharacters(element);
  const replacements: Array<{
    from: number;
    to: number;
    match: MathDelimiterMatch;
  }> = [];

  let after = 0;
  for (const match of matches) {
    const range = findRenderedRange(rendered.text, match, after);
    if (!range) continue;
    replacements.push({ ...range, match });
    after = range.to;
  }

  if (replacements.length === 0) return;

  element.setAttribute(READING_RENDER_MARKER, "");
  // Markdown can pair underscores in different formulas, italicizing the
  // prose between them. Unwrap only emphasis with an endpoint inside math.
  const spills = new Set<HTMLElement>();
  replacements.sort((left, right) => right.from - left.from);
  for (const replacement of replacements) {
    const first = rendered.characters[replacement.from];
    const last = rendered.characters[replacement.to - 1];
    if (!first || !last) continue;

    for (const [inside, outside] of [[first.node, last.node], [last.node, first.node]]) {
      let em = inside.parentElement?.closest<HTMLElement>("em, strong");
      while (em && element.contains(em) && !em.contains(outside)) {
        spills.add(em);
        em = em.parentElement?.closest<HTMLElement>("em, strong");
      }
    }

    const range = element.ownerDocument.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset + 1);
    range.deleteContents();
    range.insertNode(
      renderFormula(
        replacement.match.source,
        replacement.match.display,
        replacement.match.display
      )
    );
  }
  for (const em of spills) em.replaceWith(...Array.from(em.childNodes));
  await finishRenderMath();
}

function rangeTouchesSelection(state: EditorState, match: MathDelimiterMatch): boolean {
  return state.selection.ranges.some((range) => {
    if (range.empty) {
      return range.from > match.from && range.from < match.to;
    }
    return range.from < match.to && range.to > match.from;
  });
}

function isInsideInlineCode(state: EditorState, position: number): boolean {
  const line = state.doc.lineAt(position);
  const before = line.text.slice(0, position - line.from);
  const ticks = before.match(/`+/g) ?? [];
  return ticks.length % 2 === 1;
}

function fencedCodeRanges(text: string): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = [];
  const fence = /^(?: {0,3})(`{3,}|~{3,}).*$/gm;
  let open: { character: string; length: number; from: number } | null = null;
  let match: RegExpExecArray | null;

  while ((match = fence.exec(text)) !== null) {
    const marker = match[1];
    if (!open) {
      open = { character: marker[0], length: marker.length, from: match.index };
    } else if (marker[0] === open.character && marker.length >= open.length) {
      ranges.push({ from: open.from, to: fence.lastIndex });
      open = null;
    }
  }
  if (open) ranges.push({ from: open.from, to: text.length });
  return ranges;
}

function overlapsRange(
  match: MathDelimiterMatch,
  ranges: Array<{ from: number; to: number }>
): boolean {
  return ranges.some((range) => match.from < range.to && match.to > range.from);
}

class MathWidget extends WidgetType {
  constructor(
    private readonly source: string,
    private readonly display: boolean,
    private readonly block: boolean,
    private readonly revealPosition: number
  ) {
    super();
  }

  eq(other: MathWidget): boolean {
    return (
      this.source === other.source &&
      this.display === other.display &&
      this.block === other.block &&
      this.revealPosition === other.revealPosition
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const element = renderFormula(this.source, this.display, this.block);
    element.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      view.dispatch({
        selection: { anchor: this.revealPosition },
        scrollIntoView: true
      });
      view.focus();
    });
    void finishRenderMath();
    return element;
  }

  ignoreEvent(event: Event): boolean {
    return event.type === "mousedown";
  }
}

class LiteralMarkerWidget extends WidgetType {
  constructor(private readonly marker: string) {
    super();
  }

  eq(other: LiteralMarkerWidget): boolean {
    return this.marker === other.marker;
  }

  toDOM(): HTMLElement {
    const element = createSpan();
    element.className = "latex-delimiter-renderer-source-marker";
    element.textContent = this.marker;
    return element;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

function markdownFormattingMarkersInMath(
  state: EditorState,
  match: MathDelimiterMatch
): Array<{ to: number; text: string }> {
  const markers: Array<{ to: number; text: string }> = [];

  syntaxTree(state).iterate({
    from: match.from,
    to: match.to,
    enter(node) {
      if (
        (node.name.includes("formatting-em") ||
          node.name.includes("formatting-strong")) &&
        node.from >= match.from &&
        node.to <= match.to
      ) {
        markers.push({
          to: node.to,
          text: state.doc.sliceString(node.from, node.to)
        });
      }
      return true;
    }
  });

  return markers;
}

function emphasisSpillsFromMath(
  state: EditorState,
  match: MathDelimiterMatch
): Array<{ from: number; to: number }> {
  const spills: Array<{ from: number; to: number }> = [];
  const textAfterMatch = state.doc.sliceString(match.to);
  const paragraphBreak = /\n[\t ]*\n/.exec(textAfterMatch);
  const paragraphEnd = paragraphBreak
    ? match.to + paragraphBreak.index
    : state.doc.length;
  const emphasisMarkers: number[] = [];
  const strongMarkers: number[] = [];

  syntaxTree(state).iterate({
    from: match.from,
    to: paragraphEnd,
    enter(node) {
      if (node.name.includes("formatting-em")) emphasisMarkers.push(node.from);
      if (node.name.includes("formatting-strong")) strongMarkers.push(node.from);
      return true;
    }
  });

  for (const markers of [emphasisMarkers, strongMarkers]) {
    const markersInsideMath = markers.filter((position) => position < match.to);
    if (markersInsideMath.length % 2 === 0) continue;

    const closingMarker = markers.find((position) => position >= match.to);
    const spillEnd = closingMarker ?? paragraphEnd;
    if (spillEnd > match.to) spills.push({ from: match.to, to: spillEnd });
  }

  return spills;
}

function buildLivePreviewDecorations(state: EditorState): DecorationSet {
  if (!state.field(editorLivePreviewField, false)) return Decoration.none;

  const text = state.doc.toString();
  const codeRanges = fencedCodeRanges(text);
  const ranges: ReturnType<Decoration["range"]>[] = [];

  for (const match of findMathDelimiters(text)) {
    if (
      overlapsRange(match, codeRanges) ||
      isInsideInlineCode(state, match.from)
    ) {
      continue;
    }

    for (const spill of emphasisSpillsFromMath(state, match)) {
      ranges.push(
        Decoration.mark({ class: "latex-delimiter-renderer-emphasis-spill" }).range(
          spill.from,
          spill.to
        )
      );
    }

    if (rangeTouchesSelection(state, match)) {
      ranges.push(
        Decoration.mark({ class: "latex-delimiter-renderer-source" }).range(
          match.from,
          match.to
        )
      );
      for (const marker of markdownFormattingMarkersInMath(state, match)) {
        ranges.push(
          Decoration.widget({
            widget: new LiteralMarkerWidget(marker.text),
            side: -1
          }).range(marker.to)
        );
      }
      continue;
    }

    const startLine = state.doc.lineAt(match.from);
    const endLine = state.doc.lineAt(match.to);
    const crossesLines = startLine.number !== endLine.number;
    const isWholeLineBlock =
      match.display && match.from === startLine.from && match.to === endLine.to;

    // A direct StateField replacement can span line breaks. Keep list
    // prefixes on their editor line by using a non-block host in this case.
    if (crossesLines && !isWholeLineBlock && (
      !isListDisplay(state.doc, match) ||
      syntaxTree(state).resolveInner(match.from, 1).name.includes("codeblock")
    )) continue;

    ranges.push(
      Decoration.replace({
        widget: new MathWidget(
          match.source,
          match.display,
          isWholeLineBlock,
          match.from + 2
        ),
        block: isWholeLineBlock
      }).range(match.from, match.to)
    );
  }
  return Decoration.set(ranges, true);
}

const livePreviewExtension = StateField.define<DecorationSet>({
  create: buildLivePreviewDecorations,
  update(decorations, transaction) {
    const livePreviewChanged =
      transaction.startState.field(editorLivePreviewField, false) !==
      transaction.state.field(editorLivePreviewField, false);
    const selectionChanged = !transaction.startState.selection.eq(transaction.state.selection);
    if (transaction.docChanged || livePreviewChanged || selectionChanged) {
      return buildLivePreviewDecorations(transaction.state);
    }
    return decorations;
  },
  provide: (field) => EditorView.decorations.from(field)
});

export default class LatexDelimiterRenderer extends Plugin {
  async onload(): Promise<void> {
    await loadMathJax();

    this.registerMarkdownPostProcessor(renderReadingView);
    this.registerEditorExtension(livePreviewExtension);

    this.app.workspace.onLayoutReady(() => {
      this.app.workspace.updateOptions();
    });
  }
}
