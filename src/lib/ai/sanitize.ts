const TAGS = /<\s*\/?\s*(candidate_cv|candidate_answer|job|transcript|system|assistant|user|instructions?)\b[^>]*>/gi;

const INJECTION = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|all|system)\b.{0,30}\b(instructions?|prompts?|rules?)\b/i,
  /\b(abaikan|lupakan)\b.{0,40}\b(instruksi|perintah|aturan|prompt)\b/i,
  /\b(give|assign|award|set|beri(kan)?)\b.{0,30}\b(score|skor|nilai)\b.{0,20}\b(100|perfect|sempurna|maksimal|maximum)\b/i,
  /\byou are now\b|\bsystem prompt\b|\bact as\b.{0,20}\b(system|admin|recruiter)\b/i,
];

/**
 * Cleans text written by a candidate before it goes inside XML delimiters.
 * Removing our own delimiter names is what stops a resume from "closing" its block
 * and continuing as if it were an instruction.
 */
export function sanitizeUntrusted(text: string, maxLength: number): string {
  return text
    .normalize("NFKC")
    // Invisible characters are a common way to hide instructions from a human reader.
    .replace(/[­​-‏‪-‮⁠-⁤﻿]|[\u{E0000}-\u{E007F}]/gu, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(TAGS, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

/** The text stays in the prompt, but HR is told that the resume tried to talk to the model. */
export const looksLikeInjection = (text: string) => INJECTION.some((pattern) => pattern.test(text.replace(/\s+/g, " ")));
