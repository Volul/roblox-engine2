import type { Spec } from "../character";
/** Hip height in studs for a spec (2 * leg proportion). */
export const hipOf = (s: Spec | undefined) => 2 * (s?.proportions?.legs ?? 1);
/** World scale of one stud. */
export const studOf = (s: Spec | undefined) => 0.5 * (s?.scale ?? 1) * (s?.proportions?.height ?? 1);
