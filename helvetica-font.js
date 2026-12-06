const alphanumerics = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function glyphPath(data, scale, Path) {
  const path = new Path();
  for (const [, command, values] of data.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const points = (values.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? [])
      .map((value, index) => Number(value) * (index % 2 ? -scale : scale));
    switch (command) {
      case "M": path.moveTo(...points); break;
      case "L": path.lineTo(...points); break;
      case "Q": path.quadTo(...points); break;
      case "C": path.curveTo(...points); break;
      case "Z": path.close(); break;
    }
  }
  if (!path.commands.length) throw new Error("Missing Helvetica outline");
  return path;
}

export function applyHelveticaSvg(face, svg, Path, characters = alphanumerics) {
  const units = Number(svg.getAttribute("data-units-per-em"));
  const spaceAdvance = Number(svg.getAttribute("data-space-advance"));
  const pairs = JSON.parse(svg.querySelector("#helvetica-kerning").textContent);
  if (!(units > 0 && spaceAdvance > 0)) throw new Error("Invalid Helvetica metrics");
  const scale = face.unitsPerEm / units;
  const glyphs = [...characters].map(char => {
    const node = svg.querySelector(`path[data-char="${char}"]`);
    const advance = Number(node?.getAttribute("data-advance"));
    if (!(advance > 0)) throw new Error(`Missing Helvetica glyph: ${char}`);
    const path = glyphPath(node.getAttribute("d"), scale, Path);
    path.unitsPerEm = face.unitsPerEm;
    return { char, glyph: face.charToGlyph(char), advance, path };
  });
  const charsByIndex = new Map();
  for (const { char, glyph, advance, path } of glyphs) {
    glyph.path = path;
    glyph.advanceWidth = advance * scale;
    charsByIndex.set(glyph.index, char);
  }
  face.charToGlyph(" ").advanceWidth = spaceAdvance * scale;

  const baseKerning = face.getKerningValue.bind(face);
  const basePositionKerning = face.position.getKerningValue.bind(face.position);
  const kerning = (left, right) => {
    const a = charsByIndex.get(left);
    const b = charsByIndex.get(right);
    return a && b ? (pairs[a + b] ?? 0) * scale : null;
  };
  face.getKerningValue = (left, right) =>
    kerning(left.index ?? left, right.index ?? right) ?? baseKerning(left, right);
  face.position.getKerningValue = (tables, left, right) =>
    kerning(left, right) ?? basePositionKerning(tables, left, right);
  return face;
}
