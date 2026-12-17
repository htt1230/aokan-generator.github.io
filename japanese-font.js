async function fontFileRequest(mode, request) {
  const database = await new Promise((resolve, reject) => {
    const opening = indexedDB.open("aokan-japanese-fonts", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("fonts", { autoIncrement: true });
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction("fonts", mode);
      const operation = request(transaction.objectStore("fonts"));
      transaction.oncomplete = () => resolve(operation.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const readJapaneseFontFile = id => fontFileRequest("readonly", store => store.get(id));
export const saveJapaneseFontFile = file => fontFileRequest("readwrite", store => store.add(file));
