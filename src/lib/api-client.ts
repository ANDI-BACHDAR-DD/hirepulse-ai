import type { ApiResult } from "./http";

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly fields: Record<string, string> = {}) { super(message); }
}

export async function api<T>(url: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  let result: ApiResult<T>;
  try {
    const response = await fetch(url, { ...init, ...(body !== undefined && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
    result = (await response.json()) as ApiResult<T>;
  } catch {
    throw new ApiError("OFFLINE", "Tidak bisa terhubung ke server. Periksa koneksi internetmu lalu coba lagi.");
  }
  if (!result.ok) throw new ApiError(result.error.code, result.error.message, result.error.fields);
  return result.data;
}
