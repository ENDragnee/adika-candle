import type { Prisma } from "@/generated/prisma/client";

// Matching for the one-time wax link backfill (prisma/seed.ts,
// 2026-12-04 — see docs/DECISIONS.md, "Correcting a mistyped quantity").
// Wax CONSUMED entries recorded before 2026-12-02 carry no stockEntryId,
// so correcting (or re-dating) the accept that used them left the wax
// alone. AcceptStock wrote both rows in one transaction, so a pair shows
// as: the note "Made N crt of <product name>", the same user, the same kg
// (one kg of wax per kg of candles) and createdAt within a moment.

// Both rows come from one transaction: well under this apart.
export const WAX_LINK_WINDOW_MS = 2000;

const MADE_NOTE = /^Made \S+ crt of (.+)$/;

export interface UnlinkedAccept {
  id: string;
  productName: string;
  createdById: string;
  quantityKg: Prisma.Decimal;
  createdAt: Date;
}

export interface UnlinkedWax {
  id: string;
  note: string | null;
  createdById: string;
  quantityKg: Prisma.Decimal;
  createdAt: Date;
}

export interface WaxLink {
  waxEntryId: string;
  stockEntryId: string;
}

function Matches(wax: UnlinkedWax, accept: UnlinkedAccept): boolean {
  const name = wax.note?.match(MADE_NOTE)?.[1];
  return (
    name === accept.productName &&
    wax.createdById === accept.createdById &&
    wax.quantityKg.equals(accept.quantityKg) &&
    Math.abs(wax.createdAt.getTime() - accept.createdAt.getTime()) <=
      WAX_LINK_WINDOW_MS
  );
}

// Pairs each unlinked wax entry with the one accept it belongs to. A pair
// is kept only when each side matches nothing else; anything ambiguous,
// or with no match (a renamed product, an accept corrected since), is
// left unlinked and counted in `left`.
export function MatchWaxToAccepts(
  accepts: UnlinkedAccept[],
  waxEntries: UnlinkedWax[],
): { links: WaxLink[]; left: number } {
  const candidates = new Map<string, UnlinkedAccept[]>();
  const claims = new Map<string, number>();
  for (const wax of waxEntries) {
    const found = accepts.filter((accept) => Matches(wax, accept));
    candidates.set(wax.id, found);
    for (const accept of found) {
      claims.set(accept.id, (claims.get(accept.id) ?? 0) + 1);
    }
  }

  const links: WaxLink[] = [];
  for (const wax of waxEntries) {
    const found = candidates.get(wax.id) ?? [];
    if (found.length === 1 && claims.get(found[0].id) === 1) {
      links.push({ waxEntryId: wax.id, stockEntryId: found[0].id });
    }
  }
  return { links, left: waxEntries.length - links.length };
}
