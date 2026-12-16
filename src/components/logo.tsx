import Link from "next/link";

/** The score strip in miniature: two people below the line, one above it. */
export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
    <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
      <rect width="28" height="28" rx="7" fill="#a3154f" />
      <path d="M16 5v18" stroke="#fff" strokeWidth="2" />
      <circle cx="6" cy="18" r="2.4" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="11.5" cy="12" r="2.4" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="21.5" cy="10" r="3" fill="#fff" />
    </svg>
    HirePulse
  </Link>
);
