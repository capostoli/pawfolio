import { get } from "../api.js";
import { h, handleLink, initial, link, mount } from "../ui.js";
import { pager } from "./posts.js";

export async function searchView(main, ctx) {
  const results = h("ul", { class: "people" });
  const kind = h("select", { name: "kind", "aria-label": "Show" },
    h("option", { value: "" }, "Pets and people"), h("option", { value: "pet" }, "Pets"), h("option", { value: "human" }, "People"));
  const q = h("input", { type: "search", placeholder: "Search by name or @handle", "aria-label": "Search", autofocus: true });
  let timer;
  async function run() {
    const term = q.value.trim();
    if (!term) return results.replaceChildren();
    const list = await get(`/search?q=${encodeURIComponent(term)}${kind.value ? `&kind=${kind.value}` : ""}`);
    results.replaceChildren(
      ...(list.length
        ? list.map((p) => h("li", {}, initial(p), h("div", {}, handleLink(p.handle), " ", h("span", { class: "muted" }, p.displayName, p.species ? ` · ${p.species}` : ""))))
        : [h("li", { class: "muted" }, "Nobody found.")]),
    );
  }
  q.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(run, 200);
  });
  kind.addEventListener("change", run);
  const trending = h("p", { class: "small" });
  get("/hashtags/trending").then((tags) => {
    if (tags.length) trending.append("Trending: ", ...tags.flatMap((t, i) => [i ? " " : "", link(`#/tag/${encodeURIComponent(t.tag)}`, `#${t.tag}`, { class: "tag" })]));
  });
  mount(main, h("section", { class: "card" }, h("h1", {}, "Search"), h("div", { class: "row" }, q, kind), trending, results));
}

export function tagView(main, ctx, tag) {
  mount(main, h("h1", {}, `#${tag}`), pager(`/hashtags/${encodeURIComponent(tag)}/posts`, ctx, "No posts with this tag that you can see."));
}
