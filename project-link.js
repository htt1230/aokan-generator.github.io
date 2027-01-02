const prefix = "#aokan1=";
export const isProjectLink = hash => hash.startsWith(prefix);
const maxBytes = 16 * 1024 * 1024;

export function projectFile(state) {
  return {
    format: "aokan-generator-project",
    version: 1,
    exportedAt: new Date().toISOString(),
    document: structuredClone(state),
  };
}

export async function projectUrl(base, project) {
  const data = new Blob([JSON.stringify(project)]);
  if (data.size > maxBytes) throw new RangeError("Project too large");
  const compressed = data.stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  const url = new URL(base);
  url.hash = prefix + btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return url.href;
}

export async function readProjectLink(hash) {
  if (!isProjectLink(hash)) return null;
  const payload = hash.slice(prefix.length);
  if (payload.length > maxBytes * 1.4 || !/^[A-Za-z0-9_-]+$/.test(payload)) {
    throw new Error("Invalid project link");
  }
  const binary = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new RangeError("Project too large");
    chunks.push(chunk);
  }
  const project = JSON.parse(await new Blob(chunks).text());
  if (project.format !== "aokan-generator-project" || project.version !== 1 ||
      typeof project.document?.id !== "string" || !project.document.layouts) {
    throw new Error("Unsupported project");
  }
  return project.document;
}
