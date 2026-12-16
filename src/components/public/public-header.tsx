import Link from "next/link";

export const PublicHeader = ({ name, slug }: { name: string; slug: string }) => (
  <header className="border-b"><div className="mx-auto flex max-w-5xl justify-between gap-4 px-4 py-4 sm:px-6"><Link href={`/jobs/${slug}`} className="text-lg font-semibold">{name}</Link><Link href="/" className="text-muted hover:text-ink">Dibuat dengan HirePulse</Link></div></header>
);
