// Google rich-result checks for schema.org items.
// Pure functions with no browser APIs, so they can be unit-tested in Node and
// shared with the website later. Based on Google Search Central's structured
// data docs as of late 2026; keep RULES_CHECKED in step when updating.

export const RULES_CHECKED = "2026-12";

// ---------- helpers ----------

export function shortType(type) {
  if (typeof type !== "string") return "";
  return type
    .trim()
    .replace(/^https?:\/\/(www\.)?schema\.org\//i, "")
    .replace(/^schema:/i, "");
}

export function typesOf(node) {
  if (!node || typeof node !== "object") return [];
  const t = node["@type"];
  const list = Array.isArray(t) ? t : t === undefined ? [] : [t];
  return list.map(shortType).filter(Boolean);
}

function asArray(v) {
  return v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
}

function has(node, key) {
  if (!node || typeof node !== "object") return false;
  const v = node[key];
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function nameOf(v) {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && typeof v.name === "string") return v.name;
  return "";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

export function isIsoDate(v) {
  return typeof v === "string" && ISO_DATE.test(v.trim()) && !Number.isNaN(Date.parse(v.trim().slice(0, 10)));
}

function isAbsoluteUrl(v) {
  return typeof v === "string" && /^https?:\/\/[^\s]+$/i.test(v.trim());
}

function isNumberLike(v) {
  if (typeof v === "number") return Number.isFinite(v);
  return typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim());
}

// ---------- type families ----------

const LOCAL_BUSINESS = new Set([
  "LocalBusiness", "AnimalShelter", "ArchiveOrganization", "AutomotiveBusiness", "AutoBodyShop",
  "AutoDealer", "AutoPartsStore", "AutoRental", "AutoRepair", "AutoWash", "GasStation",
  "MotorcycleDealer", "MotorcycleRepair", "ChildCare", "Dentist", "DryCleaningOrLaundry",
  "EmergencyService", "FireStation", "Hospital", "PoliceStation", "EmploymentAgency",
  "EntertainmentBusiness", "AdultEntertainment", "AmusementPark", "ArtGallery", "Casino",
  "ComedyClub", "MovieTheater", "NightClub", "FinancialService", "AccountingService",
  "AutomatedTeller", "BankOrCreditUnion", "InsuranceAgency", "FoodEstablishment", "Bakery",
  "BarOrPub", "Brewery", "CafeOrCoffeeShop", "Distillery", "FastFoodRestaurant", "IceCreamShop",
  "Restaurant", "Winery", "GovernmentOffice", "PostOffice", "HealthAndBeautyBusiness",
  "BeautySalon", "DaySpa", "HairSalon", "HealthClub", "NailSalon", "TattooParlor",
  "HomeAndConstructionBusiness", "Electrician", "GeneralContractor", "HVACBusiness",
  "HousePainter", "Locksmith", "MovingCompany", "Plumber", "RoofingContractor",
  "InternetCafe", "LegalService", "Attorney", "Notary", "Library", "LodgingBusiness",
  "BedAndBreakfast", "Campground", "Hostel", "Hotel", "Motel", "Resort", "VacationRental",
  "MedicalBusiness", "MedicalClinic", "Optician", "Pharmacy", "Physician",
  "ProfessionalService", "RadioStation", "RealEstateAgent", "RecyclingCenter",
  "SelfStorage", "ShoppingCenter", "SportsActivityLocation", "BowlingAlley",
  "ExerciseGym", "GolfCourse", "PublicSwimmingPool", "SkiResort", "SportsClub",
  "StadiumOrArena", "TennisComplex", "Store", "TelevisionStation", "TouristInformationCenter",
  "TravelAgency",
]);

function isLocalBusiness(type) {
  return LOCAL_BUSINESS.has(type) || /Store$/.test(type);
}

const ARTICLE = new Set(["Article", "NewsArticle", "BlogPosting", "Report", "ScholarlyArticle", "TechArticle", "LiveBlogPosting"]);
const SOFTWARE = new Set(["SoftwareApplication", "MobileApplication", "WebApplication", "VideoGame"]);
const ORGANIZATION = new Set(["Organization", "Corporation", "NGO", "OnlineBusiness", "OnlineStore", "NewsMediaOrganization", "EducationalOrganization", "MedicalOrganization"]);

// Types Google no longer turns into rich results (still fine as schema.org).
const RETIRED = {
  HowTo: "Google stopped showing HowTo rich results in 2023.",
  Course: "Google phased out Course info rich results in 2025.",
  ClaimReview: "Google phased out ClaimReview (fact check) rich results in 2025.",
  SpecialAnnouncement: "Google phased out SpecialAnnouncement rich results in 2025.",
  EstimatedSalary: "Google phased out estimated salary rich results in 2025.",
  Vehicle: "Google phased out vehicle listing rich results in 2025.",
  Car: "Google phased out vehicle listing rich results in 2025.",
  Book: "Google phased out Book actions in 2025.",
};

// ---------- checks ----------

function makeReport() {
  const issues = [];
  const features = [];
  return {
    issues,
    features,
    error: (message, path = "") => issues.push({ level: "error", message, path }),
    warning: (message, path = "") => issues.push({ level: "warning", message, path }),
    info: (message, path = "") => issues.push({ level: "info", message, path }),
    feature: (name, status, note = "") => features.push({ name, status, note }),
  };
}

function recommend(r, node, keys, label) {
  const missing = keys.filter((k) => !has(node, k));
  if (missing.length) r.warning(`${label}: recommended ${missing.length > 1 ? "properties" : "property"} missing: ${missing.join(", ")}.`);
}

function require_(r, node, keys, label) {
  const missing = keys.filter((k) => !has(node, k));
  missing.forEach((k) => r.error(`${label}: required property "${k}" is missing.`, k));
  return missing.length === 0;
}

function checkOffer(r, offer, path) {
  const types = typesOf(offer);
  if (types.includes("AggregateOffer")) {
    if (!has(offer, "lowPrice")) r.error(`AggregateOffer needs "lowPrice".`, `${path}.lowPrice`);
    else if (!isNumberLike(offer.lowPrice)) r.warning(`"lowPrice" should be a plain number like 19.99.`, `${path}.lowPrice`);
    if (!has(offer, "priceCurrency")) r.error(`AggregateOffer needs "priceCurrency".`, `${path}.priceCurrency`);
    return has(offer, "lowPrice") && has(offer, "priceCurrency");
  }
  const spec = offer && offer.priceSpecification;
  const price = has(offer, "price") ? offer.price : spec && spec.price;
  const currency = has(offer, "priceCurrency") ? offer.priceCurrency : spec && spec.priceCurrency;
  let ok = true;
  if (price === undefined || price === null || price === "") {
    r.error(`Offer needs "price".`, `${path}.price`);
    ok = false;
  } else if (!isNumberLike(price)) {
    r.warning(`"price" should be a plain number like 19.99, without a currency sign or commas (found "${price}").`, `${path}.price`);
  }
  if (!currency) {
    r.error(`Offer needs "priceCurrency".`, `${path}.priceCurrency`);
    ok = false;
  }
  if (!has(offer, "availability")) r.warning(`Offer: recommended property missing: availability.`, `${path}.availability`);
  if (has(offer, "priceValidUntil") && isIsoDate(offer.priceValidUntil)) {
    if (Date.parse(offer.priceValidUntil.slice(0, 10)) < Date.now() - 864e5) {
      r.warning(`"priceValidUntil" (${offer.priceValidUntil}) is in the past, so Google may treat this price as expired.`, `${path}.priceValidUntil`);
    }
  }
  return ok;
}

function checkAggregateRating(r, rating, path) {
  if (!rating || typeof rating !== "object") return false;
  let ok = true;
  if (!has(rating, "ratingValue")) {
    r.error(`AggregateRating needs "ratingValue".`, `${path}.ratingValue`);
    ok = false;
  } else if (!isNumberLike(rating.ratingValue)) {
    r.warning(`"ratingValue" should be a number (found "${rating.ratingValue}").`, `${path}.ratingValue`);
  }
  if (!has(rating, "ratingCount") && !has(rating, "reviewCount")) {
    r.error(`AggregateRating needs "ratingCount" or "reviewCount".`, path);
    ok = false;
  }
  return ok;
}

function checkReview(r, review, path) {
  if (!review || typeof review !== "object") return false;
  let ok = true;
  if (!nameOf(review.author)) {
    r.error(`Review needs an "author" with a name.`, `${path}.author`);
    ok = false;
  }
  if (!review.reviewRating || !has(review.reviewRating, "ratingValue")) {
    r.error(`Review needs "reviewRating.ratingValue" to show stars.`, `${path}.reviewRating`);
    ok = false;
  }
  return ok;
}

const CHECKS = {
  Product(node, r) {
    require_(r, node, ["name"], "Product");
    const offers = asArray(node.offers);
    const reviews = asArray(node.review);
    const hasRating = has(node, "aggregateRating");
    if (!offers.length && !reviews.length && !hasRating) {
      r.error(`Product needs at least one of "offers", "review" or "aggregateRating" to show as a product snippet.`);
    }
    let offersOk = offers.length > 0;
    offers.forEach((o, i) => { if (!checkOffer(r, o, `offers${offers.length > 1 ? `[${i}]` : ""}`)) offersOk = false; });
    let ratingOk = true;
    if (hasRating) ratingOk = checkAggregateRating(r, node.aggregateRating, "aggregateRating");
    reviews.forEach((rv, i) => checkReview(r, rv, `review${reviews.length > 1 ? `[${i}]` : ""}`));
    recommend(r, node, ["image", "description", "brand"], "Product");
    if (!["sku", "gtin", "gtin8", "gtin12", "gtin13", "gtin14", "mpn"].some((k) => has(node, k))) {
      r.warning(`Product: add an identifier (sku, gtin or mpn) so Google can match the product.`);
    }
    const snippetOk = has(node, "name") && (offersOk || (hasRating && ratingOk) || reviews.length > 0);
    r.feature("Product snippet", snippetOk ? "eligible" : "not-eligible");
    if (offers.length) {
      r.feature("Merchant listing", offersOk && has(node, "image") ? "eligible" : "not-eligible",
        has(node, "image") ? "" : "Merchant listings also need an image.");
    }
  },

  Article(node, r) {
    recommend(r, node, ["headline", "image", "datePublished", "dateModified", "author"], "Article");
    asArray(node.author).forEach((a, i) => {
      if (typeof a === "string") r.warning(`Author should be a Person or Organization object with a name, not a plain string.`, `author[${i}]`);
      else if (a && !has(a, "name")) r.warning(`Author is missing "name".`, `author[${i}]`);
    });
    r.feature("Article", "eligible", "Article has no required properties; the recommended ones improve how it shows.");
  },

  BreadcrumbList(node, r) {
    const items = asArray(node.itemListElement);
    if (!items.length) {
      r.error(`BreadcrumbList needs "itemListElement" with at least one ListItem.`, "itemListElement");
      r.feature("Breadcrumb", "not-eligible");
      return;
    }
    let ok = true;
    items.forEach((li, i) => {
      const path = `itemListElement[${i}]`;
      if (!has(li, "position")) { r.error(`ListItem ${i + 1} needs "position".`, `${path}.position`); ok = false; }
      if (!has(li, "name") && !nameOf(li && li.item)) { r.error(`ListItem ${i + 1} needs "name".`, `${path}.name`); ok = false; }
      if (i < items.length - 1 && !has(li, "item")) { r.error(`ListItem ${i + 1} needs "item" (only the last crumb may leave it out).`, `${path}.item`); ok = false; }
    });
    r.feature("Breadcrumb", ok ? "eligible" : "not-eligible");
  },

  Event(node, r) {
    const ok = require_(r, node, ["name", "startDate", "location"], "Event");
    asArray(node.location).forEach((loc, i) => {
      const lt = typesOf(loc);
      if (lt.includes("Place") && !has(loc, "address")) r.error(`Event location (Place) needs "address".`, `location${i ? `[${i}]` : ""}.address`);
    });
    recommend(r, node, ["description", "endDate", "eventStatus", "image", "offers", "organizer", "performer"], "Event");
    r.feature("Event", ok ? "eligible" : "not-eligible");
  },

  Recipe(node, r) {
    const ok = require_(r, node, ["name", "image"], "Recipe");
    recommend(r, node, ["author", "datePublished", "description", "recipeIngredient", "recipeInstructions", "totalTime", "recipeYield", "aggregateRating"], "Recipe");
    if (has(node, "aggregateRating")) checkAggregateRating(r, node.aggregateRating, "aggregateRating");
    r.feature("Recipe", ok ? "eligible" : "not-eligible");
  },

  LocalBusiness(node, r) {
    const ok = require_(r, node, ["name", "address"], "LocalBusiness");
    recommend(r, node, ["telephone", "url", "geo", "openingHoursSpecification", "image", "priceRange"], "LocalBusiness");
    r.feature("Local business", ok ? "eligible" : "not-eligible", "Google mostly uses your Business Profile; markup helps it confirm details.");
  },

  Organization(node, r) {
    recommend(r, node, ["name", "url", "logo", "sameAs"], "Organization");
    r.feature("Organization (logo, knowledge panel)", has(node, "name") ? "eligible" : "not-eligible");
  },

  FAQPage(node, r) {
    const qs = asArray(node.mainEntity);
    if (!qs.length) r.error(`FAQPage needs "mainEntity" with Question items.`, "mainEntity");
    qs.forEach((q, i) => {
      if (!has(q, "name")) r.error(`Question ${i + 1} needs "name" (the question text).`, `mainEntity[${i}].name`);
      if (!q || !q.acceptedAnswer || !has(q.acceptedAnswer, "text")) r.error(`Question ${i + 1} needs "acceptedAnswer.text".`, `mainEntity[${i}].acceptedAnswer`);
    });
    r.feature("FAQ", "restricted", "Since 2023 Google shows FAQ rich results only for well-known government and health sites.");
  },

  JobPosting(node, r) {
    const required = ["title", "description", "datePosted", "hiringOrganization"];
    const remote = asArray(node.jobLocationType).includes("TELECOMMUTE");
    if (!remote) required.push("jobLocation");
    const ok = require_(r, node, required, "JobPosting");
    if (remote && !has(node, "applicantLocationRequirements")) r.warning(`Remote JobPosting: recommended property missing: applicantLocationRequirements.`);
    recommend(r, node, ["validThrough", "baseSalary", "employmentType"], "JobPosting");
    if (has(node, "validThrough") && isIsoDate(node.validThrough) && Date.parse(node.validThrough.slice(0, 10)) < Date.now() - 864e5) {
      r.warning(`"validThrough" is in the past; Google drops expired job postings.`, "validThrough");
    }
    r.feature("Job posting", ok ? "eligible" : "not-eligible");
  },

  VideoObject(node, r) {
    const ok = require_(r, node, ["name", "thumbnailUrl", "uploadDate"], "VideoObject");
    recommend(r, node, ["description", "duration"], "VideoObject");
    if (!has(node, "contentUrl") && !has(node, "embedUrl")) r.warning(`VideoObject: add "contentUrl" or "embedUrl".`);
    r.feature("Video", ok ? "eligible" : "not-eligible");
  },

  SoftwareApplication(node, r) {
    let ok = require_(r, node, ["name"], "SoftwareApplication");
    const offers = asArray(node.offers);
    if (!offers.length) { r.error(`SoftwareApplication needs "offers" with a price (use 0 for free apps).`, "offers"); ok = false; }
    else if (!offers.some((o) => has(o, "price") || has(o, "lowPrice"))) { r.error(`SoftwareApplication offers need "price" (use 0 for free apps).`, "offers.price"); ok = false; }
    if (!has(node, "aggregateRating") && !has(node, "review")) { r.error(`SoftwareApplication needs "aggregateRating" or "review".`); ok = false; }
    if (has(node, "aggregateRating") && !checkAggregateRating(r, node.aggregateRating, "aggregateRating")) ok = false;
    recommend(r, node, ["applicationCategory", "operatingSystem"], "SoftwareApplication");
    r.feature("Software app", ok ? "eligible" : "not-eligible");
  },

  WebSite(node, r) {
    const actions = asArray(node.potentialAction);
    if (actions.some((a) => typesOf(a).includes("SearchAction"))) {
      r.info(`Google retired the sitelinks search box in November 2024; this SearchAction no longer does anything in Google Search.`, "potentialAction");
    }
    if (!has(node, "name")) r.warning(`WebSite: add "name" so Google can show your site name.`);
    r.feature("Site name", has(node, "name") ? "eligible" : "not-eligible");
  },
};

function checkerFor(type) {
  if (CHECKS[type]) return CHECKS[type];
  if (ARTICLE.has(type)) return CHECKS.Article;
  if (SOFTWARE.has(type)) return CHECKS.SoftwareApplication;
  if (isLocalBusiness(type)) return CHECKS.LocalBusiness;
  if (ORGANIZATION.has(type)) return CHECKS.Organization;
  if (type === "ProductGroup") return CHECKS.Product;
  return null;
}

// Value checks that apply to any type, walking the whole object.
const DATE_KEYS = new Set([
  "datePublished", "dateModified", "dateCreated", "uploadDate", "startDate", "endDate",
  "priceValidUntil", "validFrom", "validThrough", "datePosted", "birthDate", "foundingDate",
]);
const URL_KEYS = new Set(["url", "image", "logo", "thumbnailUrl", "contentUrl", "embedUrl", "sameAs"]);

function walkValues(node, r, path, depth) {
  if (depth > 12 || !node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((v, i) => walkValues(v, r, `${path}[${i}]`, depth + 1));
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    const p = path ? `${path}.${key}` : key;
    if (DATE_KEYS.has(key) && typeof value === "string" && !isIsoDate(value)) {
      r.warning(`"${key}" should be an ISO 8601 date like 2026-05-01 or 2026-05-01T09:00:00+01:00 (found "${value}").`, p);
    }
    if (key === "priceCurrency" && typeof value === "string" && !/^[A-Z]{3}$/.test(value.trim())) {
      r.warning(`"priceCurrency" should be a 3-letter ISO 4217 code like USD or EUR (found "${value}").`, p);
    }
    if (URL_KEYS.has(key)) {
      asArray(value).forEach((v) => {
        if (typeof v === "string" && !isAbsoluteUrl(v)) r.warning(`"${key}" should be an absolute URL starting with https:// (found "${v}").`, p);
      });
    }
    if (value && typeof value === "object") walkValues(value, r, p, depth + 1);
  }
}

/**
 * Checks one item.
 * @param {{data: object, context?: any, format?: string}} item
 * @returns {{issues: Array, features: Array, status: 'error'|'warning'|'ok'|'info'}}
 */
export function checkItem(item) {
  const r = makeReport();
  const node = item.data;
  const format = item.format || "json-ld";

  if (format === "json-ld") {
    const ctx = item.context;
    const ctxText = typeof ctx === "string" ? ctx : JSON.stringify(ctx || "");
    if (!ctx) r.error(`No "@context": add "@context": "https://schema.org" or Google can't read this block.`);
    else if (!/schema\.org/i.test(ctxText)) r.warning(`"@context" doesn't point at schema.org (found ${ctxText}).`);
  }

  const types = typesOf(node);
  if (!types.length) {
    r.error(`No "@type": Google can't tell what this item describes.`);
  }

  types.forEach((type) => {
    if (RETIRED[type]) {
      r.info(RETIRED[type]);
      r.feature(type, "retired");
    }
    const check = checkerFor(type);
    if (check) check(node, r);
    if ((isLocalBusiness(type) || ORGANIZATION.has(type)) && (has(node, "aggregateRating") || has(node, "review"))) {
      r.warning(`Reviews or ratings on your own ${type} don't get review stars: Google treats them as self-serving.`);
    }
  });

  walkValues(node, r, "", 0);

  const status = r.issues.some((i) => i.level === "error")
    ? "error"
    : r.issues.some((i) => i.level === "warning")
      ? "warning"
      : r.features.length
        ? "ok"
        : "info";
  return { issues: r.issues, features: r.features, status };
}

/**
 * Checks across items: duplicates, conflicting organisations, unresolved @id.
 * @returns {Array<{level: string, message: string}>}
 */
export function checkPage(items) {
  const notes = [];
  const byType = new Map();
  const ids = new Set();
  const refs = new Set();

  const scan = (node, depth, top) => {
    if (depth > 12 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((n) => scan(n, depth + 1, false));
    const keys = Object.keys(node);
    if (typeof node["@id"] === "string") {
      if (keys.length === 1 && !top) refs.add(node["@id"]);
      else ids.add(node["@id"]);
    }
    Object.values(node).forEach((v) => scan(v, depth + 1, false));
  };

  items.forEach((item) => {
    scan(item.data, 0, true);
    typesOf(item.data).forEach((t) => {
      if (!byType.has(t)) byType.set(t, []);
      byType.get(t).push(item.data);
    });
  });

  const products = byType.get("Product") || [];
  if (products.length > 1) {
    const names = new Set(products.map((p) => nameOf(p)));
    if (names.size < products.length) notes.push({ level: "warning", message: `${products.length} Product items, some with the same name: check the page doesn't describe one product twice.` });
  }
  for (const t of ["Organization", "WebSite"]) {
    const list = byType.get(t) || [];
    const names = new Set(list.map((o) => nameOf(o)).filter(Boolean));
    if (names.size > 1) notes.push({ level: "warning", message: `${list.length} ${t} items with different names (${[...names].join(", ")}). Use one, and reference it by @id.` });
  }
  const missing = [...refs].filter((id) => !ids.has(id));
  if (missing.length) {
    notes.push({ level: "info", message: `${missing.length} @id reference${missing.length > 1 ? "s" : ""} not defined on this page: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}. Fine if they're defined elsewhere.` });
  }
  return notes;
}

/** Ids defined by items on the page (for clickable @id references). */
export function definedIds(items) {
  const ids = new Map();
  items.forEach((item, index) => {
    const id = item.data && item.data["@id"];
    if (typeof id === "string" && !ids.has(id)) ids.set(id, index);
  });
  return ids;
}
