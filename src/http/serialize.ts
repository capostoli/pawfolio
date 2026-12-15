import type { Profile } from "../services/profiles.ts";
import type { Post } from "../services/posts.ts";

/** API shape of a profile. Internal ids of accounts never leave the server. */
export function profileOut(p: Profile) {
  return {
    id: p.id,
    kind: p.kind,
    handle: p.handle,
    displayName: p.display_name,
    bio: p.bio,
    species: p.species,
    breed: p.breed,
    birthday: p.birthday,
    remembered: p.remembered_at !== null,
    createdAt: p.created_at,
  };
}

export function postOut(p: Post) {
  return {
    id: p.id,
    author: profileOut(p.author),
    caption: p.caption,
    visibility: p.visibility,
    pets: p.pets.map(profileOut),
    media: p.media.map((m) => ({ kind: m.kind, url: m.url, alt: m.alt })),
    createdAt: p.created_at,
    editedAt: p.edited_at,
  };
}
