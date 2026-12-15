import { task as t, one } from "./core.mjs";
const graphs = [
  [[[1, 2], [3], [3], []], 0],
  [[[1], [0], []], 1],
  [[[]], 0],
  [[[0, 1], [2], [1]], 0],
  [[[], [2], []], 1],
];
t(
  70,
  "Depth First Traversal",
  "Use adjacency lists indexed from 0. Visit neighbors in listed order. Return vertex IDs in recursive preorder.",
  function dfs(graph, start) {
    let seen = new Set();
    function visit(u) {
      if (seen.has(u)) return;
      seen.add(u);
      graph[u].forEach(visit);
    }
    visit(start);
    return [...seen];
  },
  graphs,
);
t(
  71,
  "Build Order",
  "Projects are numbered 0 to n−1. Each edge [a,b] requires a before b. Return the lexicographically smallest order or null for a cycle.",
  function buildOrder(n, edges) {
    let a = [],
      d = Array(n).fill(0);
    for (let [, b] of edges) d[b]++;
    while (a.length < n) {
      let u = d.indexOf(0);
      if (u < 0) return null;
      d[u] = -1;
      a.push(u);
      for (let [v, w] of edges) if (u === v) d[w]--;
    }
    return a;
  },
  [
    [3, [[2, 0]]],
    [
      2,
      [
        [0, 1],
        [1, 0],
      ],
    ],
    [0, []],
    [
      4,
      [
        [0, 3],
        [1, 3],
        [3, 2],
      ],
    ],
    [1, [[0, 0]]],
    [3, []],
  ],
);
t(
  72,
  "Cheapest Route",
  "Edges are [from,to,cost]. Return the vertex sequence, or [] if unreachable. Optimal paths are unique.",
  function cheapest(edges, start, end) {
    let q = [[0, [start]]],
      seen = new Set();
    while (q.length) {
      q.sort((a, b) => a[0] - b[0]);
      let [c, path] = q.shift(),
        u = path[path.length - 1];
      if (u === end) return path;
      if (seen.has(u)) continue;
      seen.add(u);
      for (let [a, b, w] of edges) if (a === u) q.push([c + w, [...path, b]]);
    }
    return [];
  },
  [
    [
      [
        [0, 1, 7],
        [0, 2, 1],
        [2, 1, 2],
      ],
      0,
      1,
    ],
    [[[1, 0, 1]], 0, 1],
    [[], 2, 2],
    [
      [
        [0, 1, 0],
        [1, 0, 0],
        [1, 2, 1],
      ],
      0,
      2,
    ],
    [[[4, 9, 1]], 4, 9],
  ],
);
t(
  73,
  "Fewest Hops",
  "Use directed adjacency lists indexed from 0. Return vertices from start to end, breaking ties by BFS neighbor order. Return [] if unreachable.",
  function fewest(graph, start, end) {
    let q = [[start]],
      seen = new Set();
    while (q.length) {
      let path = q.shift(),
        u = path[path.length - 1];
      if (u === end) return path;
      if (seen.has(u)) continue;
      seen.add(u);
      for (let v of graph[u]) q.push([...path, v]);
    }
    return [];
  },
  graphs.map(([g, s]) => [g, s, g.length - 1]),
);
const pairs = one(
  [
    [2, "x"],
    [1, "y"],
    [2, "z"],
  ],
  [
    [0, "b"],
    [0, "a"],
  ],
  [],
  [[3, "only"]],
  [
    [3, "a"],
    [2, "b"],
    [-1, "c"],
  ],
);
const stable =
  "Sort [integer key, label] pairs ascending by key. Preserve equal-key order. Return the sorted pairs. The judge checks output, not the analysis.";
t(
  74,
  "Stable Insertion Sort",
  stable,
  function insertion(items) {
    for (let i = 1; i < items.length; i++) {
      let j = i,
        x = items[i];
      while (j > 0 && items[j - 1][0] > x[0]) {
        items[j] = items[j - 1];
        j--;
      }
      items[j] = x;
    }
    return items;
  },
  pairs,
);
const arrays = one(
  [2, 3, 1, 2],
  [-1, 0, 4, -3],
  [],
  [1],
  [9, 8, 7, 6, 5],
  [1, 2, 3],
  [2, 2, 2],
);
t(
  75,
  "Quicksort",
  "Return ascending integers with duplicates. The analysis is for self-review.",
  function quicksort(nums) {
    if (nums.length < 2) return nums;
    let p = nums[nums.length >> 1];
    return [
      ...quicksort(nums.filter((x) => x < p)),
      ...nums.filter((x) => x === p),
      ...quicksort(nums.filter((x) => x > p)),
    ];
  },
  arrays,
);
t(
  76,
  "Stable Merge Sort",
  stable,
  function mergeSort(items) {
    if (items.length < 2) return items;
    let m = items.length >> 1,
      a = mergeSort(items.slice(0, m)),
      b = mergeSort(items.slice(m)),
      r = [],
      i = 0,
      j = 0;
    while (i < a.length && j < b.length)
      r.push(a[i][0] <= b[j][0] ? a[i++] : b[j++]);
    return r.concat(a.slice(i), b.slice(j));
  },
  pairs,
);
t(
  77,
  "Rotated Array Search",
  "Return a zero-based index or -1.",
  function searchRotated(nums, target) {
    let a = 0,
      b = nums.length - 1;
    while (a <= b) {
      let m = (a + b) >> 1;
      if (nums[m] === target) return m;
      if (
        nums[a] <= nums[m]
          ? nums[a] <= target && target < nums[m]
          : !(nums[m] < target && target <= nums[b])
      )
        b = m - 1;
      else a = m + 1;
    }
    return -1;
  },
  [
    [[4, 5, 1, 2, 3], 2],
    [[3, 1, 2], 8],
    [[], 2],
    [[7], 7],
    [[1, 2, 3], 3],
    [[9, 1], 9],
  ],
);
t(
  78,
  "Sorted Matrix Search",
  "Return true if the target exists, false otherwise.",
  function searchMatrix(matrix, target) {
    let i = 0,
      j = matrix.length ? matrix[0].length - 1 : -1;
    while (j >= 0 && i < matrix.length) {
      let n = matrix[i][j];
      if (n === target) return true;
      if (n > target) j--;
      else i++;
    }
    return false;
  },
  [
    [
      [
        [1, 4],
        [2, 6],
      ],
      2,
    ],
    [
      [
        [1, 4],
        [2, 6],
      ],
      3,
    ],
    [[], 1],
    [[[1]], 1],
    [[[0], [2], [9]], 9],
    [[[-1, 0, 2]], 3],
  ],
);
const bags = [
  [
    [
      [2, 3],
      [3, 4],
    ],
    6,
  ],
  [
    [
      [1, 2],
      [2, 6],
    ],
    4,
  ],
  [[], 8],
  [[[5, 7]], 3],
  [
    [
      [3, 6],
      [3, 8],
      [1, 1],
    ],
    6,
  ],
  [[[2, 8]], 0],
];
const bag =
  "Each item is [weight,value], with positive integer weight. Return maximum total value.";
t(
  79,
  "0/1 Knapsack",
  bag,
  function knapsack(items, budget) {
    let d = Array(budget + 1).fill(0);
    for (let [w, v] of items)
      for (let i = budget; i >= w; i--) d[i] = Math.max(d[i], d[i - w] + v);
    return d[budget];
  },
  bags,
);
t(
  80,
  "Unbounded Knapsack",
  bag,
  function unbounded(items, budget) {
    let d = Array(budget + 1).fill(0);
    for (let [w, v] of items)
      for (let i = w; i <= budget; i++) d[i] = Math.max(d[i], d[i - w] + v);
    return d[budget];
  },
  bags,
);
const strings = [
  ["abcde", "ace"],
  ["abc", "xyz"],
  ["", "x"],
  ["aaa", "aa"],
  ["ab", "ba"],
  ["banana", "ananas"],
];
t(
  81,
  "Common Subsequence",
  "Characters are case-sensitive. Subsequences may skip characters.",
  function lcs(a, b) {
    let d = Array(b.length + 1).fill(0);
    for (let c of a) {
      let r = [0];
      for (let j = 0; j < b.length; j++)
        r.push(c === b[j] ? d[j] + 1 : Math.max(d[j + 1], r[j]));
      d = r;
    }
    return d[b.length];
  },
  strings,
);
t(
  82,
  "Increasing Subsequence",
  "Equal numbers do not extend the sequence. Return 0 for empty input.",
  function lis(nums) {
    let a = [];
    for (let v of nums) {
      let l = 0,
        r = a.length;
      while (l < r) {
        let m = (l + r) >> 1;
        if (a[m] < v) l = m + 1;
        else r = m;
      }
      a[l] = v;
    }
    return a.length;
  },
  arrays,
);
const coins = [
  [[1, 2, 5], 5],
  [[2], 3],
  [[], 0],
  [[2, 3], 7],
  [[1, 3, 4], 6],
  [[], 4],
];
t(
  83,
  "Minimum Coins",
  "A target of zero needs zero coins.",
  function minCoins(coins, target) {
    let a = Array(target + 1).fill(Infinity);
    a[0] = 0;
    for (let c of coins)
      for (let i = c; i <= target; i++) a[i] = Math.min(a[i], a[i - c] + 1);
    return isFinite(a[target]) ? a[target] : -1;
  },
  coins,
);
t(
  84,
  "Coin Combinations",
  "Order does not matter. Count the empty combination for zero.",
  function changeWays(coins, target) {
    let a = Array(target + 1).fill(0);
    a[0] = 1;
    for (let c of coins) for (let i = c; i <= target; i++) a[i] += a[i - c];
    return a[target];
  },
  coins,
);
const sets = one([1, 2], [0], [], [-1, 0, 1], [3, 1]);
t(
  85,
  "Power Set",
  "Return arrays. Order within and between subsets is ignored.",
  function subsets(nums) {
    return nums.reduce((a, x) => a.concat(a.map((b) => b.concat(x))), [[]]);
  },
  sets,
  { check: "groups" },
);
t(
  86,
  "Permutations",
  "Return a list of arrays in any order. The empty input has one empty permutation.",
  function permutations(nums) {
    if (!nums.length) return [[]];
    let r = [];
    nums.forEach((n, i) => {
      for (let p of permutations(nums.filter((_, j) => i !== j)))
        r.push([n, ...p]);
    });
    return r;
  },
  sets,
  { check: "set" },
);
t(
  87,
  "Fixed Point",
  "Return the smallest zero-based match, or -1.",
  function fixedPoint(nums) {
    return nums.findIndex((x, i) => x === i);
  },
  one([-1, 1, 2], [1, 2], [], [0], [-3, -2, 0, 3], [-2, -1]),
);
t(
  88,
  "Sieve of Eratosthenes",
  "Return primes in ascending order.",
  function primes(n) {
    let a = [],
      r = [];
    for (let i = 2; i <= n; i++)
      if (!a[i]) {
        r.push(i);
        for (let j = i * i; j <= n; j += i) a[j] = true;
      }
    return r;
  },
  one(10, 2, 1, 49, 31, 100),
);
t(
  89,
  "Maximum Triple Product",
  "Values may be negative or repeated.",
  function triple(nums) {
    let a = [],
      b = [];
    for (let x of nums) {
      a.push(x);
      a.sort((x, y) => y - x);
      a.length = Math.min(3, a.length);
      b.push(x);
      b.sort((x, y) => x - y);
      b.length = Math.min(2, b.length);
    }
    return Math.max(a[0] * a[1] * a[2], a[0] * b[0] * b[1]);
  },
  one([1, 2, 3, 4], [-10, -3, 1, 4], [-5, -4, -3, -2], [0, 1, 2], [2, 2, 2]),
);
t(
  90,
  "Move Zeroes",
  "Return the modified array.",
  function moveZeroes(nums) {
    let k = 0;
    for (let v of nums) if (v) nums[k++] = v;
    while (k < nums.length) nums[k++] = 0;
    return nums;
  },
  one([0, 1, 0, 3, 12], [0], [], [1, 2], [0, 0, 1], [-1, 0, -2, 0]),
);
t(
  91,
  "Island Perimeter",
  "1 is land and 0 is water. A grid without land has perimeter 0.",
  function perimeter(grid) {
    let n = 0;
    grid.forEach((r, i) =>
      r.forEach((x, j) => {
        if (x) n += 4 - (r[j - 1] ? 2 : 0) - (i && grid[i - 1][j] ? 2 : 0);
      }),
    );
    return n;
  },
  one(
    [[1]],
    [
      [1, 1],
      [1, 1],
    ],
    [[0]],
    [
      [0, 1, 0],
      [1, 1, 1],
    ],
    [[1, 1, 1]],
    [[1], [1]],
  ),
);
t(
  92,
  "Merge Intervals",
  "Return [start,end] intervals sorted by start.",
  function mergeIntervals(intervals) {
    let a = [];
    for (let [x, y] of intervals.sort((a, b) => a[0] - b[0])) {
      let last = a[a.length - 1];
      if (last && last[1] >= x) last[1] = Math.max(y, last[1]);
      else a.push([x, y]);
    }
    return a;
  },
  one(
    [
      [1, 3],
      [2, 5],
      [8, 9],
    ],
    [
      [3, 4],
      [1, 3],
    ],
    [],
    [
      [1, 9],
      [2, 4],
    ],
    [
      [0, 0],
      [0, 0],
    ],
    [
      [-4, -2],
      [-1, 0],
    ],
  ),
);
