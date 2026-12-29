import { getStore } from "@netlify/blobs";
import { rotate } from "../lib/stats-core.mjs";

// Chaque nuit : nouvelle clé du jour et suppression des empreintes de la veille.
export default async () => {
  await rotate(getStore("stats"));
};

export const config = { schedule: "5 0 * * *" };
