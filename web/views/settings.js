import { del, get, post, setToken, token } from "../api.js";
import { field, form, h, mount, timeAgo } from "../ui.js";

export async function settingsView(main, ctx) {
  if (!ctx.me) return (location.hash = "#/signin");
  const sessions = await get("/me/sessions");

  const exportButton = h("button", { class: "quiet", async onclick() {
    const res = await fetch("/me/export", { headers: { authorization: `Bearer ${token()}` } });
    const url = URL.createObjectURL(await res.blob());
    const a = h("a", { href: url, download: "pawfolio-export.json" });
    a.click();
    URL.revokeObjectURL(url);
  } }, "Download my data");

  mount(main,
    h("h1", {}, "Settings"),
    h("section", { class: "card" },
      h("h2", {}, "Signed-in devices"),
      h("ul", { class: "inbox" }, sessions.map((s) => h("li", {},
        h("span", {}, s.userAgent.split(")")[0].replace("(", " (") + (s.userAgent.includes(")") ? ")" : "") || "Unknown device", s.current ? h("strong", {}, " (this device)") : null),
        h("span", { class: "row" }, h("span", { class: "muted small" }, `active ${timeAgo(s.lastSeenAt)}`),
          s.current ? null : h("button", { class: "quiet small", async onclick() { await del(`/me/sessions/${s.id}`); ctx.rerender(); } }, "Sign out")))))),
    h("section", { class: "card" },
      h("h2", {}, "Change password"),
      form([
        field("Current password", "oldPassword", { type: "password", required: true, autocomplete: "current-password" }),
        field("New password", "newPassword", { type: "password", required: true, minlength: 10, autocomplete: "new-password" }),
      ], "Change password", async (v) => {
        await post("/auth/password", v);
        ctx.rerender();
      }),
      h("p", { class: "muted small" }, "Other devices are signed out when you change your password.")),
    h("section", { class: "card" },
      h("h2", {}, "Your data"),
      h("p", { class: "muted" }, "A JSON file with your profile, pets, posts, comments, likes and connections."),
      exportButton),
    h("section", { class: "card danger-zone" },
      h("h2", {}, "Delete account"),
      h("p", { class: "muted" }, "This deletes your profile, your posts, and every pet that has no other guardian. Pets you share keep their other guardian. This cannot be undone."),
      h("button", { class: "danger", async onclick() {
        const typed = prompt(`Type your handle (${ctx.me.handle}) to delete your account.`);
        if (typed !== ctx.me.handle) return;
        await del("/me");
        setToken(null);
        location.hash = "#/";
        location.reload();
      } }, "Delete my account")),
  );
}
