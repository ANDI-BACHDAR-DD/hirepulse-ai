import type { Metadata } from "next";
import { JobForm } from "@/components/dashboard/job-form";

export const metadata: Metadata = { title: "Lowongan baru" };
export default function NewJobPage() {
  return <div className="max-w-2xl space-y-6"><h1 className="text-3xl font-semibold">Lowongan baru</h1><JobForm /></div>;
}
