// Runs inside the inspected tab via chrome.scripting.executeScript.
// It must stay self-contained: no imports, no references to module scope.
// Returns a plain, structured-cloneable object.
export async function extractPage() {
  const SOURCE_TIMEOUT_MS = 2500;

  // Fields Google expects as strings. A leading zero (GTIN "0123…") makes the
  // number invalid JSON, so some sites ship it bare; we quote it to show the
  // data, but report the block as broken because Google can't parse it either.
  const NUMERIC_AS_STRING_FIELDS = [
    "gtin", "gtin8", "gtin12", "gtin13", "gtin14", "isbn", "mpn", "sku",
    "productID", "telephone", "faxNumber", "postalCode", "taxID", "vatID",
    "iataCode", "icaoCode",
  ];

  function quoteBareNumbers(text) {
    const pattern = new RegExp(
      `("(?:${NUMERIC_AS_STRING_FIELDS.join("|")})"\\s*:\\s*)(\\d+)`,
      "g"
    );
    return text.replace(pattern, (_, key, num) => `${key}"${num}"`);
  }

  function normalise(text) {
    return text.replace(/\s+/g, " ").trim();
  }

  // Flattens arrays and @graph (at any depth) into items, keeping the
  // nearest @context so each item can be copied as valid JSON-LD on its own.
  function collect(node, context, out) {
    if (Array.isArray(node)) {
      node.forEach((child) => collect(child, context, out));
      return;
    }
    if (!node || typeof node !== "object") return;
    const ownContext = node["@context"] !== undefined ? node["@context"] : context;
    if (Array.isArray(node["@graph"])) {
      collect(node["@graph"], ownContext, out);
      return;
    }
    out.push({ data: node, context: ownContext === undefined ? null : ownContext });
  }

  // ---------- Microdata ----------
  function microValue(el) {
    if (el.hasAttribute("content")) return el.getAttribute("content");
    const tag = el.tagName.toLowerCase();
    if (["a", "link", "area"].includes(tag)) return el.href || el.getAttribute("href") || "";
    if (["img", "audio", "video", "source", "iframe", "embed", "track"].includes(tag)) {
      return el.src || el.getAttribute("src") || "";
    }
    if (tag === "object") return el.data || el.getAttribute("data") || "";
    if (tag === "time" && el.hasAttribute("datetime")) return el.getAttribute("datetime");
    if (["data", "meter"].includes(tag) && el.hasAttribute("value")) return el.getAttribute("value");
    return normalise(el.textContent || "");
  }

  function addProp(obj, name, value) {
    if (!(name in obj)) obj[name] = value;
    else if (Array.isArray(obj[name])) obj[name].push(value);
    else obj[name] = [obj[name], value];
  }

  function microItem(scope, depth = 0) {
    const obj = {};
    const types = (scope.getAttribute("itemtype") || "").trim().split(/\s+/).filter(Boolean);
    if (types.length) obj["@type"] = types.length === 1 ? types[0] : types;
    if (scope.hasAttribute("itemid")) obj["@id"] = scope.getAttribute("itemid");
    if (depth > 20) return obj;
    const walk = (parent) => {
      for (const child of parent.children) {
        if (child.hasAttribute("itemprop")) {
          const value = child.hasAttribute("itemscope") ? microItem(child, depth + 1) : microValue(child);
          child.getAttribute("itemprop").trim().split(/\s+/).forEach((name) => addProp(obj, name, value));
          if (child.hasAttribute("itemscope")) continue;
        } else if (child.hasAttribute("itemscope")) {
          continue;
        }
        walk(child);
      }
    };
    walk(scope);
    return obj;
  }

  // ---------- RDFa (schema.org subset: typeof / property) ----------
  function rdfaValue(el) {
    for (const attr of ["content", "resource", "href", "src"]) {
      if (el.hasAttribute(attr)) return el.getAttribute(attr);
    }
    if (el.tagName.toLowerCase() === "time" && el.hasAttribute("datetime")) {
      return el.getAttribute("datetime");
    }
    return normalise(el.textContent || "");
  }

  function rdfaItem(scope, depth = 0) {
    const obj = {};
    const types = (scope.getAttribute("typeof") || "").trim().split(/\s+/).filter(Boolean);
    if (types.length) obj["@type"] = types.length === 1 ? types[0] : types;
    if (scope.hasAttribute("resource")) obj["@id"] = scope.getAttribute("resource");
    if (depth > 20) return obj;
    const walk = (parent) => {
      for (const child of parent.children) {
        if (child.hasAttribute("property")) {
          const value = child.hasAttribute("typeof") ? rdfaItem(child, depth + 1) : rdfaValue(child);
          child.getAttribute("property").trim().split(/\s+/).forEach((name) =>
            addProp(obj, name.replace(/^schema:/, ""), value)
          );
          if (child.hasAttribute("typeof")) continue;
        } else if (child.hasAttribute("typeof")) {
          continue;
        }
        walk(child);
      }
    };
    walk(scope);
    return obj;
  }

  // ---------- Source HTML (what a crawler gets before JavaScript runs) ----------
  async function sourceBlocks() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);
      const res = await fetch(location.href, { credentials: "include", signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      return Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).map((s) =>
        normalise(s.textContent || "")
      );
    } catch {
      return null;
    }
  }

  // ---------- JSON-LD ----------
  const items = [];
  const errors = [];
  const warnings = [];
  const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
  const source = scripts.length ? await sourceBlocks() : null;

  scripts.forEach((script, i) => {
    const block = i + 1;
    const text = script.textContent || "";
    if (!text.trim()) {
      warnings.push({ block, message: "This JSON-LD script is empty." });
      return;
    }
    let parsed;
    let repaired = false;
    try {
      parsed = JSON.parse(text);
    } catch (firstError) {
      try {
        parsed = JSON.parse(quoteBareNumbers(text));
        repaired = true;
      } catch (secondError) {
        errors.push({
          block,
          message: firstError.message,
          snippet: text.length > 500 ? text.slice(0, 500) + "…" : text,
        });
        return;
      }
    }
    if (repaired) {
      errors.push({
        block,
        message:
          "Invalid JSON: a number field (like gtin, sku or telephone) is not quoted, so Google can't read this block. It's shown below with the value quoted; quote it on the page too.",
        snippet: text.length > 500 ? text.slice(0, 500) + "…" : text,
        repaired: true,
      });
    }
    const inSource = source ? source.includes(normalise(text)) : null;
    const found = [];
    collect(parsed, undefined, found);
    found.forEach((item) =>
      items.push({ ...item, format: "json-ld", block, inSource, repaired })
    );
  });

  // ---------- Microdata and RDFa ----------
  const microdata = Array.from(document.querySelectorAll("[itemscope]:not([itemprop])")).map(
    (el) => ({ data: microItem(el), context: null, format: "microdata" })
  );
  const rdfa = Array.from(document.querySelectorAll("[typeof]:not([property])")).map((el) => {
    const vocab = el.closest("[vocab]")?.getAttribute("vocab") || null;
    return { data: rdfaItem(el), context: vocab, format: "rdfa" };
  });

  // ---------- Page basics ----------
  const meta = (selector) => document.querySelector(selector)?.getAttribute("content") ?? null;
  const page = {
    url: location.href,
    title: document.title || null,
    description: meta('meta[name="description" i]'),
    canonical: document.querySelector('link[rel="canonical" i]')?.href ?? null,
    robots: meta('meta[name="robots" i]'),
    lang: document.documentElement.getAttribute("lang"),
    hreflangCount: document.querySelectorAll('link[rel="alternate" i][hreflang]').length,
    ogTitle: meta('meta[property="og:title" i]'),
    ogDescription: meta('meta[property="og:description" i]'),
    ogImage: meta('meta[property="og:image" i]'),
    twitterCard: meta('meta[name="twitter:card" i]'),
  };

  return {
    items: [...items, ...microdata, ...rdfa],
    errors,
    warnings,
    sourceChecked: source !== null,
    page,
  };
}
