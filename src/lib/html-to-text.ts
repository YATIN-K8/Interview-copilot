import { parse, type DefaultTreeAdapterMap } from "parse5";

const ignored = new Set(["script", "style", "noscript", "svg", "img", "video",
  "audio", "iframe", "nav", "footer", "header", "template"]);

/** Extract job text in document order without recursion or executing markup. */
export function htmlToText(html: string): string {
  type Item = { node: DefaultTreeAdapterMap["node"]; flags: number };
  const stack: Item[] = [{ node: parse(html), flags: 0 }];
  const sections: string[][] = [[], [], [], []];
  while (stack.length) {
    const item = stack.pop()!;
    const node = item.node;
    let flags = item.flags;
    if ("tagName" in node) {
      if (ignored.has(node.tagName)) continue;
      if (node.tagName === "main") flags |= 1;
      if (node.tagName === "article") flags |= 2;
      if (node.attrs.some(a => a.name === "role" && a.value === "main")) flags |= 4;
      if (node.tagName === "body") flags |= 8;
    }
    if ("value" in node && node.nodeName === "#text") {
      sections.forEach((section, i) => {
        if (flags & (1 << i)) section.push(node.value);
      });
    } else if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--)
        stack.push({ node: node.childNodes[i], flags });
    }
  }
  return sections.map(parts => parts.join("").trim()).find(Boolean)
    ?.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") ?? "";
}
