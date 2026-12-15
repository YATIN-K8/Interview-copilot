function equal(x, y, depth = 0) {
  if (depth > 32) return false;
  if (x === y) return true;
  if (typeof y === "number" && typeof x === "number" && !Number.isInteger(y))
    return (
      Number.isFinite(x) && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y))
    );
  if (
    !x ||
    !y ||
    typeof x !== "object" ||
    typeof y !== "object" ||
    Array.isArray(x) !== Array.isArray(y)
  )
    return false;
  return (
    Object.keys(x).length === Object.keys(y).length &&
    Object.keys(y).every(
      (k) => Object.hasOwn(x, k) && equal(x[k], y[k], depth + 1),
    )
  );
}
function sorted(a, inner = false) {
  return a
    .map((v) => JSON.stringify(inner && Array.isArray(v) ? [...v].sort() : v))
    .sort();
}
export function matches(p, actual, expected, args) {
  if (p.check === "supersequence")
    return (
      typeof actual === "string" &&
      actual.length === expected.length &&
      args.every((word) => {
        let i = 0;
        for (const char of actual) if (word[i] === char) i++;
        return i === word.length;
      })
    );
  if (p.check === "compact")
    return equal(actual, [expected, [...new Set(args[0])]]);
  if (p.check === "tour" && expected !== null) {
    const n = args[0];
    return (
      Array.isArray(actual) &&
      actual.length === n * n &&
      actual.every((r, i) => {
        if (
          !Array.isArray(r) ||
          r.length !== 2 ||
          !r.every((v) => Number.isInteger(v) && v >= 0 && v < n)
        )
          return false;
        return (
          !i ||
          Math.abs((r[0] - actual[i - 1][0]) * (r[1] - actual[i - 1][1])) === 2
        );
      }) &&
      new Set(actual.map((r) => r.join())).size === n * n
    );
  }
  if (p.fn === "twoSum" || p.check === "set" || p.check === "groups")
    return (
      Array.isArray(actual) &&
      equal(
        sorted(actual, p.check === "groups"),
        sorted(expected, p.check === "groups"),
      )
    );
  return equal(actual, expected);
}
