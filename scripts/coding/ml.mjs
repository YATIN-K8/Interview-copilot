import { task as task } from "./core.mjs";
function t(i, title, detail, fn, inputs) {
  task(
    i,
    title,
    detail + " For noninteger outputs use 1e-6 absolute or relative tolerance.",
    fn,
    inputs,
  );
}
t(
  93,
  "Stable Softmax Loss",
  "Return [probability matrix, mean negative log likelihood]. Use natural logs and zero-based labels. Subtract the row maximum before exponentiation.",
  function softmaxLoss(logits, labels) {
    let loss = 0;
    let p = logits.map((r, i) => {
      let m = Math.max(...r),
        a = r.map((v) => Math.exp(v - m)),
        s = a.reduce((x, y) => x + y);
      loss += Math.log(s) + (m - r[labels[i]]);
      return a.map((v) => v / s);
    });
    return [p, loss / p.length];
  },
  [
    [[[0, 0]], [0]],
    [
      [
        [1, 2],
        [2, 1],
      ],
      [1, 1],
    ],
    [[[1000, -1000]], [1]],
    [[[-1001, -1000, -999]], [0]],
    [[[8]], [0]],
  ],
);
const train = [
  [[0, 1], [0, 1], 0.2, 1],
  [[1, 2, 3], [1, 0, 1], 0.1, 2],
  [[0], [1], 1, 3],
  [[-1, 1], [0, 1], 0.5, 5],
  [[2, 2], [0, 0], 0.1, 0],
];
t(
  94,
  "Linear Regression",
  "One feature. Start weight and bias at zero. Take steps full-batch updates on mean squared error (gradient factor 2). Return [weight,bias].",
  function linearFit(x, y, rate, steps) {
    let w = 0,
      b = 0;
    while (steps--) {
      let a = 0,
        c = 0;
      x.forEach((v, i) => {
        let e = w * v + b - y[i];
        a += v * e;
        c += e;
      });
      w -= (2 * rate * a) / x.length;
      b -= (2 * rate * c) / x.length;
    }
    return [w, b];
  },
  [...train, [[1, 2], [3, 5], 0.1, 10]],
);
t(
  95,
  "Binary Logistic Regression",
  "One feature. Initialize weight and bias at zero. Use full-batch mean binary cross-entropy gradient steps. Return final probability of label 1 for each training row.",
  function logisticFit(x, y, rate, steps) {
    let w = 0,
      b = 0;
    const prob = (v) => 1 / (1 + Math.exp(-w * v - b));
    while (steps--) {
      let a = 0,
        c = 0;
      x.forEach((v, i) => {
        let e = prob(v) - y[i];
        a += e * v;
        c += e;
      });
      w -= (rate * a) / x.length;
      b -= (rate * c) / x.length;
    }
    return x.map(prob);
  },
  train,
);
t(
  96,
  "Nearest Neighbors",
  "Return the most frequent numeric label among the k nearest rows. Break distance ties by lower input index and vote ties by smaller label.",
  function neighbors(points, labels, query, k) {
    let a = points
        .map((p, i) => [p.reduce((s, v, j) => s + (v - query[j]) ** 2, 0), i])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .slice(0, k),
      counts = {};
    for (let [, i] of a) counts[labels[i]] = (counts[labels[i]] || 0) + 1;
    return +Object.keys(counts).sort(
      (a, b) => counts[b] - counts[a] || a - b,
    )[0];
  },
  [
    [[[0], [2], [3]], [0, 1, 1], [2], 3],
    [[[1], [3]], [5, 2], [2], 1],
    [[[1], [3]], [5, 2], [2], 2],
    [
      [
        [0, 1],
        [1, 2],
      ],
      [2, 0],
      [2, 2],
      1,
    ],
    [[[-4]], [3], [0], 1],
  ],
);
t(
  97,
  "Lloyd Clustering",
  "One-dimensional data. Start with k consecutive points beginning at index seed modulo n, wrapping around. Assign to closest centroid, ties to earliest. Retain empty cluster centers. Return centers after rounds iterations in original cluster order.",
  function kMeans(x, k, seed, rounds) {
    let a = Array.from({ length: k }, (_, i) => x[(seed + i) % x.length]);
    while (rounds--) {
      let sums = a.map(() => 0),
        n = sums.slice();
      for (let v of x) {
        let j = 0;
        for (let i = 1; i < k; i++)
          if (Math.abs(a[i] - v) < Math.abs(a[j] - v)) j = i;
        sums[j] += v;
        n[j]++;
      }
      a = a.map((v, i) => (n[i] ? sums[i] / n[i] : v));
    }
    return a;
  },
  [
    [[0, 1, 9, 10], 2, 0, 3],
    [[1, 2, 3], 1, 2, 1],
    [[0, 0, 10], 2, 0, 1],
    [[1, 4, 7], 2, 2, 1],
    [[5, 2], 2, 1, 0],
  ],
);
t(
  98,
  "Gini Split",
  "Binary labels. Try midpoints between distinct sorted values. Return [threshold,weighted Gini impurity] for the lowest impurity, preferring lower threshold, or null if no split.",
  function splitGini(x, y) {
    let u = [...new Set(x)].sort((a, b) => a - b),
      best = null;
    for (let i = 1; i < u.length; i++) {
      let t = (u[i - 1] + u[i]) / 2,
        n = 0,
        z = 0,
        q = 0;
      x.forEach((v, j) => {
        if (v < t) {
          n++;
          z += y[j];
        } else q += y[j];
      });
      let s =
        (2 * ((z * (n - z)) / n + (q * (x.length - n - q)) / (x.length - n))) /
        x.length;
      if (!best || s < best[1] - 1e-12) best = [t, s];
    }
    return best;
  },
  [
    [
      [1, 2, 3],
      [0, 0, 1],
    ],
    [
      [1, 2, 3],
      [1, 0, 1],
    ],
    [
      [0, 0],
      [0, 1],
    ],
    [
      [4, 1, 4, 2],
      [1, 1, 0, 0],
    ],
    [
      [1, 4],
      [0, 0],
    ],
  ],
);
t(
  99,
  "PCA Variance Ratios",
  "Each row has two features. Center columns without scaling, find both covariance eigenvalues, and return explained variance fractions largest first. Zero total variance returns [0,0].",
  function pca(rows) {
    let x = 0,
      y = 0;
    for (let [u, v] of rows) {
      x += u / rows.length;
      y += v / rows.length;
    }
    let a = 0,
      b = 0,
      c = 0;
    for (let [u, v] of rows) {
      a += (u - x) ** 2;
      b += (v - y) ** 2;
      c += (u - x) * (v - y);
    }
    let d = Math.hypot(a - b, 2 * c);
    return a + b
      ? [(a + b + d) / (2 * (a + b)), (a + b - d) / (2 * (a + b))]
      : [0, 0];
  },
  [
    [
      [
        [0, 0],
        [1, 1],
      ],
    ],
    [
      [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ],
    ],
    [
      [
        [5, 5],
        [5, 5],
      ],
    ],
    [
      [
        [1, 2],
        [3, 4],
        [1, 4],
      ],
    ],
    [
      [
        [-2, 0],
        [2, 0],
        [0, 1],
        [0, -1],
      ],
    ],
  ],
);
t(
  100,
  "Image Cross-Correlation",
  "Return a matrix. No padding, no kernel flip. Stride applies to both axes. If the kernel cannot fit return [].",
  function correlate(image, kernel, stride) {
    let r = [];
    if (image[0].length < kernel[0].length) return r;
    for (let i = 0; i + kernel.length <= image.length; i += stride) {
      let row = [];
      for (let j = 0; j + kernel[0].length <= image[0].length; j += stride) {
        let v = 0;
        kernel.forEach((k, a) =>
          k.forEach((w, b) => (v += w * image[i + a][j + b])),
        );
        row.push(v);
      }
      r.push(row);
    }
    return r;
  },
  [
    [
      [
        [1, 2],
        [3, 4],
      ],
      [[1, -1]],
      1,
    ],
    [
      [
        [1, 2],
        [3, 4],
      ],
      [[2]],
      2,
    ],
    [[[1]], [[2], [3]], 1],
    [
      [
        [1, 2, 3],
        [4, 5, 6],
      ],
      [
        [1, 0],
        [0, 1],
      ],
      1,
    ],
    [[[1, 2, 3]], [[3]], 2],
  ],
);
t(
  101,
  "Binary Metrics",
  "Return [precision,recall,AUC] at threshold ≥0.5. Give tied positive-negative pairs half credit. Undefined precision or recall is 0. Undefined AUC is null.",
  function binaryMetrics(labels, scores) {
    let pos = 0,
      tp = 0,
      pred = 0,
      a = 0;
    labels.forEach((y, i) => {
      pos += y;
      if (scores[i] >= 0.5) {
        pred++;
        tp += y;
      }
      if (y)
        labels.forEach((v, j) => {
          if (!v)
            a += scores[i] > scores[j] ? 1 : scores[i] === scores[j] ? 0.5 : 0;
        });
    });
    return [
      tp / (pred || 1),
      tp / (pos || 1),
      pos && pos < labels.length ? a / pos / (labels.length - pos) : null,
    ];
  },
  [
    [
      [0, 1],
      [0.2, 0.9],
    ],
    [
      [1, 0],
      [0.5, 0.5],
    ],
    [
      [1, 1],
      [0, 0],
    ],
    [
      [0, 0],
      [1, 0],
    ],
    [
      [0, 1, 0, 1],
      [0.8, 0.7, 0.2, 0.4],
    ],
  ],
);
t(
  102,
  "Reservoir Sampling",
  "Use Algorithm R. Start with the first k items. At zero-based i ≥ k use draws[i−k] as the provided uniform integer in [0,i]. Replace slot j only when j < k. Return the reservoir in slot order.",
  function sample(stream, k, draws) {
    let a = stream.slice(0, k);
    draws.forEach((j, i) => {
      if (j < k) a[j] = stream[k + i];
    });
    return a;
  },
  [
    [[1, 2, 3, 4], 2, [0, 3]],
    [[2, 4], 2, []],
    [[], 0, []],
    [[1, 2, 3], 1, [0, 0]],
    [[1, 2, 3, 4, 5], 3, [2, 1]],
  ],
);
t(
  103,
  "SVM Update",
  "No intercept. Return weights after one step on 0.5·lambda·||w||² + max(0,1−y·wᵀx). Use zero hinge gradient at equality.",
  function svm(w, x, y, rate, regularization) {
    let active = y * w.reduce((s, v, i) => s + v * x[i], 0) < 1;
    return w.map(
      (v, i) => v - rate * (regularization * v - (active ? y * x[i] : 0)),
    );
  },
  [
    [[0, 0], [1, 2], 1, 0.5, 0.1],
    [[1], [1], 1, 0.1, 0.5],
    [[2], [-2], -1, 0.2, 0],
    [[1, 1], [1, 2], -1, 1, 0.5],
    [[0], [3], 1, 0, 0],
  ],
);
t(
  104,
  "Perceptron",
  "Initialize weights and bias to zero. Visit rows in order for epochs passes. Update by y·x and y when signed margin ≤0. Return [weights,bias].",
  function perceptron(rows, labels, epochs) {
    let w = rows[0].map(() => 0),
      b = 0;
    while (epochs--)
      rows.forEach((x, i) => {
        let y = labels[i];
        if (y * x.reduce((s, v, j) => s + w[j] * v, b) <= 0) {
          w = w.map((v, j) => v + x[j] * y);
          b += y;
        }
      });
    return [w, b];
  },
  [
    [[[1], [-1]], [1, -1], 1],
    [[[1], [1]], [1, -1], 3],
    [[[1, 2]], [1], 0],
    [
      [
        [0, 1],
        [1, 0],
      ],
      [1, -1],
      2,
    ],
    [[[0]], [-1], 2],
  ],
);
t(
  105,
  "Dense Backpropagation",
  "One scalar input, hidden weights w, tanh activation, linear output weights v, no biases. Loss = (prediction−target)²/2. Return [prediction,dLoss/dw,dLoss/dv].",
  function backprop(x, w, v, target) {
    let h = w.map((a) => Math.tanh(a * x)),
      y = h.reduce((s, a, i) => s + a * v[i], 0),
      e = y - target;
    return [
      y,
      h.map((a, i) => e * v[i] * (1 - a * a) * x),
      h.map((a) => e * a),
    ];
  },
  [
    [1, [0], [2], 1],
    [2, [0.5, -1], [1, 2], 0],
    [0, [1], [3], 2],
    [-1, [1, 2], [0, 1], -1],
    [1, [2], [0], 1],
  ],
);
t(
  106,
  "Multiclass Metrics",
  "Labels range from 0 through classes−1. Use zero for undefined rates. Return [macro precision,macro recall,micro precision,micro recall].",
  function multiclass(actual, predicted, classes) {
    let p = 0,
      r = 0,
      c = 0;
    for (let k = 0; k < classes; k++) {
      let n = actual.filter((y, i) => y === k && predicted[i] === k).length;
      c += n;
      p += n / (predicted.filter((x) => x === k).length || 1);
      r += n / (actual.filter((x) => x === k).length || 1);
    }
    return [p / classes, r / classes, c / actual.length, c / actual.length];
  },
  [
    [[0, 1], [0, 1], 2],
    [[0, 1], [1, 1], 3],
    [[0], [1], 2],
    [[1, 1], [1, 1], 3],
    [[2, 1, 0], [2, 0, 0], 3],
  ],
);
t(
  107,
  "Multinomial Naive Bayes",
  "Training rows are [class, tokens] for classes 0 and 1. Use empirical priors, add-one smoothing over training vocabulary and ignore unknown words. Return the predicted class, preferring 0 for ties.",
  function naiveBayes(train, query) {
    let vocab = new Set();
    for (let [, a] of train) for (let w of a) vocab.add(w);
    let scores = [0, 1].map((k) => {
      let d = train.filter((r) => r[0] === k),
        a = d.flatMap((x) => x[1]);
      return query.reduce(
        (s, w) =>
          s +
          (vocab.has(w)
            ? Math.log(
                (a.filter((x) => x === w).length + 1) / (a.length + vocab.size),
              )
            : 0),
        Math.log(d.length),
      );
    });
    return scores[1] > scores[0] ? 1 : 0;
  },
  [["a"], ["b"], ["x"], [], ["b", "b", "a"]].map((q) => [
    [
      [0, ["a", "a"]],
      [1, ["b", "b"]],
    ],
    q,
  ]),
);
t(
  108,
  "Matrix Factorization Pass",
  "Rank one. For each [user,item,rating] update both scalar factors simultaneously using error = rating − userFactor·itemFactor. Add rate·error·otherOldFactor. Return [users,items].",
  function factor(users, items, ratings, rate) {
    for (let [i, j, r] of ratings) {
      let x = users[i],
        y = items[j],
        d = rate * (r - x * y);
      users[i] += d * y;
      items[j] += d * x;
    }
    return [users, items];
  },
  [
    [[1], [1], [[0, 0, 3]], 0.1],
    [[2], [3], [], 1],
    [[0], [1], [[0, 0, 2]], 1],
    [
      [1, 2],
      [2],
      [
        [0, 0, 1],
        [1, 0, 4],
      ],
      0.5,
    ],
    [[1], [2], [[0, 0, 2]], 1],
  ],
);
t(
  109,
  "Boosting Step",
  "Leaf IDs define the weak learner partitions. Fit the mean residual y−prediction in each leaf and add rate times that mean. Return updated predictions.",
  function boost(y, predictions, leaves, rate) {
    return predictions.map((v, i) => {
      let a = y
        .map((z, j) => z - predictions[j])
        .filter((_, j) => leaves[j] === leaves[i]);
      return v + (rate * a.reduce((s, b) => s + b)) / a.length;
    });
  },
  [
    [[2, 4], [0, 0], [0, 0], 0.5],
    [[1, 2], [3, 1], [0, 1], 1],
    [[1], [1], [0], 0.5],
    [[2, 4, 6], [1, 1, 1], [0, 1, 0], 1],
    [[1], [0], [0], 0],
  ],
);
t(
  110,
  "Stratified Split",
  "Use the supplied reproducible permutation of indices. Within each class in permutation order take floor(60%) training, floor(20%) validation, rest test. Return [train,validation,test] as sorted index arrays.",
  function stratify(labels, order) {
    let a = [[], [], []];
    for (let k of new Set(labels)) {
      let ids = order.filter((i) => labels[i] === k);
      ids.forEach((i, j) =>
        a[
          j < Math.floor(ids.length * 0.6)
            ? 0
            : j < Math.floor(ids.length * 0.6) + Math.floor(ids.length * 0.2)
              ? 1
              : 2
        ].push(i),
      );
    }
    return a.map((ids) => ids.sort((x, y) => x - y));
  },
  [
    [
      [0, 0, 0, 0, 0],
      [2, 1, 0, 4, 3],
    ],
    [
      [1, 2],
      [1, 0],
    ],
    [[], []],
    [
      [0, 1, 1, 0],
      [3, 2, 0, 1],
    ],
    [
      [1, 1, 1, 0, 0, 0, 0, 0],
      [7, 6, 5, 4, 3, 2, 1, 0],
    ],
  ],
);
t(
  111,
  "Standardize Features",
  "Compute training column means and population standard deviations. Replace zero scales with 1. Return transformed test rows.",
  function standardize(train, test) {
    let m = train[0].map(
        (_, i) => train.reduce((s, x) => s + x[i], 0) / train.length,
      ),
      d = m.map(
        (v, i) =>
          Math.sqrt(
            train.reduce((s, x) => s + (x[i] - v) ** 2, 0) / train.length,
          ) || 1,
      );
    return test.map((x) => x.map((v, i) => (v - m[i]) / d[i]));
  },
  [
    [
      [[1], [3]],
      [[2], [5]],
    ],
    [
      [
        [2, 1],
        [2, 3],
      ],
      [[3, 2]],
    ],
    [[[1]], []],
    [[[0], [1], [2]], [[10]]],
    [[[-3], [-1]], [[0]]],
  ],
);
t(
  112,
  "Imputation and Encoding",
  "Rows contain [number or null,category]. Impute the training non-null mean (default 0). Append one-hot columns in sorted training category order. Unseen categories get zeros. Return test rows only.",
  function preprocess(train, test) {
    let vals = train.map((r) => r[0]).filter((x) => x != null),
      m = vals.reduce((s, v) => s + v, 0) / (vals.length || 1),
      cats = [...new Set(train.map((r) => r[1]))].sort();
    return test.map(([x, c]) => [
      x == null ? m : x,
      ...cats.map((k) => +(c === k)),
    ]);
  },
  [
    [
      [
        [1, "b"],
        [3, "a"],
      ],
      [[null, "a"]],
    ],
    [[[null, "a"]], [[1, "x"]]],
    [[[null, "b"]], [[null, "b"]]],
    [[[2, "c"]], []],
    [
      [
        [1, "b"],
        [null, "a"],
      ],
      [
        [0, "a"],
        [null, "z"],
      ],
    ],
  ],
);
t(
  113,
  "Weighted Loss",
  "Batches are [mean loss,size]. Return weighted mean, or null for zero total size.",
  function weightedLoss(batches) {
    let s = 0,
      n = 0;
    for (let [v, k] of batches) {
      s += v * k;
      n += k;
    }
    return n ? s / n : null;
  },
  [
    [
      [
        [1, 2],
        [4, 1],
      ],
    ],
    [
      [
        [9, 0],
        [3, 1],
      ],
    ],
    [[]],
    [[[1, 0]]],
    [
      [
        [0.2, 3],
        [0.4, 5],
      ],
    ],
  ],
);
t(
  114,
  "TF-IDF Transform",
  "Documents are token arrays. For each test document return a vector in supplied vocabulary order. Use raw counts multiplied by 1+ln((1+training documents)/(1+document frequency)). No normalization.",
  function tfidf(train, vocab, test) {
    return test.map((d) =>
      vocab.map(
        (w) =>
          d.filter((x) => x === w).length *
          (1 +
            Math.log(
              (1 + train.length) /
                (1 + train.filter((t) => t.includes(w)).length),
            )),
      ),
    );
  },
  [
    [[["a"], ["b"]], ["a", "b"], [["a", "a"]]],
    [[["x"]], ["x"], [["y"]]],
    [[], ["a"], [["a"]]],
    [[["a", "a"], ["a"]], ["a", "b"], [["a", "b"]]],
    [[], [], [[]]],
  ],
);
