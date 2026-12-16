import { Resend } from "resend";
import { env } from "./env";
import { formatDateTime } from "./utils";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type InviteEmail = { to: string; candidateName: string; jobTitle: string; organizationName: string; link: string; expiresAt: Date };

/** Returns false when no email service is configured. HR can still copy a link from the candidate page. */
export async function sendInvite(mail: InviteEmail): Promise<boolean> {
  const { RESEND_API_KEY, EMAIL_FROM } = env();
  if (!RESEND_API_KEY) return false;
  const deadline = formatDateTime(mail.expiresAt);
  const [name, job, org] = [mail.candidateName, mail.jobTitle, mail.organizationName].map(escapeHtml);
  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: EMAIL_FROM ?? "HirePulse AI <onboarding@resend.dev>",
    to: mail.to,
    subject: `Undangan wawancara ${mail.jobTitle} di ${mail.organizationName}`.replace(/[\r\n]+/g, " "),
    text: `Halo ${mail.candidateName},\n\n${mail.organizationName} mengundang kamu ke wawancara teknis tertulis untuk posisi ${mail.jobTitle}. Ada 5 pertanyaan, masing-masing 3 menit.\n\nBuka tautan ini sebelum ${deadline}:\n${mail.link}\n\nTautan ini hanya untuk kamu. Jangan dibagikan.`,
    html: `<div style="font-family:sans-serif;max-width:520px;line-height:1.6;color:#231a2e">
<p>Halo ${name},</p>
<p>${org} mengundang kamu ke wawancara teknis tertulis untuk posisi <strong>${job}</strong>. Ada 5 pertanyaan, masing-masing 3 menit.</p>
<p><a href="${mail.link}" style="display:inline-block;background:#a3154f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Buka ruang wawancara</a></p>
<p>Tautan berlaku sampai ${deadline} dan hanya untuk kamu. Jangan dibagikan.</p></div>`,
  });
  if (error) throw new Error(`Resend: ${error.message}`);
  return true;
}
