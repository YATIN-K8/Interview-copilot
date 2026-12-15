import { task as t, one } from "./core.mjs";
t(
  0,
  "Pair Sum · Values",
  "Return the two values, not indices, in ascending order. Each case has one valid pair.",
  function pairValues(nums, target) {
    const seen = new Set();
    for (let x of nums) {
      if (seen.has(target - x)) return [x, target - x].sort((a, b) => a - b);
      seen.add(x);
    }
  },
  [
    [[2, 7, 11, 15], 9],
    [[3, 2, 4], 6],
    [[3, 3], 6],
    [[0, -2, 4], -2],
    [[-1, 0, 1], 0],
    [[9, 1, 5, 2], 11],
  ],
);
t(
  1,
  "Anagrams",
  "Ignore ASCII spaces and letter case. Return a boolean.",
  function anagrams(a, b) {
    const key = (s) =>
      s.toLowerCase().replace(/ /g, "").split("").sort().join("");
    return key(a) === key(b);
  },
  [
    ["Listen", "Silent"],
    ["ab", "abb"],
    ["", " "],
    ["Dormitory", "Dirty room"],
    ["aab", "abb"],
    ["ab!", "ab"],
  ],
);
t(
  2,
  "Compact a Sorted Array",
  "Return the new length. The judge also checks the first length elements of the modified array.",
  function compact(nums) {
    let k = 0;
    for (let x of nums) if (!k || nums[k - 1] !== x) nums[k++] = x;
    return k;
  },
  one([1, 1, 2], [1, 2, 3], [], [-1, -1, -1], [0, 0, 1, 1, 1, 3], [7]),
  { check: "compact" },
);
t(
  3,
  "Balanced Brackets",
  "Return true for the empty string.",
  function balanced(s) {
    let stack = [];
    for (let c of s) {
      let i = "([{".indexOf(c);
      if (i >= 0) stack.push(")]}"[i]);
      else if (stack.pop() !== c) return false;
    }
    return !stack.length;
  },
  one("([])", "([)]", "", "}", "]{", "{{", "{}[]()"),
);
t(
  4,
  "First Unique Character",
  "Return a zero-based index or -1. Inputs use ASCII characters.",
  function firstUnique(s) {
    let m = {};
    for (let c of s) m[c] = (m[c] || 0) + 1;
    return [...s].findIndex((c) => m[c] === 1);
  },
  one("leetcode", "aabbc", "aabb", "", "x", "aAa"),
);
const lists = one(
  [1, 2, 3],
  [1],
  [],
  [2, 2, 1],
  [-2, 0, 8, 0],
  [9, 8, 7, 6, 5, 4, 3, 2, 1],
);
t(
  5,
  "Reverse a Linked List",
  "Represent the input and returned list by their values from head to tail. An empty list is [].",
  function reverseList(values) {
    return values.reverse();
  },
  lists,
);
t(
  6,
  "Merge Sorted Arrays",
  "Return the merged array including duplicates.",
  function mergeArrays(a, b) {
    let i = 0,
      j = 0,
      r = [];
    while (i < a.length || j < b.length)
      r.push(j === b.length || a[i] <= b[j] ? a[i++] : b[j++]);
    return r;
  },
  [
    [
      [1, 3],
      [2, 4],
    ],
    [[1, 1], [1]],
    [[], []],
    [[], [-1]],
    [[0], []],
    [
      [1, 2, 3],
      [-5, -3],
    ],
  ],
);
const tree =
  "Use level-order arrays with children at 2i+1 and 2i+2. null marks missing nodes. Empty tree = []. ";
const trees = one(
  [3, 9, 20, null, null, 15, 7],
  [2, 1, 3],
  [],
  [1],
  [2, 2],
  [5, 3, 7, null, 6],
  [4, 2, 7, 1, null, null, null, 0],
);
t(
  7,
  "Binary Tree Depth",
  tree + "Return 0 for empty.",
  function treeDepth(nodes) {
    function h(i) {
      return nodes[i] == null ? 0 : 1 + Math.max(h(i * 2 + 1), h(i * 2 + 2));
    }
    return h(0);
  },
  trees,
);
t(
  8,
  "Binary Search",
  "All values are distinct. Indices are zero-based. Return -1 if absent.",
  function binarySearch(nums, target) {
    let l = 0,
      r = nums.length;
    while (l < r) {
      let m = (l + r) >> 1;
      if (nums[m] === target) return m;
      if (nums[m] < target) l = m + 1;
      else r = m;
    }
    return -1;
  },
  [
    [[1, 3, 5], 3],
    [[2, 5], 1],
    [[], 0],
    [[9], 9],
    [[-4, 0, 2], -4],
    [[0, 1, 2, 3, 7], 7],
  ],
);
t(
  9,
  "Group Anagrams",
  "Keep duplicates. Order within and between groups is ignored. Words use lowercase ASCII.",
  function groupAnagrams(words) {
    let m = new Map();
    for (let w of words) {
      let k = w.split("").sort().join("");
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(w);
    }
    return [...m.values()];
  },
  one(
    ["eat", "tea", "cat"],
    ["a", "a"],
    [],
    ["", ""],
    ["ab", "abc", "bca", "ba", "z"],
  ),
  { check: "groups" },
);
t(
  20,
  "Validate a BST",
  tree + "Keys must be strictly ordered. The empty tree is valid.",
  function validBST(nodes) {
    function valid(i, l, r) {
      const n = nodes[i];
      return (
        n == null ||
        (n > l && n < r && valid(i * 2 + 1, l, n) && valid(i * 2 + 2, n, r))
      );
    }
    return valid(0, -Infinity, Infinity);
  },
  trees,
);
t(
  21,
  "Arithmetic Expressions",
  "Inputs are valid and divisors are positive. Truncate division toward zero.",
  function calculate(expression) {
    let stack = [],
      op = "+";
    for (let token of expression.match(/\d+|[*/+-]/g)) {
      if (!/\d/.test(token)) {
        op = token;
        continue;
      }
      const n = Number(token);
      if (op === "*") stack.push(stack.pop() * n);
      else if (op === "/") stack.push(Math.trunc(stack.pop() / n));
      else stack.push(op === "+" ? n : -n);
    }
    return stack.reduce((a, b) => a + b, 0);
  },
  one("3+2*2", "3/2", "8-7 / 2", "12", "2*3*4/5", "0-5/2+1"),
);
t(
  22,
  "LRU Cache",
  "Process [put,key,value] and [get,key]. Return only get results, -1 for misses. Capacity ≥ 1. Updates and successful reads refresh recency.",
  function lru(capacity, ops) {
    let m = new Map(),
      r = [];
    for (let [op, k, v] of ops) {
      if (op === "get") {
        v = m.get(k);
        r.push(v == null ? -1 : v);
        if (v == null) continue;
      }
      m.delete(k);
      m.set(k, v);
      if (m.size > capacity) m.delete(m.keys().next().value);
    }
    return r;
  },
  [
    [
      2,
      [
        ["put", 1, 7],
        ["get", 1],
        ["get", 2],
      ],
    ],
    [
      1,
      [
        ["put", 1, 1],
        ["put", 2, 2],
        ["get", 1],
      ],
    ],
    [1, []],
    [
      2,
      [
        ["put", 1, 0],
        ["put", 2, 1],
        ["get", 1],
        ["put", 3, 4],
        ["get", 2],
      ],
    ],
    [
      1,
      [
        ["put", 1, 1],
        ["put", 1, 4],
        ["get", 1],
      ],
    ],
  ],
);
t(
  23,
  "Product Except Self",
  "Return products in input order without division. At least two integers.",
  function productExceptSelf(nums) {
    let a = nums.map(() => 1),
      p = 1;
    for (let i = 0; i < a.length; i++) {
      a[i] = p;
      p *= nums[i];
    }
    p = 1;
    for (let i = a.length - 1; i >= 0; i--) {
      a[i] *= p;
      p *= nums[i];
    }
    return a;
  },
  one([1, 2, 3, 4], [0, 2], [0, 0, 1], [-2, 4, 3], [1, 1], [-1, 0, 3, -2]),
);
t(
  40,
  "Longest Unique Substring",
  "Return a length. Characters are case-sensitive ASCII.",
  function longestUnique(s) {
    let start = 0,
      m = new Map(),
      best = 0;
    for (let i = 0; i < s.length; i++) {
      let c = s[i];
      if (m.has(c)) start = Math.max(start, m.get(c) + 1);
      best = Math.max(best, i - start + 1);
      m.set(c, i);
    }
    return best;
  },
  one("abcabcbb", "bbbb", "", "a b", "abba", "pwwkew"),
);
t(
  41,
  "Tree Codec",
  tree +
    "For encode, return the compact JSON string of the level array. For decode return the parsed level array.",
  function treeCodec(mode, value) {
    return mode === "encode" ? JSON.stringify(value) : JSON.parse(value);
  },
  [
    ["encode", [1, null, 2]],
    ["decode", "[1,2,3]"],
    ["encode", []],
    ["decode", "[]"],
    ["decode", "[-1,null,3]"],
    ["encode", [0]],
  ],
);
t(
  49,
  "Count Signs",
  "Return an object with positive, negative and zero counts.",
  function signs(nums) {
    return {
      positive: nums.filter((n) => n > 0).length,
      negative: nums.filter((n) => n < 0).length,
      zero: nums.filter((n) => !n).length,
    };
  },
  lists,
);
