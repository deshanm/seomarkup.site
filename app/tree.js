// Minimal JSON tree renderer. Builds every node with DOM APIs and textContent,
// so data from the inspected page can never become HTML in the popup.

const SAFE_URL = /^https?:\/\//i;

/**
 * @param {any} value
 * @param {{ idTargets?: Map<string, number>, onIdClick?: (index: number) => void }} [options]
 * @returns {HTMLElement}
 */
export function renderTree(value, options = {}) {
  const root = document.createElement("div");
  root.className = "tree";
  root.appendChild(renderValue(value, null, true, options));
  return root;
}

function renderValue(value, key, isLast, options) {
  const isComplex = value !== null && typeof value === "object";
  const line = document.createElement("div");
  line.className = "tree-node";

  const row = document.createElement("div");
  row.className = "tree-row";
  line.appendChild(row);

  if (isComplex) {
    const isArray = Array.isArray(value);
    const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "tree-toggle";
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", key === null ? "Toggle" : `Toggle ${key}`);
    row.appendChild(toggle);

    if (key !== null) appendKey(row, key);
    const open = document.createElement("span");
    open.className = "tree-punct";
    open.textContent = isArray ? "[" : "{";
    row.appendChild(open);

    const summary = document.createElement("span");
    summary.className = "tree-summary";
    summary.textContent = `${entries.length} ${isArray ? (entries.length === 1 ? "item" : "items") : (entries.length === 1 ? "key" : "keys")}`;
    row.appendChild(summary);

    const children = document.createElement("div");
    children.className = "tree-children";
    entries.forEach(([k, v], i) =>
      children.appendChild(renderValue(v, isArray ? null : k, i === entries.length - 1, options))
    );
    line.appendChild(children);

    const close = document.createElement("div");
    close.className = "tree-close tree-punct";
    close.textContent = (isArray ? "]" : "}") + (isLast ? "" : ",");
    line.appendChild(close);

    if (!entries.length) {
      line.classList.add("is-empty");
      toggle.disabled = true;
    }
    toggle.addEventListener("click", () => setOpen(line, line.classList.contains("is-collapsed")));
    return line;
  }

  const spacer = document.createElement("span");
  spacer.className = "tree-spacer";
  row.appendChild(spacer);
  if (key !== null) appendKey(row, key);
  row.appendChild(renderScalar(value, key, options));
  if (!isLast) {
    const comma = document.createElement("span");
    comma.className = "tree-punct";
    comma.textContent = ",";
    row.appendChild(comma);
  }
  return line;
}

function appendKey(row, key) {
  const k = document.createElement("span");
  k.className = "tree-key tree-text";
  k.textContent = `"${key}"`;
  k.dataset.search = String(key).toLowerCase();
  row.appendChild(k);
  const colon = document.createElement("span");
  colon.className = "tree-punct tree-colon";
  colon.textContent = ":";
  row.appendChild(colon);
}

function renderScalar(value, key, options) {
  const type = value === null ? "null" : typeof value;
  const text = type === "string" ? `"${value}"` : String(value);
  let el;

  if (key === "@id" && type === "string" && options.idTargets?.has(value) && options.onIdClick) {
    el = document.createElement("button");
    el.type = "button";
    el.className = "tree-idref";
    el.title = "Go to the item with this @id";
    const target = options.idTargets.get(value);
    el.addEventListener("click", () => options.onIdClick(target));
  } else if (type === "string" && SAFE_URL.test(value) && !/\s/.test(value)) {
    el = document.createElement("a");
    el.href = value;
    el.target = "_blank";
    el.rel = "noopener noreferrer";
  } else {
    el = document.createElement("span");
  }
  el.classList.add("tree-value", `tree-${type}`, "tree-text");
  el.textContent = text;
  el.dataset.search = String(value).toLowerCase();
  return el;
}

function setOpen(line, open) {
  line.classList.toggle("is-collapsed", !open);
  const toggle = line.querySelector(":scope > .tree-row > .tree-toggle");
  if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

/** Expands or collapses every complex node under root. */
export function setAllOpen(root, open) {
  root.querySelectorAll(".tree-node").forEach((line) => {
    if (line.querySelector(":scope > .tree-children")) setOpen(line, open);
  });
}

/**
 * Marks keys and values containing term. Opens collapsed ancestors of matches.
 * @returns {HTMLElement[]} matches in document order
 */
export function highlight(root, term) {
  const matches = [];
  root.querySelectorAll(".tree-text").forEach((el) => {
    const hit = Boolean(term) && el.dataset.search.includes(term);
    el.classList.toggle("tree-match", hit);
    el.classList.remove("tree-current");
    if (hit) {
      matches.push(el);
      let node = el.closest(".tree-node.is-collapsed");
      while (node) {
        setOpen(node, true);
        node = node.parentElement?.closest(".tree-node.is-collapsed");
      }
    }
  });
  return matches;
}
