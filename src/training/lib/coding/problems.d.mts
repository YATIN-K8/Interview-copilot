import type { Challenge } from "./types";
export const problems: (Challenge & {
  sourceId?: string;
  hidden: [unknown[], unknown][];
  check?: string;
})[];
