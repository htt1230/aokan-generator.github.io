// Projects contain only a content identifier. The font bytes stay in IndexedDB.
export const isLocalLatin = key => typeof key === "string" && /^local-[a-f0-9]{64}$/.test(key);

async function fontRequest(mode, operation) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("aokan-latin-fonts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("fonts", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("fonts", mode);
      const request = operation(transaction.objectStore("fonts"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export const listLatinFonts = () => fontRequest("readonly", store => store.getAll());

function parseLatinFont(bytes) {
  const face = window.opentype.parse(bytes);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const missing = [...alphabet].filter(char => {
    const glyph = face.charToGlyph(char);
    const box = glyph.getPath(0, 0, face.unitsPerEm).getBoundingBox();
    return !glyph.index || !(glyph.advanceWidth > 0 && box.x2 > box.x1 && box.y2 > box.y1);
  });
  if (missing.length) throw new RangeError("不足している英数字：" + missing.join(""));
  face.getPath("E5 Sapporo 123", 0, 0, 100);
  return face;
}

export async function loadLatinFont(record) {
  return parseLatinFont(await record.file.arrayBuffer());
}

export async function registerLatinFont(file) {
  const bytes = await file.arrayBuffer();
  const face = parseLatinFont(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const id = "local-" + Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  const names = face.names.fullName ?? face.names.fontFamily;
  const name = names?.ja || names?.en || file.name;
  const record = { id, name, file };
  await fontRequest("readwrite", store => store.put(record));
  return { ...record, face };
}
