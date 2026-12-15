import { task as t, one } from "./core.mjs";
t(
  133,
  "Cartesian Product",
  "Iterate the first input on the outside and the second inside. Retain duplicate pairs.",
  function cartesian(a, b) {
    return a.flatMap((x) => b.map((y) => [x, y]));
  },
  [
    [
      [1, 2],
      [3, 4],
    ],
    [[0], ["a", "b"]],
    [[], [1]],
    [[1], []],
    [[1, 1], [0]],
  ],
);
t(
  134,
  "Combination Sum",
  "Return unique combinations as arrays in any order. Include one empty combination for target 0.",
  function combinations(candidates, target) {
    let a = [...new Set(candidates)].sort((a, b) => a - b),
      r = [];
    function visit(start, left, path) {
      if (!left) r.push(path);
      for (let i = start; i < a.length && a[i] <= left; i++)
        visit(i, left - a[i], path.concat(a[i]));
    }
    visit(0, target, []);
    return r;
  },
  [
    [[2, 3, 6, 7], 7],
    [[4], 3],
    [[], 0],
    [[1, 1, 2], 3],
    [[2, 3, 5], 8],
  ],
  { check: "groups" },
);
t(
  135,
  "Fisher Yates Shuffle",
  "For i from n−1 down to 1, swap positions i and the next supplied draw in [0,i]. Return the modified array.",
  function shuffle(nums, draws) {
    draws.forEach((j, k) => {
      let i = nums.length - 1 - k;
      [nums[i], nums[j]] = [nums[j], nums[i]];
    });
    return nums;
  },
  [
    [
      [1, 2, 3],
      [0, 1],
    ],
    [[1, 2], [1]],
    [[], []],
    [[4], []],
    [
      [1, 2, 3, 4],
      [2, 1, 0],
    ],
  ],
);
const pairs = [
  ["abc", "ab"],
  ["abc", "bac"],
  ["", ""],
  ["a", "b"],
  ["abcabc", "abc"],
  ["kitten", "sitting"],
  ["aaaa", "aa"],
];
t(
  136,
  "Hamming Distance",
  "Return -1 for unequal lengths. Use exact ASCII comparison.",
  function hamming(a, b) {
    return a.length === b.length
      ? [...a].filter((v, i) => v !== b[i]).length
      : -1;
  },
  pairs,
);
t(
  137,
  "Jump Game",
  "Return a boolean. The input is nonempty.",
  function jump(nums) {
    let reach = 0;
    for (let i = 0; i < nums.length; i++) {
      if (i > reach) return false;
      reach = Math.max(reach, i + nums[i]);
    }
    return true;
  },
  one([2, 3, 1, 1, 4], [3, 2, 1, 0, 4], [0], [0, 2], [1, 0], [2, 0, 0]),
);
t(
  138,
  "Knight Tour",
  "For a square board of size n (1 to 6), return any open tour of [row,column] pairs indexed from zero, or null if impossible.",
  function knight(n) {
    if (n === 1) return [[0, 0]];
    if (n < 5) return null;
    let used = new Set(),
      path = [],
      moves = [
        [1, 2],
        [2, 1],
        [1, -2],
        [2, -1],
        [-1, 2],
        [-2, 1],
        [-1, -2],
        [-2, -1],
      ];
    function next(i, j) {
      return moves
        .map(([a, b]) => [i + a, j + b])
        .filter(
          ([x, y]) =>
            x >= 0 && x < n && y >= 0 && y < n && !used.has(x * n + y),
        );
    }
    function visit(i, j) {
      used.add(i * n + j);
      path.push([i, j]);
      if (path.length === n * n) return true;
      for (let pos of next(i, j).sort(
        (a, b) => next(...a).length - next(...b).length,
      ))
        if (visit(...pos)) return true;
      path.pop();
      used.delete(i * n + j);
      return false;
    }
    return visit(0, 0) ? path : null;
  },
  one(1, 3, 2, 4, 5, 6),
  { check: "tour" },
);
t(
  139,
  "KMP Search",
  "Return the first zero-based index of pattern in text, -1 if absent or 0 for an empty pattern.",
  function kmp(text, pattern) {
    if (!pattern) return 0;
    let a = [0];
    for (let i = 1, j = 0; i < pattern.length; i++) {
      while (j && pattern[i] !== pattern[j]) j = a[j - 1];
      if (pattern[i] === pattern[j]) j++;
      a.push(j);
    }
    for (let i = 0, j = 0; i < text.length; i++) {
      while (j && text[i] !== pattern[j]) j = a[j - 1];
      if (text[i] === pattern[j]) j++;
      if (j === pattern.length) return i - j + 1;
    }
    return -1;
  },
  [...pairs, ["abababc", "ababc"], ["a", ""]],
);
t(
  140,
  "Edit Distance",
  "Use unit cost for each operation. Comparison is case-sensitive.",
  function editDistance(a, b) {
    let d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let c of a) {
      let r = [d[0] + 1];
      for (let j = 0; j < b.length; j++)
        r.push(Math.min(d[j + 1] + 1, r[j] + 1, d[j] + (c !== b[j])));
      d = r;
    }
    return d[b.length];
  },
  pairs,
);
t(
  141,
  "Common Substring",
  "Return the substring itself. Prefer the earliest start in the first string if tied. Return an empty string when there is no match.",
  function longestCommon(a, b) {
    let best = "";
    for (let i = 0; i < a.length; i++)
      for (
        let j = i + best.length + 1;
        j <= a.length && b.includes(a.slice(i, j));
        j++
      )
        best = a.slice(i, j);
    return best;
  },
  pairs,
);
t(
  142,
  "Maximum Subarray",
  "Return only the maximum sum.",
  function maxSubarray(nums) {
    let best = -Infinity,
      s = 0;
    for (let v of nums) {
      s = Math.max(0, s) + v;
      best = Math.max(best, s);
    }
    return best;
  },
  one(
    [1, -2, 3, 4],
    [-5, -2, -9],
    [0],
    [2, 3, 4],
    [-1, 0, -1],
    [8, -9, 10, -2, 4],
  ),
);
t(
  143,
  "N Queens",
  "For n from 1 to 6 return each solution as zero-based column indices in row order. Solutions may be listed in any order.",
  function queens(n) {
    let r = [];
    function go(a) {
      if (a.length === n) r.push(a);
      else
        for (let j = 0; j < n; j++)
          if (a.every((v, i) => v !== j && Math.abs(j - v) !== a.length - i))
            go(a.concat(j));
    }
    go([]);
    return r;
  },
  one(4, 2, 1, 3, 5, 6),
  { check: "set" },
);
t(
  144,
  "Exact Palindrome",
  "Include spaces and case. Empty strings match.",
  function palindrome(text) {
    for (let i = 0; i < text.length / 2; i++)
      if (text[i] !== text[text.length - i - 1]) return false;
    return true;
  },
  one("level", "Aa", "", "a a", "ab ", "aba!"),
);
t(
  145,
  "Rainwater",
  "Return total trapped units. Empty input traps zero.",
  function rain(heights) {
    let l = 0,
      r = heights.length - 1,
      a = 0,
      b = 0,
      v = 0;
    while (l <= r) {
      a = Math.max(a, heights[l]);
      b = Math.max(b, heights[r]);
      if (a <= b) v += a - heights[l++];
      else v += b - heights[r--];
    }
    return v;
  },
  one([2, 0, 2], [1, 2, 3], [], [0], [4, 2, 0, 3, 2, 5], [3, 0, 0, 3]),
);
t(
  146,
  "Shortest Common Supersequence",
  "Return any minimum-length supersequence containing both strings. Inputs are ASCII.",
  function supersequence(a, b) {
    let memo = {};
    function f(i, j) {
      if (!i) return b.slice(0, j);
      if (!j) return a.slice(0, i);
      let k = i + "," + j;
      if (memo[k]) return memo[k];
      if (a[i - 1] === b[j - 1]) return (memo[k] = f(i - 1, j - 1) + a[i - 1]);
      let x = f(i - 1, j) + a[i - 1],
        y = f(i, j - 1) + b[j - 1];
      return (memo[k] = x.length <= y.length ? x : y);
    }
    return f(a.length, b.length);
  },
  pairs,
  { check: "supersequence" },
);
t(
  147,
  "Matrix Rotation",
  "Return the modified square matrix.",
  function rotateMatrix(matrix) {
    matrix.reverse();
    for (let i = 0; i < matrix.length; i++)
      for (let j = 0; j < i; j++)
        [matrix[i][j], matrix[j][i]] = [matrix[j][i], matrix[i][j]];
    return matrix;
  },
  one(
    [
      [1, 2],
      [3, 4],
    ],
    [[1]],
    [],
    [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ],
    [
      [-1, 0],
      [2, 3],
    ],
  ),
);
t(
  148,
  "Grid Routes",
  "Positive row and column counts. Count a single cell as one route.",
  function routes(rows, cols) {
    let d = Array(cols).fill(1);
    for (let i = 1; i < rows; i++)
      for (let j = 1; j < cols; j++) d[j] += d[j - 1];
    return d[cols - 1];
  },
  [
    [2, 3],
    [3, 3],
    [1, 1],
    [1, 7],
    [5, 6],
    [10, 10],
  ],
);
