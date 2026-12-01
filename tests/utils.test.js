import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toJsonLd, scriptTag, schemaOrgUrl, summaryOf, friendlyError } from "../app/utils.js";
import { CHANGELOG, withUtm } from "../app/constants.js";

test("toJsonLd keeps the @context inherited from @graph", () => {
  const out = toJsonLd({ data: { "@type": "Product", name: "A" }, context: "https://schema.org", format: "json-ld" });
  assert.deepEqual(out, { "@context": "https://schema.org", "@type": "Product", name: "A" });
  const own = { "@context": "https://schema.org", "@type": "Thing" };
  assert.equal(toJsonLd({ data: own, context: "https://schema.org", format: "json-ld" }), own);
});

test("toJsonLd converts Microdata types to short schema.org names", () => {
  const out = toJsonLd({
    data: { "@type": "https://schema.org/Product", name: "A", offers: { "@type": "http://schema.org/Offer", price: "1" } },
    format: "microdata",
  });
  assert.deepEqual(out, { "@context": "https://schema.org", "@type": "Product", name: "A", offers: { "@type": "Offer", price: "1" } });
});

test("scriptTag escapes </script> and <!--", () => {
  const tag = scriptTag({ name: "</script><script>alert(1)</script><!--" });
  assert.equal(tag.match(/<\/script>/g).length, 1);
  assert.ok(!tag.includes("<!--"));
  const body = tag.replace(/^<script[^>]*>\n/, "").replace(/\n<\/script>$/, "");
  assert.equal(JSON.parse(body).name, "</script><script>alert(1)</script><!--");
});

test("schemaOrgUrl handles prefixes and rejects other vocabularies", () => {
  assert.equal(schemaOrgUrl("Product"), "https://schema.org/Product");
  assert.equal(schemaOrgUrl("https://schema.org/Product"), "https://schema.org/Product");
  assert.equal(schemaOrgUrl("schema:Product"), "https://schema.org/Product");
  assert.equal(schemaOrgUrl("https://example.com/vocab/Thing"), null);
  assert.equal(schemaOrgUrl("og:article"), null);
});

test("summaryOf shows name, price and rating", () => {
  assert.equal(
    summaryOf({ name: "Shoe", offers: [{ price: 20, priceCurrency: "EUR" }], aggregateRating: { ratingValue: 4.5, reviewCount: 12 } }),
    "Shoe · 20 EUR · ★ 4.5 (12)"
  );
  assert.equal(summaryOf({ itemListElement: [1, 2, 3] }), "3 items");
});

test("friendlyError maps common Chrome errors", () => {
  assert.match(friendlyError("Cannot access a chrome:// URL"), /Browser pages/);
  assert.match(friendlyError("The extensions gallery cannot be scripted."), /Chrome Web Store/);
  assert.match(friendlyError("Cannot access contents of url \"file:///x\""), /file URLs/);
});

test("withUtm puts UTMs before the hash", () => {
  assert.equal(
    withUtm("https://www.seomarkup.site/#feedback-open", "feedback"),
    "https://www.seomarkup.site/?utm_source=extension&utm_medium=feedback#feedback-open"
  );
});

test("CHANGELOG has an entry for the manifest version", () => {
  const { version } = JSON.parse(readFileSync(new URL("../app/manifest.json", import.meta.url), "utf8"));
  assert.equal(CHANGELOG[0].version, version);
});
