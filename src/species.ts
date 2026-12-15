/**
 * Known species, so "Dog", "dogs" and "puppy" all count as one species for
 * search and stats. Anything else is kept as typed (lowercase): the network is
 * for every pet, Cornelius the lizard included.
 */
export const SPECIES: Record<string, string[]> = {
  dog: ["dogs", "puppy", "puppies", "pup", "canine"],
  cat: ["cats", "kitten", "kitty", "feline"],
  lizard: ["lizards", "gecko", "iguana", "bearded dragon", "chameleon"],
  snake: ["snakes", "python", "boa"],
  turtle: ["turtles", "tortoise"],
  bird: ["birds", "parrot", "parakeet", "budgie", "cockatiel", "canary"],
  fish: ["fishes", "goldfish", "betta"],
  rabbit: ["rabbits", "bunny", "bunnies"],
  hamster: ["hamsters"],
  guinea_pig: ["guinea pig", "guinea pigs", "cavy"],
  ferret: ["ferrets"],
  horse: ["horses", "pony", "ponies"],
  rat: ["rats"],
  mouse: ["mice"],
  chicken: ["chickens", "hen"],
  goat: ["goats"],
};

const ALIASES = new Map<string, string>();
for (const [canon, aliases] of Object.entries(SPECIES)) {
  ALIASES.set(canon, canon);
  ALIASES.set(canon.replace("_", " "), canon);
  for (const a of aliases) ALIASES.set(a, canon);
}

export function normalizeSpecies(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return ALIASES.get(s) ?? s;
}

export function isKnownSpecies(s: string): boolean {
  return s in SPECIES;
}
