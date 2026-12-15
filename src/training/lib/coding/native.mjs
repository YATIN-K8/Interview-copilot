import { java } from "./native-java.mjs";
import { angular } from "./native-angular.mjs";
export const native = { ...java, ...angular };
export function nativeView(fn) {
  const n = native[fn];
  if (!n) return;
  return {
    language: n.language,
    starter: n.starter,
    detail: n.detail,
    examples: n.tests.slice(0, 2).map(([name]) => [[name], "Passed", ""]),
  };
}
