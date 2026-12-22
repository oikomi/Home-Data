import { createAuth } from "@Home-Data/auth";
import { createDb } from "@Home-Data/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);
export const auth = createAuth(ENV, db);
