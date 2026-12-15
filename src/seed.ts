import { type DB } from "./db.ts";
import { acceptFriendship, requestFriendship } from "./services/friends.ts";
import { addPet, signUp, type Profile } from "./services/profiles.ts";

export interface SeedWorld {
  dave: Profile;
  chris: Profile;
  buck: Profile;
  cornelius: Profile;
}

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
