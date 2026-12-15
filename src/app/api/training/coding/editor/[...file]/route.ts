import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";

const mime = new Map([
  [".css", "text/css"],
  [".js", "text/javascript"],
  [".ttf", "font/ttf"],
  [".woff2", "font/woff2"],
  [".json", "application/json"],
]);
// Serve only the installed editor's static assets. No remote editor scripts.
export async function GET(
  _: Request,
  { params }: { params: Promise<{ file: string[] }> },
) {
  const { file } = await params;
  const type = mime.get(extname(file.at(-1) ?? ""));
  if (!type || !file.every((name) => /^[\w-][\w.-]*$/.test(name)))
    return new Response(null, { status: 404 });
  try {
    const data = await readFile(
      join(process.cwd(), "node_modules/monaco-editor/min/vs", ...file),
    );
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private,max-age=86400",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
