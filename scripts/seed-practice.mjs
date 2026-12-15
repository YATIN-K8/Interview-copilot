import { PrismaClient } from "@prisma/client";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import {checkBank} from "./coding/catalog.mjs";
import {checkProof} from "./coding/proof.mjs";
checkBank();
checkProof();
const db = new PrismaClient({ datasourceUrl: process.env.PRACTICE_DATABASE_URL || process.env.DATABASE_URL });
const folder = new URL("../prisma/seeds/", import.meta.url);
try {
  const files = (await readdir(folder)).filter(f => f.endsWith(".json"));
  const rows = (await Promise.all(files.map(async f => JSON.parse(await readFile(new URL(f,folder),"utf8"))))).flat();
  const data = rows.filter(row => row.language === "en").map(row => ({ ...row, source:row.source ?? "curated", id: createHash("sha256").update(row.language + row.questionText).digest("hex") }));
  const result = await db.questionBank.createMany({ data, skipDuplicates:true });
  console.log("Inserted",result.count,"questions out of",rows.length);
} finally {
  await db.$disconnect();
}
