import { type DB } from "./db.ts";
import { acceptFriendship, requestFriendship } from "./services/friends.ts";
import { addPet, signUp, updateProfile, type Profile } from "./services/profiles.ts";
import { createPost } from "./services/posts.ts";
import { like } from "./services/likes.ts";
import { addComment } from "./services/comments.ts";
import { hashPassword } from "./auth/passwords.ts";
import { demoPicture } from "./demo-png.ts";
import type { UploadStore } from "./services/uploads.ts";

export interface SeedWorld {
  dave: Profile;
  chris: Profile;
  buck: Profile;
  cornelius: Profile;
}

/** Demo password for the seeded people. Local demo data only. */
export const DEMO_PASSWORD = "pawfolio-demo-pass";

/** The founding story: Dave and his labrador Buck, Chris and his lizard Cornelius. */
export function seed(db: DB): SeedWorld {
  const dave = signUp(db, { email: "dave@example.com", handle: "dave", displayName: "Dave" });
  const chris = signUp(db, { email: "chris@example.com", handle: "chris", displayName: "Chris" });
  const buck = addPet(db, dave.id, { handle: "buck", displayName: "Buck", species: "dog", breed: "Labrador Retriever" });
  const cornelius = addPet(db, chris.id, { handle: "cornelius", displayName: "Cornelius", species: "lizard" });
  requestFriendship(db, dave.id, chris.id);
  acceptFriendship(db, chris.id, dave.id);
  return { dave, chris, buck, cornelius };
}

/** The story plus passwords, bios and a few posts with pictures, for `npm run seed`. */
export function seedDemo(db: DB, store: UploadStore): SeedWorld {
  const w = seed(db);
  const hash = hashPassword(DEMO_PASSWORD);
  db.prepare("UPDATE accounts SET password_hash = ?").run(hash);
  updateProfile(db, w.dave.id, w.buck.id, { bio: "Professional tennis ball retriever. Amateur napper.", birthday: "2019-05-01" });
  updateProfile(db, w.chris.id, w.cornelius.id, { bio: "Bearded dragon. Basks at 40 degrees. Judges silently.", breed: "Bearded dragon", birthday: "2021-08-14" });
  const pic = (a: [number, number, number], b: [number, number, number]) => store.save(demoPicture(a, b)).url;
  const beach = createPost(db, w.dave.id, {
    petIds: [w.buck.id],
    media: [{ kind: "image", url: pic([214, 170, 96], [72, 132, 168]), alt: "Buck running on the beach" }],
    caption: "First swim of the year. #beachday #labrador",
    visibility: "public",
  });
  createPost(db, w.chris.id, {
    petIds: [w.cornelius.id],
    media: [{ kind: "image", url: pic([168, 120, 64], [236, 196, 120]), alt: "Cornelius under his heat lamp" }],
    caption: "Heat lamp o'clock. @buck you would not last ten minutes in here.",
    visibility: "friends",
  });
  like(db, w.chris.id, beach.id, w.cornelius.id);
  addComment(db, w.chris.id, beach.id, "*slow approving blink*", w.cornelius.id);
  return w;
}
