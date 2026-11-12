import { SignupClient } from "./SignupClient";
import { colors as C } from "@/design-system";

export default function SignupPage() {
  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: "8vh 20px 80px", color: C.ink }}>
      <SignupClient />
    </div>
  );
}
