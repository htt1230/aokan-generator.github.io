const tags = /<(?:\/(size|width|height|spacing|weight|x|y)|(size|width|height|spacing|weight|x|y)\s*=\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))(mm|%)?\s*)>/gi;

export function styledText(value) {
  if (Array.isArray(value)) return value;
  const glyphs = [], styles = [];
  let offset = 0;
  const append = text => {
    const attrs = Object.fromEntries(styles.map(({ name, amount }) => [name, amount]));
    for (const axis of ["x", "y"]) {
      const position = styles.reduce((sum, style) => sum + (style.name === axis ? style.amount : 0), 0);
      if (position) attrs[axis] = position;
      else delete attrs[axis];
    }
    for (const char of text) glyphs.push({ char, ...attrs });
  };
  for (const match of value.matchAll(tags)) {
    append(value.slice(offset, match.index));
    const [, closing, opening, raw, unit] = match;
    if (closing && styles.at(-1)?.name === closing.toLowerCase()) {
      styles.pop();
    } else if (opening) {
      const name = opening.toLowerCase(), amount = Number(raw);
      const position = name === "x" || name === "y";
      const valid = position ? unit !== "%" && Math.abs(amount) <= 10000
        : name === "spacing" ? !unit && Math.abs(amount) <= 400
        : name === "weight" ? (!unit || unit === "%") && amount >= 100 && amount <= 160
        : (!unit || unit === "%") && amount >= 1 && amount <= 400;
      if (valid) styles.push({ name, amount });
      else append(match[0]);
    } else {
      append(match[0]);
    }
    offset = match.index + match[0].length;
  }
  append(value.slice(offset));
  return glyphs;
}

export const plainText = value => styledText(value ?? "").map(glyph => glyph.char).join("");
export const cellText = value => styledText(value).filter(({ char }) => char === "　" || !/\s/u.test(char));

export function trimAsciiSpaces(glyphs) {
  let start = 0, end = glyphs.length;
  while (start < end && /[ \t]/.test(glyphs[start].char)) start++;
  while (end > start && /[ \t]/.test(glyphs[end - 1].char)) end--;
  return glyphs.slice(start, end);
}

export function splitStyledText(value, pattern) {
  const glyphs = styledText(value), text = plainText(glyphs);
  const match = pattern.exec(text);
  if (!match) return [glyphs];
  return match.indices.slice(1).map(([start, end]) =>
    glyphs.slice([...text.slice(0, start)].length, [...text.slice(0, end)].length));
}

export function textRows(value) {
  const rows = [[]];
  for (const glyph of styledText(value.replace(/\r\n?/g, "\n"))) {
    if (glyph.char === "\n") rows.push([]);
    else rows.at(-1).push(glyph);
  }
  return rows;
}
