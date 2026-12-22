import type { Session } from "@Home-Data/auth";
import type { Database } from "@Home-Data/db";

export type Context = {
  session: Session | null;
  db: Database;
};
