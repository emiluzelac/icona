import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");

test("dist exports the full icon set", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  assert.ok(Array.isArray(mod.iconNames), "iconNames should be exported");
  assert.equal(mod.iconNames.length, 10110, `expected 10110 icons, got ${mod.iconNames.length}`);
  assert.deepEqual(
    [...mod.iconStyles].sort(),
    ["Bold", "BoldDuotone", "Broken", "LineDuotone", "Linear", "Outline"]
  );
});

test("each style has 1685 icons", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  for (const style of mod.iconStyles) {
    const exact = mod.iconNames.filter((n) => n.slice(-style.length) === style).length;
    assert.ok(exact >= 1685, `expected 1685 ${style} icons, got ${exact}`);
  }
});

test("renderToStaticMarkup produces an svg with currentColor and no hardcoded brand colors", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");

  for (const sampleName of ["AddCircleLinear", "HeartBold", "BellBoldDuotone", "AddLinear", "CloseLinear", "ChevronUpDownLinear"]) {
    const Icon = mod[sampleName];
    if (!Icon) continue;
    const html = renderToStaticMarkup(createElement(Icon, { size: 32, title: "t" }));
    assert.match(html, /^<svg/);
    assert.match(html, /viewBox=/);
    assert.match(html, /currentColor/);
    assert.doesNotMatch(html, /#1C274/i, "no hardcoded primary color should remain");
    assert.doesNotMatch(html, /#8E93A6/i, "no hardcoded secondary color should remain");
  }
});

async function render(name, props) {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  assert.ok(mod[name], `${name} should exist`);
  return renderToStaticMarkup(createElement(mod[name], props));
}

test("strokeWidth reaches the lines: 1.5 by default, and no path overrides it", async () => {
  for (const name of ["AddCircleLinear", "AddCircleBroken", "AddCircleLineDuotone", "HeartLinear"]) {
    assert.deepEqual((await render(name)).match(/stroke-width="[^"]*"/g), ['stroke-width="1.5"']);
    assert.deepEqual((await render(name, { strokeWidth: 1 })).match(/stroke-width="[^"]*"/g), ['stroke-width="1"']);
  }
});

test("lines inside a group that sets no width of its own still follow the prop", async () => {
  const html = await render("SmileCircleLinear", { strokeWidth: 2 });
  assert.match(html, /<circle(?![^>]*stroke-width)/);
  assert.match(html, /<ellipse[^>]*stroke-width="1"/);
});

test("accent dots keep their own width", async () => {
  assert.match(await render("ChatDotsLinear", { strokeWidth: 1 }), /<path[^>]*stroke-width="2"/);
});

test("rectangles keep their size", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  for (const name of mod.iconNames) {
    for (const rect of (await render(name)).match(/<rect[^>]*>/g) ?? []) {
      assert.match(rect, / width="[^"]+"/, `${name} has a rect with no width`);
      assert.match(rect, / height="[^"]+"/, `${name} has a rect with no height`);
    }
  }
});

test("every icon is in exactly one category", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  const listed = mod.iconCategories.flatMap((c) => c.icons);
  const bases = mod.iconNames.filter((n) => n.endsWith("Linear")).map((n) => n.slice(0, -"Linear".length));
  assert.deepEqual([...listed].sort(), [...bases].sort());
});

test("Icona's own icons are marked", async () => {
  const mod = await import(path.join(packageRoot, "dist", "index.js"));
  assert.deepEqual([...mod.iconaOriginals], ["ChevronUpDown", "ListBulleted", "ListNumbered"]);
});
