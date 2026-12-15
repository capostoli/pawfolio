import { del, get, patch, post } from "../api.js";
import { field, form, h, handleLink, initial, link, mount } from "../ui.js";
import { pager } from "./posts.js";

const enc = encodeURIComponent;

function ageText(age) {
  if (!age) return null;
  if (age.years === 0) return `${age.months} month${age.months === 1 ? "" : "s"} old`;
  return `${age.years} year${age.years === 1 ? "" : "s"} old`;
}

function relationButton(v, ctx) {
  const handle = v.profile.handle;
  const act = (fn) => async (e) => {
    e.target.disabled = true;
    try {
      await fn();
      ctx.rerender();
    } catch (err) {
      e.target.textContent = err.message;
    }
  };
  if (!ctx.me || v.profile.kind !== "human") return null;
  switch (v.viewer.relationship) {
    case "self":
      return link("#/pets/new", "Add a pet", { class: "button" });
    case "friend":
      return h("button", { class: "quiet", onclick: act(() => del(`/me/friends/${enc(handle)}`)) }, "Friends");
    case "request_sent":
      return h("button", { class: "quiet", disabled: true }, "Request sent");
    case "request_received":
      return h("button", { onclick: act(() => post(`/me/friend-requests/${enc(handle)}/accept`)) }, "Accept friend request");
    default:
      return h("button", { onclick: act(() => post("/me/friend-requests", { handle })) }, "Add friend");
  }
}

function followButton(v, ctx) {
  if (!ctx.me || v.viewer.relationship === "self" || v.viewer.canEdit) return null;
  const path = `/profiles/${enc(v.profile.handle)}/follow`;
  return h("button", {
    class: "quiet",
    async onclick() {
      await (v.viewer.following ? del(path) : post(path));
      ctx.rerender();
    },
  }, v.viewer.following ? "Following" : "Follow");
}

export async function profileView(main, ctx, handle) {
  const v = await get(`/profiles/${enc(handle)}`);
  const p = v.profile;
  const isPet = p.kind === "pet";
  const facts = isPet
    ? [p.species, p.breed, ageText(v.age), p.remembered ? "In loving memory" : null].filter(Boolean).join(" · ")
    : null;

  const friends = h("section", { class: "card" }, h("h2", {}, isPet ? "Pet friends" : "Friends"), h("p", { class: "muted" }, "Loading..."));
  get(`/profiles/${enc(p.handle)}/friends`).then((list) => {
    friends.replaceChildren(h("h2", {}, `${isPet ? "Pet friends" : "Friends"} (${list.length})`));
    if (!list.length) {
      friends.append(h("p", { class: "muted" }, isPet ? "When this pet's humans add friends, their pets show up here." : "No friends yet."));
      return;
    }
    friends.append(
      h("ul", { class: "people" },
        list.map((f) => {
          const who = isPet ? f.pet : f;
          return h("li", {}, initial(who), h("div", {}, handleLink(who.handle), " ", h("span", { class: "muted" }, who.displayName),
            isPet && f.because?.length ? h("div", { class: "muted small" }, "Because ", f.because.join("; ")) : null));
        })),
    );
  }).catch(() => friends.remove());

  mount(
    main,
    h("section", { class: `card profile ${p.kind}` },
      h("div", { class: "profile-top" },
        h("span", { class: `avatar big ${p.kind}`, "aria-hidden": "true" }, p.displayName.slice(0, 1).toUpperCase()),
        h("div", {},
          h("h1", {}, p.displayName),
          h("p", { class: "muted" }, `@${p.handle}`, facts ? ` · ${facts}` : ""),
          v.instagram ? h("p", { class: "small" }, "Instagram: ", h("a", { href: v.instagram.url, rel: "noopener", target: "_blank" }, `@${v.instagram.username}`)) : null)),
      p.bio ? h("p", { class: "bio" }, p.bio) : null,
      h("dl", { class: "stats" },
        h("div", {}, h("dt", {}, "Posts"), h("dd", {}, String(v.posts))),
        h("div", {}, h("dt", {}, isPet ? "Pet friends" : "Friends"), h("dd", {}, String(v.friendCount))),
        h("div", {}, h("dt", {}, "Followers"), h("dd", {}, String(v.followers)))),
      h("p", { class: "small" }, isPet ? "Family: " : "Pets: ",
        v.family.length ? v.family.map((f, i) => [i ? ", " : "", handleLink(f.handle)]) : h("span", { class: "muted" }, "none yet")),
      v.viewer.petFriendReasons.length
        ? h("p", { class: "reason" }, `Friends with your pets because ${v.viewer.petFriendReasons.join("; ")}.`)
        : null,
      h("div", { class: "row start" }, relationButton(v, ctx), followButton(v, ctx), playdateButton(v, ctx),
        v.viewer.canEdit ? link(`#/@${enc(p.handle)}/edit`, "Edit profile", { class: "button quiet" }) : null)),
    friends,
    h("h2", { class: "section-title" }, "Posts"),
    pager(`/profiles/${enc(p.handle)}/posts`, ctx, isPet ? "No posts about this pet yet." : "No posts yet."),
  );
}

export function newPetView(main, ctx) {
  if (!ctx.me) return (location.hash = "#/signin");
  mount(main, h("section", { class: "card narrow" },
    h("h1", {}, "Add a pet"),
    h("p", { class: "muted" }, "Your pet gets its own profile. Your friends' pets become its friends."),
    form([
      field("Name", "displayName", { required: true, maxlength: 60, placeholder: "Buck" }),
      field("Handle", "handle", { required: true, pattern: "[A-Za-z0-9_]{3,30}", placeholder: "buck" }),
      field("Species", "species", { required: true, maxlength: 40, placeholder: "dog, cat, lizard..." }),
      field("Breed (optional)", "breed", { maxlength: 60 }),
      field("Birthday (optional)", "birthday", { type: "date" }),
    ], "Add pet", async (v) => {
      const pet = await post("/pets", { ...v, breed: v.breed || undefined, birthday: v.birthday || undefined });
      location.hash = `#/@${enc(pet.handle)}`;
    })));
}

export async function editProfileView(main, ctx, handle) {
  if (!ctx.me) return (location.hash = "#/signin");
  const v = await get(`/profiles/${enc(handle)}`);
  if (!v.viewer.canEdit) throw new Error("You cannot edit this profile.");
  const p = v.profile;
  const isPet = p.kind === "pet";
  const isOwner = isPet && v.family[0]?.id === ctx.me.id;
  mount(main,
    h("section", { class: "card narrow" },
      h("h1", {}, `Edit @${p.handle}`),
      form([
        field("Name", "displayName", { required: true, maxlength: 60, value: p.displayName }),
        field("Handle", "handle", { required: true, pattern: "[A-Za-z0-9_]{3,30}", value: p.handle }),
        field("Bio", "bio", { multiline: true, maxlength: 300 }),
        isPet ? field("Breed", "breed", { maxlength: 60, value: p.breed ?? "" }) : null,
        isPet ? field("Birthday", "birthday", { type: "date", value: p.birthday ?? "" }) : null,
      ], "Save", async (vals) => {
        const body = { displayName: vals.displayName, bio: vals.bio, handle: vals.handle };
        if (isPet) Object.assign(body, { breed: vals.breed || null, birthday: vals.birthday || null });
        const saved = await patch(`/profiles/${enc(p.handle)}`, body);
        location.hash = `#/@${enc(saved.handle)}`;
      })),
    ctx.instagram ? instagramCard(p, v) : null,
    isPet ? guardiansCard(p, v, ctx, isOwner) : null,
    isPet && isOwner ? h("section", { class: "card narrow" },
      h("h2", {}, "Memorial"),
      h("p", { class: "muted" }, "If your pet has died, the profile can stay as a memorial. Posts and friends stay. Birthday reminders stop."),
      h("button", { class: "quiet", async onclick() {
        await (p.remembered ? del(`/pets/${enc(p.handle)}/memorial`) : post(`/pets/${enc(p.handle)}/memorial`));
        location.hash = `#/@${enc(p.handle)}`;
      } }, p.remembered ? "Undo memorial" : "Make this a memorial")) : null,
  );
  main.querySelector("textarea[name=bio]").value = p.bio;
}

function guardiansCard(p, v, ctx, isOwner) {
  return h("section", { class: "card narrow" },
    h("h2", {}, "Family"),
    h("p", { class: "muted" }, "Co-guardians can post for this pet. Their friends' pets become this pet's friends too."),
    h("ul", { class: "people" }, v.family.map((g, i) => h("li", {}, initial(g), handleLink(g.handle), i === 0 ? h("span", { class: "muted small" }, " owner") : null,
      isOwner && g.id !== ctx.me.id ? h("button", { class: "quiet small", async onclick() {
        await del(`/pets/${enc(p.handle)}/guardians/${enc(g.handle)}`);
        ctx.rerender();
      } }, "Remove") : null))),
    isOwner ? form([field("Add a co-guardian by handle", "handle", { required: true, placeholder: "sara" })], "Add", async (vals) => {
      await post(`/pets/${enc(p.handle)}/guardians`, { handle: vals.handle.replace(/^@/, "") });
      ctx.rerender();
    }) : null);
}
function instagramCard(p, v) {
  const base = `/profiles/${enc(p.handle)}/instagram`;
  const status = h("p", { class: "muted", role: "status" });
  const linked = v.instagram;
  return h("section", { class: "card narrow" },
    h("h2", {}, "Instagram"),
    linked
      ? [h("p", {}, "Linked to ", h("a", { href: linked.url, target: "_blank", rel: "noopener" }, `@${linked.username}`), "."),
         p.kind === "pet" ? h("button", { async onclick(e) {
           e.target.disabled = true;
           status.textContent = "Importing posts...";
           try {
             const r = await post(`${base}/import`, {});
             status.textContent = `Imported ${r.imported} new post${r.imported === 1 ? "" : "s"}.`;
           } catch (err) { status.textContent = err.message; }
           e.target.disabled = false;
         } }, "Import posts from Instagram") : null,
         " ",
         h("button", { class: "quiet", async onclick() { await del(base); location.reload(); } }, "Unlink")]
      : [h("p", { class: "muted" }, p.kind === "pet"
          ? "Does this pet have its own Instagram? Link it to import posts and share new ones there. It must be a business or creator account."
          : "Link your Instagram account."),
         h("button", { async onclick() {
           const { url } = await post(`${base}/connect`, {});
           sessionStorage.setItem("pawfolio.igReturn", `#/@${p.handle}/edit`);
           location.href = url;
         } }, "Connect Instagram")],
    status);
}
/** On another pet's page: ask for a playdate for one of my pets. */
function playdateButton(v, ctx) {
  if (!ctx.me || v.profile.kind !== "pet" || v.viewer.canEdit) return null;
  const candidates = ctx.myPets.filter((p) => !v.viewer.myPetsAlreadyFriends.includes(p.handle));
  if (!candidates.length) return null;
  const mine = h("select", { "aria-label": "Which of your pets" }, candidates.map((p) => h("option", { value: p.handle }, p.displayName)));
  const btn = h("button", { class: "quiet", async onclick() {
    btn.disabled = true;
    try {
      const r = await post(`/pets/${enc(mine.value)}/playdates`, { handle: v.profile.handle });
      btn.textContent = r.status === "accepted" ? "Now friends" : "Playdate requested";
    } catch (err) {
      btn.textContent = err.message;
    }
  } }, "Ask for a playdate");
  return h("span", { class: "row start" }, candidates.length > 1 ? mine : null, btn);
}
