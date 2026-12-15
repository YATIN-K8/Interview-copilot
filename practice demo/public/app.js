const $ = (q) => document.querySelector(q);
const ico = (name) =>
  '<svg class="ico" aria-hidden="true"><use href="/icons.svg#' +
  name +
  '"/></svg>';
document
  .querySelectorAll("[data-i]")
  .forEach((i) => (i.outerHTML = ico(i.dataset.i)));
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const fmt = (v) => JSON.stringify(v).replaceAll(",", ", ");
const duration = (ms) =>
  [ms / 3600000, (ms / 60000) % 60, (ms / 1000) % 60]
    .map((n) => String(Math.floor(Math.max(0, n))).padStart(2, "0"))
    .join(":");
const lang = $("select");
const store = (key, value) =>
  localStorage.setItem("practice." + key, JSON.stringify(value));
const get = (key, def) =>
  JSON.parse(localStorage.getItem("practice." + key) ?? "null") ?? def;
let id,
  p,
  all,
  editor,
  start,
  solved,
  rows,
  error,
  busy = false,
  mode = "cases",
  which = 0,
  submitted = false;
const draft = () => id + "." + lang.value;
function timer() {
  $("#clock span").textContent = duration(solved ?? Date.now() - start);
  $("#clock").classList.toggle("done", solved != null);
  $("#clock").title =
    (solved == null ? "Elapsed time" : "Time to first accepted submission") +
    " · Click to start a new attempt";
}
function starter() {
  return lang.value === "python"
    ? "def " +
        p.fn +
        "(" +
        p.params +
        "):\n    # Write your solution here\n    pass\n"
    : "function " +
        p.fn +
        "(" +
        p.params +
        ") {\n    // Write your solution here\n\n}\n";
}
function changeLanguage() {
  store("language", lang.value);
  editor.setModel(
    monaco.editor.createModel(get(draft(), starter()), lang.value),
  );
  monaco.editor
    .getModels()
    .filter((m) => m !== editor.getModel())
    .forEach((m) => m.dispose());
  rows = error = null;
  which = 0;
  output("cases");
  $("#saved").textContent = "Autosave on";
}
function load(index) {
  id = index;
  p = all[id];
  store("current", id);
  start = get("start" + id, Date.now());
  store("start" + id, start);
  solved = get("solved" + id, null);
  timer();
  $("#position").textContent = id + 1 + " / " + all.length;
  $("#prev").disabled = id === 0;
  $("#next").disabled = id === all.length - 1;
  description();
  changeLanguage();
  $("#clock").disabled = $("#run").disabled = $("#submit").disabled = false;
}
function inputs(args) {
  return args
    .map((v, i) => p.params.split(", ")[i] + " = " + fmt(v))
    .join(", ");
}
function description() {
  $("#description").classList.add("active");
  $("#history").classList.remove("active");
  $("article").innerHTML =
    "<h1>" +
    p.title +
    '</h1><div class="row"><span class="badge ' +
    p.level +
    '">' +
    p.level +
    '</span><span class="badge">' +
    p.topic +
    "</span>" +
    (solved == null
      ? ""
      : '<span class="row pass">' + ico("CircleCheck") + "Solved</span>") +
    "</div><p>" +
    p.description +
    "</p><p>" +
    p.detail +
    "</p>" +
    p.examples
      .map(
        ([args, expected, note], i) =>
          "<h3>Example " +
          (i + 1) +
          "</h3><pre><span>Input:</span>  " +
          esc(inputs(args)) +
          "\n<span>Output:</span> " +
          fmt(expected) +
          '</pre><div class="caption">' +
          note +
          "</div>",
      )
      .join("") +
    "<h3>Constraints</h3><ul>" +
    p.constraints.map((c) => "<li>" + c + "</li>").join("") +
    '</ul><details><summary class="row">' +
    ico("Lightbulb") +
    " Reveal hint</summary><p>" +
    p.hint +
    "</p></details>";
  $("article").scrollTop = 0;
}
function historyView() {
  $("#description").classList.remove("active");
  $("#history").classList.add("active");
  $("article").innerHTML =
    '<h1>Submissions</h1><div class="muted">' +
    p.title +
    "</div>" +
    (get("history" + id, [])
      .map(
        (h) =>
          '<details class="block"><summary><span class="' +
          (h.ok ? "pass" : "fail") +
          '">' +
          (h.ok ? "Accepted" : "Failed") +
          "</span> · " +
          h.passed +
          " · " +
          esc(h.language) +
          " · " +
          duration(h.ms) +
          '</summary><p class="caption">' +
          new Date(h.date).toLocaleString() +
          "</p><pre>" +
          esc(h.code) +
          "</pre></details>",
      )
      .join("") ||
      "<p>No submissions yet. Submit your code to check all test cases.</p>");
}
function output(tab) {
  mode = tab;
  $("#cases").classList.toggle("active", mode === "cases");
  $("#result").classList.toggle("active", mode === "result");
  const el = $("#output"),
    result = mode === "result";
  if (result && (busy || error || !rows)) {
    el.textContent = busy
      ? "Running your code in Judge0…"
      : error || "Run your code to see results here.";
    return;
  }
  const field = (k, v) =>
    '<div class="key">' + k + '</div><div class="data">' + esc(v) + "</div>";
  const r = rows?.[which];
  const passed = rows?.filter((x) => x.correct).length;
  const ok = rows && passed === rows.length;
  const list = result ? rows : p.examples;
  if (which >= list.length) which = 0;
  let html = result
    ? '<div class="metrics"><strong class="' +
      (ok ? "pass" : "fail") +
      '">' +
      (ok
        ? submitted
          ? "Accepted"
          : "Examples passed"
        : esc(rows.find((x) => !x.correct).status)) +
      "</strong><span>" +
      passed +
      " / " +
      rows.length +
      " passed</span><span>Peak " +
      Math.max(...rows.map((x) => x.ms)) +
      " ms · " +
      (Math.max(...rows.map((x) => x.kb)) / 1024).toFixed(1) +
      " MB</span></div>"
    : "";
  html +=
    '<div class="tabs">' +
    list
      .map(
        (x, i) =>
          '<button data-case="' +
          i +
          '" class="' +
          (which === i ? "chosen" : "") +
          '">' +
          (result
            ? '<span class="' +
              (x.correct ? "pass" : "fail") +
              '">' +
              (x.correct ? "✓" : "×") +
              "</span> "
            : "") +
          (x.hidden ? "Hidden " + (i - 2) : "Case " + (i + 1)) +
          "</button>",
      )
      .join("") +
    "</div>";
  if (result && r.hidden)
    html +=
      "<p>" +
      esc(r.status) +
      " · Hidden inputs and expected output are private.</p>";
  else {
    const [args, expected] = p.examples[which];
    html += field("Input", inputs(args));
    if (result)
      html += field(r.error ? "Error" : "Your output", r.error || r.actual);
    html += field("Expected output", fmt(expected));
    if (result && r.logs) html += field("Console", r.logs);
  }
  el.innerHTML = html;
  el.scrollTop = 0;
  el.querySelectorAll("[data-case]").forEach(
    (b) =>
      (b.onclick = () => {
        which = Number(b.dataset.case);
        output(mode);
      }),
  );
}
function collapse(small) {
  $(".column").classList.toggle("small", small);
  $("#collapse").innerHTML = ico(small ? "Plus" : "Minus");
}
async function execute(submit) {
  if (busy || !editor) return;
  const time = Date.now(),
    ms = time - start,
    code = editor.getValue(),
    language = lang.value;
  submitted = submit;
  error = null;
  rows = null;
  busy = true;
  which = 0;
  const buttons = [
    "#run",
    "#submit",
    "#reset",
    "#prev",
    "#next",
    "#list",
    "#clock",
    "select",
  ].map($);
  const old = buttons.map((b) => b.disabled);
  buttons.forEach((b) => (b.disabled = true));
  editor.updateOptions({ readOnly: true });
  collapse(false);
  output("result");
  try {
    const res = await fetch("/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, language, id, submit }),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "Unable to run code.");
    rows = data;
    which = Math.max(
      0,
      rows.findIndex((r) => !r.correct),
    );
    if (submit) {
      const ok = rows.every((r) => r.correct);
      if (ok && solved == null) {
        solved = ms;
        store("solved" + id, solved);
        timer();
      }
      const item = {
        ok,
        language,
        ms,
        code,
        date: time,
        passed: rows.filter((r) => r.correct).length + "/" + rows.length,
      };
      store("history" + id, [item, ...get("history" + id, [])].slice(0, 15));
      if ($("#history").classList.contains("active")) historyView();
      else if (ok) description();
    }
  } catch (e) {
    error = e.message;
  } finally {
    busy = false;
    buttons.forEach((b, i) => (b.disabled = old[i]));
    editor.updateOptions({ readOnly: false });
    output("result");
  }
}
require.config({ paths: { vs: "/vs" } });
require(["vs/editor/editor.main"], async () => {
  all = await fetch("/questions").then((r) => r.json());
  lang.value = get("language", "python");
  await document.fonts.load("14px Mono");
  monaco.editor.defineTheme("antifirm", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#0f0f10",
      "editor.lineHighlightBackground": "#19191c",
      "editorLineNumber.foreground": "#747482",
    },
  });
  editor = monaco.editor.create($("#editor"), {
    model: null,
    theme: "antifirm",
    fontSize: 14,
    fontFamily: "Mono, monospace",
    lineHeight: 24,
    automaticLayout: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    padding: { top: 16 },
    tabSize: 4,
    lineNumbersMinChars: 3,
    overviewRulerLanes: 0,
    wordWrap: "on",
    fixedOverflowWidgets: true,
  });
  editor.onDidChangeModelContent(() => {
    store(draft(), editor.getValue());
    $("#saved").textContent = "Saved locally";
    if (rows || error) {
      rows = error = null;
      which = 0;
      output("cases");
    }
  });
  editor.onDidChangeCursorPosition(
    (e) =>
      ($("#cursor").textContent =
        "Ln " + e.position.lineNumber + ", Col " + e.position.column),
  );
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
    execute(false),
  );
  load(get("current", 0));
  setInterval(timer, 500);
  lang.onchange = changeLanguage;
  $("#prev").onclick = () => load(id - 1);
  $("#next").onclick = () => load(id + 1);
  $("#description").onclick = description;
  $("#history").onclick = historyView;
  $("#cases").onclick = () => {
    collapse(false);
    which = 0;
    output("cases");
  };
  $("#result").onclick = () => {
    collapse(false);
    which = 0;
    output("result");
  };
  $("#run").onclick = () => execute(false);
  $("#submit").onclick = () => execute(true);
  $("#collapse").onclick = () =>
    collapse(!$(".column").classList.contains("small"));
  $("#expand").onclick = () =>
    ($("#expand").innerHTML = ico(
      $("main").classList.toggle("wide") ? "Minimize2" : "Expand",
    ));
  $("#reset").onclick = () => {
    if (confirm("Replace your current code with the starter code?"))
      editor.setValue(starter());
  };
  $("#clock").onclick = () => {
    if (
      !confirm(
        "Restart the timer and restore starter code for this language? Past submissions will stay in History.",
      )
    )
      return;
    localStorage.removeItem("practice." + draft());
    store("start" + id, Date.now());
    store("solved" + id, null);
    load(id);
  };
  $("#close").onclick = () => $("dialog").close();
  $("#list").onclick = () => {
    $("#choices").innerHTML = all
      .map(
        (q, i) =>
          '<button data-id="' +
          i +
          '">' +
          (get("solved" + i, null) != null ? ico("CircleCheck") : i + 1) +
          " " +
          q.title +
          '<span class="push"></span><span class="badge ' +
          q.level +
          '">' +
          q.level +
          "</span></button>",
      )
      .join("");
    document.querySelectorAll("[data-id]").forEach(
      (b) =>
        (b.onclick = () => {
          load(Number(b.dataset.id));
          $("dialog").close();
        }),
    );
    $("dialog").showModal();
  };
});
