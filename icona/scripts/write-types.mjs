// Type-checks every generated icon and writes dist/index.d.ts and .d.cts.
//
// tsup can bundle declarations itself, but holding 10,000 modules in a bundler
// runs the CI machine out of memory. Every icon has the same type, so tsc emits
// the declarations (checking all sources as it goes) and this joins them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const packageRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "icona-types-"));

try {
  execFileSync(
    process.execPath,
    [tsc, "-p", packageRoot, "--rootDir", path.join(packageRoot, "src"), "--declaration", "--emitDeclarationOnly", "--outDir", out],
    { stdio: "inherit" }
  );

  const icons = [];
  const types = new Set();
  for (const file of fs.readdirSync(path.join(out, "icons")).sort()) {
    const source = fs.readFileSync(path.join(out, "icons", file), "utf8");
    const match = source.match(/export declare const (\w+): (.+);/);
    if (!match) throw new Error(`${file}: no icon declaration`);
    icons.push(match[1]);
    types.add(match[2].replace(/import\("react"\)/g, "react"));
  }
  if (types.size !== 1) throw new Error(`Expected one type for all icons, got:\n${[...types].join("\n")}`);

  const index = fs.readFileSync(path.join(out, "index.d.ts"), "utf8");
  const ownLines = index.split("\n").filter((line) => !/^(import|export (type )?\{)/.test(line));

  // IconBase itself is internal: only its public types go out.
  const base = fs
    .readFileSync(path.join(out, "IconBase.d.ts"), "utf8")
    .replace(/^interface InternalIconProps [^}]*\}\n/m, "")
    .replace(/^export declare const IconBase: .*\n/m, "")
    .trim();
  if (/IconBase|Internal/.test(base)) throw new Error("IconBase.d.ts changed shape: internals would be published");

  const bundle = [
    `import * as react from "react";`,
    base,
    `type Icon = ${[...types][0]};`,
    ...icons.map((name) => `export declare const ${name}: Icon;`),
    ...ownLines
  ].join("\n");

  for (const file of ["index.d.ts", "index.d.cts"]) {
    fs.writeFileSync(path.join(packageRoot, "dist", file), bundle);
  }
  console.log(`Wrote types for ${icons.length} icons`);
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
