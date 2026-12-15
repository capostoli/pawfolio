/** Parses #hashtags and @mentions from captions and comments. Lowercase, unique, in order. */
export function hashtags(text: string): string[] {
  return unique([...text.matchAll(/(?:^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]{1,50})/gu)].map((m) => m[1].toLowerCase()));
}

export function mentions(text: string): string[] {
  return unique([...text.matchAll(/(?:^|[^\p{L}\p{N}_@.])@([a-z0-9_]{3,30})\b/giu)].map((m) => m[1].toLowerCase()));
}

function unique(xs: string[]): string[] {
  return [...new Set(xs)];
}
