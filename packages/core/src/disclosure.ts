import { z } from "zod";

import { mintId } from "./ids.js";

/**
 * A Disclosure: one piece of unstructured text submitted for analysis. Seeded
 * fixtures and pasted text are the same shape — the pipeline treats them
 * identically — and differ only in how they arrived.
 */
export const DisclosureSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  text: z.string().min(1),
  arrivedAs: z.enum(["fixture", "pasted"]),
  createdAt: z.iso.datetime(),
});

export type Disclosure = z.infer<typeof DisclosureSchema>;

/** The request body of `POST /disclosures`. */
export const CreateDisclosureSchema = z.strictObject({
  title: z.string().min(1).max(200).optional(),
  text: z.string().min(1).max(50_000),
});

export type CreateDisclosure = z.infer<typeof CreateDisclosureSchema>;

export const createDisclosure = (input: CreateDisclosure, now: Date): Disclosure => ({
  id: mintId("disc"),
  title: input.title ?? "Pasted disclosure",
  text: input.text,
  arrivedAs: "pasted",
  createdAt: now.toISOString(),
});
