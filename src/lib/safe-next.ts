/** Only allows paths inside the dashboard, so ?next= cannot send someone to another site after login. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && /^\/dashboard(\/[\w/-]*)?$/.test(value) ? value : "/dashboard";
}
