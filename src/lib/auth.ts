import "server-only";
import { asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { asUser } from "./db/client";
import { members, organizations } from "./db/schema";
import { supabaseForUser } from "./supabase/server";

export const WORKSPACE_COOKIE = "hp_workspace";

/** Checks the token's signature. Reading the session cookie alone would trust whatever the browser sent. */
export const currentUser = cache(async () => {
  const { data } = await (await supabaseForUser()).auth.getClaims();
  return data ? { id: data.claims.sub, email: String(data.claims.email ?? "") } : null;
});

/** The signed-in user and the workspace they are looking at. Every dashboard page and action starts here. */
export const requireWorkspace = cache(async () => {
  const user = await currentUser();
  if (!user) redirect("/login");
  const workspaces = await asUser(user.id, (tx) =>
    tx.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, isDemo: organizations.isDemo, role: members.role })
      .from(members).innerJoin(organizations, eq(organizations.id, members.organizationId)).where(eq(members.userId, user.id)).orderBy(asc(organizations.createdAt)),
  );
  const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const workspace = workspaces.find((w) => w.id === chosen) ?? workspaces[0];
  if (!workspace) redirect("/login?error=workspace");
  return { user, workspace, workspaces };
});
