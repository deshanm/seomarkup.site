import { extractPage } from "./extract.js";
import { checkItem, typesOf, shortType } from "./rules.js";
import { renderTree, highlight } from "./tree.js";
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
const FORMAT_LABEL = { microdata: "Microdata", rdfa: "RDFa" };

const state = {
  cards: [], // { el, panel, tree }
  matches: [],
  current: -1,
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
  $("generator-link").href = withUtm(`${SITE_URL}/schema-generator/`, "empty_state");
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

async function runExtract(tabId) {
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: extractPage });
  return result?.result;
}

async function load() {
  const loading = $("loading");
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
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
  const { items = [], errors = [] } = payload || {};
  $("loading").hidden = true;

  const checked = items.map((item) => ({ ...item, check: checkItem(item) }));
  state.cards = [];
  state.matches = [];
  state.current = -1;

  renderBanners(checked, errors);

  const content = $("json-content");
  content.replaceChildren();
  const hasItems = checked.length > 0;
  document.querySelector(".fixed-search-container").hidden = !hasItems;
  $("no-data-content").hidden = hasItems || errors.length > 0;
  content.hidden = !hasItems;
  if (!hasItems) return;

  checked.forEach((item, index) => state.cards.push(createCard(item, index, content)));
  setCardOpen(state.cards[0], true);
}

function renderBanners(items, errors) {
  const box = $("banners");
  box.replaceChildren();

  if (items.length > 0 && shouldShowRatingPrompt(state.feedback)) renderRatingPrompt(box);
  else renderChangelog(box, state.feedback);

  if (errors.length) {
    const el = document.createElement("div");
    el.className = "banner error-banner";
    const h = document.createElement("h3");
    h.textContent = `${errors.length} JSON-LD block${errors.length > 1 ? "s" : ""} can't be read`;
    el.appendChild(h);
    errors.forEach((err) => {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = `Script ${err.block}: ${err.message}`;
      const pre = document.createElement("pre");
      pre.textContent = err.snippet;
      details.append(summary, pre);
      el.appendChild(details);
    });
    box.appendChild(el);
  }

  if (items.length) {
    const needFixes = items.filter((i) => i.check.status === "error").length;
    const line = document.createElement("p");
    line.className = "status-line";
    line.textContent =
      `${items.length} item${items.length > 1 ? "s" : ""} found` +
      (needFixes ? ` · ${needFixes} need${needFixes > 1 ? "" : "s"} fixing` : "");
    box.appendChild(line);
  }
}

function renderRatingPrompt(container) {
  const el = document.createElement("div");
  el.className = "banner rating-banner";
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
  const el = document.createElement("div");
  el.className = "banner changelog-banner";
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

function statusBadge(check) {
  const badge = document.createElement("span");
  const errors = check.issues.filter((i) => i.level === "error").length;
  const warnings = check.issues.filter((i) => i.level === "warning").length;
  if (errors) {
    badge.className = "status-badge status-error";
    badge.textContent = `${errors} to fix`;
  } else if (warnings) {
    badge.className = "status-badge status-warning";
    badge.textContent = `${warnings} tip${warnings > 1 ? "s" : ""}`;
  } else {
    badge.className = "status-badge status-ok";
    badge.textContent = "Looks good";
  }
  return badge;
}

function typeLabel(item) {
  const raw = item.data["@type"];
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const wrap = document.createElement("span");
  wrap.className = "accordion-type";
  if (!list.length) {
    wrap.textContent = "No @type";
    return wrap;
  }
  list.forEach((type, i) => {
    if (i > 0) wrap.append(", ");
    const label = shortType(type);
    const url = schemaOrgUrl(type);
    if (!url) {
      wrap.append(label);
      return;
    }
    const a = document.createElement("a");
    a.className = "type-link";
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label;
    a.title = `What is ${label}? (schema.org)`;
    const arrow = document.createElement("span");
    arrow.className = "type-link-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.innerHTML = externalLinkSVG;
    a.appendChild(arrow);
    a.addEventListener("click", (e) => e.stopPropagation());
    wrap.appendChild(a);
  });
  return wrap;
}

function createCard(item, index, content) {
  const card = document.createElement("div");
  card.className = "accordion";
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.setAttribute("aria-expanded", "false");

  const title = document.createElement("div");
  title.className = "accordion-title";
  const num = document.createElement("span");
  num.className = "accordion-index";
  num.textContent = String(index + 1);
  title.append(num, typeLabel(item));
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
  if (FORMAT_LABEL[item.format]) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = FORMAT_LABEL[item.format];
    meta.appendChild(tag);
  }
  const actions = document.createElement("div");
  actions.className = "accordion-actions";
  const jsonLd = toJsonLd(item);
  actions.append(
    copyButton(copySVG, "Copy JSON", () => JSON.stringify(jsonLd, null, 2)),
    copyButton(codeSVG, "Copy as <script> tag", () => scriptTag(jsonLd)),
    downloadButton(jsonLd, typesOf(item.data)[0] || "schema", index)
  );
  meta.appendChild(actions);
  card.appendChild(meta);

  const panel = document.createElement("div");
  panel.className = "panel";
  const wrapper = document.createElement("div");
  wrapper.className = "wrapper";
  const issues = renderIssues(item.check.issues);
  if (issues) wrapper.appendChild(issues);
  const tree = renderTree(item.data);
  wrapper.appendChild(tree);
  panel.appendChild(wrapper);
  content.append(card, panel);

  const entry = { el: card, panel, tree };
  card.addEventListener("click", () => setCardOpen(entry, !card.classList.contains("active")));
  card.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === card) {
      e.preventDefault();
      setCardOpen(entry, !card.classList.contains("active"));
    }
  });
  return entry;
}

function renderIssues(issues) {
  if (!issues.length) return null;
  const list = document.createElement("ul");
  list.className = "issues";
  issues.forEach((issue) => {
    const li = document.createElement("li");
    li.className = `issue issue-${issue.level}`;
    li.textContent = issue.message;
    list.appendChild(li);
  });
  return list;
}

function copyButton(svg, label, getText) {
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
  setTimeout(() => {
    btn.classList.remove("is-copied");
    btn.dataset.tooltip = label;
  }, 1500);
}

function downloadButton(json, type, index) {
  const btn = document.createElement("button");
  btn.className = "icon-btn";
  btn.type = "button";
  btn.innerHTML = downloadSVG;
  const safe = String(type).replace(/[^a-z0-9_-]/gi, "_");
  const label = "Download JSON";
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
    const found = highlight(c.tree, term);
    if (term && found.length) setCardOpen(c, true);
    state.matches.push(...found);
  });
  state.current = state.matches.length ? 0 : -1;
  if (state.current >= 0) showCurrent();
  else $("search-count").textContent = term ? "No matches" : "";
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
