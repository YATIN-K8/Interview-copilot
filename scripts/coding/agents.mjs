import { task as t, one } from "./core.mjs";
t(
  115,
  "Masked Attention",
  "For each query compute softmax of dot products divided by √key width over mask entries equal to 1. Return [weights,weighted values]. Fully masked rows are all zeros.",
  function attention(queries, keys, values, mask) {
    let weights = queries.map((q, i) => {
      let z = keys.map((k, j) =>
          mask[i][j]
            ? q.reduce((s, v, l) => s + v * k[l], 0) / Math.sqrt(q.length)
            : -Infinity,
        ),
        m = Math.max(...z);
      if (!isFinite(m)) return z.map(() => 0);
      let a = z.map((v) => Math.exp(v - m)),
        s = a.reduce((x, y) => x + y);
      return a.map((x) => x / s);
    });
    return [
      weights,
      weights.map((r) =>
        values[0].map((_, k) => r.reduce((s, v, j) => s + v * values[j][k], 0)),
      ),
    ];
  },
  [
    [[[1]], [[0], [1]], [[3], [5]], [[1, 1]]],
    [[[0]], [[1]], [[2]], [[0]]],
    [
      [
        [1, 2],
        [0, 1],
      ],
      [
        [1, 0],
        [0, 1],
      ],
      [
        [1, 2],
        [3, 4],
      ],
      [
        [1, 0],
        [1, 1],
      ],
    ],
    [[[1000]], [[1], [-1]], [[1], [0]], [[1, 1]]],
    [[[0]], [[0], [0]], [[4], [2]], [[0, 1]]],
  ],
);
t(
  116,
  "Byte Pair Merges",
  "Treat lowercase words as character lists. Count overlapping adjacent pairs within words. Merge the most frequent pair left-to-right without overlap, breaking ties by first encounter. Stop at limit or no pairs. Return [ordered merge pairs,new word tokens].",
  function bpe(corpus, word, limit) {
    let a = corpus.map((w) => [...w]),
      tokens = [...word],
      pairs = [];
    while (limit--) {
      let m = new Map();
      for (let w of a)
        for (let i = 1; i < w.length; i++) {
          let k = w[i - 1] + " " + w[i];
          m.set(k, (m.get(k) || 0) + 1);
        }
      if (!m.size) break;
      let [l, r] = [...m].sort((a, b) => b[1] - a[1])[0][0].split(" ");
      pairs.push([l, r]);
      function merge(w) {
        let out = [];
        for (let i = 0; i < w.length; i++)
          if (w[i] === l && w[i + 1] === r) {
            out.push(l + r);
            i++;
          } else out.push(w[i]);
        return out;
      }
      a = a.map(merge);
      tokens = merge(tokens);
    }
    return [pairs, tokens];
  },
  [
    [["ab", "abc"], "abab", 1],
    [["aaaa"], "aaa", 2],
    [[], "z", 2],
    [["ab", "bc"], "abc", 2],
    [["abc"], "abc", 0],
  ],
);
t(
  117,
  "Causal Mask",
  "Return a binary matrix with length rows and prefix+length columns. A 1 permits attention to a past or current token.",
  function causal(length, prefix) {
    return Array.from({ length }, (_, i) =>
      Array.from({ length: prefix + length }, (_, j) => +(j <= prefix + i)),
    );
  },
  [
    [2, 1],
    [3, 0],
    [0, 2],
    [1, 4],
    [4, 2],
  ],
);
t(
  118,
  "Positional Encoding",
  "Zero-based positions. For column j use angle position/10000^(2·floor(j/2)/width). Use sine on even columns and cosine on odd columns.",
  function positions(length, width) {
    return Array.from({ length }, (_, i) =>
      Array.from({ length: width }, (_, j) =>
        (j % 2 ? Math.cos : Math.sin)(
          i / 10000 ** ((2 * Math.floor(j / 2)) / width),
        ),
      ),
    );
  },
  [
    [2, 2],
    [1, 4],
    [0, 3],
    [3, 5],
    [4, 1],
  ],
);
t(
  119,
  "Sampling Filters",
  "Divide logits by positive temperature. Keep k highest (lower index first). Softmax those, then keep the shortest descending prefix reaching mass p. Renormalize and return probabilities in input order.",
  function filterTokens(logits, temperature, k, p) {
    let a = logits
        .map((x, i) => [x / temperature, i])
        .sort((a, b) => b[0] - a[0] || a[1] - b[1])
        .slice(0, k),
      r = logits.map(() => 0),
      s = 0;
    let weights = a.map(([v]) => Math.exp(v - a[0][0])),
      mass = weights.reduce((x, y) => x + y);
    for (let i = 0; i < a.length; i++) {
      r[a[i][1]] = weights[i];
      s += weights[i];
      if (s >= p * mass) break;
    }
    return r.map((x) => x / s);
  },
  [
    [[1, 2, 3], 1, 2, 0.9],
    [[0, 0, 0], 1, 2, 0.5],
    [[1000, -1000], 2, 2, 1],
    [[2, 3, 2], 0.5, 1, 0.7],
    [[1, 1, 1], 1, 3, 0.8],
  ],
);
t(
  120,
  "Key Value Cache",
  "Each append is [keyVector,valueVector]. Return [all keys,all values,length after each append]. Preserve the initial cache.",
  function cacheKeys(keys, values, appends) {
    let lengths = [];
    for (let [k, v] of appends) {
      keys.push(k);
      values.push(v);
      lengths.push(keys.length);
    }
    return [keys, values, lengths];
  },
  [
    [[], [], [[[1], [2]]]],
    [[[1]], [[3]], []],
    [[], [], []],
    [
      [],
      [],
      [
        [[2], [1]],
        [[2], [3]],
      ],
    ],
    [
      [[1, 0]],
      [[2, 2]],
      [
        [
          [0, 1],
          [4, 5],
        ],
      ],
    ],
  ],
);
t(
  121,
  "Batch Padding",
  "Right-pad to the longest sequence. Return [IDs,mask]. Use 1 for original positions, even when an original token equals pad.",
  function padTokens(sequences, pad) {
    let n = Math.max(0, ...sequences.map((x) => x.length));
    return [
      sequences.map((x) => x.concat(Array(n - x.length).fill(pad))),
      sequences.map((x) =>
        Array.from({ length: n }, (_, i) => +(i < x.length)),
      ),
    ];
  },
  [
    [[[1], [2, 3]], 0],
    [[[], [0]], 0],
    [[], 1],
    [[[], []], 0],
    [[[1, 2], [3]], -1],
  ],
);
t(
  122,
  "Low Rank Adapter",
  "Use rank one. W is output by input, x and a are input vectors, b is an output vector. Return [W·x + scale·b·(a·x), (W + scale·b·aᵀ)·x].",
  function adapter(w, x, a, b, scale) {
    let dot = (u) => u.reduce((s, v, j) => s + v * x[j], 0);
    return [
      w.map((r, i) => dot(r) + scale * b[i] * dot(a)),
      w.map((r, i) => dot(r.map((v, j) => v + scale * b[i] * a[j]))),
    ];
  },
  [
    [[[1, 2]], [2, 3], [1, 0], [2], 1],
    [[[1]], [2], [3], [4], 0],
    [[[0], [1]], [1], [2], [-1, 1], 0.5],
    [[[0]], [0], [1], [2], 1],
    [
      [
        [1, 0],
        [0, 1],
      ],
      [1, -2],
      [2, 3],
      [1, -2],
      2,
    ],
  ],
);
t(
  123,
  "Symmetric Contrastive Loss",
  "Use dot products divided by temperature without normalization. Return mean of row and column cross-entropies, diagonal targets and natural log.",
  function contrastive(images, texts, temperature) {
    let a = images.map((x) =>
      texts.map((y) => x.reduce((s, v, i) => s + v * y[i], 0) / temperature),
    );
    function loss(r, i) {
      let m = Math.max(...r);
      return m - r[i] + Math.log(r.reduce((s, v) => s + Math.exp(v - m), 0));
    }
    return (
      a.reduce(
        (s, r, i) =>
          s +
          loss(r, i) +
          loss(
            a.map((x) => x[i]),
            i,
          ),
        0,
      ) /
      (2 * a.length)
    );
  },
  [
    [[[1]], [[1]], 1],
    [[[1], [1]], [[0], [0]], 1],
    [
      [
        [1, 0],
        [0, 1],
      ],
      [
        [0, 1],
        [1, 0],
      ],
      0.5,
    ],
    [[[1], [2]], [[3], [4]], 2],
    [[[1000], [-1000]], [[1], [-1]], 1],
  ],
);
t(
  124,
  "Cosine Retrieval",
  "Return up to k zero-based document indices, descending cosine, ties by smaller index. Define similarity with a zero vector as 0.",
  function retrieve(docs, query, k) {
    return docs
      .map((r, i) => [
        r.reduce((s, x, j) => s + x * query[j], 0) /
          (Math.hypot(...r) * Math.hypot(...query) || 1),
        i,
      ])
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .slice(0, k)
      .map((x) => x[1]);
  },
  [
    [
      [
        [0, 1],
        [1, 0],
      ],
      [1, 0],
      1,
    ],
    [[[1], [2], [-1]], [1], 2],
    [[], [1], 3],
    [[[0], [-1]], [1], 4],
    [
      [
        [1, 1],
        [2, 0],
        [0, 2],
      ],
      [1, 1],
      3,
    ],
  ],
);
t(
  125,
  "DPO Loss",
  "Each pair is [preferred,rejected] log probabilities. Return softplus of −beta times the difference between policy and reference log-odds, using natural logs.",
  function dpo(policy, reference, beta) {
    let x = -beta * (policy[0] - policy[1] - reference[0] + reference[1]);
    return Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
  },
  [
    [[-1, -2], [-1, -2], 1],
    [[-2, -1], [-1, -2], 1],
    [[-1000, 0], [0, -1000], 2],
    [[0, -500], [-500, 0], 2],
    [[-1, -4], [-2, -3], 0.5],
  ],
);
t(
  126,
  "Classifier Free Guidance",
  "Return unconditional + scale × (conditional − unconditional) elementwise.",
  function guidance(conditional, unconditional, scale) {
    return conditional.map(
      (x, i) => unconditional[i] + scale * (x - unconditional[i]),
    );
  },
  [
    [[1, 2], [0, 1], 2],
    [[3], [4], 0],
    [[], [], 1],
    [[-1], [1], 0.5],
    [[0, 1], [1, 0], 1],
  ],
);
t(
  127,
  "Validate Tool Arguments",
  "Schema entries are [type,required,allowedValues]. Types are number, string or boolean. Empty choices allow any matching value. Return sorted invalid, missing required and unknown keys once each.",
  function validateTool(schema, args) {
    let keys = new Set([...Object.keys(schema), ...Object.keys(args)]);
    return [...keys]
      .filter((k) => {
        if (!Object.prototype.hasOwnProperty.call(schema, k)) return true;
        const [type, must, allowed] = schema[k];
        if (!Object.prototype.hasOwnProperty.call(args, k)) return must;
        return (
          typeof args[k] !== type ||
          (allowed.length && !allowed.includes(args[k]))
        );
      })
      .sort();
  },
  [{ x: 1 }, { x: "1", z: 1 }, {}, { x: 2, y: "a" }, { x: true, y: "b" }].map(
    (a) => [{ x: ["number", true, [1, 2]], y: ["string", false, ["a"]] }, a],
  ),
);
t(
  128,
  "Tool Registry",
  'Registry maps names to permitted roles. Return "unknown", "denied" or "run" for each requested name. Do not execute any real tool.',
  function dispatch(registry, role, calls) {
    return calls.map((k) =>
      !Object.prototype.hasOwnProperty.call(registry, k)
        ? "unknown"
        : registry[k].includes(role)
          ? "run"
          : "denied",
    );
  },
  [
    [{ a: ["x"] }, "x", ["a", "b"]],
    [{ a: [] }, "y", ["a"]],
    [{}, "x", []],
    [{}, "x", ["toString"]],
    [{ a: ["x"], b: ["y"] }, "y", ["a", "b", "a"]],
  ],
);
t(
  129,
  "Bounded Plan Execution",
  "Simulate a plan of tool names. Status maps a tool to true for success. Missing and false count as failures. Return [successful names, failed names, unattempted names] in plan order, respecting limit.",
  function planTrace(plan, status, limit) {
    let a = [[], [], []];
    plan.forEach((k, i) =>
      a[i >= limit ? 2 : status[k] === true ? 0 : 1].push(k),
    );
    return a;
  },
  [
    [["a", "b"], { a: true }, 2],
    [["a", "b"], {}, 0],
    [[], {}, 2],
    [["x", "x"], { x: false }, 1],
    [["a", "b", "c"], { a: true, b: false, c: true }, 4],
  ],
);
t(
  130,
  "Idempotent Retry",
  'Simulate responses transient, lost (committed but reply lost), fatal or ok. Reuse key for all attempts. Stop at ok, fatal, exhausted responses or limit. Return [keys sent,side effect count,final status] using "exhausted" if unresolved.',
  function retry(key, responses, limit) {
    let a = [],
      n = 0;
    for (let x of responses.slice(0, limit)) {
      a.push(key);
      if (x === "ok" || x === "lost") n = 1;
      if (x === "ok" || x === "fatal") return [a, n, x];
    }
    return [a, n, "exhausted"];
  },
  [
    ["k", ["lost", "ok"], 2],
    ["z", ["fatal", "ok"], 2],
    ["a", [], 1],
    ["x", ["transient", "ok"], 1],
    ["b", ["lost", "lost"], 3],
    ["c", ["transient", "ok"], 2],
  ],
);
t(
  131,
  "Conversation Window",
  "Messages contain [role,tokenCount]. Keep all system messages and the longest suffix of other messages that fits. Return original indices in order or null if system messages alone exceed budget.",
  function windowIds(messages, budget) {
    let a = [];
    messages.forEach(([r, n], i) => {
      if (r === "system") {
        budget -= n;
        a.push(i);
      }
    });
    if (budget < 0) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      let [r, n] = messages[i];
      if (r === "system") continue;
      if (n > budget) break;
      a.push(i);
      budget -= n;
    }
    return a.sort((a, b) => a - b);
  },
  [
    [
      [
        ["system", 2],
        ["user", 3],
        ["assistant", 2],
      ],
      4,
    ],
    [[["system", 4]], 2],
    [[], 1],
    [
      [
        ["user", 1],
        ["user", 4],
      ],
      2,
    ],
    [
      [
        ["user", 1],
        ["system", 2],
        ["user", 1],
      ],
      4,
    ],
  ],
);
t(
  132,
  "Agent Loop Guard",
  "Each string is a canonical tool call signature. Stop before a repeated call or once limit is reached, checking limit first. Return [executed calls,stop reason] using repeat, limit or done. Exactly finishing the list means done.",
  function loopGuard(calls, limit) {
    let seen = new Set();
    for (let k of calls) {
      if (seen.size >= limit) return [[...seen], "limit"];
      if (seen.has(k)) return [[...seen], "repeat"];
      seen.add(k);
    }
    return [[...seen], "done"];
  },
  [
    [["a", "b", "a"], 4],
    [["a", "a"], 1],
    [[], 0],
    [["a", "b"], 2],
    [["a"], 0],
  ],
);
