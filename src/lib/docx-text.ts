import mammoth from "mammoth";
import { htmlToText } from "./html-to-text";

// A Word paragraph may contain an entire resume separated by soft breaks.
// Mammoth's plain-text extractor drops those breaks. Keep structure without
// rendering markup or fetching any embedded or linked image.
export async function docxText(buffer: Buffer) {
  const { value } = await mammoth.convertToHtml({ buffer }, {
    convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
  });
  return htmlToText(value.replace(/<br\s*\/?>|<\/(?:p|li|td|th|h[1-6])>/gi, "$&\n"));
}
