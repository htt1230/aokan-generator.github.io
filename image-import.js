const maxInputBytes = 24 * 1024 * 1024;
const maxEmbeddedLength = 750_000;
const maxImageSide = 1800;

export async function readBoardImage(file) {
  const isSupported = /^image\/(?:png|jpe?g|webp|svg\+xml)$/i.test(file.type) ||
    ((!file.type || file.type === "application/octet-stream") && /\.(?:png|jpe?g|webp|svg)$/i.test(file.name));
  if (!isSupported) throw new Error("PNG、JPEG、WebP、SVGの画像を選んでください。");
  if (file.size > maxInputBytes) throw new Error("24 MB以下の画像を選んでください。");

  const url = URL.createObjectURL(file);
  try {
    const source = new Image();
    source.src = url;
    try { await source.decode(); }
    catch { throw new Error("画像を読み込めませんでした。ファイルの形式を確認してください。"); }
    const width = source.naturalWidth, height = source.naturalHeight;
    if (!width || !height) throw new Error("画像の寸法を取得できませんでした。");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    let scale = Math.min(1, maxImageSide / Math.max(width, height));
    for (let attempt = 0; attempt < 8; attempt++, scale *= 0.76) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      let image = canvas.toDataURL("image/png");
      if (image.length > maxEmbeddedLength) image = canvas.toDataURL("image/webp", 0.9);
      if (image.startsWith("data:image/") && image.length <= maxEmbeddedLength) {
        return { image, imageWidth: width, imageHeight: height, title: file.name || "貼り付け画像" };
      }
    }
    throw new Error("画像を保存できる大きさに変換できませんでした。");
  } finally {
    URL.revokeObjectURL(url);
  }
}
