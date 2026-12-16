import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ApplyForm } from "@/components/public/apply-form";
import { PublicHeader } from "@/components/public/public-header";
import { demoJobs } from "@/lib/demo/data";
import { getPublicJob } from "@/lib/queries";

const load = cache(getPublicJob);

export async function generateMetadata({ params }: PageProps<"/jobs/[orgSlug]/[jobSlug]">): Promise<Metadata> {
  const { orgSlug, jobSlug } = await params;
  const job = await load(orgSlug, jobSlug);
  if (!job) return {};
  const title = `${job.title} di ${job.organizationName}`;
  const description = job.description.replace(/\s+/g, " ").slice(0, 155);
  return { title, description, alternates: { canonical: `/jobs/${orgSlug}/${jobSlug}` }, openGraph: { title, description, type: "article" }, ...(job.status === "CLOSED" && { robots: { index: false } }) };
}

/** Plain text in, paragraphs and lists out. No HTML from the job author is ever rendered. */
function Description({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const intro = lines.filter((l) => !l.startsWith("- "));
    const items = lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    return (
      <div key={i} className="space-y-2">
        {intro.length > 0 && (items.length ? <h2 className="text-xl font-semibold">{intro.join(" ")}</h2> : <p>{intro.join(" ")}</p>)}
        {items.length > 0 && <ul className="list-disc space-y-1.5 pl-5">{items.map((item) => <li key={item}>{item}</li>)}</ul>}
      </div>
    );
  });
}

export default async function PublicJobPage({ params }: PageProps<"/jobs/[orgSlug]/[jobSlug]">) {
  const { orgSlug, jobSlug } = await params;
  const job = await load(orgSlug, jobSlug);
  if (!job) notFound();
  const sample = job.isDemo && demoJobs.some((j) => j.slug === job.slug) ? `/samples/${job.slug}.pdf` : undefined;
  const structured = { "@context": "https://schema.org", "@type": "JobPosting", title: job.title, description: job.description, datePosted: job.createdAt.toISOString(), hiringOrganization: { "@type": "Organization", name: job.organizationName } };
  return (
    <>
      {/* Demo jobs are fictional, so they are not announced to search engines as real openings. */}
      {!job.isDemo && job.status === "OPEN" && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
      <PublicHeader name={job.organizationName} slug={job.organizationSlug} />
      <main className="mx-auto grid max-w-5xl items-start gap-x-16 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_1fr]">
        <article>
          <h1 className="text-4xl font-semibold">{job.title}</h1>
          {job.location && <p className="mt-2 text-lg text-muted">{job.location}</p>}
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Keahlian yang dicari">{job.skills.map((s) => <li key={s} className="rounded-md bg-mist px-2.5 py-1 font-medium">{s}</li>)}</ul>
          <div className="mt-8 space-y-6 text-lg leading-relaxed"><Description text={job.description} /></div>
        </article>
        {job.status === "OPEN" ? <ApplyForm jobId={job.id} isDemo={job.isDemo} sample={sample} /> : <p className="rounded-2xl bg-mist p-6 text-lg">Lowongan ini sudah ditutup.</p>}
      </main>
    </>
  );
}
