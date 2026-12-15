import { get, post, setToken, token } from "./api.js";
import { field, form, h, link, mount } from "./ui.js";
import { feedView } from "./views/feed.js";
import { editProfileView, newPetView, profileView } from "./views/profile.js";
import { searchView, tagView } from "./views/search.js";
import { notificationsView } from "./views/notifications.js";
import { settingsView } from "./views/settings.js";

const app = document.getElementById("app");
const state = { me: null, myPets: [], instagram: false, unread: 0 };

/** What every view gets: who is signed in, their pets, and a way to redraw. */
async function context() {
  if (state.me) {
    const [pets, inbox] = await Promise.all([
      get(`/profiles/${encodeURIComponent(state.me.handle)}/pets`).catch(() => []),
      location.hash === "#/notifications" ? { unread: 0 } : get("/me/notifications").catch(() => ({ unread: 0 })),
    ]);
    state.myPets = pets;
    state.unread = inbox.unread;
  }
  return { me: state.me, myPets: state.myPets, instagram: state.instagram, rerender: render };
}

const routes = [];
function route(re, view) {
  routes.push({ re, view });
}

async function render() {
  const path = location.hash.slice(1) || "/";
  if (token() && !state.me) state.me = await get("/me").catch(() => null);
  const ctx = await context();
  for (const r of routes) {
    const m = r.re.exec(path);
    if (!m) continue;
    const main = h("main", { class: "page" });
    mount(app, shell(), main);
    try {
      await r.view(main, ctx, ...m.slice(1).map(decodeURIComponent));
    } catch (err) {
      mount(main, h("p", { class: "empty" }, err.message));
    }
    return;
  }
  location.hash = "#/";
}

function shell() {
  const me = state.me;
  return h(
    "header",
    { class: "topbar" },
    link("#/", "Pawfolio", { class: "brand" }),
    h(
      "nav",
      {},
      me
        ? [link("#/search", "Search"), link("#/notifications", ["Inbox", state.unread ? h("span", { class: "badge", "aria-label": `${state.unread} unread` }, String(state.unread)) : null]), link(`#/@${me.handle}`, `@${me.handle}`), link("#/settings", "Settings"), h("button", { class: "quiet", onclick: signOut }, "Sign out")]
        : [link("#/signin", "Sign in"), link("#/join", "Join", { class: "button" })],
    ),
  );
}

async function signOut() {
  await post("/auth/logout").catch(() => {});
  setToken(null);
  state.me = null;
  location.hash = "#/signin";
}

function signedIn(session) {
  setToken(session.token);
  state.me = session.me;
  location.hash = "#/";
}

route(/^\/signin$/, (main) => {
  mount(
    main,
    h("section", { class: "card narrow" },
      h("h1", {}, "Sign in"),
      form(
        [field("Email", "email", { type: "email", required: true, autocomplete: "email" }),
         field("Password", "password", { type: "password", required: true, autocomplete: "current-password" })],
        "Sign in",
        async (v) => signedIn(await post("/auth/login", v)),
      ),
      h("p", { class: "muted" }, "New here? ", link("#/join", "Make an account")),
    ),
  );
});

route(/^\/join$/, (main) => {
  mount(
    main,
    h("section", { class: "card narrow" },
      h("h1", {}, "Join Pawfolio"),
      h("p", { class: "muted" }, "Make your own profile first. You add your pets next."),
      form(
        [field("Your name", "displayName", { required: true, maxlength: 60 }),
         field("Handle", "handle", { required: true, pattern: "[A-Za-z0-9_]{3,30}", placeholder: "dave" }),
         field("Email", "email", { type: "email", required: true, autocomplete: "email" }),
         field("Password", "password", { type: "password", required: true, minlength: 10, autocomplete: "new-password" })],
        "Make account",
        async (v) => signedIn(await post("/auth/register", v)),
      ),
    ),
  );
});

route(/^\/$/, (main, ctx) => {
  if (!state.me) {
    mount(main, h("section", { class: "hero" },
      h("h1", {}, "Your pets have friends too."),
      h("p", {}, "When you and your brother are friends on Pawfolio, your labrador and his lizard are friends too."),
      link("#/join", "Make an account", { class: "button" })));
    return;
  }
  feedView(main, ctx);
});

route(/^\/@([A-Za-z0-9_]{3,30})$/, profileView);
route(/^\/pets\/new$/, newPetView);
route(/^\/search$/, searchView);
route(/^\/notifications$/, notificationsView);
route(/^\/settings$/, settingsView);
route(/^\/tag\/([^/]+)$/, tagView);
route(/^\/@([A-Za-z0-9_]{3,30})\/edit$/, editProfileView);

get("/integrations/instagram").then((r) => (state.instagram = r.enabled)).catch(() => {});
window.addEventListener("hashchange", render);
render();
