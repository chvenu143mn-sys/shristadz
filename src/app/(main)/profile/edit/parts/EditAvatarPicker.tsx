import { Camera } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";

type EditAvatarPickerProps = {
  photoInputRef: React.RefObject<HTMLInputElement | null>;
  image: string | null;
  name: string;
  photoUploading: boolean;
  onFileChosen: (file: File) => void;
};

export function EditAvatarPicker({ photoInputRef, image, name, photoUploading, onFileChosen }: EditAvatarPickerProps) {
  return (
    <>
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        aria-label="Choose profile photo"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileChosen(file);
        }}
      />
      <div className="pf-edit-avatarRow">
        <div className="pf-edit-avatarWrap">
          <Avatar src={image ?? undefined} alt={name} size={72} />
          <button
            type="button"
            aria-label="Change photo"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
            className="pf-edit-avatarBtn"
          >
            <Camera size={14} strokeWidth={2} />
          </button>
        </div>
        <button
          type="button"
          disabled={photoUploading}
          onClick={() => photoInputRef.current?.click()}
          className="pf-edit-changeBtn"
        >
          {photoUploading ? "Uploading…" : "Change photo"}
        </button>
      </div>
    </>
  );
}
