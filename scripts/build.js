import { readFileSync, writeFileSync } from "node:fs";
import { animation } from "./animation.js";

const output = new URL("../index.html", import.meta.url);
const source = (name) =>
  readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
const scripts = [
  "geometry.js",
  "motion.js",
  "renderer.js",
  "languages.js",
  "player.js",
];

const page = source("template.html")
  .replace("{{STYLE}}", () => source("style.css"))
  .replace("{{CODE}}", () => scripts.map(source).join("\n"))
  .replace("{{DATA}}", () => JSON.stringify(animation()));

writeFileSync(output, page);
console.log(`index.html (${Buffer.byteLength(page)} bytes)`);
