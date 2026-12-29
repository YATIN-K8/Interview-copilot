import type { jsPDF } from "jspdf";

// Preserve the rendered report (including images) and position searchable
// text over the original lines. Cut pages only between text lines.
export function renderReportPages(pdf: jsPDF, root: HTMLElement, canvas: HTMLCanvasElement) {
  const bounds = root.getBoundingClientRect();
  const scale = canvas.width / bounds.width;
  const mm = 190 / canvas.width;
  const lines: { x: number; top: number; bottom: number; text: string }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.textContent;
    if (!value?.trim() || node.parentElement?.closest("svg, .sr-only, [aria-hidden=true]")) continue;
    for (const match of value.matchAll(/\S+/gu)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.left < bounds.left || rect.right > bounds.right + 1) continue;
      lines.push({ x: (rect.left - bounds.left) * scale,
        top: (rect.top - bounds.top) * scale, bottom: (rect.bottom - bounds.top) * scale,
        text: match[0].replace(/[‐‑–—]/g, "-").replace(/[’‘]/g, "'").replace(/[“”]/g, '"') });
    }
  }
  const page = document.createElement("canvas");
  page.width = canvas.width;
  const limit = Math.floor(277 / mm);
  for (let start = 0; start < canvas.height;) {
    let end = Math.min(start + limit, canvas.height);
    if (end < canvas.height) {
      const crossing = lines.filter(l => l.top < end && l.bottom > end);
      for (const line of crossing) if (line.top > start + limit / 2) end = Math.min(end, Math.floor(line.top));
    }
    page.height = end - start;
    page.getContext("2d")!.drawImage(canvas, 0, -start);
    if (start) pdf.addPage();
    pdf.addImage(page, "JPEG", 10, 10, 190, page.height * mm);
    for (const line of lines) {
      if (line.top < start || line.top >= end) continue;
      const height = (line.bottom - line.top) * mm;
      pdf.setFontSize(height * 2.35);
      pdf.text(line.text, 10 + line.x * mm, 10 + (line.top - start) * mm + height * 0.8,
        { renderingMode: "invisible" });
    }
    start = end;
  }
}
