import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { JobForm } from "@/components/dashboard/job-form";
import { requireWorkspace } from "@/lib/auth";
import { getJob } from "@/lib/queries";

export const metadata: Metadata = { title: "Ubah lowongan" };
export default async function EditJobPage({ params }: PageProps<"/dashboard/jobs/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  const { user, workspace } = await requireWorkspace();
  const job = id.success && (await getJob(user.id, workspace.id, id.data));
  if (!job) notFound();
  return <div className="max-w-2xl space-y-6"><h1 className="text-3xl font-semibold">Ubah lowongan</h1><JobForm job={job} /></div>;
}
