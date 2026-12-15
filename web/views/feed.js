import { get, post } from "../api.js";
import { h, handleLink, initial, link } from "../ui.js";
import { pager, uploadFile } from "./posts.js";

export function composer(ctx) {
  const { myPets } = ctx;
  if (!myPets.length) {
    return h("section", { class: "card" },
      h("h2", {}, "Add your first pet"),
      h("p", { class: "muted" }, "Posts on Pawfolio are about pets. Add one to start posting."),
      link("#/pets/new", "Add a pet", { class: "button" }));
  }
  const files = h("input", { type: "file", accept: "image/*,video/*", multiple: true, required: true, "aria-label": "Photos or videos" });
  const caption = h("textarea", { name: "caption", placeholder: "Write a caption. Use #tags and @handles.", maxlength: 2200, "aria-label": "Caption" });
  const alt = h("input", { name: "alt", placeholder: "Describe the photo for people who cannot see it", maxlength: 500, "aria-label": "Alt text" });
  const visibility = h("select", { name: "visibility", "aria-label": "Who can see this" },
    h("option", { value: "friends" }, "Friends"), h("option", { value: "public" }, "Everyone"), h("option", { value: "private" }, "Only us"));
  const pets = h("fieldset", { class: "pet-picks" }, h("legend", {}, "Who is in it?"),
    myPets.map((p, i) => h("label", { class: "chip" }, h("input", { type: "checkbox", name: "pets", value: p.handle, checked: i === 0 }), p.displayName)));
  const error = h("p", { class: "form-error", role: "alert" });
  const button = h("button", { type: "submit" }, "Post");
  return h("form", {
    class: "card composer",
    async onsubmit(e) {
      e.preventDefault();
      error.textContent = "";
      button.disabled = true;
      button.textContent = "Uploading...";
      try {
        const chosen = [...pets.querySelectorAll("input:checked")].map((i) => i.value);
        const media = [];
        for (const f of files.files) {
          const up = await uploadFile(f);
          media.push({ kind: up.kind, url: up.url, alt: alt.value });
        }
        await post("/posts", { pets: chosen, media, caption: caption.value, visibility: visibility.value });
        ctx.rerender();
      } catch (err) {
        error.textContent = err.message;
      } finally {
        button.disabled = false;
        button.textContent = "Post";
      }
    },
  }, h("h2", {}, "New post"), pets, files, alt, caption, h("div", { class: "row" }, visibility, button), error);
}

/** Friends of friends. Accepting one also makes your pets friends with theirs. */
function suggestions() {
  const card = h("section", { class: "card", hidden: true });
  get("/me/friend-suggestions").then((list) => {
    if (!list.length) return;
    card.hidden = false;
    card.append(
      h("h2", {}, "People you may know"),
      h("p", { class: "muted small" }, "Become friends and your pets become friends too."),
      h("ul", { class: "people" }, list.slice(0, 5).map((s) => {
        const btn = h("button", { class: "quiet small", async onclick() {
          btn.disabled = true;
          await post("/me/friend-requests", { handle: s.profile.handle });
          btn.textContent = "Request sent";
        } }, "Add friend");
        return h("li", {}, initial(s.profile), h("div", {}, handleLink(s.profile.handle),
          h("div", { class: "muted small" }, `${s.mutualCount} mutual friend${s.mutualCount === 1 ? "" : "s"}`)), btn);
      })));
  }).catch(() => {});
  return card;
}

export function feedView(main, ctx) {
  main.append(composer(ctx), suggestions(), pager("/feed", ctx, "Nothing here yet. Add friends or follow some pets."));
}
