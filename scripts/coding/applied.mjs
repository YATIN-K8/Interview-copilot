import { task as t, one } from "./core.mjs";
t(
  10,
  "Group by Word Length",
  "Return an object from decimal length strings to words in input order. Input uses ASCII.",
  function lengthGroups(words) {
    let r = {};
    for (let w of words) (r[w.length] || (r[w.length] = [])).push(w);
    return r;
  },
  one(
    ["hi", "there", "go"],
    ["", "a"],
    [],
    ["x", "x"],
    ["one", "two", "four", "five"],
  ),
);
t(
  11,
  "Department Statistics",
  "Rows are [name,department,salary]. Return [department to highest paid name, department to mean salary, sorted names above 80000]. Break ties by first occurrence.",
  function departments(rows) {
    let best = {},
      total = {},
      count = {},
      names = {},
      high = [];
    for (let [n, d, s] of rows) {
      if (!(d in best) || best[d] < s) {
        best[d] = s;
        names[d] = n;
      }
      total[d] = (total[d] || 0) + s;
      count[d] = (count[d] || 0) + 1;
      if (s > 80000) high.push(n);
    }
    for (let d in total) total[d] /= count[d];
    return [names, total, high.sort()];
  },
  one(
    [
      ["Jo", "IT", 90000],
      ["Li", "IT", 85000],
      ["Mei", "HR", 70000],
    ],
    [["A", "UX", 80000]],
    [],
    [
      ["Z", "A", 81000],
      ["B", "B", 100000],
    ],
    [
      ["X", "Dev", 0],
      ["Y", "Dev", 0],
    ],
  ),
);
t(
  12,
  "Notification Factory",
  "For each [channel,message], return CHANNEL:message for email, sms or push (case insensitive), otherwise null.",
  function notifications(requests) {
    return requests.map(([k, v]) =>
      ["EMAIL", "PUSH", "SMS"].includes(k.toUpperCase())
        ? k.toUpperCase() + ":" + v
        : null,
    );
  },
  one(
    [
      ["sms", "hi"],
      ["EMAIL", "ok"],
    ],
    [["mail", "x"]],
    [],
    [["Push", ""]],
    [
      ["email", "a"],
      ["email", "b"],
      ["sms", "b"],
    ],
  ),
);
t(
  13,
  "Group by Property",
  "Given objects and an existing string property, return an object of arrays keyed by its value. Preserve input order inside groups.",
  function groupBy(items, key) {
    let r = Object.create(null);
    for (let x of items) (r[x[key]] || (r[x[key]] = [])).push(x);
    return r;
  },
  [
    [[{ a: "x" }, { a: "y" }, { a: "x", v: 3 }], "a"],
    [[{ b: "z", a: "x" }], "b"],
    [[], "k"],
    [[{ k: "__proto__" }], "k"],
    [[{ a: "1" }, { a: "1" }], "a"],
  ],
);
t(
  14,
  "Local Storage Adapter",
  "Operations are [set,key,value], [raw,key,unparsedString], [remove,key], [get,key,fallback]. Return only get results, parsing JSON or using the fallback for missing/malformed values.",
  function storage(ops) {
    let m = new Map(),
      r = [];
    for (let [op, k, v] of ops) {
      if (op === "get") {
        try {
          r.push(JSON.parse(m.get(k)));
        } catch {
          r.push(v);
        }
      } else if (op === "remove") m.delete(k);
      else m.set(k, op === "set" ? JSON.stringify(v) : v);
    }
    return r;
  },
  one(
    [
      ["set", "x", 1],
      ["get", "x", 0],
    ],
    [
      ["raw", "a", "oops"],
      ["get", "a", 7],
    ],
    [],
    [
      ["set", "a", false],
      ["get", "a", true],
      ["remove", "a"],
      ["get", "a", true],
    ],
    [
      ["raw", "a", "null"],
      ["get", "a", 2],
    ],
    [
      ["set", "x", { a: 1 }],
      ["get", "x", null],
    ],
  ),
);
t(
  17,
  "Calculator Test Oracle",
  'Given a batch of [add,a,b], [divide,a,b] or [prime,n] test inputs, return expected results. Divide truncates toward zero and zero divisors yield "ArithmeticException".',
  function calculatorOracle(tests) {
    return tests.map(([op, a, b]) => {
      if (op === "add") return a + b;
      if (op === "divide") return b ? Math.trunc(a / b) : "ArithmeticException";
      for (let i = 2; i * i <= a; i++) if (a % i === 0) return false;
      return a >= 2;
    });
  },
  one(
    [
      ["add", 2, 3],
      ["divide", 7, 2],
    ],
    [["divide", 1, 0]],
    [
      ["prime", 1],
      ["prime", 2],
      ["prime", 4],
    ],
    [
      ["add", -9, 9],
      ["divide", -5, 2],
    ],
    [
      ["prime", -3],
      ["prime", 49],
      ["prime", 97],
    ],
  ),
);
const todos = one(
  [
    ["add", "a"],
    ["toggle", 1],
  ],
  [
    ["add", "x"],
    ["remove", 1],
  ],
  [],
  [
    ["add", "a"],
    ["add", "b"],
    ["toggle", 2],
    ["toggle", 2],
  ],
  [
    ["toggle", 1],
    ["add", "x"],
    ["remove", 2],
  ],
  [
    ["add", "a"],
    ["remove", 1],
    ["add", "b"],
  ],
);
t(
  18,
  "Todo Service Test Oracle",
  "Return the final list of [id,title,completed] after add, toggle and remove actions. IDs start at 1, increase on each add, and are never reused. Ignore missing IDs.",
  function todoOracle(actions) {
    let m = new Map(),
      n = 0;
    for (let [k, x] of actions) {
      if (k === "add") m.set(++n, [n, x, false]);
      else if (k === "remove") m.delete(x);
      else if (m.has(x)) m.get(x)[2] = !m.get(x)[2];
    }
    return [...m.values()];
  },
  todos,
);
t(
  24,
  "Top Cities",
  "Each record is [city,year,amount]. Return up to three cities by descending total of positive amounts for the requested year. Break ties alphabetically.",
  function topCities(records, year) {
    let m = {};
    for (let [c, y, a] of records)
      if (y === year && a > 0) m[c] = (m[c] || 0) + a;
    return Object.keys(m)
      .sort((a, b) => m[b] - m[a] || (a < b ? -1 : 1))
      .slice(0, 3);
  },
  [
    [
      [
        ["A", 2024, 2],
        ["B", 2024, 3],
      ],
      2024,
    ],
    [[["A", 2023, 9]], 2024],
    [[], 2000],
    [
      [
        ["A", 1, -5],
        ["C", 1, 1],
        ["B", 1, 1],
      ],
      1,
    ],
    [
      [
        ["D", 1, 5],
        ["D", 1, 4],
        ["A", 1, 7],
        ["B", 1, 6],
        ["C", 1, 4],
      ],
      1,
    ],
  ],
);
t(
  25,
  "Singleton Initialization Trace",
  "Model singleton creation. Events are get or idle. Return cumulative instance counts at startup and after each event. Eager allocates at startup. Holder and doubleChecked allocate once on first get. This is a serial trace, not a race test.",
  function singleton(mode, events) {
    let n = mode === "eager" ? 1 : 0;
    return [n, ...events.map((x) => (x === "get" ? (n = 1) : n))];
  },
  [
    ["holder", ["idle", "get", "get"]],
    ["eager", ["get"]],
    ["doubleChecked", []],
    ["eager", []],
    ["doubleChecked", ["idle", "get", "idle", "get"]],
  ],
);
t(
  26,
  "Payment Strategy Dispatch",
  "Each step is [use,provider] or [pay,cents]. Starting without a provider, return [provider,cents] for each pay using card, paypal or crypto. Return null for unknown providers or non-positive payments.",
  function payments(ops) {
    let p,
      r = [];
    for (let [k, v] of ops)
      if (k === "use") p = v;
      else
        r.push(
          ["card", "paypal", "crypto"].includes(p) && v > 0 ? [p, v] : null,
        );
    return r;
  },
  one(
    [
      ["use", "card"],
      ["pay", 90],
    ],
    [["pay", 5]],
    [],
    [
      ["use", "crypto"],
      ["pay", 2],
      ["use", "paypal"],
      ["pay", 4],
    ],
    [
      ["use", "cash"],
      ["pay", 3],
      ["use", "card"],
      ["pay", 0],
    ],
  ),
);
t(
  27,
  "Price Observers",
  "Return [log,alerts]. Log the initial price and all subsequent changes. Alert with the new price on each crossing between below and at-or-above threshold in either direction.",
  function priceEvents(prices, threshold) {
    let log = [],
      alerts = [];
    prices.forEach((x, i) => {
      if (x !== prices[i - 1]) log.push(x);
      if (i && x < threshold !== prices[i - 1] < threshold) alerts.push(x);
    });
    return [log, alerts];
  },
  [
    [[1, 3, 2], 3],
    [[5, 5, 5], 5],
    [[], 1],
    [[0, 1, 2, 2, 4, 5], 3],
    [[8, 2, 10, 1], 5],
  ],
);
t(
  28,
  "Search Debounce and Cache",
  "Events are [timeMs,term,latencyMs,result] sorted by time. Wait 300 ms before lookup. A new event before completion cancels the pending request. Ignore short terms (<2). Cache successful results indefinitely. Return [timeMs,results] emissions, using [] on null errors.",
  function searchEvents(events) {
    let cache = new Map(),
      r = [];
    events.forEach(([ms, s, delay, value], i) => {
      if (s.length < 2) return;
      let time = ms + 300 + (cache.has(s) ? 0 : delay);
      if (events[i + 1] && events[i + 1][0] < time) return;
      if (cache.has(s)) value = cache.get(s);
      if (value != null) cache.set(s, value);
      r.push([time, value || []]);
    });
    return r;
  },
  one(
    [
      [0, "aa", 10, [1]],
      [40, "ab", 20, [2]],
    ],
    [[0, "a", 10, [1]]],
    [
      [0, "xy", 100, null],
      [500, "xy", 30, [1]],
    ],
    [
      [0, "ok", 10, [4]],
      [400, "ok", 10, [0]],
    ],
    [
      [0, "ab", 500, [1]],
      [350, "cd", 0, [3]],
    ],
  ),
);
t(
  29,
  "Shopping Cart Events",
  "Items are [id,unitPrice,quantity]. Apply [+,id], [-,id] and [remove,id]. Drop zero quantities. Return [remaining items in original order,total].",
  function cart(items, events) {
    for (let [op, id] of events) {
      let x = items.find((y) => y[0] === id);
      if (x) x[2] = op === "remove" ? 0 : x[2] + (op === "+" ? 1 : -1);
      items = items.filter((x) => x[2]);
    }
    return [items, items.reduce((a, x) => a + x[1] * x[2], 0)];
  },
  [
    [[[1, 3, 2]], [["+", 1]]],
    [[[2, 9, 1]], [["-", 2]]],
    [[], []],
    [
      [
        [1, 5, 2],
        [2, 4, 2],
      ],
      [
        ["remove", 1],
        ["-", 2],
      ],
    ],
    [[[3, 1, 2]], [["+", 9]]],
  ],
);
t(
  30,
  "HTTP Retry Policy",
  "Attempts contain [status,durationMs]. Return [authorization or null, spinner shown, retry delays in ms, redirect to login]. Use Bearer token. Retry 5xx at 1000 then 2000 ms if another attempt exists. Show spinner for total elapsed >200 ms. Stop immediately on any other status.",
  function intercept(token, attempts) {
    let elapsed = 0,
      d = [],
      login = false;
    for (let [i, [s, ms]] of attempts.entries()) {
      elapsed += ms;
      login = s === 401;
      if (s < 500 || i === 2 || i + 1 === attempts.length) break;
      d.push(1000 * 2 ** i);
      elapsed += 1000 * 2 ** i;
    }
    return [token ? "Bearer " + token : null, elapsed > 200, d, login];
  },
  [
    ["demo", [[200, 200]]],
    ["", [[401, 500]]],
    [
      "x",
      [
        [500, 1],
        [502, 1],
        [200, 1],
      ],
    ],
    [
      "",
      [
        [400, 201],
        [200, 2],
      ],
    ],
    [
      "t",
      [
        [503, 40],
        [401, 10],
        [200, 1],
      ],
    ],
  ],
);
t(
  31,
  "Type Utility Transformations",
  "Model a record schema. Each field has optional, readonly and optionally fields for nested records. Return the schema after pick, omit, partial, readonly or deepReadonly. Only deepReadonly recurses. Keys apply only to pick and omit.",
  function schemaTransform(schema, op, keys) {
    function visit(s) {
      for (let k of Object.keys(s)) {
        if (op === "pick" || op === "omit") {
          if (keys.includes(k) !== (op === "pick")) delete s[k];
        } else if (op === "partial") s[k].optional = true;
        else {
          s[k].readonly = true;
          if (op === "deepReadonly" && s[k].fields) visit(s[k].fields);
        }
      }
    }
    visit(schema);
    return schema;
  },
  ["pick", "omit", "partial", "readonly", "deepReadonly"].map((op) => [
    {
      a: { readonly: false, optional: false },
      b: {
        optional: false,
        readonly: false,
        fields: { x: { readonly: false, optional: true } },
      },
    },
    op,
    ["b"],
  ]),
);
t(
  37,
  "Order Compensation Tests",
  "Given validation, payment and storage success flags, return the ordered call names. Start with validate, then charge, save and email. Stop on failure and refund only after failed save.",
  function orderTrace(valid, paid, saved) {
    let a = ["validate"];
    if (valid) {
      a.push("charge");
      if (paid) a.push("save", saved ? "email" : "refund");
    }
    return a;
  },
  [
    [true, true, true],
    [false, true, true],
    [true, false, true],
    [true, true, false],
    [false, false, false],
  ],
);
t(
  38,
  "User Table View Tests",
  'Return "spinner" while loading, "error" on error, otherwise [name,email,role] rows filtered by case-insensitive name substring, preserving order.',
  function userView(status, rows, query) {
    return status === "loading"
      ? "spinner"
      : status === "error"
        ? "error"
        : rows.filter((r) => r[0].toLowerCase().includes(query.toLowerCase()));
  },
  [
    [
      "ready",
      [
        ["Jay", "j", "dev"],
        ["Ana", "a", "hr"],
      ],
      "AN",
    ],
    ["loading", [], ""],
    ["error", [], ""],
    ["ready", [], "x"],
    ["ready", [["Jo", "j", "it"]], ""],
  ],
);
t(
  39,
  "Todo State Snapshots",
  "Apply [add,title], [toggle,id], [remove,id] and [filter,all|done|active]. IDs increase from 1. Start with all. After every event return a snapshot of visible IDs in creation order. Ignore missing IDs.",
  function snapshots(events) {
    let a = [],
      n = 0,
      f = "all";
    return events.map(([k, x]) => {
      if (k === "add") a.push([++n, false]);
      if (k === "remove") a = a.filter(([id]) => id !== x);
      if (k === "filter") f = x;
      if (k === "toggle")
        for (let item of a) if (item[0] === x) item[1] = !item[1];
      return a
        .filter(([, d]) => f === "all" || d === (f === "done"))
        .map(([id]) => id);
    });
  },
  [
    ...todos,
    [
      [
        ["add", "x"],
        ["filter", "done"],
        ["toggle", 1],
        ["filter", "active"],
      ],
    ],
  ],
);
t(
  42,
  "Bounded Queue Trace",
  'Process [put,value], [take], [size] in order. Return "blocked" when full on put or empty on take, otherwise true for put, removed value for take and count for size. Blocked calls are not retried. This checks queue semantics, not thread safety.',
  function queueTrace(capacity, ops) {
    let a = [];
    return ops.map(([k, v]) => {
      if (k === "size") return a.length;
      if (k === "take") return a.length ? a.shift() : "blocked";
      if (a.length === capacity) return "blocked";
      a.push(v);
      return true;
    });
  },
  [
    [1, [["put", 2], ["put", 3], ["take"]]],
    [2, [["take"], ["size"]]],
    [1, []],
    [2, [["put", 1], ["put", 2], ["size"], ["take"], ["take"]]],
    [1, [["put", 0], ["take"], ["take"]]],
  ],
);
t(
  43,
  "Registration Side Effects",
  "Simulate the service. Inputs indicate duplicate email, encoding success, save success and mail success. Return calls in order from check, encode, save, welcome and append error at the first failed step.",
  function register(duplicate, encoded, saved, mailed) {
    let a = [],
      ok = [!duplicate, encoded, saved, mailed];
    for (let [i, x] of ["check", "encode", "save", "welcome"].entries()) {
      a.push(x);
      if (!ok[i]) {
        a.push("error");
        break;
      }
    }
    return a;
  },
  [
    [false, true, true, true],
    [true, true, true, true],
    [false, false, true, true],
    [false, true, false, true],
    [false, true, true, false],
  ],
);
t(
  44,
  "Rate Limiter Simulation",
  "Return booleans for requests at sorted nonnegative times. Fixed windows start at 0. Sliding windows count accepted requests in (t-width,t]. Bucket starts full with limit tokens and refills continuously at limit/width per time unit.",
  function rateLimit(mode, limit, width, times) {
    let a = [],
      last = 0,
      tokens = limit;
    return times.map((t) => {
      if (mode === "bucket") {
        tokens = Math.min(limit, tokens + ((t - last) * limit) / width);
        last = t;
        if (tokens < 1) return false;
        tokens--;
        return true;
      }
      a = a.filter((x) =>
        mode === "fixed"
          ? Math.floor(x / width) === Math.floor(t / width)
          : x > t - width,
      );
      if (a.length >= limit) return false;
      a.push(t);
      return true;
    });
  },
  ["fixed", "sliding", "bucket"].flatMap((mode) => [
    [mode, 2, 10, [8, 9, 10, 13, 18, 19]],
    [mode, 1, 5, [0, 0, 5, 6, 10]],
  ]),
  {
    description:
      "Implement the admission decisions for fixed, sliding and bucket strategies. Requests are processed sequentially.",
  },
);
t(
  45,
  "Nested Transactions",
  "Operations are arrays beginning with set, get, delete, begin, commit or rollback. Return get values only, using null for missing keys. Transaction boundaries are balanced.",
  function transactions(ops) {
    let m = new Map(),
      a = [],
      r = [];
    for (let [k, x, v] of ops) {
      if (k === "set") m.set(x, v);
      if (k === "delete") m.delete(x);
      if (k === "get") r.push(m.has(x) ? m.get(x) : null);
      if (k === "begin") a.push(new Map(m));
      if (k === "rollback") m = a.pop();
      if (k === "commit") a.pop();
    }
    return r;
  },
  one(
    [
      ["set", "a", 1],
      ["begin"],
      ["set", "a", 2],
      ["get", "a"],
      ["rollback"],
      ["get", "a"],
    ],
    [["get", "x"]],
    [],
    [
      ["begin"],
      ["begin"],
      ["set", "x", 7],
      ["commit"],
      ["rollback"],
      ["get", "x"],
    ],
    [["set", "x", 0], ["begin"], ["delete", "x"], ["rollback"], ["get", "x"]],
    [["begin"], ["set", "x", 1], ["commit"], ["get", "x"]],
  ),
);
t(
  47,
  "Validation Plugins",
  "Rules are [field,plugin,argument]. Support required (nonempty), minLength, equals (another field), available (not in supplied taken list). Unknown plugins fail. Return failing field:plugin strings in rule order. Missing values are empty strings.",
  function validation(values, rules, taken) {
    return rules
      .filter(([k, op, v]) => {
        let x = values[k] || "";
        return op === "required"
          ? !x
          : op === "minLength"
            ? x.length < v
            : op === "equals"
              ? x !== (values[v] || "")
              : op === "available"
                ? taken.includes(x)
                : true;
      })
      .map(([k, op]) => k + ":" + op);
  },
  [
    [{ x: "a" }, [["x", "minLength", 2]], []],
    [{ x: "a", y: "a" }, [["x", "equals", "y"]], []],
    [
      {},
      [
        ["a", "required"],
        ["a", "custom"],
      ],
      [],
    ],
    [{ x: "ab" }, [["x", "available"]], ["ab"]],
    [{ a: "x" }, [["a", "equals", "b"]], []],
  ],
);
t(
  48,
  "Event Processing Pipeline",
  "Process integers through [filter,min], [multiply,factor], [add,n] and [validate,max]. Drop values below min. If a value exceeds max at validation, send the original to dead letters and stop processing it. Return [even outputs,odd outputs,dead letters] preserving order.",
  function pipeline(records, stages) {
    let r = [[], [], []];
    outer: for (let x of records) {
      let v = x;
      for (let [k, n] of stages) {
        if (k === "filter" && v < n) continue outer;
        if (k === "add") v += n;
        if (k === "multiply") v *= n;
        if (k === "validate" && v > n) {
          r[2].push(x);
          continue outer;
        }
      }
      r[Math.abs(v % 2)].push(v);
    }
    return r;
  },
  [
    [
      [1, 2, 3],
      [
        ["multiply", 2],
        ["validate", 4],
      ],
    ],
    [
      [0, 2, 5],
      [
        ["filter", 1],
        ["add", 1],
      ],
    ],
    [[], []],
    [[-1, 0, 1], []],
    [
      [1, 5],
      [
        ["validate", 3],
        ["multiply", 10],
      ],
    ],
  ],
);
