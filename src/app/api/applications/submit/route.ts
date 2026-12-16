import { z } from "zod";
import { confirmUpload } from "@/lib/applications";
import { readJson, route } from "@/lib/http";
import { enqueue } from "@/lib/queue";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 120;
const body = z.object({ applicationId: z.uuid(), path: z.string().max(200) });

export const POST = route("applications.submit", async (request) => {
  await rateLimit("submit", clientIp(request.headers), 20, 3600);
  const { applicationId, path } = await readJson(request, body);
  if (await confirmUpload(applicationId, path)) await enqueue({ type: "cv.screen", id: applicationId });
  return { received: true };
});
