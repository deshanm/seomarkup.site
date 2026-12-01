// Popup helpers. The page-side extractor lives in extract.js.
import { shortType } from "./rules.js";

export function downloadJSON(json, filename) {
  const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function copyToClipboard(text) {
  return navigator.clipboard.writeText(text);
}

export function debounce(func, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
}

// ---------- pure helpers (unit-tested) ----------

/** Turns schema.org URL types into short names, recursively. */
function shortenTypes(node, depth = 0) {
  if (depth > 20) return node;
  if (Array.isArray(node)) return node.map((n) => shortenTypes(n, depth + 1));
  if (!node || typeof node !== "object") return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "@type") out[k] = Array.isArray(v) ? v.map(shortType) : shortType(v);
    else out[k] = shortenTypes(v, depth + 1);
  }
  return out;
}

/**
 * The item as standalone JSON-LD: keeps the @context it inherited from a
 * @graph wrapper, and converts Microdata/RDFa into schema.org JSON-LD.
 */
export function toJsonLd(item) {
  const data = item.data;
  if (item.format === "microdata" || item.format === "rdfa") {
    const { "@context": _ignored, ...rest } = shortenTypes(data);
    return { "@context": "https://schema.org", ...rest };
  }
  if (item.context && data && typeof data === "object" && data["@context"] === undefined) {
    return { "@context": item.context, ...data };
  }
  return data;
}

/** A <script> tag that stays safe when a value contains "</script>" or "<!--". */
export function scriptTag(json) {
  const body = JSON.stringify(json, null, 2).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">\n${body}\n</script>`;
}

/** Schema.org documentation URL for a type, or null for non-schema.org types. */
export function schemaOrgUrl(type) {
  const short = shortType(type);
  if (!/^[A-Z][A-Za-z0-9]*$/.test(short)) return null;
  if (typeof type === "string" && /^https?:\/\//i.test(type) && !/schema\.org/i.test(type)) return null;
  return `https://schema.org/${short}`;
}

function first(v) {
  return Array.isArray(v) ? v[0] : v;
}

/** A one-line human summary: name · price · rating. */
export function summaryOf(data) {
  if (!data || typeof data !== "object") return "";
  const parts = [];
  const name = first(data.name) ?? first(data.headline) ?? first(data.title);
  if (typeof name === "string" && name.trim()) parts.push(name.trim());
  const offer = first(data.offers);
  if (offer && typeof offer === "object") {
    const price = offer.price ?? offer.lowPrice ?? offer.priceSpecification?.price;
    const currency = offer.priceCurrency ?? offer.priceSpecification?.priceCurrency ?? "";
    if (price !== undefined && price !== null && price !== "") parts.push(`${price} ${currency}`.trim());
  }
  const rating = data.aggregateRating;
  if (rating && typeof rating === "object" && rating.ratingValue !== undefined) {
    const count = rating.ratingCount ?? rating.reviewCount;
    parts.push(`★ ${rating.ratingValue}${count !== undefined ? ` (${count})` : ""}`);
  }
  const date = data.startDate ?? data.datePublished;
  if (typeof date === "string" && !rating) parts.push(date.slice(0, 10));
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (Array.isArray(data.itemListElement)) parts.push(plural(data.itemListElement.length, "item"));
  if (Array.isArray(data.mainEntity)) parts.push(plural(data.mainEntity.length, "question"));
  return parts.join(" · ");
}

/** Plain-language version of chrome.scripting errors. */
export function friendlyError(message = "") {
  const m = message.toLowerCase();
  if (m.includes("chrome web store") || m.includes("gallery")) return "Chrome doesn't let extensions read Chrome Web Store pages.";
  if (m.includes("chrome://") || m.includes("chrome-extension://") || m.includes("edge://")) return "Browser pages (chrome://) can't be inspected.";
  if (m.includes("file://") || m.includes("file url")) return "To inspect local files, turn on \"Allow access to file URLs\" for SEOMarkup in chrome://extensions.";
  if (m.includes("error page") || m.includes("showing error")) return "This tab is showing an error page. Reload it and try again.";
  if (m.includes("pdf")) return "PDF files have no structured data to inspect.";
  return `Chrome blocked access to this page (${message || "unknown reason"}).`;
}
