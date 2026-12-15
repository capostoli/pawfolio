import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/http.ts";
import { pet, user } from "./helpers/users.ts";

const media = [{ kind: "image", url: "https://cdn.example.com/buck.jpg", alt: "Buck at the beach" }];

test("post, like as a pet, comment, feeds over HTTP", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const dave = await user(s, "dave");
  const chris = await user(s, "chris");
  await pet(s, dave, "buck", "dog");
  await pet(s, chris, "cornelius", "lizard");
  await s.call("POST", "/me/friend-requests", { handle: "chris" }, dave);
  await s.call("POST", "/me/friend-requests/dave/accept", {}, chris);

  const post = await s.call("POST", "/posts", { pets: ["buck"], media, caption: "#beachday with @cornelius" }, dave);
  assert.equal(post.status, 201);
  const id = post.json.id;
  assert.equal((await s.call("GET", `/posts/${id}`)).status, 404, "friends-only post hidden from visitors");

  assert.deepEqual((await s.call("POST", `/posts/${id}/likes`, { as: "cornelius" }, chris)).json, { likeCount: 1, likedAs: ["cornelius"] });
  assert.deepEqual((await s.call("GET", `/posts/${id}`, undefined, chris)).json.likedAs, ["cornelius"]);
  assert.deepEqual((await s.call("GET", `/posts/${id}`, undefined, dave)).json.likedAs, []);
  assert.equal((await s.call("POST", `/posts/${id}/likes`, { as: "buck" }, chris)).status, 403);
  await s.call("POST", `/posts/${id}/comments`, { body: "*blinks approvingly*", as: "cornelius" }, chris);

  const feed = await s.call("GET", "/feed", undefined, chris);
  assert.deepEqual(feed.json.items.map((p: { id: string }) => p.id), [id]);
  assert.equal(feed.json.items[0].likeCount, 1);
  assert.equal((await s.call("GET", "/profiles/buck/posts", undefined, chris)).json.items.length, 1);
  assert.equal((await s.call("GET", "/hashtags/beachday/posts", undefined, chris)).json.items.length, 1);
  const comments = await s.call("GET", `/posts/${id}/comments`, undefined, dave);
  assert.equal(comments.json[0].profile.handle, "cornelius");

  await s.call("PATCH", `/posts/${id}`, { visibility: "public" }, dave);
  assert.equal((await s.call("GET", `/posts/${id}`)).status, 200);
  assert.equal((await s.call("DELETE", `/posts/${id}`, undefined, chris)).status, 403);
  assert.equal((await s.call("DELETE", `/posts/${id}`, undefined, dave)).status, 204);
});
