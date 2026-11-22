# LaTeX Delimiter Renderer

An Obsidian plugin that renders standard LaTeX `\(…\)` and `\[…\]` math delimiters alongside Obsidian's native `$…$` and `$$…$$` syntax. Automatic and without rewriting your Markdown files.

## Features

- Renders `\(x + 1\)` as inline math.
- Renders `\[x + 1\]` as display math, including multiline equations.
- Works in Live Preview and Reading View.
- Renders math inside Live Preview tables, including cached tables.
- Renders display math inside blockquotes and list items, keeping the blockquote border.
- Shows the rendered equation below the source while a `\[…\]` block is being edited, matching Obsidian's `$$…$$` behavior.
- Preserves native heading folding in both views.
- Reveals the complete original source, with the same LaTeX syntax highlighting as Obsidian's `$…$` source, when a rendered formula is clicked or the cursor enters it.
- Prevents LaTeX subscripts from leaking Markdown emphasis into surrounding prose.
- Leaves inline code and fenced code blocks untouched.
- Uses Obsidian's bundled MathJax renderer and works offline.

## Usage

Write math using either LaTeX delimiter style:

```text
Inline: \( E = mc^2 \)

Display:
\[
E = mc^2
\]
```

Rendering is automatic. There are no commands or per-note settings.

### Math in tables

Markdown treats `|` as a column separator even inside a formula, so the table
columns break before any math is rendered. Escape the pipe as `\|` to keep the
table intact:

```markdown
| Norm | Absolute value |
| --- | --- |
| \(a\|b\) | \(a\vert b\) |
```

`\|` is also the LaTeX norm command, so `\(a\|b\)` renders as `a‖b`, matching
Obsidian's native `$a\|b$`. Use `\vert` / `\lvert` / `\rvert` for absolute-value
bars and `\Vert` / `\lVert` / `\rVert` for norms when you prefer not to deal
with escaping. Display math blocks cannot span table cells; use inline math
inside tables.

## Installation

### Community Plugins

Once accepted into the Obsidian Community Plugins directory, search for **LaTeX Delimiter Renderer** under **Settings → Community plugins → Browse**.

### BRAT

1. Install the BRAT community plugin.
2. Choose **Add beta plugin**.
3. Enter `https://github.com/BurgerAndreas/latex-delimiter-renderer`.

### Manual

Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release and place them in:

```text
<vault>/.obsidian/plugins/latex-delimiter-renderer/
```

Reload Obsidian, then enable **LaTeX Delimiter Renderer** under Community plugins.

## Limitations

- Multiline `\(…\)` expressions remain unrendered because inline editor decorations cannot safely span lines.
- In Live Preview, multiline `\[…\]` expressions must form a block: the delimiters must be on their own lines, optionally indented or inside a blockquote. Display math inside a callout is rendered in Reading View but not in Live Preview.
- Reading View replaces only matched delimiter text in the rendered DOM. The source file is never modified.

## Privacy and security

This plugin:

- does not access the network;
- does not collect analytics or telemetry;
- does not require an account or payment;
- does not read or write files outside Obsidian's normal rendering process;
- does not modify note contents.

## Development

```bash
npm install
npm run check
```

The production bundle is written to `main.js`.

Release assets include signed GitHub build-provenance attestations. Verify a
downloaded asset with:

```bash
gh attestation verify main.js -R BurgerAndreas/latex-delimiter-renderer
```

## License

[MIT](LICENSE)
