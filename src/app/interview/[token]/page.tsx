import type { Metadata } from "next";
import { connection } from "next/server";
import { InterviewRoom } from "@/components/interview-room";
import { Logo } from "@/components/logo";
import { AppError } from "@/lib/errors";
import { getInterview, type InterviewView } from "@/lib/interview/service";

export const metadata: Metadata = { title: "Wawancara teknis", robots: { index: false, follow: false } };

export default async function InterviewPage({ params }: PageProps<"/interview/[token]">) {
  await connection();
  const { token } = await params;
  let view: InterviewView | null = null;
  let problem = "";
  try {
    view = await getInterview(token);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    problem = error.message;
  }
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-8 sm:px-6">
      <Logo />
      {view ? <InterviewRoom token={token} initial={view} /> : <section className="py-20"><h1 className="text-3xl font-semibold">Ruang wawancara tidak bisa dibuka</h1><p className="mt-3 text-xl text-muted">{problem}</p></section>}
    </main>
  );
}
