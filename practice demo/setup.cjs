const fs = require("node:fs");
const secret = () => require("node:crypto").randomBytes(32).toString("hex");
const settings = {
  POSTGRES_DB: "judge0",
  POSTGRES_USER: "judge0",
  POSTGRES_HOST: "db",
  REDIS_HOST: "redis",
  POSTGRES_PASSWORD: secret(),
  REDIS_PASSWORD: secret(),
  SECRET_KEY_BASE: secret() + secret(),
  AUTHN_HEADER: "X-Auth-Token",
  AUTHN_TOKEN: secret(),
  AUTHZ_TOKEN: secret(),
  JUDGE0_TELEMETRY_ENABLE: false,
  ENABLE_CALLBACKS: false,
  ENABLE_ADDITIONAL_FILES: false,
  ENABLE_COMPILER_OPTIONS: false,
  ENABLE_COMMAND_LINE_ARGUMENTS: false,
  ENABLE_NETWORK: false,
  ALLOW_ENABLE_NETWORK: false,
  ENABLE_BATCHED_SUBMISSIONS: true,
  MAX_SUBMISSION_BATCH_SIZE: 16,
  CPU_TIME_LIMIT: 2,
  WALL_TIME_LIMIT: 5,
  MAX_FILE_SIZE: 64,
  MEMORY_LIMIT: 256000,
  COUNT: 2,
  INTERVAL: 0.15,
  RAILS_ENV: "production",
  RAILS_SERVER_PROCESSES: 1,
};
if (!fs.existsSync("judge0.conf"))
  fs.writeFileSync(
    "judge0.conf",
    Object.entries(settings)
      .map(([k, v]) => k + "=" + v + "\n")
      .join(""),
    { mode: 0o600 },
  );
if (!fs.existsSync("public/vs"))
  fs.cpSync("../node_modules/monaco-editor/min/vs", "public/vs", {
    recursive: true,
  });
const react = require("react"),
  icons = require("lucide-react");
const render = require("react-dom/server").renderToStaticMarkup;
const list =
  "Play Send Clock3 ChevronDown ChevronRight ChevronLeft RotateCcw Expand Minimize2 Terminal SquareCode FileText ListChecks CircleCheck CircleX Loader2 Lightbulb History CodeXml Check Minus Plus Bookmark RefreshCcw List X ArrowRight Info Timer Cpu MemoryStick".split(
    " ",
  );
fs.writeFileSync(
  "public/icons.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' +
    list
      .map(
        (name) =>
          '<symbol id="' +
          name +
          '" viewBox="0 0 24 24">' +
          render(react.createElement(icons[name])).replace(
            /^<svg[^>]*>|<\/svg>$/g,
            "",
          ) +
          "</symbol>",
      )
      .join("") +
    "</svg>",
);
