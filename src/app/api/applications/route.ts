import { applicationInput, createDraft } from "@/lib/applications";
import { readJson, route } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const POST = route("applications.create", async (request) => {
  await rateLimit("apply", clientIp(request.headers), 10, 3600);
  return createDraft(await readJson(request, applicationInput));
});
