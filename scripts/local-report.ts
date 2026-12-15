import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { LocalReport } from "../src/components/local-report";
writeFileSync(
  "build/local-interview/index.html",
  "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Antifirm · Local interview</title><style>body{background:#090a10;color:#f2f4fa}summary{cursor:pointer;color:#9cb8ff}p{color:#cdd3df}</style>" +
    renderToStaticMarkup(React.createElement(LocalReport)),
);
