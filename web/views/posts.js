import { api, del, get, post } from "../api.js";
import { h, handleLink, initial, link, timeAgo } from "../ui.js";

/** Caption text with #tags and @handles turned into links. Built from text nodes only. */
export function richText(text) {
  const out = [];
  const re = /(^|[^\p{L}\p{N}_&@.])([#@])([\p{L}\p{N}_]{1,50})/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index + m[1].length;
    out.push(text.slice(last, start));
    const [sigil, word] = [m[2], m[3]];
    out.push(
      sigil === "#"
        ? link(`#/tag/${encodeURIComponent(word.toLowerCase())}`, `#${word}`, { class: "tag" })
        : handleLink(word),
    );
    last = start + 1 + word.length;
  }
  out.push(text.slice(last));
  return out;
}

/** "Acting as" choices: me and my pets. */
export function actorSelect(me, pets, name = "as") {
  if (!pets.length) return null;
  return h(
    "select",
    { name, class: "as", "aria-label": "Act as" },
    h("option", { value: "" }, `as @${me.handle}`),
    pets.map((p) => h("option", { value: p.handle }, `as @${p.handle}`)),
  );
}

export function postCard(p, ctx) {
  const { me, myPets } = ctx;
  const likeCount = h("span", { class: "count" }, String(p.likeCount ?? 0));
  const likeAs = me ? actorSelect(me, myPets, "like-as") : null;
  const comments = h("div", { class: "comments", hidden: true });

  let liked = new Set(p.likedAs ?? []);
  const likeButton = h("button", { class: "quiet", "aria-label": "Like" });
  function paintLike() {
    const who = likeAs?.value || me?.handle;
    const on = !!who && liked.has(who);
    likeButton.classList.toggle("on", on);
    likeButton.setAttribute("aria-pressed", String(on));
    likeButton.replaceChildren(on ? "Liked " : "Like ", likeCount);
  }

  /** Like, or take the like back, as me or as the pet picked in the menu. */
  async function like() {
    if (!me) return (location.hash = "#/signin");
    const as = likeAs?.value || undefined;
    const who = as ?? me.handle;
    if (liked.has(who)) {
      await del(`/posts/${p.id}/likes${as ? `?as=${encodeURIComponent(as)}` : ""}`);
      liked.delete(who);
      likeCount.textContent = String(Number(likeCount.textContent) - 1);
    } else {
      const r = await post(`/posts/${p.id}/likes`, as ? { as } : {});
      liked = new Set(r.likedAs);
      likeCount.textContent = String(r.likeCount);
    }
    paintLike();
  }
  likeButton.addEventListener("click", like);
  likeAs?.addEventListener("change", paintLike);
  paintLike();

  async function toggleComments() {
    comments.hidden = !comments.hidden;
    if (!comments.hidden) await loadComments();
  }

  async function loadComments() {
    const list = await get(`/posts/${p.id}/comments`);
    const as = me ? actorSelect(me, myPets) : null;
    const input = h("input", { name: "body", placeholder: "Add a comment", maxlength: 1000, required: true, "aria-label": "Comment" });
    comments.replaceChildren(
      h("ul", { class: "comment-list" },
        list.length ? list.map((c) => h("li", {}, handleLink(c.profile.handle), " ", richText(c.body))) : h("li", { class: "muted" }, "No comments yet.")),
      me
        ? h("form", {
            class: "comment-form",
            async onsubmit(e) {
              e.preventDefault();
              await post(`/posts/${p.id}/comments`, { body: input.value, as: as?.value || undefined });
              await loadComments();
            },
          }, as, input, h("button", { type: "submit" }, "Post"))
        : null,
    );
  }

  const mine = me && p.author.id === me.id;
  return h(
    "article",
    { class: "card post" },
    h("header", { class: "post-head" },
      initial(p.author),
      h("div", {},
        handleLink(p.author.handle), " with ",
        p.pets.map((pet, i) => [i ? ", " : "", handleLink(pet.handle)]),
        h("div", { class: "muted small" }, timeAgo(p.createdAt), " · ", p.visibility, p.editedAt ? " · edited" : "")),
      mine ? h("button", { class: "quiet small", async onclick() { if (confirm("Delete this post?")) { await del(`/posts/${p.id}`); ctx.rerender(); } } }, "Delete") : null,
      me && !mine ? reportMenu(p) : null),
    h("div", { class: "media" },
      p.media.map((m) =>
        m.kind === "video"
          ? h("video", { src: m.url, controls: true, preload: "metadata", "aria-label": m.alt || "Video" })
          : h("img", { src: m.url, alt: m.alt || `Photo of ${p.pets.map((x) => x.displayName).join(" and ")}`, loading: "lazy" }))),
    p.caption ? h("p", { class: "caption" }, richText(p.caption)) : null,
    h("footer", { class: "post-actions" },
      likeButton,
      likeAs,
      h("button", { class: "quiet", onclick: toggleComments }, "Comments"),
      mine && ctx.instagram ? h("button", { class: "quiet", async onclick(e) {
        e.target.disabled = true;
        try { await post(`/posts/${p.id}/instagram`, {}); e.target.textContent = "Shared to Instagram"; }
        catch (err) { e.target.textContent = err.message; }
      } }, "Share to Instagram") : null),
    comments,
  );
}

export function pager(load, ctx, emptyText) {
  const list = h("div", { class: "post-list" });
  const more = h("button", { class: "quiet more", hidden: true }, "Show older posts");
  let cursor = null;
  async function next() {
    more.disabled = true;
    const q = cursor ? `${load.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}` : "";
    const page = await get(load + q);
    if (!cursor && page.items.length === 0) list.append(h("p", { class: "empty" }, emptyText));
    for (const p of page.items) list.append(postCard(p, ctx));
    cursor = page.next;
    more.hidden = !cursor;
    more.disabled = false;
  }
  more.addEventListener("click", next);
  next();
  return h("div", {}, list, more);
}

export async function uploadFile(file) {
  return api("POST", "/uploads", file);
}

const REASONS = [
  ["spam", "Spam"],
  ["harassment", "Harassment"],
  ["animal_harm", "An animal may be in danger"],
  ["not_a_pet", "Not about a pet"],
  ["other", "Something else"],
];

/** A small "Report" menu. The post disappears for the reporter at once. */
function reportMenu(p) {
  const select = h("select", { class: "as", "aria-label": "Report this post" },
    h("option", { value: "" }, "Report"),
    REASONS.map(([v, label]) => h("option", { value: v }, label)));
  select.addEventListener("change", async () => {
    if (!select.value) return;
    await post(`/posts/${p.id}/reports`, { reason: select.value });
    select.closest("article")?.replaceWith(h("p", { class: "empty" }, "Thanks. We hid this post for you and a moderator will look at it."));
  });
  return select;
}
