// Runs the page extractor and the tree renderer against jsdom.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const PAGE = `<!doctype html><html lang="en"><head>
<title>Test page</title>
<meta name="description" content="A page">
<link rel="canonical" href="https://example.com/p">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","@id":"#org","name":"Org"},{"@type":"WebPage","publisher":{"@id":"#org"}}]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"P","gtin13":0123456789012}</script>
<script type="application/ld+json">{ not json </script>
<script type="application/ld+json">   </script>
<script type="application/ld+json">[{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[]}]</script>
</head><body>
<div itemscope itemtype="https://schema.org/Product">
  <span itemprop="name">Micro</span>
  <div itemprop="offers" itemscope itemtype="https://schema.org/Offer">
    <meta itemprop="price" content="9.99"><meta itemprop="priceCurrency" content="USD">
  </div>
</div>
<div vocab="https://schema.org/" typeof="Person"><span property="name">Ada</span></div>
</body></html>`;

let extractPage;
let renderTree;
let highlight;

before(async () => {
  const dom = new JSDOM(PAGE, { url: "https://example.com/p" });
  const injected = dom.window.document.createElement("script");
  injected.type = "application/ld+json";
  injected.textContent = '{"@context":"https://schema.org","@type":"Event","name":"Added later"}';
  dom.window.document.head.appendChild(injected);

  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.location = dom.window.location;
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.fetch = async () => ({ ok: true, text: async () => PAGE });
  ({ extractPage } = await import("../app/extract.js"));
  ({ renderTree, highlight } = await import("../app/tree.js"));
});

test("extractPage flattens @graph and keeps its @context", async () => {
  const out = await extractPage();
  const org = out.items.find((i) => i.data["@type"] === "Organization");
  assert.equal(org.context, "https://schema.org");
  assert.equal(org.block, 1);
  assert.equal(org.inSource, true);
});

test("extractPage reports bare numbers as an error instead of hiding them", async () => {
  const out = await extractPage();
  const product = out.items.find((i) => i.data.name === "P");
  assert.equal(product.data.gtin13, "0123456789012");
  assert.equal(product.repaired, true);
  assert.ok(out.errors.some((e) => e.block === 2 && e.repaired));
  assert.ok(out.errors.some((e) => e.block === 3 && !e.repaired));
});

test("extractPage warns about empty scripts and marks injected JSON-LD", async () => {
  const out = await extractPage();
  assert.ok(out.warnings.some((w) => w.block === 4));
  const injected = out.items.find((i) => i.data.name === "Added later");
  assert.equal(injected.inSource, false);
  assert.equal(out.sourceChecked, true);
});

test("extractPage converts Microdata and RDFa", async () => {
  const out = await extractPage();
  const micro = out.items.filter((i) => i.format === "microdata");
  assert.equal(micro.length, 1, "nested itemscope is not counted twice");
  assert.equal(micro[0].data.name, "Micro");
  assert.equal(micro[0].data.offers.price, "9.99");
  const rdfa = out.items.find((i) => i.format === "rdfa");
  assert.equal(rdfa.data.name, "Ada");
  assert.equal(rdfa.context, "https://schema.org/");
});

test("extractPage reads page basics", async () => {
  const { page } = await extractPage();
  assert.equal(page.title, "Test page");
  assert.equal(page.description, "A page");
  assert.equal(page.canonical, "https://example.com/p");
  assert.equal(page.lang, "en");
});

test("renderTree never turns page data into HTML", () => {
  const tree = renderTree({ name: '<img src=x onerror="alert(1)">', "<b>key</b>": 1, url: "javascript:alert(1)" });
  assert.equal(tree.querySelectorAll("img, b").length, 0);
  assert.equal(tree.querySelectorAll("a").length, 0, "only http(s) values become links");
  assert.ok(tree.textContent.includes('<img src=x onerror="alert(1)">'));
});

test("renderTree links http URLs and highlight finds keys and values", () => {
  const tree = renderTree({ url: "https://example.com/", nested: { brand: "Acme" } });
  assert.equal(tree.querySelector("a").getAttribute("href"), "https://example.com/");
  assert.equal(highlight(tree, "acme").length, 1);
  assert.equal(highlight(tree, "brand").length, 1);
  assert.equal(highlight(tree, "").length, 0);
});
