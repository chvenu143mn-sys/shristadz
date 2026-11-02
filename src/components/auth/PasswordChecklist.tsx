import { Check, X } from "lucide-react";
import { passwordChecklist } from "@/lib/password-policy";
import { cn } from "@/utils/cn";
import "./password-checklist.css";

/**
 * Live password requirements guide  -  mirrors src/lib/password-policy.ts (the
 * rules the server and GoTrue actually enforce) so a wrong password always
 * shows which clean rule is unmet instead of a raw provider message.
 */
export function PasswordChecklist({ password, id }: { password: string; id?: string }) {
  return (
    <ul className="pw-rules" id={id} aria-label="Password requirements">
      {passwordChecklist(password).map((rule) => (
        <li key={rule.id} className={cn("pw-rule", rule.ok && "pw-rule--ok")}>
          <span className="pw-ruleMark" aria-hidden="true">
            {rule.ok ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={2.5} />}
          </span>
          {rule.label}
        </li>
      ))}
    </ul>
  );
}
