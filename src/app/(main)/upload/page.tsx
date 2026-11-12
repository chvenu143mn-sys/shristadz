import { UploadNext } from "@/features/upload/UploadNext";
import "@/features/upload/upload.css";
import { colors as C } from "@/design-system";
export default function UploadPage() {
  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <UploadNext />
    </div>
  );
}
