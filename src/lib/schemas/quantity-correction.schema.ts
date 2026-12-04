import { z } from "zod";

// Correcting a mistyped quantity (2026-12-04): a Manager fixes what was
// typed on accepted stock (in crt) or a material delivery (in the
// material's unit) when it was entered wrong. The entry is changed in
// place and every balance after it moves by the difference — unlike a
// stock count, which adds a separate ADJUSTMENT and leaves reports
// counting the wrong figure as received. Zero is allowed: the entry
// should never have been recorded. See docs/DECISIONS.md, "Correcting a
// mistyped quantity".
export const CorrectQuantityInputSchema = z.object({
  quantity: z.coerce.number().finite().min(0, "The quantity can't be negative"),
  reason: z
    .string()
    .trim()
    .min(3, "Say briefly what was entered wrong")
    .max(500),
});

export type CorrectQuantityInput = z.infer<typeof CorrectQuantityInputSchema>;
