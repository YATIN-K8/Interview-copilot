import { task as t, one } from "./core.mjs";
const list = "Lists are encoded as arrays from head to tail. ";
const trees = one(
  [4, 2, 6, 1, 3, 5, 7],
  [1, 2, 3, 4],
  [],
  [0],
  [1, null, 2, null, null, null, 3],
  [1, 2, null, 3, null, null, null, 4],
);
const tree =
  "Use level-order arrays with children at 2i+1 and 2i+2. null marks missing nodes. ";
const lists = one(
  [2, 1, 2, 3],
  [1, 2, 1],
  [],
  [3],
  [1, 1, 1, 1],
  [0, -2, -2, 0],
);
t(
  50,
  "Cyclic Rotation",
  "Return a boolean. Both empty strings match.",
  function rotation(a, b) {
    return a.length === b.length && (a + a).includes(b);
  },
  [
    ["abc", "bca"],
    ["ab", "aa"],
    ["", ""],
    ["ab", "a"],
    ["aaaa", "aaaa"],
    ["abcd", "acbd"],
  ],
);
t(
  51,
  "Run Length Compression",
  "Encode each run as its character followed by its count, including 1.",
  function compress(s) {
    let a = s.replace(/(.)\1*/g, (w) => w[0] + w.length);
    return a.length < s.length ? a : s;
  },
  one("aaaaabb", "ab", "", "aa", "aaaaaaaaaaaa", "abcdddddd"),
);
t(
  52,
  "Chained Hash Table",
  "Use integer keys and 5 buckets. Input operations are [set,key,value], [get,key] or [delete,key]. Return get outputs only, null for missing keys.",
  function hashTable(ops) {
    const b = Array.from({ length: 5 }, () => []),
      r = [];
    for (let [op, k, v] of ops) {
      let a = b[k % 5],
        i = a.findIndex((x) => x[0] === k);
      if (op === "get") r.push(i < 0 ? null : a[i][1]);
      else {
        if (i >= 0) a.splice(i, 1);
        if (op === "set") a.push([k, v]);
      }
    }
    return r;
  },
  one(
    [
      ["set", 1, 2],
      ["get", 1],
    ],
    [["get", 4]],
    [],
    [
      ["set", 0, 1],
      ["set", 5, 7],
      ["delete", 0],
      ["get", 5],
      ["get", 0],
    ],
    [
      ["set", 2, 4],
      ["set", 2, 0],
      ["get", 2],
    ],
  ),
);
t(
  53,
  "Deduplicate a List",
  list + "Return the distinct values in encounter order.",
  function distinctList(values) {
    return [...new Set(values)];
  },
  lists,
);
t(
  54,
  "Kth from the End",
  list + "Return the value or null for out-of-range k.",
  function kthLast(values, k) {
    return k > values.length ? null : values[values.length - k];
  },
  [
    [[3, 4, 5], 2],
    [[1], 1],
    [[], 1],
    [[0, 1], 2],
    [[1, 2], 3],
  ],
);
t(
  55,
  "Stable List Partition",
  list +
    "Values less than pivot come before those greater than or equal to it.",
  function partition(values, pivot) {
    return [
      ...values.filter((x) => x < pivot),
      ...values.filter((x) => x >= pivot),
    ];
  },
  [
    [[4, 1, 3, 2], 3],
    [[2, 1, 2], 2],
    [[], 1],
    [[1, 2], 9],
    [[0, -2, 1, -3], 0],
  ],
);
t(
  56,
  "Add Reversed Digits",
  list + "Return least significant digit first. Zero is [0].",
  function addDigits(a, b) {
    let r = [],
      c = 0;
    for (let i = 0; i < a.length || i < b.length || c; i++) {
      c += (a[i] || 0) + (b[i] || 0);
      r.push(c % 10);
      c = Math.floor(c / 10);
    }
    return r;
  },
  [
    [
      [2, 4, 3],
      [5, 6, 4],
    ],
    [[9], [1]],
    [[0], [0]],
    [[9, 9, 9], [1]],
    [[1], [0, 1]],
  ],
);
t(
  57,
  "Cycle Entry",
  list +
    "nextIndex[i] is the next node index or -1 for end. Start at index 0. Return the entry index or null.",
  function cycleEntry(nextIndex) {
    let a = new Set(),
      i = 0;
    while (i >= 0 && i < nextIndex.length) {
      if (a.has(i)) return i;
      a.add(i);
      i = nextIndex[i];
    }
    return null;
  },
  one([1, 2, 1], [1, -1], [0], [], [2, 0, 1], [2, 1, -1]),
);
t(
  58,
  "List Palindrome",
  list + "Return a boolean. Empty lists are palindromes.",
  function listPalindrome(values) {
    return values.every((x, i) => x === values[values.length - i - 1]);
  },
  lists,
);
const ops = one(
  [["push", 2], ["push", 1], ["pop"], ["peek"]],
  [["pop"]],
  [],
  [["push", -2], ["push", -2], ["push", 5], ["peek"], ["pop"], ["peek"]],
  [["push", 3], ["push", 0], ["push", 1], ["pop"], ["pop"], ["pop"], ["pop"]],
);
const contract =
  "Process [push,value], [peek] and [pop]. Return peek and pop results in order, null when empty. ";
t(
  59,
  "Minimum Stack",
  contract + "Peek returns the minimum. Pop removes and returns the top.",
  function minStack(ops) {
    let a = [],
      r = [];
    for (let [op, v] of ops) {
      if (op === "push")
        a.push([v, a.length ? Math.min(a[a.length - 1][1], v) : v]);
      else
        r.push(
          !a.length ? null : op === "pop" ? a.pop()[0] : a[a.length - 1][1],
        );
    }
    return r;
  },
  ops,
);
t(
  60,
  "Two Stack Queue",
  contract + "Peek returns the front. Pop dequeues.",
  function queue(ops) {
    let a = [],
      b = [],
      r = [];
    for (let [op, v] of ops) {
      if (op === "push") a.push(v);
      else {
        if (!b.length) while (a.length) b.push(a.pop());
        r.push(!b.length ? null : op === "pop" ? b.pop() : b[b.length - 1]);
      }
    }
    return r;
  },
  ops,
);
t(
  61,
  "Sort a Stack",
  "The top is the final array element. Return the sorted stack bottom first.",
  function sortStack(stack) {
    let a = [];
    while (stack.length) {
      let v = stack.pop();
      while (a.length && a[a.length - 1] < v) stack.push(a.pop());
      a.push(v);
    }
    return a;
  },
  lists,
);
t(
  62,
  "List of Depths",
  tree + "Return one array per level, left to right. Omit null nodes.",
  function levels(nodes) {
    let a = [];
    nodes.forEach((v, i) => {
      if (v != null) {
        let k = Math.floor(Math.log2(i + 1));
        if (!a[k]) a[k] = [];
        a[k].push(v);
      }
    });
    return a;
  },
  trees,
);
t(
  63,
  "Height Balance",
  tree + "Empty trees are balanced.",
  function heightBalanced(nodes) {
    let ok = true;
    function h(i) {
      if (nodes[i] == null) return 0;
      let a = h(i * 2 + 1),
        b = h(i * 2 + 2);
      if (Math.abs(a - b) > 1) ok = false;
      return 1 + Math.max(a, b);
    }
    h(0);
    return ok;
  },
  trees,
);
t(
  64,
  "BST Successor",
  tree + "Keys are distinct. Return the successor value, or null.",
  function successor(nodes, key) {
    let best = null,
      i = 0;
    while (nodes[i] != null) {
      if (nodes[i] > key) {
        best = nodes[i];
        i = 2 * i + 1;
      } else i = 2 * i + 2;
    }
    return best;
  },
  [
    [[4, 2, 6, 1, 3], 2],
    [[2, 1, 3], 3],
    [[1], 1],
    [[5, 3, 7], 3],
    [[0, -2, 4], 0],
  ],
);
t(
  65,
  "Second Largest BST Key",
  tree + "Return null for fewer than two keys.",
  function secondLargest(nodes) {
    let i = 0,
      prev = null;
    while (nodes[2 * i + 2] != null) {
      prev = nodes[i];
      i = 2 * i + 2;
    }
    i = i * 2 + 1;
    if (nodes[i] == null) return prev;
    while (nodes[i * 2 + 2] != null) i = i * 2 + 2;
    return nodes[i];
  },
  one([4, 2, 6, 1, 3, 5, 7], [4, 2, null, 1, 3], [], [1], [0, -1, 2]),
);
t(
  66,
  "Lowest Common Ancestor",
  tree +
    "Return the ancestor value. Keys are unique. A node is its own ancestor.",
  function ancestor(nodes, a, b) {
    let i = nodes.indexOf(a),
      j = nodes.indexOf(b);
    while (i !== j) {
      if (i > j) i = (i - 1) >> 1;
      else j = (j - 1) >> 1;
    }
    return nodes[i];
  },
  [
    [[3, 4, 5], 4, 5],
    [[1, 2, 3, 4, 5], 4, 5],
    [[4, 5], 4, 5],
    [[0, 2, 3, 4], 3, 4],
    [[7, 2, 8, 1, 4], 4, 2],
  ],
);
t(
  67,
  "Invert a Tree",
  tree + "Return the mirrored array and omit trailing nulls.",
  function invert(nodes) {
    let r = [];
    for (let i = 0; i < nodes.length; i++)
      if (nodes[i] != null) {
        let w = 2 ** Math.floor(Math.log2(i + 1));
        r[3 * w - 3 - i] = nodes[i];
      }
    return Array.from(r, (x) => (x == null ? null : x));
  },
  trees,
);
t(
  68,
  "Binary Min Heap",
  contract + "Both operations return the minimum, only pop removes it.",
  function minHeap(ops) {
    let a = [],
      r = [];
    for (let [op, v] of ops) {
      if (op === "push") {
        let i = a.length;
        while (i && a[(i - 1) >> 1] > v) {
          a[i] = a[(i - 1) >> 1];
          i = (i - 1) >> 1;
        }
        a[i] = v;
      } else {
        r.push(a.length ? a[0] : null);
        if (op === "pop" && a.length) {
          let v = a.pop(),
            i = 0;
          if (!a.length) continue;
          while (i * 2 + 1 < a.length) {
            let j = i * 2 + 1;
            if (a[j + 1] < a[j]) j++;
            if (a[j] >= v) break;
            a[i] = a[j];
            i = j;
          }
          a[i] = v;
        }
      }
    }
    return r;
  },
  ops,
);
t(
  69,
  "Prefix Tree",
  "Process [insert,word], [find,word] and [prefix,text]. Return boolean query results. Prefix must match at least one stored word.",
  function trie(ops) {
    let root = {},
      r = [];
    for (let [op, w] of ops) {
      let a = root;
      for (let c of w) {
        if (op === "insert" && !a[c]) a[c] = {};
        a = a && a[c];
      }
      if (op === "insert") a.end = true;
      else r.push(!!a && (op === "find" ? !!a.end : Object.keys(a).length > 0));
    }
    return r;
  },
  one(
    [
      ["insert", "cat"],
      ["find", "ca"],
      ["prefix", "ca"],
    ],
    [["find", "a"]],
    [],
    [
      ["insert", "a"],
      ["find", "a"],
      ["prefix", "ab"],
    ],
    [
      ["insert", "car"],
      ["insert", "cat"],
      ["prefix", "c"],
      ["find", "cab"],
    ],
  ),
);
