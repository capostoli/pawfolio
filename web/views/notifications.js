import { get, post } from "../api.js";
import { h, handleLink, initial, mount, timeAgo } from "../ui.js";

/** One readable line per notification. Pets speak for themselves: "@cornelius liked your post". */
export function sentence(n) {
  const who = n.actor ? handleLink(n.actor.handle) : "Someone";
  switch (n.type) {
    case "friend_request": return [who, " wants to be friends."];
    case "friend_accepted": return [who, " accepted your friend request."];
    case "pet_friend": return [who, " is now friends with your pet."];
    case "like": return [who, " liked a post."];
    case "comment": return [who, " commented on a post."];
    case "mention": return [who, " mentioned you or one of your pets."];
    case "playdate_request": return [who, " wants a playdate with your pet."];
    case "birthday": return ["It is ", who, "'s birthday today."];
    case "instagram_reconnect": return ["Instagram stopped working for one of your profiles. Connect it again."];
    case "instagram_published": return ["Your post is now on ", who, "'s Instagram."];
    default: return [who, ` (${n.type})`];
  }
}

export async function notificationsView(main, ctx) {
  if (!ctx.me) return (location.hash = "#/signin");
  const [inbox, requests, playdates] = await Promise.all([get("/me/notifications"), get("/me/friend-requests"), get("/me/playdate-requests")]);
  const playdateCard = playdates.length
    ? h("section", { class: "card" },
        h("h2", {}, "Playdate requests"),
        h("ul", { class: "people" }, playdates.map((r) => h("li", {}, initial(r.from),
          h("div", {}, handleLink(r.from.handle), " wants to be friends with ", handleLink(r.to.handle)),
          h("button", { async onclick() { await post(`/pets/${encodeURIComponent(r.to.handle)}/playdates/${encodeURIComponent(r.from.handle)}/accept`); ctx.rerender(); } }, "Accept")))))
    : null;
  const requestCard = requests.incoming.length
    ? h("section", { class: "card" },
        h("h2", {}, "Friend requests"),
        h("ul", { class: "people" }, requests.incoming.map((p) => h("li", {}, initial(p), h("div", {}, handleLink(p.handle), " ", h("span", { class: "muted" }, p.displayName)),
          h("button", { async onclick() { await post(`/me/friend-requests/${encodeURIComponent(p.handle)}/accept`); ctx.rerender(); } }, "Accept"),
          h("button", { class: "quiet", async onclick() { await post(`/me/friend-requests/${encodeURIComponent(p.handle)}/decline`); ctx.rerender(); } }, "Decline")))))
    : null;
  mount(main,
    requestCard,
    playdateCard,
    h("section", { class: "card" },
      h("h1", {}, "Notifications"),
      inbox.items.length
        ? h("ul", { class: "inbox" }, inbox.items.map((n) => h("li", { class: n.read ? "" : "unread" }, h("span", {}, sentence(n)), h("span", { class: "muted small" }, timeAgo(n.createdAt)))))
        : h("p", { class: "muted" }, "Nothing yet.")));
  if (inbox.unread) await post("/me/notifications/read").catch(() => {});
}
