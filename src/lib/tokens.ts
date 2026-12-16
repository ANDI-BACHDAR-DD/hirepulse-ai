import { createHash, randomBytes } from "node:crypto";

/** 256 random bits. Only the hash is stored, so a leaked database does not hand out working interview links. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url");
export const looksLikeToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);
