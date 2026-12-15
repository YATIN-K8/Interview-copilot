/** Same outer brace span as a greedy object match, with linear scans on malformed model output. */
export function objectSpan(text: string) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : null;
}
