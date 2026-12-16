import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const controlStyles = "w-full rounded-lg border border-[#8f8799] bg-paper px-3.5 text-base placeholder:text-[#77707f] aria-invalid:border-brand aria-invalid:ring-1 aria-invalid:ring-brand";

export const Input = ({ className, ...props }: ComponentProps<"input">) => <input className={cn(controlStyles, "h-11", className)} {...props} />;
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => <textarea className={cn(controlStyles, "min-h-32 py-2.5 leading-relaxed", className)} {...props} />;
export const Select = ({ className, ...props }: ComponentProps<"select">) => <select className={cn(controlStyles, "h-11", className)} {...props} />;

/** Label, hint and error tied to one control through id and aria-describedby. */
export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: ReactNode; error?: string | undefined; children: (props: { id: string; name: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">{label}</label>
      {children({ id, name: id, ...(describedBy && { "aria-describedby": describedBy }), ...(error && { "aria-invalid": true as const }) })}
      {hint && <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-brand">{error}</p>}
    </div>
  );
}

export function FormMessage({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "success" }) {
  if (!children) return null;
  return <p role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg px-3.5 py-2.5", tone === "error" ? "bg-brand-soft text-brand-dark" : "bg-pass-soft text-pass")}>{children}</p>;
}
