import { type DB } from "../db.ts";
import { DomainError } from "../errors.ts";
import { ageOn, type Age } from "./age.ts";
import { followCounts, isBlockedFrom } from "./follows.ts";
import { friendsOf, petFriendsOf } from "./friends.ts";
import { getProfile, guardiansOf, petsOf, type Profile } from "./profiles.ts";
import { explainPetFriendship } from "./explain.ts";

export type Relationship = "self" | "friend" | "request_sent" | "request_received" | "none";

export interface ProfileView {
  profile: Profile;
  age: Age | null;
  followers: number;
  following: number;
  posts: number;
  /** For a human: their pets. For a pet: its guardians. */
  family: Profile[];
  /** Pet friends (pets) or friends (humans). */
  friendCount: number;
  /** The linked Instagram account, shown as a link on the profile. */
  instagram: { username: string; url: string } | null;
  viewer: {
    relationship: Relationship;
    following: boolean;
    canEdit: boolean;
    /** For a pet: why the viewer's pets are friends with it. */
    petFriendReasons: string[];
    /** For a pet: handles of the viewer's pets that are already its friends. */
    myPetsAlreadyFriends: string[];
  };
}

/** Everything a profile page needs in one call. */
export function profileView(db: DB, viewerId: string | null, profileId: string): ProfileView {
  const profile = getProfile(db, profileId);
  if (viewerId && isBlockedFrom(db, viewerId, profileId)) throw new DomainError("not_found", "profile not found");
  const counts = followCounts(db, profileId);
  const posts = Number(
    (
      db
        .prepare(
          profile.kind === "human"
            ? "SELECT COUNT(*) AS n FROM posts WHERE author_id = ?"
            : "SELECT COUNT(*) AS n FROM post_pets WHERE pet_id = ?",
        )
        .get(profileId) as { n: number }
    ).n,
  );
  const isPet = profile.kind === "pet";
  const viewer = {
    relationship: relationship(db, viewerId, profile),
    following: !!viewerId && !!db.prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?").get(viewerId, profileId),
    canEdit:
      !!viewerId &&
      (viewerId === profileId || !!db.prepare("SELECT 1 FROM guardianships WHERE pet_id = ? AND human_id = ?").get(profileId, viewerId)),
    petFriendReasons: [] as string[],
    myPetsAlreadyFriends: [] as string[],
  };
  if (isPet && viewerId) {
    for (const myPet of petsOf(db, viewerId)) {
      if (myPet.id === profileId) continue;
      const why = explainPetFriendship(db, myPet.id, profileId);
      viewer.petFriendReasons.push(...why);
      if (why.length) viewer.myPetsAlreadyFriends.push(myPet.handle);
    }
  }
  return {
    profile,
    age: isPet && profile.birthday ? ageOn(profile.birthday) : null,
    followers: counts.followers,
    following: counts.following,
    posts,
    family: isPet ? guardiansOf(db, profileId) : petsOf(db, profileId),
    friendCount: isPet ? petFriendsOf(db, profileId).length : friendsOf(db, profileId).length,
    instagram: instagramOf(db, profileId),
    viewer,
  };
}

function relationship(db: DB, viewerId: string | null, profile: Profile): Relationship {
  if (!viewerId) return "none";
  if (viewerId === profile.id) return "self";
  if (profile.kind !== "human") return "none";
  const f = db
    .prepare(
      `SELECT requester_id, status FROM friendships
       WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    )
    .get(viewerId, profile.id, profile.id, viewerId) as { requester_id: string; status: string } | undefined;
  if (!f) return "none";
  if (f.status === "accepted") return "friend";
  return f.requester_id === viewerId ? "request_sent" : "request_received";
}

function instagramOf(db: DB, profileId: string): { username: string; url: string } | null {
  const r = db.prepare("SELECT username FROM external_accounts WHERE profile_id = ? AND provider = 'instagram'").get(profileId) as
    | { username: string }
    | undefined;
  return r ? { username: r.username, url: `https://www.instagram.com/${encodeURIComponent(r.username)}/` } : null;
}