import { type DB } from "../../db.ts";
import { addPet, getProfileByHandle, guardiansOf, petsOf, renameHandle, updateProfile } from "../../services/profiles.ts";
import { addCoGuardian, removeCoGuardian, transferOwnership } from "../../services/guardians.ts";
import { rememberPet, unrememberPet } from "../../services/memorial.ts";
import { profileView } from "../../services/profile-view.ts";
import { profileOut } from "../serialize.ts";
import type { Router } from "../router.ts";
import { body, optionalUser, requireUser } from "./auth.ts";

export function profileRoutes(r: Router, db: DB): void {
  r.get("/profiles/:handle", (ctx) => {
    const viewer = optionalUser(db, ctx);
    const v = profileView(db, viewer, getProfileByHandle(db, ctx.params.handle).id);
    return { ...v, profile: profileOut(v.profile), family: v.family.map(profileOut) };
  });

  r.patch("/profiles/:handle", (ctx) => {
    const me = requireUser(db, ctx);
    const b = body(ctx);
    let p = getProfileByHandle(db, ctx.params.handle);
    if (typeof b.handle === "string") p = renameHandle(db, me, p.id, b.handle);
    p = updateProfile(db, me, p.id, {
      displayName: b.displayName as string | undefined,
      bio: b.bio as string | undefined,
      breed: b.breed as string | null | undefined,
      birthday: b.birthday as string | null | undefined,
    });
    return profileOut(p);
  });

  r.post("/pets", (ctx) => {
    const me = requireUser(db, ctx);
    const b = body(ctx);
    const pet = addPet(db, me, {
      handle: b.handle as string,
      displayName: b.displayName as string,
      species: b.species as string,
      breed: b.breed as string | undefined,
    });
    if (typeof b.birthday === "string") return profileOut(updateProfile(db, me, pet.id, { birthday: b.birthday }));
    return profileOut(pet);
  });

  r.get("/profiles/:handle/pets", (ctx) => petsOf(db, getProfileByHandle(db, ctx.params.handle).id).map(profileOut));
  r.get("/profiles/:handle/guardians", (ctx) =>
    guardiansOf(db, getProfileByHandle(db, ctx.params.handle).id).map(profileOut),
  );

  r.post("/pets/:handle/guardians", (ctx) => {
    const me = requireUser(db, ctx);
    const pet = getProfileByHandle(db, ctx.params.handle);
    const human = getProfileByHandle(db, String(body(ctx).handle ?? ""));
    addCoGuardian(db, me, pet.id, human.id);
    return guardiansOf(db, pet.id).map(profileOut);
  });
  r.delete("/pets/:handle/guardians/:human", (ctx) => {
    const me = requireUser(db, ctx);
    removeCoGuardian(db, me, getProfileByHandle(db, ctx.params.handle).id, getProfileByHandle(db, ctx.params.human).id);
  });
  r.post("/pets/:handle/transfer", (ctx) => {
    const me = requireUser(db, ctx);
    const pet = getProfileByHandle(db, ctx.params.handle);
    transferOwnership(db, me, pet.id, getProfileByHandle(db, String(body(ctx).handle ?? "")).id);
    return guardiansOf(db, pet.id).map(profileOut);
  });
  r.post("/pets/:handle/memorial", (ctx) =>
    profileOut(rememberPet(db, requireUser(db, ctx), getProfileByHandle(db, ctx.params.handle).id)),
  );
  r.delete("/pets/:handle/memorial", (ctx) => {
    unrememberPet(db, requireUser(db, ctx), getProfileByHandle(db, ctx.params.handle).id);
  });
}
