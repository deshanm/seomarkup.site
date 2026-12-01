import { test } from "node:test";
import assert from "node:assert/strict";
import { checkItem, checkPage, shortType, typesOf, isIsoDate } from "../app/rules.js";

const ctx = "https://schema.org";
const item = (data, extra = {}) => ({ data, context: ctx, format: "json-ld", ...extra });
const messages = (r, level) => r.issues.filter((i) => !level || i.level === level).map((i) => i.message).join("\n");
const feature = (r, name) => r.features.find((f) => f.name === name);

test("shortType strips schema.org prefixes", () => {
  assert.equal(shortType("https://schema.org/Product"), "Product");
  assert.equal(shortType("http://www.schema.org/Product"), "Product");
  assert.equal(shortType("schema:Product"), "Product");
  assert.deepEqual(typesOf({ "@type": ["Product", "schema:Thing"] }), ["Product", "Thing"]);
});

test("ISO dates", () => {
  assert.ok(isIsoDate("2026-05-01"));
  assert.ok(isIsoDate("2026-05-01T09:00:00+01:00"));
  assert.ok(!isIsoDate("May 1, 2026"));
  assert.ok(!isIsoDate("01/05/2026"));
});

test("missing @context is an error for JSON-LD only", () => {
  const r = checkItem({ data: { "@type": "Organization", name: "A" }, context: null, format: "json-ld" });
  assert.match(messages(r, "error"), /No "@context"/);
  const m = checkItem({ data: { "@type": "https://schema.org/Organization", name: "A" }, context: null, format: "microdata" });
  assert.doesNotMatch(messages(m, "error"), /@context/);
});

test("Product with a single offer is eligible", () => {
  const r = checkItem(item({
    "@type": "Product", name: "Shoe", image: "https://e.com/s.jpg", description: "d", brand: { name: "B" }, sku: "1",
    offers: { "@type": "Offer", price: "19.99", priceCurrency: "EUR", availability: "https://schema.org/InStock" },
  }));
  assert.equal(r.status, "ok");
  assert.equal(feature(r, "Product snippet").status, "eligible");
  assert.equal(feature(r, "Merchant listing").status, "eligible");
});

test("Product needs offers, review or aggregateRating", () => {
  const r = checkItem(item({ "@type": "Product", name: "Shoe" }));
  assert.match(messages(r, "error"), /at least one of "offers", "review" or "aggregateRating"/);
  assert.equal(feature(r, "Product snippet").status, "not-eligible");
});

test("Product accepts offer arrays, AggregateOffer and ratingCount", () => {
  const arr = checkItem(item({ "@type": "Product", name: "A", offers: [{ price: 1, priceCurrency: "USD" }, { price: 2, priceCurrency: "USD" }] }));
  assert.equal(messages(arr, "error"), "");
  const agg = checkItem(item({ "@type": "Product", name: "A", offers: { "@type": "AggregateOffer", lowPrice: 5, priceCurrency: "USD" } }));
  assert.equal(messages(agg, "error"), "");
  const rating = checkItem(item({ "@type": "Product", name: "A", aggregateRating: { ratingValue: 4.5, ratingCount: 10 } }));
  assert.equal(messages(rating, "error"), "");
  assert.equal(feature(rating, "Product snippet").status, "eligible");
});

test("price with a currency sign and a past priceValidUntil are warnings", () => {
  const r = checkItem(item({ "@type": "Product", name: "A", offers: { price: "$1,299", priceCurrency: "usd", priceValidUntil: "2020-01-01" } }));
  const w = messages(r, "warning");
  assert.match(w, /plain number/);
  assert.match(w, /in the past/);
  assert.match(w, /ISO 4217/);
});

test("Article has no required properties", () => {
  const r = checkItem(item({ "@type": "BlogPosting", headline: "Hi" }));
  assert.equal(messages(r, "error"), "");
  assert.equal(feature(r, "Article").status, "eligible");
  assert.match(messages(r, "warning"), /recommended/);
});

test("BreadcrumbList items need position, name and item (except the last)", () => {
  const ok = checkItem(item({ "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://e.com/" },
    { "@type": "ListItem", position: 2, name: "Shoes" },
  ] }));
  assert.equal(feature(ok, "Breadcrumb").status, "eligible");
  const bad = checkItem(item({ "@type": "BreadcrumbList", itemListElement: [{ position: 1, name: "Home" }, { position: 2, name: "X" }] }));
  assert.match(messages(bad, "error"), /needs "item"/);
});

test("FAQ is restricted, HowTo retired, sitelinks search box retired", () => {
  const faq = checkItem(item({ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Q", acceptedAnswer: { text: "A" } }] }));
  assert.equal(feature(faq, "FAQ").status, "restricted");
  assert.equal(messages(faq, "error"), "");
  const howto = checkItem(item({ "@type": "HowTo", name: "x" }));
  assert.equal(feature(howto, "HowTo").status, "retired");
  const site = checkItem(item({ "@type": "WebSite", name: "S", potentialAction: { "@type": "SearchAction" } }));
  assert.match(messages(site, "info"), /sitelinks search box/);
});

test("LocalBusiness subtypes are checked and self-serving reviews flagged", () => {
  const r = checkItem(item({ "@type": "Restaurant", name: "R", aggregateRating: { ratingValue: 5, ratingCount: 3 } }));
  assert.match(messages(r, "error"), /"address" is missing/);
  assert.match(messages(r, "warning"), /self-serving/);
  const store = checkItem(item({ "@type": "ShoeStore", name: "S", address: "x" }));
  assert.equal(feature(store, "Local business").status, "eligible");
});

test("non-absolute URLs and bad dates are flagged anywhere in the tree", () => {
  const r = checkItem(item({ "@type": "Event", name: "E", startDate: "next friday", location: { "@type": "Place", name: "P", address: "x" }, image: "/img.jpg" }));
  assert.match(messages(r, "warning"), /ISO 8601/);
  assert.match(messages(r, "warning"), /absolute URL/);
});

test("checkPage finds conflicting organisations and unresolved @id refs", () => {
  const notes = checkPage([
    item({ "@type": "Organization", "@id": "#org", name: "A" }),
    item({ "@type": "Organization", name: "B" }),
    item({ "@type": "WebPage", publisher: { "@id": "#org" }, author: { "@id": "#person" } }),
  ]);
  const text = notes.map((n) => n.message).join("\n");
  assert.match(text, /different names/);
  assert.match(text, /#person/);
  assert.doesNotMatch(text, /#org\b/);
});
