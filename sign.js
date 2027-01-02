import { characterFace, referenceGlyph } from "./multilingual.js";
import { board, bridgeDefaults, defaultLineGap, defaultRoadFlatMargin, drawingTextProfiles, expresswayPanel, frames, guidanceTextHeight, isPlainTextFigure, pictogramPaths, textBoxDefaults } from "./templates.js";
import { shields } from "./route-art.js";
import { arcRoadOutline, curvedRoadPath } from "./road-drawing.js";
import { arrowEnds } from "./arrow-snap.js";
import { contourPath, drawContours, drawingRoadnames, sampleContour } from "./standard-contours.js";
import { routes as dimensionedRoutes, roadnames as dimensionedRoadnames } from "./dimensioned-sign-art.js";
import { dimensionedPictograms } from "./dimensioned-pictograms.js";
import { cellText, plainText, splitStyledText, styledText, textRows, trimAsciiSpaces } from "./text-markup.js";

const namespace = "http://www.w3.org/2000/svg";
const shieldScale = 2 / 3;
const shieldBorderWidth = 12; // Preserve the national route border width in millimetres.
const shieldClearance = 15; // Millimetres of board color beyond the white border.
const roadJointTolerance = 0.2; // Includes rounding in the editor's snapped coordinates.
const alphanumeric = /[\p{Script=Latin}\p{Decimal_Number}]/u;
const han = /\p{Script=Han}/u;
const meterDistance = /\p{Decimal_Number}\s*[mｍ]\s*$/iu;
const compassAddressPattern = /^(?=.*[北南東西])[北南東西0-9０-９\uff0d-]+$/u;
const kanjiWidth = 0.95;
const shortKanjiSpacing = 105;
const longKanjiSpacing = 20;

function distanceDigitFace(item, value, distanceFont, defaultThin = item.distanceDigits) {
  if (item.distanceDigitStyle === "thin") return distanceFont;
  if (item.distanceDigitStyle === "latin") return null;
  return defaultThin && !meterDistance.test(plainText(value)) ? distanceFont : null;
}

export function usesLatinFont(items) {
  return items.some(({ kind, place, roman, number, subtitle, badgeParts }) => {
    if (kind === "expressway") {
      return (!badgeParts?.name?.hidden && alphanumeric.test(plainText(place))) ||
        (!badgeParts?.code?.hidden && plainText(roman).trim()) ||
        (!badgeParts?.subtitle?.hidden && plainText(subtitle).trim());
    }
    return alphanumeric.test(plainText(place)) || plainText(roman).trim() || plainText(subtitle).trim() || number;
  });
}

export function svgNode(tag, attributes = {}, children = []) {
  const element = document.createElementNS(namespace, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}

function positionPath(path, dx, dy = 0, scaleX = 1, scaleY = 1) {
  for (const command of path.commands) {
    for (const key of ["x", "x1", "x2"]) {
      if (key in command) command[key] = command[key] * scaleX + dx;
    }
    for (const key of ["y", "y1", "y2"]) {
      if (key in command) command[key] = command[key] * scaleY + dy;
    }
  }
  return path;
}

let addressDigitFont;
export function setAddressDigitFont(font) {
  addressDigitFont = font;
}

const glyphWidthScale = ({ size = 100, width = 100 }) => size * width / 10000;
const glyphHeightScale = ({ size = 100, height = 100 }) => size * height / 10000;
const normalizeAddressChar = char => /[０-９－]/u.test(char) ? char.normalize("NFKC") : char;

function line(font, value, x, y, height, reference, { faceFor, mixedLatin, digitFace, placeName = false, signalAddress = false, addressKanjiWeight = 100, textWeight = 100, fromTop = false, fromBottom = false, centered = false, rightAligned = false, spacing = null, width = 1, maxWidth = Infinity, maxHeight = Infinity } = {}) {
  const glyphs = styledText(value ?? "");
  if (!font || !glyphs.length) return null;
  const addressText = reference === "国" ? plainText(glyphs) : "";
  const compassOnly = compassAddressPattern.test(addressText);
  const oldAddress = signalAddress === "old" && addressDigitFont;
  const blockAddress = oldAddress || (signalAddress && addressText.length > 0);
  const kanjiSpacing = spacing ?? (glyphs.filter(({ char }) => han.test(char)).length >= 3 ? longKanjiSpacing : shortKanjiSpacing);
  const isDigit = char => /[0-9０-９]/u.test(char);
  const runs = [];
  for (let glyphIndex = 0; glyphIndex < glyphs.length; glyphIndex++) {
    const glyph = glyphs[glyphIndex];
    const { char, spacing: inlineGap, weight: inlineWeight, x: offsetX = 0, y: offsetY = 0 } = glyph;
    const character = blockAddress ? normalizeAddressChar(char) : char;
    const centerHyphen = signalAddress !== "old" && character === "-" &&
      isDigit(glyphs[glyphIndex - 1]?.char ?? "") &&
      isDigit(glyphs[glyphIndex + 1]?.char ?? "");
    const hyphenDigit = signalAddress !== "old" && isDigit(character) &&
      ((glyphs[glyphIndex - 1]?.char === "-" && isDigit(glyphs[glyphIndex - 2]?.char ?? "")) ||
        (glyphs[glyphIndex + 1]?.char === "-" && isDigit(glyphs[glyphIndex + 2]?.char ?? "")));
    const addressNumber = blockAddress && /^[0-9]$/.test(character);
    const widthScale = glyphWidthScale(glyph), heightScale = glyphHeightScale(glyph);
    const digit = digitFace && /[0-9]/.test(character);
    const latin = mixedLatin && (alphanumeric.test(character) || (blockAddress && character === "-"));
    const customGlyph = oldAddress && (addressNumber || character === "-" || (compassOnly && /^[北南東西]$/u.test(character)));
    const preferred = customGlyph ? addressDigitFont : digit ? digitFace : latin ? mixedLatin : font;
    const localized = customGlyph || digit ? null : faceFor?.(character, preferred);
    const face = localized ?? preferred;
    const standard = digit || customGlyph || addressNumber ? "0" : latin ? "H" : reference;
    const sample = localized ? referenceGlyph(character, standard) : standard;
    const kanji = placeName && han.test(character);
    const spaced = placeName && (spacing === null ? kanji : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(character));
    const previous = runs.at(-1);
    const space = character === "　";
    if (!centerHyphen && !hyphenDigit && !previous?.centerHyphen && !previous?.hyphenDigit &&
        !blockAddress && !space && !spaced && !kanji && inlineGap === undefined && previous?.face === face &&
        previous.sample === sample && previous.widthScale === widthScale && previous.heightScale === heightScale &&
        previous.offsetX === offsetX && previous.offsetY === offsetY && previous.weight === inlineWeight &&
        !previous.space && !previous.spaced &&
        !previous.kanji && previous.inlineGap === undefined) previous.value += character;
    else runs.push({ value: character, face, sample, kanji, spaced, widthScale, heightScale, inlineGap, weight: inlineWeight, centerHyphen, hyphenDigit, space, addressNumber, offsetX, offsetY });
  }
  const path = font.getPath("", 0, 0, 1);
  let cursor = 0;
  let addressInkRight;
  const thick = font.getPath("", 0, 0, 1);
  const weightDelta = Math.max(0, addressKanjiWeight - 100);
  const offsets = [];
  const weightedRanges = new Map();
  runs.forEach(({ face, sample, value, kanji, spaced, widthScale, heightScale, inlineGap, weight: inlineWeight, centerHyphen, space, addressNumber, offsetX, offsetY }, i) => {
    const box = face.charToGlyph(sample).getPath(0, 0, face.unitsPerEm).getBoundingBox();
    const size = height * face.unitsPerEm / (box.y2 - box.y1);
    let scaleX = widthScale * (kanji && !blockAddress ? kanjiWidth : 1);
    let scaleY = heightScale;
    if (!space) {
      const run = face.getPath(value, 0, 0, size);
      let shiftY = 0;
      if (blockAddress && run.commands.length) {
        const ink = run.getBoundingBox();
        // Reserve a square cell for each kanji so its ink width cannot move the following number.
        const cellWidth = kanji && (!oldAddress || !compassOnly) ? height * widthScale : 0;
        if (cellWidth) scaleX = Math.min(scaleX, cellWidth / (ink.x2 - ink.x1));
        if (!oldAddress || !compassOnly) scaleY *= Math.min(1, height / (ink.y2 - ink.y1));
        const padding = Math.max(0, cellWidth - (ink.x2 - ink.x1) * scaleX) / 2;
        const previous = runs[i - 1];
        if (previous && !previous.space && addressInkRight !== undefined) {
          // 北11東11: the two stems are about 0.60 character heights apart.
          // Allow the narrow 1 extra space on each side of its ink.
          const narrowSides = Number(previous.value === "1") + Number(value === "1");
          const betweenDigits = previous.addressNumber && addressNumber;
          const hyphen = value === "-" || previous.value === "-";
          const oldGap = (hyphen ? 0.10 : betweenDigits ? 0.10 : addressNumber ? 0.21 : 0.30) + (hyphen ? 0 : 0.10 * narrowSides);
          const compact = betweenDigits || value === "-" || previous.value === "-";
          const modernGap = compact ? 0.08 : glyphs.length === 2 && addressNumber ? 0.32 : 0.15;
          const gap = spacing == null ? (oldAddress ? oldGap : modernGap) * height : spacing * height / 300;
          cursor = addressInkRight + gap + (previous.inlineGap ?? inlineGap ?? 0);
        }
        cursor += padding - ink.x1 * scaleX;
        addressInkRight = cursor + ink.x2 * scaleX + padding;
        shiftY = -height / 2 - (ink.y1 + ink.y2) * scaleY / 2;
      }
      if (centerHyphen) {
        const digitBoxes = [runs[i - 1], runs[i + 1]]
          .filter(candidate => isDigit(candidate?.value ?? ""))
          .map(digit => {
            const sampleBox = digit.face.charToGlyph(digit.sample)
              .getPath(0, 0, digit.face.unitsPerEm).getBoundingBox();
            const digitSize = height * digit.face.unitsPerEm / (sampleBox.y2 - sampleBox.y1);
            const digitInk = digit.face.getPath(digit.value, 0, 0, digitSize).getBoundingBox();
            return { y1: digitInk.y1 * digit.heightScale, y2: digitInk.y2 * digit.heightScale };
          });
        if (digitBoxes.length) {
          const digitTop = Math.min(...digitBoxes.map(box => box.y1));
          const digitBottom = Math.max(...digitBoxes.map(box => box.y2));
          const hyphenInk = run.getBoundingBox();
          const digitCenter = (digitTop + digitBottom) / 2;
          shiftY = digitCenter - (hyphenInk.y1 + hyphenInk.y2) / 2 * scaleY;
        }
      }
      const start = path.commands.length;
      const positioned = positionPath(run, cursor, shiftY, scaleX, scaleY);
      path.extend(positioned);
      const effectiveWeight = inlineWeight ?? textWeight;
      if (effectiveWeight > 100) {
        const ranges = weightedRanges.get(effectiveWeight) ?? [];
        ranges.push([start, path.commands.length, offsetX, offsetY]);
        weightedRanges.set(effectiveWeight, ranges);
      }
      if (blockAddress && !compassOnly && !oldAddress &&
          /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value) && weightDelta) {
        thick.extend(positionPath(run, cursor, shiftY, scaleX, scaleY));
      }
      if (offsetX || offsetY) offsets.push([start, path.commands.length, offsetX, offsetY]);
    }
    cursor += space ? size * widthScale : face.getAdvanceWidth(value, size) * scaleX;
    const next = runs[i + 1];
    if (spaced && next?.spaced) cursor += kanjiSpacing * height / 300;
    if (next) cursor += inlineGap ?? next.inlineGap ?? 0;
  });
  const hasInk = path.commands.length > 0;
  if (!hasInk && !runs.some(run => run.space)) return null;
  const ink = hasInk ? path.getBoundingBox() : { x1: 0, x2: cursor, y1: -height, y2: 0 };
  const x1 = blockAddress || runs[0].space ? Math.min(0, ink.x1) : ink.x1;
  const x2 = runs.at(-1).space ? Math.max(cursor, ink.x2) : addressInkRight ?? ink.x2;
  const y1 = blockAddress ? Math.min(-height, ink.y1) : ink.y1;
  const y2 = blockAddress ? Math.max(0, ink.y2) : ink.y2;
  // Align Latin capitals to the same baseline even when a word has descenders.
  const capLine = reference === "H" && /^[\x20-\x7e]+$/.test(plainText(glyphs)) && /[a-zA-Z]/.test(plainText(glyphs));
  const top = capLine ? -height : y1;
  const bottom = capLine ? 0 : y2;
  const fittedHeight = bottom > top ? Math.min(1, maxHeight / (bottom - top)) : 1;
  const originY = centered ? y - (top + bottom) / 2 * fittedHeight
    : fromTop ? y - top * fittedHeight : fromBottom ? y - bottom * fittedHeight : y;
  const fittedWidth = x2 > x1 && maxWidth > 0 ? Math.min(width * fittedHeight, maxWidth / (x2 - x1)) : width * fittedHeight;
  const originX = rightAligned ? x - x2 * fittedWidth : x - (x1 + x2) / 2 * fittedWidth;
  positionPath(path, originX, originY, fittedWidth, fittedHeight);
  for (const [start, end, dx, dy] of offsets) positionPath({ commands: path.commands.slice(start, end) }, dx, dy);
  const weightPaths = [...weightedRanges].map(([weight, ranges]) => {
    const weighted = font.getPath("", 0, 0, 1);
    for (const [start, end, dx, dy] of ranges) {
      const commands = path.commands.slice(start, end).map(command => ({ ...command }));
      if (dx || dy) positionPath({ commands }, dx, dy);
      weighted.commands.push(...commands);
    }
    return { path: weighted.toPathData(3), width: height * (weight - 100) / 100 * 0.06 };
  });
  return { path: path.toPathData(3), thickPath: thick.commands.length ? thick.toPathData(3) : null,
    thickWidth: height * weightDelta / 100 * 0.06,
    weightPaths,
    box: offsets.length && hasInk ? path.getBoundingBox() : {
    x1: x1 * fittedWidth + originX, x2: x2 * fittedWidth + originX,
    y1: y1 * fittedHeight + originY, y2: y2 * fittedHeight + originY,
  }, widthLimited: fittedWidth < width };
}

function drawingTextGeometry(item, profile, japanese, latin, distanceFont, missing, textLine, placeLatin) {
  const { x, y, dx, dy, place = "", roman = "" } = item;
  const factor = profile.factor, resize = item.size / profile.size;
  const spacing = item.spacing == null ? 0 : item.spacing - (profile.spacing ?? 0);
  const lineGap = (item.lineGap ?? profile.lineGap ?? defaultLineGap) - (profile.lineGap ?? defaultLineGap);
  const lines = [], unsupported = new Set();
  const manualRomanWidth = item.romanWidthScale != null;
  const addressStyle = profile.signalAddress ? "modern" : profile.address ? "old" : false;
  let romanLimit = Infinity;

  function ink(value, left, top, width, height, isRoman, rightAligned = false, extraX = 0, extraY = 0, fromBottom = false) {
    const text = plainText(value);
    const addressNumberCell = !isRoman && (profile.addressNumber ||
      (profile.addressColumns && /^[0-9０-９]{1,2}$/u.test(text)));
    const latinOnly = isRoman || (!addressNumberCell && /^[\x20-\x7e　]+$/u.test(text));
    const font = latinOnly ? (isRoman ? latin : placeLatin) : japanese;
    const digits = distanceDigitFace(item, place, distanceFont);
    const reference = !latinOnly ? "国" : /^\d/.test(text) ? "0" : /^(km|m)$/i.test(text) ? text[0] : "H";
    const widthScale = (item.widthScale ?? 100) * (isRoman ? item.romanWidthScale ?? 100 : item.japaneseWidthScale ?? 100) / 10000;
    const glyphs = styledText(value);
    const inlineWidth = glyphs.reduce((max, glyph) => Math.max(max, glyphWidthScale(glyph)), 1);
    const inlineHeight = glyphs.reduce((max, glyph) => Math.max(max, glyphHeightScale(glyph)), 1);
    const characters = isRoman && profile.romanSpacing
      ? glyphs.map(glyph => ({ spacing: profile.romanSpacing * resize, ...glyph }))
      : glyphs;
    const compassAddress = profile.address && compassAddressPattern.test(text);
    const weightedCharacters = profile.address && !latinOnly
      ? characters.map(glyph => glyph.weight === undefined && item.textWeight === undefined
        ? { ...glyph, weight: (/^[0-9-]$/u.test(normalizeAddressChar(glyph.char)) ||
          (compassAddress && /^[北南東西]$/u.test(glyph.char))) ? 100 : 140 }
        : glyph)
      : characters;
    const result = textLine(font, weightedCharacters,
      x + ((left + width * (rightAligned ? 1 : 0.5)) * factor - profile.x + extraX) * resize,
      y + ((top + height * (fromBottom ? 1 : 0.5)) * factor - profile.y + extraY + (isRoman ? lineGap : 0)) * resize,
      height * factor * resize, reference, {
        centered: !fromBottom, fromBottom, rightAligned, mixedLatin: latinOnly ? undefined : placeLatin, digitFace: digits,
        maxWidth: item.naturalTextWidth || (isRoman && manualRomanWidth) ? Infinity
          : Math.min(width * factor * resize * inlineWidth * (item.widthScale ?? 100) / 100,
            isRoman ? romanLimit : Infinity),
        maxHeight: height * factor * resize * inlineHeight,
        width: widthScale,
        placeName: !latinOnly, signalAddress: addressStyle, addressKanjiWeight: item.addressKanjiWeight,
        textWeight: item.textWeight ?? 100,
        spacing: addressStyle ? item.spacing ?? null : spacing,
      });
    if (result) lines.push(result);
    const renderedText = addressStyle && !latinOnly ? [...text].map(normalizeAddressChar).join("") : value;
    missing(renderedText, char => addressStyle === "old" && addressDigitFont && /^[0-9-]$/u.test(char)
      ? addressDigitFont : isRoman ? latin : latinOnly || alphanumeric.test(char) ? placeLatin : japanese)
      .forEach(char => unsupported.add(char));
  }

  function content(value, [left, top, width, height, count = 1, pitch = width], isRoman, shift = 0) {
    if (!value?.length) return;
    if (count === 1) { ink(value, left, top, width, height, isRoman, false, shift); return; }
    const chars = cellText(value), offsets = spacingOffsets(chars);
    const frameWidth = (count - 1) * pitch + width;
    const spread = item.naturalTextWidth || chars.length <= count;
    const step = spread ? pitch : (frameWidth - width) / (chars.length - 1);
    const cellWidth = spread ? width : Math.min(width, step);
    chars.forEach((char, i) => {
      const firstCell = (count - chars.length) / 2;
      const center = spread
        ? (firstCell + i) * pitch + width / 2
        : i * step + width / 2;
      const extraX = shift + offsets[i] + (i - (chars.length - 1) / 2) * spacing;
      ink([char], left + center - cellWidth / 2, top, cellWidth, height, isRoman, false, extraX);
    });
  }

  const parts = (value, boxes, isRoman) => {
    if (!boxes || !value.length) return;
    if (!isRoman && profile.addressColumns) {
      const [direction, number] = splitStyledText(value, /^([北南東西])([0-9０-９]{1,2})$/du);
      if (number) {
        const [left, top, width, height] = boxes[0];
        const directionCellWidth = width * 0.43;
        // Give the direction glyph room to keep its proportions, while leaving the number cell in place.
        const directionWidth = profile.signalAddress ? Math.max(directionCellWidth, height) : directionCellWidth;
        ink(direction, left + directionCellWidth - directionWidth, top, directionWidth, height, false);
        ink(number, left + width * 0.49, top, width * 0.51, height, false);
        return;
      }
    }
    if (profile.split === "metric" && boxes.length === 2) {
      const [number, unit] = splitStyledText(value, /^(.*?)[ \t]*(km|m)[ \t]*$/id);
      const [left, top, cellWidth, height, count = 1, pitch = cellWidth] = boxes[0];
      const width = (count - 1) * pitch + cellWidth;
      ink(number, left, top, width, height, isRoman, true, 0, 0, true);
      if (unit) ink(unit, ...boxes[1].slice(0, 4), isRoman, true, 0, 0, true);
      return;
    }
    if (profile.split === "vertical" && !isRoman) {
      const chars = cellText(value), offsets = spacingOffsets(chars);
      const [left, top, width, height] = boxes[0];
      const last = boxes.at(-1)[1];
      const step = Math.min((last - top) / Math.max(1, boxes.length - 1),
        (last - top) / Math.max(1, chars.length - 1));
      const cellHeight = chars.length > boxes.length ? Math.min(height, step) : height;
      chars.forEach((char, i) => {
        const cellTop = (top + last) / 2 + (i - (chars.length - 1) / 2) * step;
        ink([char], left, cellTop + (height - cellHeight) / 2, width, cellHeight, false, false, 0,
          offsets[i] + (i - (chars.length - 1) / 2) * spacing);
      });
      return;
    }
    if (boxes.length === 1) {
      if (!isRoman && (item.kind === "distance" || /^distance(?:-|$)/.test(item.id))) {
        ink(value, ...boxes[0].slice(0, 4), false, false, 0, 0, true);
      } else content(value, boxes[0], isRoman);
      return;
    }
    if (profile.split === "cells" && !isRoman) {
      const chars = cellText(value);
      const [left, top, , height] = boxes[0];
      const [last, , lastWidth] = boxes.at(-1);
      if (chars.length !== boxes.length) {
        content(value, [left, top, last + lastWidth - left, height], false);
      } else {
        const offsets = spacingOffsets(chars);
        boxes.forEach((box, i) => {
          const shift = offsets[i] + (i - (chars.length - 1) / 2) * spacing;
          content([chars[i]], box, false, shift);
        });
      }
      return;
    }
    let values;
    if (profile.split === "words") {
      values = splitStyledText(value, /^([^ \t]+)[ \t]+(.+)$/d);
    } else {
      const chars = cellText(value);
      values = boxes.map((_, i) => i === boxes.length - 1 ? chars.slice(i) : chars.slice(i, i + 1));
    }
    const offsets = spacingOffsets(values, (left, right) => spacingBetween(left.at(-1), right[0]));
    boxes.forEach((box, i) => content(values[i], box, isRoman, offsets[i] ?? 0));
  };

  parts(place, profile.ja, false);
  if (profile.fitRoman && !manualRomanWidth && lines.length) {
    const bounds = combine(lines.map(part => part.box));
    romanLimit = bounds.x2 - bounds.x1;
  }
  parts(roman, profile.roman, true);
  const bounds = combine(lines.map(part => part.box)) ?? { x1: x - 50, y1: y - 50, x2: x + 50, y2: y + 50 };
  return { lines, bounds, box: moved(bounds, dx, dy), unsupported: [...unsupported], visible: lines.length > 0 };
}

const spacingBetween = (left, right) => left?.spacing ?? right?.spacing ?? 0;

function spacingOffsets(chars, gap = spacingBetween) {
  let offset = 0;
  const positions = chars.map((glyph, i) => {
    if (i) offset += gap(chars[i - 1], glyph);
    return offset;
  });
  return positions.map(position => position - offset / 2);
}

function combine(boxes) {
  if (!boxes.length) return null;
  return {
    x1: Math.min(...boxes.map(box => box.x1)),
    y1: Math.min(...boxes.map(box => box.y1)),
    x2: Math.max(...boxes.map(box => box.x2)),
    y2: Math.max(...boxes.map(box => box.y2)),
  };
}

function moved(box, dx, dy) {
  return { x1: box.x1 + dx, x2: box.x2 + dx, y1: box.y1 + dy, y2: box.y2 + dy };
}

function outsetBox({ x1, y1, x2, y2 }, amount) {
  return { x1: x1 - amount, y1: y1 - amount, x2: x2 + amount, y2: y2 + amount };
}

function textBoxGeometry(item, inkBounds, scale) {
  const { x, y } = item;
  const border = (item.boxBorderWidth ?? textBoxDefaults.borderWidth) * scale;
  const outer = (item.boxOuterWidth ?? textBoxDefaults.outerWidth) * scale;
  const gap = (item.boxOuterGap ?? textBoxDefaults.outerGap) * scale;
  const paddingX = (item.boxPaddingX ?? textBoxDefaults.paddingX) * scale;
  const paddingY = (item.boxPaddingY ?? textBoxDefaults.paddingY) * scale;
  const inkHalfWidth = inkBounds ? Math.max(x - inkBounds.x1, inkBounds.x2 - x) : 0;
  const inkHalfHeight = inkBounds ? Math.max(y - inkBounds.y1, inkBounds.y2 - y) : 0;
  const halfWidth = Math.max((item.boxWidth ?? textBoxDefaults.width) * scale / 2, inkHalfWidth + paddingX + border);
  const halfHeight = Math.max((item.boxHeight ?? textBoxDefaults.height) * scale / 2, inkHalfHeight + paddingY + border);
  const bounds = { x1: x - halfWidth, y1: y - halfHeight, x2: x + halfWidth, y2: y + halfHeight };
  return { bounds, border, outer, gap };
}

function textBoxBounds(box) {
  return outsetBox(box.bounds, box.outer ? box.outer + box.gap : 0);
}

function expresswayGeometry(item, japanese, latin, scale, missing, lookupLatinFont, textLine) {
  const { x, y, dx, dy } = item;
  const cy = y - 65 * scale;
  const unsupported = new Set();
  const parts = Object.fromEntries(Object.entries(expresswayPanel.parts).map(([key, profile]) => {
    const saved = item.badgeParts?.[key];
    const partScale = (saved?.size ?? 100) / 100 * scale;
    const style = { ...profile.style, ...saved, x: x + (saved?.x ?? profile.x) * scale, y: cy + (saved?.y ?? profile.y) * scale };
    const value = trimAsciiSpaces(styledText(item[profile.field] ?? ""));
    const name = key === "name";
    const partLatin = lookupLatinFont?.(saved?.latinFont) ?? latin;
    const height = profile.height * partScale * (saved?.heightScale ?? 100) / 100;
    const fixedCell = saved?.boxAutoFit === false && saved.boxWidth;
    const ink = textLine(name ? japanese : partLatin, value, style.x, style.y, height, name ? "国" : "H",
      { centered: true, maxWidth: fixedCell ? fixedCell * partScale : Infinity,
        mixedLatin: name ? partLatin : undefined, placeName: name,
        spacing: saved?.spacing ?? item.spacing, width: (saved?.widthScale ?? 100) / (saved?.heightScale ?? 100) });
    if (!saved?.hidden) {
      missing(value, char => name && !alphanumeric.test(char) ? japanese : partLatin).forEach(char => unsupported.add(char));
    }
    const box = textBoxGeometry(style, fixedCell ? null : ink?.box, partScale);
    return [key, { style, ink, box, rounded: (profile.rounded ?? 0) * partScale }];
  }));
  const inkWidth = key => {
    const ink = parts[key]?.ink;
    return ink ? (ink.box.x2 - ink.box.x1) * 50 / (item.badgeParts?.[key]?.size ?? 100) : 0;
  };
  const automaticWidth = 2 * Math.max(expresswayPanel.width * scale / 2, inkWidth("name") + inkWidth("code") + 196 * scale,
    inkWidth("subtitle") + 126 * scale);
  const width = item.badgeWidth ? item.badgeWidth * scale : automaticWidth;
  const height = (item.badgeHeight ?? expresswayPanel.height) * scale;
  const stroke = Math.min(expresswayPanel.border * scale, width / 4, height / 4);
  const bounds = { x1: x - width / 2, y1: cy - height / 2, x2: x + width / 2, y2: cy + height / 2 };
  // Keep the plate dimensions when a part is removed from the sign.
  const visibleParts = Object.fromEntries(Object.entries(parts).filter(([, part]) => !part.style.hidden));
  return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [...unsupported], visible: true,
    expressway: { bounds, interior: outsetBox(bounds, -stroke), stroke, parts: visibleParts } };
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

function fitDrawingRouteNumber(font, number, x, y, height, drawing) {
  if (!font || !number) return null;
  const outline = sampleContour(drawing.shield);
  const margin = drawing.stroke / 2;
  const [cx, cy] = drawing.center;
  const measure = candidate => line(font, number, x, y, candidate, "0", { centered: true });
  const fits = ({ box }) => {
    const { x1, y1, x2, y2 } = outsetBox(box, margin);
    const offsetX = cx - x, offsetY = drawing.digitCenterY - y;
    return [[x1, y1], [x1, y2], [x2, y1], [x2, y2]].every(([px, py]) =>
      insidePolygon(px + offsetX, py + offsetY, outline));
  };

  const requested = measure(height);
  if (!requested || fits(requested)) return requested;
  let min = 0, max = Math.min(height, drawing.height);
  let fitted = null;
  for (let i = 0; i < 16; i++) {
    const mid = (min + max) / 2;
    const candidate = measure(mid);
    if (fits(candidate)) {
      min = mid;
      fitted = candidate;
    } else {
      max = mid;
    }
  }
  return fitted;
}

function routeGeometry(item, latin) {
  const { x, y, dx, dy, route, number, size } = item;
  const drawing = dimensionedRoutes[item.routeDrawing];
  const border = item.routeBorder ?? (drawing ? "outer" : "inset");
  const borderWidth = drawing?.stroke ?? shieldBorderWidth;
  const padding = border === "outer" ? borderWidth : border === "inset" ? borderWidth / 2 + shieldClearance : 0;
  if (drawing && route === "national") {
    const [cx, cy] = drawing.center;
    const { d, points } = drawContours([drawing.shield], ([px, py]) => [px + x - cx, py + y - cy]);
    const bounds = outsetBox({
      x1: Math.min(...points.map(p => p[0])), x2: Math.max(...points.map(p => p[0])),
      y1: Math.min(...points.map(p => p[1])), y2: Math.max(...points.map(p => p[1])),
    }, padding);
    const ink = fitDrawingRouteNumber(latin, number, x, drawing.digitCenterY + y - cy,
      drawing.digitHeight * size / 100, drawing);
    return { bounds, lines: ink ? [ink] : [], shield: { d, border, borderWidth, points: points.map(([px, py]) => [px + dx, py + dy]), padding },
      visible: true, unsupported: [] };
  }
  const shield = shields[route];
  const scale = shieldScale * (drawing ? drawing.stroke / shieldBorderWidth : 1);
  const [cx, cy] = shield.center;
  const left = x - cx * scale;
  const top = y - cy * scale;
  const points = shield.outline.map(([px, py]) => [left + px * scale, top + py * scale]);
  const bounds = {
    x1: Math.min(...points.map(point => point[0])) - padding,
    y1: Math.min(...points.map(point => point[1])) - padding,
    x2: Math.max(...points.map(point => point[0])) + padding,
    y2: Math.max(...points.map(point => point[1])) + padding,
  };
  let digit = null;
  if (latin && number) {
    const count = number.length;
    const numberLayout = shield.numberLayouts?.[count];
    const center = numberLayout?.centerY ?? shield.numberCenterY;
    const create = height => {
      if (numberLayout) {
        return line(latin, number, x, top + center * scale, height * scale, "0",
          { centered: true, width: numberLayout.width });
      }
      const result = line(latin, number, x, top + (center + height / 2) * scale, height * scale, "0");
      return result;
    };
    let height = numberLayout?.height ?? shield.digitHeights[count - 1];
    if (numberLayout || count >= 3) {
      let low = 0, high = numberLayout?.height ?? 400;
      const margin = (border === "inset" ? borderWidth / 2 : 0) + 8;
      for (let i = 0; i < 18; i++) {
        const mid = (low + high) / 2;
        const box = create(mid).box;
        const corners = [[box.x1 - margin, box.y1 - margin], [box.x2 + margin, box.y1 - margin],
          [box.x1 - margin, box.y2 + margin], [box.x2 + margin, box.y2 + margin]];
        if (corners.every(([px, py]) => insidePolygon(px, py, points))) low = mid;
        else high = mid;
      }
      height = low;
    }
    digit = create(height * size / 100);
  }
  return {
    bounds: digit ? combine([bounds, digit.box]) : bounds,
    lines: digit ? [digit] : [],
    shield: {
      d: shield.path, border, borderWidth: borderWidth / scale, clearance: shieldClearance / scale,
      transform: `translate(${left} ${top}) scale(${scale})`,
      points: points.map(([px, py]) => [px + dx, py + dy]), padding,
    },
    visible: true, unsupported: [],
  };
}

function baseGeometryFor(item, japanese, latin, linkedBridgeSpan, distanceFont, lookupLatinFont) {
  const { kind, x, y, dx, dy, size, place = "", roman = "" } = item;
  if (kind === "route") {
    const geometry = routeGeometry(item, latin);
    return { ...geometry, box: moved(geometry.bounds, dx, dy) };
  }
  const scale = size / 100;
  if (Object.hasOwn(pictogramPaths, kind)) {
    const transform = ([px, py]) => [x + (px - 150) * scale, y + (py - 150) * scale];
    const source = dimensionedPictograms[kind];
    const { d, points } = drawContours(source ? [source.tile] : pictogramPaths[kind], transform);
    const bounds = { x1: Math.min(...points.map(p => p[0])), y1: Math.min(...points.map(p => p[1])),
      x2: Math.max(...points.map(p => p[0])), y2: Math.max(...points.map(p => p[1])) };
    const colors = [board.blue, board.white];
    const lines = source ? [{ path: d, fill: colors[0] },
      { path: drawContours(source.figure, transform).d, fill: colors[1] }] : [{ path: d }];
    return { lines, bounds, box: moved(bounds, dx, dy), visible: true, unsupported: [], evenOdd: true };
  }
  if (kind === "enclosure") {
    const textBox = textBoxGeometry(item, null, scale);
    const bounds = textBoxBounds(textBox);
    return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [], visible: true, textBox };
  }
  if (kind === "specimen" || kind === "image") {
    const width = item.imageWidth * scale, height = item.imageHeight * scale;
    const image = { x: x - width / 2, y: y - height / 2, width, height, href: item.image };
    const crop = item.imageCrop;
    const bounds = {
      x1: image.x + width * (crop?.left ?? 0) / 100, x2: image.x + width * (1 - (crop?.right ?? 0) / 100),
      y1: image.y + height * (crop?.top ?? 0) / 100, y2: image.y + height * (1 - (crop?.bottom ?? 0) / 100),
    };
    return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [], visible: true,
      image, imageClip: crop ? bounds : null };
  }
  if (kind === "bridge") {
    const length = linkedBridgeSpan === undefined ? (item.bridgeLength ?? bridgeDefaults.length) * scale
      : linkedBridgeSpan / (item.figureScale ?? 1);
    const width = (item.bridgeWidth ?? bridgeDefaults.width) * scale;
    const bridge = bridgeGeometry(x, y, length, width, scale);
    const { radius } = bridge;
    const bounds = { x1: x - length / 2, x2: x + length / 2, y1: y - radius, y2: y + radius };
    return { lines: [], bounds, box: moved(bounds, dx, dy), unsupported: [], visible: true,
      bridge };
  }
  if (kind === "noentry") {
    const radius = 150 * scale;
    const bounds = { x1: x - radius, x2: x + radius, y1: y - radius, y2: y + radius };
    return { lines: [], bounds, box: moved(bounds, dx, dy), visible: true, unsupported: [],
      noEntryTransform: `translate(${bounds.x1} ${bounds.y1}) scale(${3 * scale})` };
  }
  const placeLatin = lookupLatinFont?.(item.placeLatinFont) ?? latin;
  const faceFor = (char, preferred) => characterFace(char, preferred, japanese, item.language);
  const textLine = (font, value, x, y, height, reference, options) =>
    line(font, value, x, y, height, reference, { ...options, faceFor });
  const missing = (value, preferred) => [...plainText(value)].filter(char => {
    const face = faceFor(char, preferred(char));
    return !/\s/u.test(char) && !face?.charToGlyphIndex(char);
  });
  const textProfile = drawingTextProfiles[item.drawingTextPreset];
  if (textProfile) return drawingTextGeometry(item, textProfile, japanese, latin, distanceFont, missing, textLine, placeLatin);
  if (isPlainTextFigure(kind)) {
    const values = textRows(kind === "textbox" ? place : place.replace(/\r\n?|\n/g, " "));
    const height = 150 * scale, rowStep = height * 1.4;
    const availableWidth = kind === "textbox" && item.boxAutoFit === false
      ? Math.max(1, ((item.boxWidth ?? textBoxDefaults.width)
        - 2 * ((item.boxPaddingX ?? textBoxDefaults.paddingX) + (item.boxBorderWidth ?? textBoxDefaults.borderWidth))) * scale)
      : Infinity;
    const unsupported = new Set();
    const lines = [], boxes = [];
    values.forEach((row, index) => {
      const value = trimAsciiSpaces(row);
      const text = plainText(value);
      const center = y + (index - (values.length - 1) / 2) * rowStep;
      const latinOnly = /^[\x20-\x7e　]+$/u.test(text) && alphanumeric.test(text);
      const metricDistance = kind === "label" && item.distanceUnitRight &&
        splitStyledText(value, /^(\d+(?:[.,]\d+)?)[ \t]*(km)$/id);
      if (metricDistance?.length === 2) {
        const width = (item.widthScale ?? 100) / 100;
        const unitHeight = height * (item.distanceUnitScale ?? 0.5);
        const baseline = center + height / 2;
        const options = { fromBottom: true, rightAligned: true, width, textWeight: item.textWeight };
        const unitText = plainText(metricDistance[1]);
        const unit = textLine(latin, metricDistance[1], x, baseline, unitHeight, unitText[0], options);
        const referenceUnit = textLine(latin, unitText, x, baseline, unitHeight, unitText[0], options);
        const digitFace = distanceDigitFace(item, value, distanceFont, item.distanceDigits !== false);
        const digits = referenceUnit && textLine(digitFace ?? latin, metricDistance[0],
          referenceUnit.box.x1 - 0.1 * height * width, baseline, height, "0", options);
        const parts = [digits, unit].filter(Boolean);
        lines.push(...parts);
        boxes.push(...parts.map(part => part.box));
        missing(value, () => latin).forEach(char => unsupported.add(char));
        return;
      }
      const ink = textLine(latinOnly ? latin : japanese, value, x, center, height, latinOnly ? "H" : "国",
        { mixedLatin: latinOnly ? undefined : latin, digitFace: distanceDigitFace(item, value, distanceFont),
          centered: true, width: (item.widthScale ?? 100) / 100, maxWidth: availableWidth,
          placeName: item.spacing != null, spacing: item.spacing ?? null, textWeight: item.textWeight });
      if (ink) { lines.push(ink); boxes.push(ink.box); }
      else if (values.length > 1) boxes.push({ x1: x, x2: x, y1: center - height / 2, y2: center + height / 2 });
      missing(value, char => latinOnly || alphanumeric.test(char) ? latin : japanese).forEach(char => unsupported.add(char));
    });
    const inkBounds = combine(boxes);
    const textBox = kind === "textbox" ? textBoxGeometry(item, item.boxAutoFit === false ? null : inkBounds, scale) : null;
    const bounds = textBox ? textBoxBounds(textBox)
      : inkBounds ?? { x1: x - 85 * scale, y1: y - 75 * scale, x2: x + 85 * scale, y2: y + 75 * scale };
    const visible = Boolean(lines.length || (textBox && (item.boxFillMode !== "transparent" || textBox.border || textBox.outer)));
    return { lines, bounds, box: moved(bounds, dx, dy), unsupported: [...unsupported], visible, textBox };
  }
  if (kind === "expressway") return expresswayGeometry(item, japanese, latin, scale, missing, lookupLatinFont, textLine);
  const unsupported = [...new Set([
    ...missing(place, char => alphanumeric.test(char) ? placeLatin : japanese),
    ...missing(roman, () => latin),
    ...missing(item.subtitle ?? "", () => latin),
  ])];
  if (kind === "roadname") {
    const tips = item.roadTips ?? "both";
    const exact = dimensionedRoadnames[item.roadnameDrawing];
    if (exact && /^119-[abc]$/.test(item.roadnameDrawing)) {
      const vertical = item.roadnameDrawing === "119-c";
      const width = (item.roadLength ?? (vertical ? exact.height : exact.width) / (exact.height / 195)) * scale;
      const height = 195 * scale;
      const mid = y - Math.round(62.5 * scale);
      const bounds = { x1: x - width / 2, x2: x + width / 2, y1: mid - height / 2, y2: mid + height / 2 };
      const map = ([px, py]) => vertical
        ? [bounds.x1 + py * width / exact.height, bounds.y2 - px * height / exact.width]
        : [bounds.x1 + px * width / exact.width, bounds.y1 + py * height / exact.height];
      const paths = exact.paths.map(commands => contourPath(commands, map));
      const h = height / (vertical ? exact.width : exact.height);
      const lines = [];
      if (exact.stroke) {
        const chars = cellText(place), offsets = spacingOffsets(chars);
        const pitch = width * 0.75 / Math.max(4, chars.length);
        chars.forEach((char, index) => {
          const charX = x + offsets[index] + (index - (chars.length - 1) / 2) * (pitch + (item.spacing ?? 0) * scale);
          lines.push(textLine(japanese, [char], charX, mid, 180 * h, "国", {
            centered: true, mixedLatin: latin, maxWidth: pitch * 0.9 * Math.max(1, (char.width ?? 100) / 100),
            maxHeight: 180 * h * Math.max(1, glyphHeightScale(char)),
            textWeight: item.textWeight,
          }));
        });
      } else if (vertical) {
        const chars = cellText(place), offsets = spacingOffsets(chars);
        const step = Math.min(130 * width / 800, 490 * width / 800 / Math.max(1, chars.length - 1));
        chars.forEach((char, i) => {
          const charX = x + offsets[i] + (i - (chars.length - 1) / 2) * step;
          const ink = textLine(japanese, [char], charX, mid, 100 * h, "国", { centered: true, mixedLatin: latin, textWeight: item.textWeight });
          if (ink) lines.push({ ...ink, transform: `rotate(-90 ${charX} ${mid})` });
        });
      } else {
        const textWidth = width * 490 / 800;
        const nameX = x - (item.roadnameDrawing === "119-a" ? width * 35 / 800 : 0);
        lines.push(textLine(japanese, place, nameX, bounds.y1 + 40 * h, 100 * h, "国",
          { fromTop: true, mixedLatin: latin, placeName: true, spacing: item.spacing, maxWidth: textWidth, textWeight: item.textWeight }));
        lines.push(textLine(latin, roman, nameX, bounds.y1 + 150 * h, 50 * h, "H", { fromTop: true, maxWidth: textWidth, textWeight: item.textWeight }));
      }
      return { lines: lines.filter(Boolean), bounds, box: moved(bounds, dx, dy), unsupported, visible: true,
        badge: { kind, bounds, tips, scale, minimumWidth: height * 0.8, exactPaths: paths, layoutRim: (exact.stroke ?? 0) * h } };
    }
    const panel = roadNamePanel(scale, tips, item.roadFlatMargin ?? defaultRoadFlatMargin);
    const name = textLine(japanese, place, x + panel.textShift, y - 8 * scale, 118 * scale, "国",
      { mixedLatin: latin, placeName: true, spacing: item.spacing, textWeight: item.textWeight });
    const nameWidth = name ? name.box.x2 - name.box.x1 : 0;
    const minimumWidth = Math.max(130 * scale, nameWidth / 2 + panel.textPadding);
    const defaultHalfWidth = Math.max(310 * scale, nameWidth / 2 + 105 * scale);
    const halfWidth = Math.max(minimumWidth, item.roadLength ? item.roadLength * scale / 2 : defaultHalfWidth);
    const bounds = { x1: x - halfWidth, y1: y - 160 * scale, x2: x + halfWidth, y2: y + 35 * scale };
    const drawing = drawnRoadname(drawingRoadnames["advance-roadname"], bounds, tips, panel.flatInset - panel.rim);
    return { lines: name ? [name] : [], bounds, box: moved(bounds, dx, dy), unsupported, visible: true,
      badge: { kind, x, y, scale, bounds, minimumWidth, tips, panel, drawing } };
  }
  if (kind === "text" && item.verticalPlace) {
    const chars = cellText(place), offsets = spacingOffsets(chars);
    const height = Math.min(guidanceTextHeight * scale, 400 / Math.max(chars.length, 1));
    const step = height * 1.3;
    const lines = chars.map((char, i) => textLine(japanese, [char], x, y + offsets[i] + (i - (chars.length - 1) / 2) * step, height, "国",
      { centered: true, mixedLatin: placeLatin, digitFace: distanceDigitFace(item, place, distanceFont),
        width: (item.japaneseWidthScale ?? 100) / 100, textWeight: item.textWeight }));
    const ink = lines.filter(Boolean);
    const raw = combine(ink.map(part => part.box)) ?? { x1: x - 50, x2: x + 50, y1: y - 50, y2: y + 50 };
    const width = (item.widthScale ?? 100) / 100;
    const bounds = { ...raw, x1: x + (raw.x1 - x) * width, x2: x + (raw.x2 - x) * width };
    return { lines: ink, bounds, box: moved(bounds, dx, dy), unsupported, visible: ink.length > 0,
      textTransform: width === 1 ? null : `translate(${x} 0) scale(${width} 1) translate(${-x} 0)` };
  }
  const placeLine = textLine(japanese, place, x, y, guidanceTextHeight * scale, "国",
    { mixedLatin: placeLatin, digitFace: distanceDigitFace(item, place, distanceFont), placeName: true,
      spacing: item.spacing, width: (item.japaneseWidthScale ?? 100) / 100,
      fromTop: Boolean(item.landmarkWidth), maxWidth: item.landmarkWidth ?? Infinity, textWeight: item.textWeight });
  const gap = (item.lineGap ?? defaultLineGap) * scale;
  const romanWidth = (item.romanWidthScale ?? 100) / 100;
  const romanHeight = guidanceTextHeight / 2;
  const digitFace = distanceDigitFace(item, roman, distanceFont, kind === "distance" && item.distanceDigits !== false);
  const romanLine = kind === "distance" ? textLine(latin, roman, x, y, 155 * scale, "0", {
    digitFace, textWeight: item.textWeight,
  })
    : placeLine ? textLine(latin, roman, x, placeLine.box.y2 + gap, romanHeight * scale, "H", {
      digitFace, fromTop: true, width: romanWidth, maxWidth: item.romanWidthScale == null ? placeLine.box.x2 - placeLine.box.x1 : Infinity,
      textWeight: item.textWeight,
    })
      : textLine(latin, roman, x, y + (defaultLineGap + romanHeight) * scale, romanHeight * scale, "H", { digitFace, width: romanWidth, textWeight: item.textWeight });
  const lines = [placeLine, romanLine].filter(Boolean);
  const rawBounds = combine(lines.map(item => item.box)) ?? { x1: x - 85, y1: y - 80, x2: x + 85, y2: y + 80 };
  const widthScale = item.widthScale / 100 || 1;
  const bounds = { ...rawBounds, x1: x + (rawBounds.x1 - x) * widthScale, x2: x + (rawBounds.x2 - x) * widthScale };
  return { lines, bounds, box: moved(bounds, dx, dy), unsupported, visible: lines.length > 0, romanWidthLimited: romanLine?.widthLimited,
    textTransform: widthScale === 1 ? null : `translate(${x} 0) scale(${widthScale} 1) translate(${-x} 0)` };
}

function roadNamePanel(scale, tips, margin) {
  const height = 195 * scale, rim = shieldBorderWidth * scale;
  const flatInset = rim + margin * scale;
  const shoulder = height * 0.47 + 4 * scale;
  const left = tips === "right" ? flatInset : shoulder;
  const right = tips === "left" ? flatInset : shoulder;
  return { rim, flatInset, shoulder, inset: rim + defaultRoadFlatMargin * scale,
    tipInset: height * 0.355 + 4 * scale,
    textShift: (left - right) / 2, textPadding: (left + right) / 2 + 12 * scale };
}

function roadNameOutline({ x1, x2, y1, y2 }, tips, inset, shoulder, tipInset, flatInset = inset) {
  const top = y1 + inset, bottom = y2 - inset, mid = (y1 + y2) / 2;
  const left = tips === "right" ? [[x1 + flatInset, top]] : [[x1 + tipInset, mid], [x1 + shoulder, top]];
  const right = tips === "left" ? [[x2 - flatInset, top], [x2 - flatInset, bottom]]
    : [[x2 - shoulder, top], [x2 - tipInset, mid], [x2 - shoulder, bottom]];
  return [...left, ...right, [x1 + (tips === "right" ? flatInset : shoulder), bottom]];
}

function drawnRoadname(source, { x1, x2, y1, y2 }, tips, flatMargin) {
  const rim = shieldBorderWidth * (y2 - y1) / 300;
  const innerWidth = x2 - x1 - 2 * rim;
  const verticalScale = (y2 - y1 - 2 * rim) / (source.bottom - source.top);
  const shoulderScale = Math.min(verticalScale, innerWidth * 0.4 /
    (source.leftShoulder - source.left + source.right - source.rightShoulder));
  const left = x1 + rim, right = x2 - rim;
  const leftShoulder = left + (source.leftShoulder - source.left) * shoulderScale;
  const rightShoulder = right - (source.right - source.rightShoulder) * shoulderScale;
  const transform = ([x, y]) => {
    let px = leftShoulder + (x - source.leftShoulder) * (rightShoulder - leftShoulder) /
      (source.rightShoulder - source.leftShoulder);
    if (x < source.leftShoulder) px = left + (x - source.left) * shoulderScale;
    if (x > source.rightShoulder) px = right + (x - source.right) * shoulderScale;
    return [px, y1 + rim + (y - source.top) * verticalScale];
  };
  const paths = source.paths.map((commands, index) => {
    if (tips === "both") return contourPath(commands, transform);
    const isInner = index === 1;
    const [flatTop, flatBottom] = [commands[6].at(-1), commands[0][2]].map(y => transform([source.left, y])[1]);
    const inset = isInner ? Math.min(innerWidth * 0.4, rim + flatMargin) : 0;
    if (tips === "right") {
      const x = left + inset;
      return `M${x} ${flatBottom} L${x} ${flatTop} L${transform(commands[7].slice(-2)).join(" ")} `
        + contourPath(commands.slice(8, 14), transform) + " Z";
    }
    const x = right - inset;
    return contourPath(commands.slice(0, 7), transform) + ` L${x} ${flatTop} L${x} ${flatBottom} Z`;
  });
  return { paths, rim };
}

export function geometryFor(item, japanese, latin, linkedBridgeSpan, distanceFont, lookupLatinFont) {
  const geometry = baseGeometryFor(item, japanese, latin, linkedBridgeSpan, distanceFont, lookupLatinFont);
  const { x, y, dx, dy, figureScale: scale = 1 } = item;
  if (geometry.expressway) {
    const world = ({ x1, y1, x2, y2 }) => ({ x1: x + (x1 - x) * scale + dx, x2: x + (x2 - x) * scale + dx,
      y1: y + (y1 - y) * scale + dy, y2: y + (y2 - y) * scale + dy });
    geometry.expresswayWorld = { interior: world(geometry.expressway.interior), parts: Object.fromEntries(
      Object.entries(geometry.expressway.parts).map(([key, part]) => [key, world(textBoxBounds(part.box))])) };
  }
  if (item.kind === "roadname" || item.kind === "bridge") {
    const { badge } = geometry;
    const { x1, x2, y1, y2 } = geometry.bounds;
    const defaultAngle = badge ? 0 : bridgeDefaults.angle;
    const shapeScale = (badge?.scale ?? geometry.bridge.scale) * scale;
    const mid = (y1 + y2) / 2, angle = item.roadAngle ?? defaultAngle;
    const cos = Math.cos(angle * Math.PI / 180), sin = Math.sin(angle * Math.PI / 180);
    const point = ([px, py]) => [
      x + ((px - x) * cos - (py - mid) * sin) * scale,
      y + (mid - y + (px - x) * sin + (py - mid) * cos) * scale,
    ];
    const outline = (badge ? roadNameOutline(badge.bounds, badge.tips, 0, (y2 - y1) * 0.285, 0)
      : [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]).map(point);
    const xs = outline.map(([px]) => px), ys = outline.map(([, py]) => py);
    const bounds = { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
    const ends = [[x1, mid], [x2, mid]].map(edge => {
      const [px, py] = point(edge);
      return [px + dx, py + dy];
    });
    const roadCaps = geometry.bridge && [-1, 1].map((direction, index) => {
      const px = index ? x2 : x1;
      const halfWidth = geometry.bridge.width / 2;
      return roadCap([point([px, mid - halfWidth]), point([px, mid + halfWidth])]
        .map(([a, b]) => [a + dx, b + dy]), [direction * cos, direction * sin]);
    });
    const figureTransform = (scale === 1 ? "" : ` translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`)
      + (angle ? ` rotate(${angle} ${x} ${mid})` : "");
    return { ...geometry, bounds, box: moved(bounds, dx, dy), figureTransform, roadCaps,
      endShape: {
        ends, scale: shapeScale, defaultAngle, lengthKey: badge ? "roadLength" : "bridgeLength",
        minLength: badge ? badge.minimumWidth * 2 * scale : bridgeDefaults.minLength * shapeScale,
      } };
  }
  if (scale === 1) return geometry;
  const sx = value => x + (value - x) * scale;
  const sy = value => y + (value - y) * scale;
  const { x1, x2, y1, y2 } = geometry.bounds;
  const bounds = { x1: sx(x1), x2: sx(x2), y1: sy(y1), y2: sy(y2) };
  const result = { ...geometry, bounds, box: moved(bounds, dx, dy),
    figureTransform: ` translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})` };
  if (geometry.shield) {
    result.shield = { ...geometry.shield, padding: geometry.shield.padding * scale,
      points: geometry.shield.points.map(([px, py]) => [sx(px - dx) + dx, sy(py - dy) + dy]) };
  }
  return result;
}

function roundedContains(box, height, inset, radius, width = board.width) {
  const right = width - inset;
  const bottom = height - inset;
  if (box.x1 < inset || box.x2 > right || box.y1 < inset || box.y2 > bottom) return false;
  const x = Math.max(inset + radius - box.x1, box.x2 - (right - radius), 0);
  const y = Math.max(inset + radius - box.y1, box.y2 - (bottom - radius), 0);
  return x * x + y * y <= radius * radius;
}

export function onBoard(box, height, width = board.width) {
  // A rotation of exactly 90° can leave a floating-point residue at the edges.
  const epsilon = 1e-7;
  return box.x1 >= -epsilon && box.y1 >= -epsilon && box.x2 <= width + epsilon && box.y2 <= height + epsilon;
}

export function constrain(bounds, height, dx, dy, width = board.width) {
  const clamp = (number, lower, upper) => lower <= upper
    ? Math.max(lower, Math.min(upper, number))
    : Math.round((lower + upper) / 2);
  const x = clamp(Math.round(dx * 10) / 10, Math.ceil(-bounds.x1 * 10) / 10, Math.floor((width - bounds.x2) * 10) / 10);
  const y = clamp(Math.round(dy * 10) / 10, Math.ceil(-bounds.y1 * 10) / 10, Math.floor((height - bounds.y2) * 10) / 10);
  return { dx: x, dy: y };
}

function boxesOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

// Clip the polygon to the text rectangle. A remaining polygon indicates contact.
export function polygonOverlaps(points, box) {
  for (const [axis, edge, sign] of [[0, box.x1, 1], [0, box.x2, -1], [1, box.y1, 1], [1, box.y2, -1]]) {
    const clipped = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const insideA = (a[axis] - edge) * sign >= 0;
      const insideB = (b[axis] - edge) * sign >= 0;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        const t = (edge - a[axis]) / (b[axis] - a[axis]);
        clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
    }
    points = clipped;
  }
  return points.length > 0;
}

export function ringPath(points) {
  const middle = points.length / 2;
  return [points.slice(0, middle), points.slice(middle)]
    .map(contour => `M ${contour.map(point => point.join(" ")).join(" L ")} Z`).join(" ");
}

export function roadOverlaps(points, spec, box) {
  if (spec?.arrowDrawing) points = spec.arrowDrawing.points;
  if (spec?.ringCenter || spec?.circular?.closed) {
    const { x1, x2, y1, y2 } = box;
    const hole = points.slice(points.length / 2);
    if ([[x1, y1], [x1, y2], [x2, y1], [x2, y2]].every(([x, y]) => insidePolygon(x, y, hole))) return false;
  }
  return polygonOverlaps(points, box);
}

export function warningsFor(key, template, elements, frame) {
  const { box, visible, unsupported, shield } = elements[key];
  const warnings = [];
  if (unsupported.length) warnings.push(`書体に含まれない文字があります（${unsupported.join("、")}）。`);
  if (!visible) return warnings.join(" ");
  const halfStroke = (frame.strokeWidth ?? 0) / 2;
  const others = Object.entries(elements).filter(([other, element]) => other !== key && element.visible);
  if (!onBoard(box, template.height, template.width)) warnings.push("板面からはみ出しています。");
  if (!template.transparent &&
      !roundedContains(box, template.height, frame.inset + halfStroke, Math.max(0, frame.radius - halfStroke), template.width)) {
    warnings.push("縁線に接しているか、外側にあります。");
  }
  if (!shield && template.arrows.some((points, index) => !template.hiddenArrows?.[index] &&
    roadOverlaps(points, template.arrowSpecs?.[index], box))) warnings.push("矢印と重なっています。");
  if (others.some(([, element]) => {
    if (!element.shield) return false;
    const { points, padding } = element.shield;
    return polygonOverlaps(points, { x1: box.x1 - padding, y1: box.y1 - padding, x2: box.x2 + padding, y2: box.y2 + padding });
  })) warnings.push("路線マークと重なっています。");
  if (others.some(([, element]) => !element.shield && boxesOverlap(box, element.box))) {
    warnings.push("ほかの文字と重なっています。");
  }
  return warnings.join(" ");
}

function bridgeGeometry(x, y, length, width, scale) {
  const end = length / 2 - Math.min(52 * scale, length / 8);
  const middle = end - Math.min(65 * scale, end * 0.45);
  const side = width / 2 + 36 * scale;
  const flare = side + 58 * scale;
  const rail = `M ${-end} ${flare} L ${-middle} ${side} L ${middle} ${side} L ${end} ${flare}`;
  const railStroke = 22 * scale;
  return { x, y, length, width, end, side, rail, railStroke, scale, radius: flare + railStroke / 2 };
}

function bridgeArt({ x, y, length, width, end, side, rail, railStroke }, blue, white) {
  const line = (mirrored = false) => svgNode("path", {
    d: rail, fill: "none", stroke: white, "stroke-width": railStroke, "stroke-linecap": "round", "stroke-linejoin": "round",
    ...(mirrored ? { transform: "scale(1 -1)" } : {}),
  });
  return svgNode("g", { transform: `translate(${x} ${y})` }, [
    svgNode("rect", { x: -end, y: -side, width: end * 2, height: side * 2, fill: blue }),
    svgNode("rect", { x: -length / 2, y: -width / 2, width: length, height: width, fill: white }),
    line(), line(true),
  ]);
}

function roadCap([a, b], outward) {
  const across = [b[0] - a[0], b[1] - a[1]];
  const width = Math.hypot(...across);
  return { center: a.map((value, i) => (value + b[i]) / 2), across: across.map(value => value / width), width, outward };
}

function roadJointPaths(template, items, elements, order) {
  const caps = items.flatMap(item => (elements[item.id].roadCaps || []).map(cap => ({ ...cap, layer: order.get(item.id) })));
  template.arrows.forEach((points, index) => {
    const spec = template.arrowSpecs?.[index];
    const layer = order.get(`arrow-${index}`);
    if (!spec || spec.landmarkArrow || layer === undefined || template.hiddenArrows?.[index]) return;
    const addCap = ([a, b], outward) => {
      const cap = roadCap([points[a], points[b]], outward);
      if (spec.roadStyle === "striped") {
        const { head, tail } = arrowEnds(points, spec);
        const length = Math.hypot(head[0] - tail[0], head[1] - tail[1]);
        cap.inkLength = stripePattern(length, cap.width).dash;
      }
      caps.push({ ...cap, layer });
    };
    if (spec.tailIndices && spec.roadArrows !== "start" && spec.roadArrows !== "both") {
      addCap(spec.tailIndices, spec.capDirections?.tail ?? spec.tail);
    }
    if (spec.road && spec.head && spec.roadArrows !== "end" && spec.roadArrows !== "both") {
      addCap(spec.headPointIndices ?? spec.headIndices.slice(1), spec.capDirections?.head ?? spec.head);
    }
  });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const joints = new Map();
  for (let i = 0; i < caps.length; i++) {
    const first = caps[i];
    for (let j = i + 1; j < caps.length; j++) {
      const second = caps[j];
      const gap = first.center.map((value, axis) => value - second.center[axis]);
      if (Math.hypot(...gap) > roadJointTolerance || dot(first.outward, second.outward) > -0.999) continue;
      const radius = Math.min(first.width, second.width) / 2;
      const side = (cap, direction) => {
        const overlap = Math.min(radius, 6, cap.inkLength ?? Infinity);
        return cap.center.map((value, axis) =>
          value - cap.outward[axis] * overlap + cap.across[axis] * radius * direction);
      };
      const opposite = dot(first.across, second.across) < 0 ? -1 : 1;
      const corners = [side(first, -1), side(first, 1), side(second, opposite), side(second, -opposite)];
      const layer = Math.max(first.layer, second.layer);
      if (!joints.has(layer)) joints.set(layer, []);
      joints.get(layer).push(`M ${corners.map(point => point.join(" ")).join(" L ")} Z`);
    }
  }
  return joints;
}

function roadPaintOrder(template, includeHidden = false) {
  const ordinary = [], striped = [], overpasses = [];
  template.arrows.forEach((_, index) => {
    if (template.arrowSpecs?.[index]?.replacement) return;
    if (includeHidden ? template.deletedArrows?.[index] : template.hiddenArrows?.[index]) return;
    const style = template.arrowSpecs?.[index]?.roadStyle;
    const group = style === "overpass" ? overpasses : style === "striped" ? striped : ordinary;
    group.push(index);
  });
  return [ordinary, striped, overpasses];
}

export function signLayerOrder(template, items) {
  const defaults = [...roadPaintOrder(template, true).flat().map(index => `arrow-${index}`), ...items.map(item => item.id)];
  if (!template.layerOrder?.length) return defaults;
  const available = new Set(defaults);
  const order = template.layerOrder.filter(id => available.has(id));
  const known = new Set(order);
  let before = null;
  for (let i = defaults.length - 1; i >= 0; i--) {
    const id = defaults[i];
    if (!known.has(id)) order.splice(before === null ? order.length : order.indexOf(before), 0, id);
    before = id;
  }
  return order;
}

function stripePattern(length, width) {
  const gapRatio = 0.375;
  const count = Math.max(1, Math.round(length / (width * 1.4) + gapRatio));
  const period = length / (count - gapRatio);
  return { dash: period * (1 - gapRatio), gap: period * gapRatio };
}

function specialRoadArt(points, spec, blue, white) {
  const { head, tail } = arrowEnds(points, spec);
  const [a, b] = [points[1], points.at(-1)];
  const width = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const polygon = points.map(point => point.join(",")).join(" ");
  if (spec.roadStyle === "overpass") {
    const rim = spec.overpassRim ?? width * 0.35;
    const normal = a.map((value, i) => (value - b[i]) / width);
    const edge = [a, points[2], points.at(-2), b].map((point, index) =>
      point.map((value, i) => value + normal[i] * rim * (index < 2 ? 1 : -1)).join(",")).join(" ");
    return svgNode("g", {}, [svgNode("polygon", { points: edge, fill: blue }), svgNode("polygon", { points: polygon, fill: white })]);
  }
  const length = Math.hypot(head[0] - tail[0], head[1] - tail[1]);
  const { dash, gap } = stripePattern(length, width);
  return svgNode("g", {}, [
    svgNode("polygon", { points: polygon, fill: blue }),
    svgNode("line", { x1: tail[0], y1: tail[1], x2: head[0], y2: head[1], stroke: white,
      "stroke-width": width, "stroke-linecap": "butt", "stroke-dasharray": `${dash} ${gap}` }),
  ]);
}

const rectDimensions = ({ x1, y1, x2, y2 }) => ({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 });

function textBoxArt(item, { bounds, border, outer, gap }, blue, white, radius = 0) {
  const rectangle = (offset, fill, stroke, width, rounded) => {
    const b = outsetBox(bounds, offset - width / 2);
    return svgNode("rect", { ...rectDimensions(b), fill, stroke: width ? stroke : "none", "stroke-width": width,
      ...(rounded ? { rx: rounded } : {}) });
  };
  const fill = item.boxFillMode === "transparent" ? "none" : item.boxFillMode === "custom" ? item.boxFillColor ?? blue : blue;
  const inner = rectangle(0, fill, item.boxBorderColor ?? white, border, radius);
  return outer ? [rectangle(outer + gap, "none", item.boxOuterColor ?? white, outer), inner] : [inner];
}

export function defaultItemTextColor(kind, blue, onRoadnameBase = false) {
  if (kind === "roadname" || (kind !== "textbox" && kind !== "expressway" && onRoadnameBase)) return blue;
  return /^#fff(?:fff)?$/i.test(blue) ? board.blue : board.white;
}

export function drawSign(template, items, elements, frame = frames.line, idPrefix = "") {
  const { height, width = board.width, blue = board.blue } = template;
  const whiteBoard = /^#fff(?:fff)?$/i.test(blue);
  const white = whiteBoard ? board.blue : board.white;
  const landmarkModule = template.capsuleModule ?? template.rectangularLandmarkModule;
  const { inset, radius, strokeWidth = 0, whiteOutside = false } =
    !frame.whiteOutside && template.lineFrame ? template.lineFrame : frame;
  const clipId = `${idPrefix}board-clip`;
  const clip = svgNode("clipPath", { id: clipId }, [
    svgNode("rect", { width, height, rx: template.capsuleModule ? height / 2 : 0 }),
  ]);
  const defs = svgNode("defs", {}, [clip]);
  const frameRect = { x: inset, y: inset, width: width - 2 * inset, height: height - 2 * inset, rx: radius };
  const order = signLayerOrder(template, items);
  const itemById = new Map(items.map(item => [item.id, item]));
  const painted = svgNode("g", { "clip-path": `url(#${clipId})`, fill: white }, template.transparent ? [] : [
    svgNode("rect", { width, height, fill: !landmarkModule && !template.landmarkFrame && whiteOutside ? white : blue }),
    landmarkModule ? svgNode("rect", {
      x: 0.125 * landmarkModule, y: 0.125 * landmarkModule,
      width: width - 0.25 * landmarkModule, height: height - 0.25 * landmarkModule,
      rx: template.capsuleModule ? height / 2 - 0.125 * landmarkModule : 0.08 * landmarkModule,
      fill: "none", stroke: white, "stroke-width": 0.05 * landmarkModule,
    }) : template.landmarkFrame ? svgNode("rect", {
      x: 1.25 * template.landmarkFrame, y: 1.25 * template.landmarkFrame,
      width: width - 2.5 * template.landmarkFrame, height: height - 2.5 * template.landmarkFrame,
      rx: template.landmarkFrame, fill: "none", stroke: white, "stroke-width": template.landmarkFrame / 2,
    }) : whiteOutside && template.innerFrame && width === template.drawingWidth && height === template.drawingHeight
      ? svgNode("path", { d: contourPath(template.innerFrame), fill: blue })
      : svgNode("rect", whiteOutside
      ? { ...frameRect, fill: blue }
      : { ...frameRect, fill: "none", stroke: white, "stroke-width": strokeWidth }),
  ]);
  if (template.plateArtwork) {
    const colors = [white, blue, template.plateColor];
    painted.append(...template.plateArtwork.map((commands, index) =>
      svgNode("path", { d: contourPath(commands), fill: colors[index] })));
  }
  if (template.roadnameBase) {
    painted.append(...template.roadnameBase.map((commands, index) =>
      svgNode("path", { d: contourPath(commands), fill: index === 1 ? blue : white })));
  }
  const roadLayers = new Map(order.map((id, i) => [id, i]));
  const joints = roadJointPaths(template, items.filter(item => !item.hidden), elements, roadLayers);
  const coverRoadJoints = layer => {
    const paths = joints.get(layer);
    if (paths) painted.append(svgNode("g", {}, [svgNode("path", { d: paths.join(" "), fill: white })]));
  };
  for (const [position, id] of order.entries()) {
    const item = itemById.get(id);
    if (!item) {
      const index = Number(id.slice(6));
      if (template.hiddenArrows?.[index]) continue;
      const points = template.arrows[index], spec = template.arrowSpecs?.[index];
      const contour = spec?.contourPaths && (spec.arrowDrawing ?? drawContours(spec.contourPaths));
      const art = contour ? svgNode("path", { d: contour.d, fill: spec.contourColor === "blue" ? blue : white, "fill-rule": "evenodd" })
        : spec?.roadStyle ? specialRoadArt(points, spec, blue, white)
        : spec?.arrowDrawing ? svgNode("path", { d: spec.arrowDrawing.d })
        : spec?.layoutOutline ? svgNode("path", { d: contourPath(spec.layoutOutline) })
        : spec?.outline ? svgNode("path", { d: contourPath(spec.outline) })
        : spec?.circular ? svgNode("path", { d: arcRoadOutline(spec.circular, "none").d })
        : spec?.curved ? svgNode("path", { d: curvedRoadPath(points) })
        : svgNode("polygon", { points: points.map(point => point.join(",")).join(" ") });
      painted.append(art);
      coverRoadJoints(position);
      continue;
    }
    const { lines, shield, badge, bridge, textBox, expressway, image, imageClip, visible, textTransform, noEntryTransform, figureTransform = "" } = elements[item.id];
    if (item.hidden || !visible) continue;
    const group = svgNode("g", { transform: `translate(${item.dx} ${item.dy})${figureTransform}` });
    if (image) {
      if (imageClip) {
        const id = `${idPrefix}image-clip-${item.id}`;
        defs.append(svgNode("clipPath", { id }, [svgNode("rect", rectDimensions(imageClip))]));
        group.append(svgNode("image", { ...image, "clip-path": `url(#${id})` }));
      } else group.append(svgNode("image", image));
    }
    if (bridge) group.append(bridgeArt(bridge, blue, white));
    if (textBox) group.append(...textBoxArt(item, textBox, blue, white));
    if (expressway) {
      const { bounds, interior, stroke, parts } = expressway;
      const id = `${idPrefix}expressway-clip-${item.id}`;
      const green = expresswayPanel.color;
      defs.append(svgNode("clipPath", { id }, [svgNode("rect", rectDimensions(interior))]));
      group.append(svgNode("rect", { ...rectDimensions(outsetBox(bounds, -stroke / 2)), fill: item.badgeBackground ?? green, stroke: white, "stroke-width": stroke }));
      const boxes = svgNode("g", { "clip-path": `url(#${id})` });
      for (const { style, box, ink, rounded } of Object.values(parts)) {
        if (style.boxFillMode !== "transparent" || box.border || box.outer) boxes.append(...textBoxArt(style, box, green, white, rounded));
        if (ink) boxes.append(svgNode("path", { d: ink.path, fill: style.boxTextColor ?? white }));
      }
      group.append(boxes);
    }
    if (noEntryTransform) {
      group.append(svgNode("g", { transform: noEntryTransform }, [
        svgNode("circle", { cx: 50, cy: 50, r: 48, fill: "#cf252e", stroke: "#ffffff", "stroke-width": 3 }),
        svgNode("rect", { x: 10, y: 40, width: 80, height: 20, fill: "#ffffff" }),
      ]));
    }
    if (shield) {
      const { d, border, borderWidth, transform, clearance = shieldClearance } = shield;
      const art = svgNode("g", transform ? { transform } : {});
      if (border === "inset") {
        art.append(svgNode("path", { d, fill: blue, stroke: blue, "stroke-width": borderWidth + 2 * clearance }));
      }
      const rim = border === "outer" ? { stroke: white, "stroke-width": 2 * borderWidth, "paint-order": "stroke fill" }
        : border === "inset" ? { stroke: white, "stroke-width": borderWidth } : {};
      art.append(svgNode("path", { d, fill: blue, ...rim }));
      group.append(art);
    }
    if (badge?.exactPaths) {
      if (badge.layoutRim) {
        const [outside, inside] = badge.exactPaths;
        group.append(svgNode("path", { d: outside, fill: blue, stroke: white, "stroke-width": 2 * badge.layoutRim, "paint-order": "stroke fill" }),
          svgNode("path", { d: inside, fill: white }));
      } else {
        group.append(...badge.exactPaths.map((d, index) => svgNode("path", { d, fill: index === 1 ? blue : white })));
      }
    } else if (badge?.drawing) {
      const { paths: [outside, inside], rim } = badge.drawing;
      group.append(
        svgNode("path", { d: outside, fill: blue, stroke: white, "stroke-width": 2 * rim, "paint-order": "stroke fill" }),
        svgNode("path", { d: inside, fill: white }),
      );
    }
    const textColor = (textBox ? item.boxTextColor : item.textColor) ??
      defaultItemTextColor(item.kind, blue, Boolean(template.roadnameBase));
    const invertPictogram = whiteBoard && template.invertRoadsidePictogram && item.kind === "roadside";
    const paths = lines.flatMap(({ path, thickPath, thickWidth, weightPaths = [], transform, fill }) => [
      svgNode("path", { d: path, fill: invertPictogram ? (fill === board.blue ? board.white : board.blue) : fill ?? textColor,
        ...(transform ? { transform } : {}), "fill-rule": elements[item.id].evenOdd ? "evenodd" : "nonzero" }),
      ...(thickPath ? [svgNode("path", { d: thickPath, fill: "none", stroke: fill ?? textColor,
        "stroke-width": thickWidth, "stroke-linejoin": "round", "stroke-linecap": "round",
        ...(transform ? { transform } : {}) })] : []),
      ...weightPaths.map(({ path: weightPath, width }) => svgNode("path", { d: weightPath, fill: "none", stroke: fill ?? textColor,
        "stroke-width": width, "stroke-linejoin": "round", "stroke-linecap": "round",
        ...(transform ? { transform } : {}) })),
    ]);
    if (textTransform) group.append(svgNode("g", { transform: textTransform }, paths));
    else group.append(...paths);
    painted.append(group);
    coverRoadJoints(position);
  }
  return { defs, painted };
}

