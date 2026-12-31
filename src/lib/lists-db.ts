import { cache } from "react";
import { db } from "./db";
import { mergeAll } from "./lists";

/** All lists of one company, once per page. */
export const loadLists = cache(async (organizationId: string) => mergeAll(await db.listItem.findMany({ where: { organizationId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })));
