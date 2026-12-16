import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PublicHeader } from "@/components/public/public-header";
import { getPublicBoard } from "@/lib/queries";
import { formatDate } from "@/lib/utils";

const load = cache(getPublicBoard);

export async function generateMetadata({ params }: PageProps<"/jobs/[orgSlug]">): Promise<Metadata> {
  const board = await load((await params).orgSlug);
  return board ? { title: `Lowongan di ${board.organization.name}`, description: `${board.jobs.length} lowongan terbuka di ${board.organization.name}.` } : {};
}

export default async function BoardPage({ params }: PageProps<"/jobs/[orgSlug]">) {
  const board = await load((await params).orgSlug);
  if (!board) notFound();
  return (
    <>
      <PublicHeader name={board.organization.name} slug={board.organization.slug} />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="text-4xl font-semibold">Lowongan di {board.organization.name}</h1>
        {!board.jobs.length && <p className="mt-6 text-lg text-muted">Belum ada lowongan terbuka saat ini.</p>}
        <ul className="mt-8 border-t">
          {board.jobs.map((job) => (
            <li key={job.id} className="relative flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b py-6 hover:bg-mist">
              <div><h2 className="text-2xl font-semibold"><Link href={`/jobs/${board.organization.slug}/${job.slug}`} className="after:absolute after:inset-0">{job.title}</Link></h2><p className="mt-1 text-muted">{job.skills.join(", ")}</p></div>
              <p className="text-muted">{[job.location, formatDate(job.createdAt)].filter(Boolean).join(", ")}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
