import { extractPage } from "./extract.js";
import { checkItem, checkPage, definedIds, typesOf, shortType } from "./rules.js";
import { renderTree, setAllOpen, highlight } from "./tree.js";
import {
  downloadJSON,
  copyToClipboard,
  debounce,
  toJsonLd,
  scriptTag,
  schemaOrgUrl,
  summaryOf,
  friendlyError,
} from "./utils.js";
import {
  downloadSVG,
  copySVG,
  codeSVG,
  externalLinkSVG,
  starSVG,
  SITE_URL,
  STORE_URL,
  withUtm,
  RATING_PROMPT_THRESHOLD,
  SNOOZE_DAYS,
  CHANGELOG,
} from "./constants.js";

const RECHECK_DELAY_MS = 1500;
const FEEDBACK_KEY = "smr_feedback";
const DEFAULT_FEEDBACK_STATE = {
  valueActions: 0,
  promptState: "pending",
  snoozedUntil: 0,
  lastSeenVersion: "",
};
const FORMAT_LABEL = { "json-ld": "JSON-LD", microdata: "Microdata", rdfa: "RDFa" };

const state = {
  items: [], // { data, context, format, block?, inSource?, check }
  cards: [], // { el, panel, tree, item }
  matches: [],
  current: -1,
  typeFilter: null,
  feedback: { ...DEFAULT_FEEDBACK_STATE },
};

const $ = (id) => document.getElementById(id);

// ---------- feedback state (chrome.storage, synced across devices) ----------

async function loadFeedbackState() {
  try {
    const stored = await chrome.storage.sync.get(FEEDBACK_KEY);
    let value = stored[FEEDBACK_KEY];
    if (!value) {
      // One-time move from the localStorage used before 1.1.0.
      const legacy = localStorage.getItem(FEEDBACK_KEY);
      if (legacy) {
        value = JSON.parse(legacy);
        await chrome.storage.sync.set({ [FEEDBACK_KEY]: value });
        localStorage.removeItem(FEEDBACK_KEY);
      }
    }
    state.feedback = { ...DEFAULT_FEEDBACK_STATE, ...(value || {}) };
  } catch {
    state.feedback = { ...DEFAULT_FEEDBACK_STATE };
  }
}

function setFeedbackState(patch) {
  state.feedback = { ...state.feedback, ...patch };
  chrome.storage.sync.set({ [FEEDBACK_KEY]: state.feedback }).catch(() => {});
}

function incrementValueAction() {
  setFeedbackState({ valueActions: state.feedback.valueActions + 1 });
}

function shouldShowRatingPrompt(fb) {
  if (fb.promptState === "rated" || fb.promptState === "dismissed") return false;
  if (fb.promptState === "snoozed") return Date.now() >= fb.snoozedUntil;
  return fb.valueActions >= RATING_PROMPT_THRESHOLD;
}

function currentVersion() {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return "";
  }
}

// ---------- start ----------

document.addEventListener("DOMContentLoaded", init);

async function init() {
  setupLinks();
  setupDropdown();
  setupSearch();
  setupBulkActions();
  const star = document.querySelector("#rate-us-link .rate-star");
  if (star) star.innerHTML = starSVG;
  await loadFeedbackState();
  load();
}

function setupLinks() {
  $("site-link").href = withUtm(`${SITE_URL}/`, "header");
  $("footer-site-link").href = withUtm(`${SITE_URL}/`, "footer");
  $("feedback-link").href = withUtm(`${SITE_URL}/#feedback-open`, "feedback");
  $("rate-us-link").href = withUtm(`${STORE_URL}/reviews`, "footer_rate");
  $("generator-link").href = withUtm(`${SITE_URL}/schema-generator`, "empty_state");
  $("learn-link").href = withUtm(`${SITE_URL}/schema-cheat-sheet`, "empty_state");
}

function setupDropdown() {
  const button = $("validate");
  const menu = $("dropdown-content");
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  menu.setAttribute("role", "menu");
  const close = () => {
    menu.classList.remove("show");
    button.setAttribute("aria-expanded", "false");
  };
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = menu.classList.toggle("show");
    button.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.addEventListener("click", (event) => {
    if (!button.contains(event.target)) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
}

function setValidatorLinks(url) {
  $("rich-results-link").href = `https://search.google.com/test/rich-results?url=${encodeURIComponent(url)}`;
  $("schema-link").href = `https://validator.schema.org/#url=${encodeURIComponent(url)}`;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function runExtract(tabId) {
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: extractPage });
  return result?.result;
}

async function load() {
  const loading = $("loading");
  let tab;
  try {
    tab = await getActiveTab();
  } catch {
    tab = null;
  }
  if (!tab || !tab.id) {
    loading.textContent = "No active tab to inspect.";
    return;
  }
  setValidatorLinks(tab.url || "");
  if (tab.url && !/^(https?|file):/i.test(tab.url)) {
    loading.textContent = friendlyError(tab.url);
    return;
  }

  let payload;
  try {
    payload = await runExtract(tab.id);
  } catch (error) {
    loading.textContent = friendlyError(error?.message);
    return;
  }
  render(payload);

  // Some sites add JSON-LD after load (tag managers, frameworks): look once more.
  if (payload && payload.items.length === 0 && payload.errors.length === 0) {
    setTimeout(async () => {
      try {
        const again = await runExtract(tab.id);
        if (again && (again.items.length || again.errors.length)) render(again);
      } catch {
        /* the tab may have navigated away; keep the first result */
      }
    }, RECHECK_DELAY_MS);
  }
}

// ---------- rendering ----------

function render(payload) {
  const { items = [], errors = [], warnings = [], page = null, sourceChecked = false } = payload || {};
  $("loading").hidden = true;
  $("loading").style.display = "none";

  state.items = items.map((item) => ({ ...item, check: checkItem(item) }));
  state.cards = [];
  state.matches = [];
  state.current = -1;
  state.typeFilter = null;

  renderBanners({ errors, warnings, sourceChecked });
  renderPageBasics(page);

  const content = $("json-content");
  content.replaceChildren();
  const hasItems = state.items.length > 0;
  document.querySelector(".fixed-search-container").hidden = !hasItems;
  $("no-data-content").hidden = hasItems || errors.length > 0;
  content.hidden = !hasItems;
  if (!hasItems) return;

  const idTargets = definedIds(state.items);
  let lastFormat = null;
  state.items.forEach((item, index) => {
    if (item.format !== lastFormat && (lastFormat !== null || item.format !== "json-ld")) {
      const heading = document.createElement("h2");
      heading.className = "format-heading";
      heading.textContent = FORMAT_LABEL[item.format];
      content.appendChild(heading);
    }
    lastFormat = item.format;
    state.cards.push(createCard(item, index, idTargets, content));
  });

  renderTypeFilters();
  // One item: open it. Several: open the first so data is visible without a click.
  if (state.cards.length) setCardOpen(state.cards[0], true);
}

function banner(className, title) {
  const el = document.createElement("div");
  el.className = `banner ${className}`;
  if (title) {
    const h = document.createElement("h3");
    h.textContent = title;
    el.appendChild(h);
  }
  return el;
}

function renderBanners({ errors, warnings, sourceChecked }) {
  const box = $("banners");
  box.replaceChildren();

  const fb = state.feedback;
  if (state.items.length > 0 && shouldShowRatingPrompt(fb)) renderRatingPrompt(box);
  else renderChangelog(box, fb);

  if (errors.length) {
    const el = banner("error-banner", `${errors.length} JSON-LD block${errors.length > 1 ? "s" : ""} can't be parsed`);
    errors.forEach((err) => {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = `Script ${err.block}: ${err.message}`;
      details.appendChild(summary);
      const pre = document.createElement("pre");
      pre.textContent = err.snippet;
      details.appendChild(pre);
      el.appendChild(details);
    });
    box.appendChild(el);
  }

  const notes = [
    ...warnings.map((w) => ({ level: "warning", message: `Script ${w.block}: ${w.message}` })),
    ...checkPage(state.items),
  ];
  const injected = state.items.filter((i) => i.format === "json-ld" && i.inSource === false).length;
  if (injected) {
    notes.push({
      level: "info",
      message: `${injected} JSON-LD item${injected > 1 ? "s are" : " is"} added by JavaScript (not in the page source). Google usually renders JavaScript, but other crawlers and AI tools may not see ${injected > 1 ? "them" : "it"}.`,
    });
  } else if (!sourceChecked && state.items.some((i) => i.format === "json-ld")) {
    notes.push({ level: "info", message: "Couldn't fetch the page source, so items aren't marked as in source or added by JavaScript." });
  }
  if (notes.length) {
    const el = banner("info-banner");
    const list = document.createElement("ul");
    notes.forEach((n) => {
      const li = document.createElement("li");
      li.className = `note-${n.level}`;
      li.textContent = n.message;
      list.appendChild(li);
    });
    el.appendChild(list);
    box.appendChild(el);
  }

  const counts = summarizeStatus();
  if (counts) {
    const el = document.createElement("p");
    el.className = "status-line";
    el.textContent = counts;
    box.appendChild(el);
  }
}

function summarizeStatus() {
  if (!state.items.length) return "";
  const n = state.items.length;
  const errors = state.items.filter((i) => i.check.status === "error").length;
  const warnings = state.items.filter((i) => i.check.status === "warning").length;
  const eligible = new Set();
  state.items.forEach((i) => i.check.features.forEach((f) => f.status === "eligible" && eligible.add(f.name)));
  const parts = [`${n} item${n > 1 ? "s" : ""}`];
  if (errors) parts.push(`${errors} with errors`);
  if (warnings) parts.push(`${warnings} with warnings`);
  if (eligible.size) parts.push(`eligible: ${[...eligible].join(", ")}`);
  return parts.join(" · ");
}

function renderRatingPrompt(container) {
  const el = banner("rating-banner");
  const text = document.createElement("div");
  text.className = "rating-banner-text";
  const strong = document.createElement("strong");
  strong.textContent = "Finding SEOMarkup useful?";
  text.append(strong, " A 30-second review on the Chrome Web Store helps a lot.");
  el.appendChild(text);

  const actions = document.createElement("div");
  actions.className = "rating-banner-actions";
  const rate = document.createElement("a");
  rate.className = "rating-btn primary";
  rate.href = withUtm(`${STORE_URL}/reviews`, "rate_prompt");
  rate.target = "_blank";
  rate.rel = "noopener noreferrer";
  rate.innerHTML = `<span class="rate-star" aria-hidden="true">${starSVG}</span>`;
  rate.append("Rate on Web Store");
  rate.addEventListener("click", () => {
    setFeedbackState({ promptState: "rated" });
    el.remove();
  });
  const snooze = document.createElement("button");
  snooze.type = "button";
  snooze.className = "rating-btn secondary";
  snooze.textContent = "Remind me later";
  snooze.addEventListener("click", () => {
    setFeedbackState({ promptState: "snoozed", snoozedUntil: Date.now() + SNOOZE_DAYS * 864e5 });
    el.remove();
  });
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "rating-btn tertiary";
  dismiss.textContent = "No thanks";
  dismiss.addEventListener("click", () => {
    setFeedbackState({ promptState: "dismissed" });
    el.remove();
  });
  actions.append(rate, snooze, dismiss);
  el.appendChild(actions);
  container.appendChild(el);
}

function renderChangelog(container, fb) {
  const version = currentVersion();
  if (!version) return;
  if (!fb.lastSeenVersion) {
    setFeedbackState({ lastSeenVersion: version });
    return;
  }
  if (fb.lastSeenVersion === version) return;
  const entry = CHANGELOG.find((e) => e.version === version);
  if (!entry) {
    setFeedbackState({ lastSeenVersion: version });
    return;
  }
  const el = banner("changelog-banner");
  const header = document.createElement("div");
  header.className = "changelog-header";
  const pill = document.createElement("span");
  pill.className = "changelog-pill";
  pill.textContent = "New";
  const title = document.createElement("span");
  title.textContent = `What's new in ${entry.version}`;
  header.append(pill, title);
  const list = document.createElement("ul");
  list.className = "changelog-list";
  entry.bullets.forEach((b) => {
    const li = document.createElement("li");
    li.textContent = b;
    list.appendChild(li);
  });
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "changelog-dismiss";
  dismiss.textContent = "Got it";
  dismiss.addEventListener("click", () => {
    setFeedbackState({ lastSeenVersion: version });
    el.remove();
  });
  el.append(header, list, dismiss);
  container.appendChild(el);
}

function renderPageBasics(page) {
  const box = $("page-basics");
  const list = $("page-basics-list");
  list.replaceChildren();
  if (!page) {
    box.hidden = true;
    return;
  }
  const rows = [
    ["Title", page.title, page.title ? `${page.title.length} characters` : "Missing"],
    ["Description", page.description, page.description ? `${page.description.length} characters` : "Missing"],
    ["Canonical", page.canonical, page.canonical ? (page.canonical === page.url ? "Points to this URL" : "Points to another URL") : "Missing"],
    ["Robots", page.robots, page.robots ? "" : "Not set (indexable)"],
    ["Language", page.lang, page.lang ? "" : "Missing lang attribute"],
    ["hreflang", page.hreflangCount ? `${page.hreflangCount} alternate links` : null, page.hreflangCount ? "" : "None"],
    ["og:title", page.ogTitle, page.ogTitle ? "" : "Missing"],
    ["og:description", page.ogDescription, page.ogDescription ? "" : "Missing"],
    ["og:image", page.ogImage, page.ogImage ? "" : "Missing"],
    ["twitter:card", page.twitterCard, page.twitterCard ? "" : "Missing"],
  ];
  rows.forEach(([label, value, note]) => {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (value) {
      const v = document.createElement("span");
      v.className = "basics-value";
      v.textContent = value;
      dd.appendChild(v);
    }
    if (note) {
      const n = document.createElement("span");
      n.className = value ? "basics-note" : "basics-note is-missing";
      n.textContent = note;
      dd.appendChild(n);
    }
    list.append(dt, dd);
  });
  box.hidden = false;
}

function statusBadge(check) {
  const badge = document.createElement("span");
  badge.className = `status-badge status-${check.status}`;
  const errors = check.issues.filter((i) => i.level === "error").length;
  const warnings = check.issues.filter((i) => i.level === "warning").length;
  if (errors) badge.textContent = `${errors} error${errors > 1 ? "s" : ""}`;
  else if (warnings) badge.textContent = `${warnings} warning${warnings > 1 ? "s" : ""}`;
  else if (check.features.some((f) => f.status === "eligible")) badge.textContent = "Eligible";
  else if (check.features.some((f) => f.status === "restricted" || f.status === "retired")) badge.textContent = "No rich result";
  else badge.textContent = "Valid";
  return badge;
}

function createCard(item, index, idTargets, content) {
  const types = typesOf(item.data);

  const card = document.createElement("div");
  card.className = "accordion";
  card.id = `item-${index}`;
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.setAttribute("aria-expanded", "false");
  card.dataset.types = types.join(" ");

  const title = document.createElement("div");
  title.className = "accordion-title";
  const num = document.createElement("span");
  num.className = "accordion-index";
  num.textContent = String(index + 1);
  title.appendChild(num);

  const typeWrap = document.createElement("span");
  typeWrap.className = "accordion-type";
  (types.length ? (Array.isArray(item.data["@type"]) ? item.data["@type"] : [item.data["@type"]]) : [null]).forEach((rawType, i) => {
    if (i > 0) typeWrap.append(", ");
    const label = rawType ? shortType(rawType) : "No @type";
    const url = rawType ? schemaOrgUrl(rawType) : null;
    if (url) {
      const a = document.createElement("a");
      a.className = "type-link";
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;
      a.title = `Open ${label} on schema.org`;
      const arrow = document.createElement("span");
      arrow.className = "type-link-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML = externalLinkSVG;
      a.appendChild(arrow);
      a.addEventListener("click", (e) => e.stopPropagation());
      typeWrap.appendChild(a);
    } else {
      typeWrap.append(label);
    }
  });
  title.appendChild(typeWrap);

  const summary = summaryOf(item.data);
  if (summary) {
    const s = document.createElement("span");
    s.className = "accordion-summary";
    s.textContent = summary;
    title.appendChild(s);
  }
  card.appendChild(title);

  const meta = document.createElement("div");
  meta.className = "accordion-meta";
  meta.appendChild(statusBadge(item.check));
  if (item.format !== "json-ld") {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = FORMAT_LABEL[item.format];
    meta.appendChild(tag);
  } else if (item.inSource === false) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = "Added by JS";
    tag.title = "Not in the page's HTML source: injected by JavaScript after load.";
    meta.appendChild(tag);
  }

  const actions = document.createElement("div");
  actions.className = "accordion-actions";
  const jsonLd = toJsonLd(item);
  actions.append(
    iconButton(copySVG, item.format === "json-ld" ? "Copy JSON" : "Copy as JSON-LD", () => JSON.stringify(jsonLd, null, 2)),
    iconButton(codeSVG, "Copy as <script> tag", () => scriptTag(jsonLd)),
    downloadButton(jsonLd, types[0] || "schema", index)
  );
  meta.appendChild(actions);
  card.appendChild(meta);

  const panel = document.createElement("div");
  panel.className = "panel";
  const wrapper = document.createElement("div");
  wrapper.className = "wrapper";
  wrapper.appendChild(renderChecks(item));
  const tree = renderTree(item.data, {
    idTargets,
    onIdClick: (target) => {
      if (target === index) return;
      const other = state.cards[target];
      setCardOpen(other, true);
      other.el.scrollIntoView({ block: "start", behavior: "smooth" });
      other.el.focus();
    },
  });
  wrapper.appendChild(tree);
  panel.appendChild(wrapper);

  content.append(card, panel);
  const entry = { el: card, panel, tree, item };
  card.addEventListener("click", () => setCardOpen(entry, !card.classList.contains("active")));
  card.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) {
      e.preventDefault();
      setCardOpen(entry, !card.classList.contains("active"));
    }
  });
  return entry;
}

function renderChecks(item) {
  const box = document.createElement("div");
  box.className = "checks";
  const { issues, features } = item.check;
  if (features.length) {
    const row = document.createElement("div");
    row.className = "features";
    features.forEach((f) => {
      const chip = document.createElement("span");
      chip.className = `feature feature-${f.status}`;
      const label = { eligible: "✓", "not-eligible": "✕", restricted: "!", retired: "–" }[f.status] || "";
      chip.textContent = `${label} ${f.name}`;
      chip.title = f.note || {
        eligible: "Meets Google's required properties for this rich result.",
        "not-eligible": "Missing required properties for this rich result.",
        restricted: "Google limits who gets this rich result.",
        retired: "Google no longer shows this rich result.",
      }[f.status];
      row.appendChild(chip);
    });
    box.appendChild(row);
  }
  if (issues.length) {
    const list = document.createElement("ul");
    list.className = "issues";
    issues.forEach((issue) => {
      const li = document.createElement("li");
      li.className = `issue issue-${issue.level}`;
      li.textContent = issue.message;
      list.appendChild(li);
    });
    box.appendChild(list);
  }
  return box;
}

function iconButton(svg, label, getText) {
  const btn = document.createElement("button");
  btn.className = "icon-btn";
  btn.type = "button";
  btn.innerHTML = svg;
  btn.dataset.tooltip = label;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    copyToClipboard(getText())
      .then(() => {
        incrementValueAction();
        flash(btn, label, "Copied!");
      })
      .catch(() => flash(btn, label, "Copy failed"));
  });
  return btn;
}

function flash(btn, label, message) {
  btn.classList.add("is-copied");
  btn.dataset.tooltip = message;
  if (btn.dataset.text !== undefined) btn.textContent = message;
  setTimeout(() => {
    btn.classList.remove("is-copied");
    btn.dataset.tooltip = label;
    if (btn.dataset.text !== undefined) btn.textContent = btn.dataset.text;
  }, 1500);
}

function downloadButton(json, type, index) {
  const btn = document.createElement("button");
  btn.className = "icon-btn";
  btn.type = "button";
  btn.innerHTML = downloadSVG;
  const safe = String(type).replace(/[^a-z0-9_-]/gi, "_");
  const label = `Download ${type} as JSON`;
  btn.dataset.tooltip = label;
  btn.setAttribute("aria-label", label);
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    downloadJSON(json, `schema_${safe}_${index + 1}.json`);
    incrementValueAction();
  });
  return btn;
}

function setCardOpen(entry, open) {
  entry.el.classList.toggle("active", open);
  entry.el.setAttribute("aria-expanded", open ? "true" : "false");
  entry.panel.classList.toggle("open", open);
}

// ---------- type filter ----------

function renderTypeFilters() {
  const box = $("type-filters");
  box.replaceChildren();
  const counts = new Map();
  state.items.forEach((i) => {
    const t = typesOf(i.data)[0] || "No @type";
    counts.set(t, (counts.get(t) || 0) + 1);
  });
  if (counts.size < 2) return;
  const make = (label, value) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "type-chip";
    b.textContent = label;
    b.setAttribute("aria-pressed", String(state.typeFilter === value));
    b.addEventListener("click", () => {
      state.typeFilter = state.typeFilter === value ? null : value;
      applyTypeFilter();
      box.querySelectorAll(".type-chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", String(state.typeFilter === value));
      if (state.typeFilter === null) box.firstChild.setAttribute("aria-pressed", "true");
    });
    return b;
  };
  box.appendChild(make("All", null));
  [...counts.entries()].sort((a, b) => b[1] - a[1]).forEach(([t, n]) => box.appendChild(make(`${t} ${n}`, t)));
}

function applyTypeFilter() {
  state.cards.forEach((c) => {
    const first = typesOf(c.item.data)[0] || "No @type";
    const show = state.typeFilter === null || first === state.typeFilter;
    c.el.hidden = !show;
    c.panel.hidden = !show;
  });
  document.querySelectorAll(".format-heading").forEach((h) => (h.hidden = state.typeFilter !== null));
}

// ---------- bulk actions ----------

function visibleCards() {
  return state.cards.filter((c) => !c.el.hidden);
}

function setupBulkActions() {
  $("expand-all").addEventListener("click", () =>
    visibleCards().forEach((c) => {
      setCardOpen(c, true);
      setAllOpen(c.tree, true);
    })
  );
  $("collapse-all").addEventListener("click", () => visibleCards().forEach((c) => setCardOpen(c, false)));
  const copyAll = $("copy-all");
  copyAll.dataset.text = copyAll.textContent;
  copyAll.addEventListener("click", () => {
    const all = visibleCards().map((c) => toJsonLd(c.item));
    copyToClipboard(JSON.stringify(all, null, 2))
      .then(() => {
        incrementValueAction();
        flash(copyAll, "Copy all", "Copied!");
      })
      .catch(() => flash(copyAll, "Copy all", "Copy failed"));
  });
  $("download-all").addEventListener("click", () => {
    downloadJSON(visibleCards().map((c) => toJsonLd(c.item)), "structured-data.json");
    incrementValueAction();
  });
}

// ---------- search ----------

function setupSearch() {
  const box = $("search-box");
  box.addEventListener("input", debounce(search, 200));
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    step(event.shiftKey ? -1 : 1);
  });
  $("clear").addEventListener("click", () => {
    box.value = "";
    search();
    box.focus();
  });
  $("previous").addEventListener("click", () => step(-1));
  $("next").addEventListener("click", () => step(1));
}

function search() {
  const term = $("search-box").value.trim().toLowerCase();
  state.matches = [];
  state.cards.forEach((c) => {
    if (c.el.hidden) return;
    const found = highlight(c.tree, term);
    if (term && found.length) setCardOpen(c, true);
    state.matches.push(...found);
  });
  state.current = state.matches.length ? 0 : -1;
  if (state.current >= 0) showCurrent();
  else $("search-count").textContent = term ? "0 of 0" : "";
}

function step(delta) {
  if (!state.matches.length) return;
  state.current = (state.current + delta + state.matches.length) % state.matches.length;
  showCurrent();
}

function showCurrent() {
  state.matches.forEach((el) => el.classList.remove("tree-current"));
  const el = state.matches[state.current];
  el.classList.add("tree-current");
  el.scrollIntoView({ block: "center", inline: "nearest" });
  $("search-count").textContent = `${state.current + 1} of ${state.matches.length}`;
}
