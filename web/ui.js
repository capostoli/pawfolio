// DOM helpers. Text always goes in through textContent, never innerHTML,
// so captions and names cannot inject markup.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function mount(root, ...children) {
  root.replaceChildren();
  append(root, children);
}

export function link(href, text, attrs = {}) {
  return h("a", { href, ...attrs }, text);
}

export function handleLink(handle) {
  return link(`#/@${encodeURIComponent(handle)}`, `@${handle}`, { class: "handle" });
}

export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** A form whose submit runs `fn(values)`, shows errors inline and disables the button while busy. */
export function form(fields, submitText, fn) {
  const error = h("p", { class: "form-error", role: "alert" });
  const button = h("button", { type: "submit" }, submitText);
  const el = h("form", {
    async onsubmit(e) {
      e.preventDefault();
      error.textContent = "";
      button.disabled = true;
      try {
        await fn(Object.fromEntries(new FormData(el)));
      } catch (err) {
        error.textContent = err.message;
      } finally {
        button.disabled = false;
      }
    },
  }, fields, error, button);
  return el;
}

export function field(label, name, attrs = {}) {
  return h("label", { class: "field" }, h("span", {}, label), h(attrs.multiline ? "textarea" : "input", { name, ...attrs, multiline: null }));
}

export function initial(profile) {
  return h("span", { class: `avatar ${profile.kind}`, "aria-hidden": "true" }, (profile.displayName || profile.handle).slice(0, 1).toUpperCase());
}
