import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {createJudge} from "../src/training/lib/coding/judge.mjs";
import { problems } from "./problems.mjs";

const host = "127.0.0.1:4178";
const secret = fs
  .readFileSync("judge0.conf", "utf8")
  .match(/^AUTHN_TOKEN=(\w+)/m)[1];
const run=createJudge(secret);
let busy = false;
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".json": "application/json",
};
http
  .createServer(async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    if (req.headers.host !== host) return reply(403, {});
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    try {
      const url = new URL(req.url, "http://" + host);
      if (req.method === "POST" && url.pathname === "/run") {
        if (
          req.headers.origin !== "http://" + host ||
          req.headers["content-type"] !== "application/json"
        )
          return reply(403, {});
        let input = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          input += chunk;
          if (input.length > 40000)
            return reply(413, { error: "Solution too large." });
        }
        let d;
        try {
          d = JSON.parse(input);
        } catch {
          return reply(400, {});
        }
        if (
          !Number.isInteger(d?.id) ||
          !problems[d.id] ||
          typeof d.submit !== "boolean" ||
          !["javascript", "python"].includes(d.language) ||
          typeof d.code !== "string" ||
          !d.code.trim()
        )
          return reply(400, { error: "Check your code and language." });
        if (busy)
          return reply(429, {
            error: "Another run is in progress. Please retry shortly.",
          });
        busy = true;
        try {
          return reply(200, await run(d));
        } finally {
          busy = false;
        }
      }
      if (req.method !== "GET") return reply(405, {});
      if (url.pathname === "/questions")
        return reply(
          200,
          problems.map(({ hidden, ...p }) => p),
        );
      const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
      const file = path.resolve("public", name);
      if (
        !file.startsWith(path.resolve("public") + path.sep) ||
        !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
      )
        return reply(404, {});
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] || "application/octet-stream",
      });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error(e.message);
      reply(503, {
        error:
          "Judge0 did not return a result. Check the local services and retry.",
      });
    }
  })
  .listen(4178, "127.0.0.1", () => console.log("http://" + host));
