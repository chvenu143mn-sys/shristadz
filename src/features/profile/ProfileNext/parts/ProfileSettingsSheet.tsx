"use client";
import { Avatar } from "@/components/ui/Avatar";
import {
  ChevronLeft,
  Mail,
  Shield,
  Globe,
  Flag,
  Film,
  Bell,
  FileText,
  Info,
  Download,
  Trash2,
  LogOut,
} from "lucide-react";

type SettingsGroupRows = {
  icon: React.ReactNode;
  label: string;
  value?: string;
  onClick: () => void;
}[];

function SettingsGroup({ title, rows }: { title: string; rows: SettingsGroupRows }) {
  return (
    <div className="pf-main-group">
      <h3 className="pf-main-groupTitle">{title}</h3>
      <div className="pf-main-groupBox">
        {rows.map((row) => (
          <button key={row.label} type="button" onClick={row.onClick} className="pf-main-row">
            <span className="pf-main-rowLeft">
              <span className="pf-main-rowIcon">{row.icon}</span>
              {row.label}
            </span>
            <span className="pf-main-rowRight">
              {row.value && <span className="pf-main-rowValue">{row.value}</span>}
              <span className="pf-main-rowChevron">
                <ChevronLeft size={18} strokeWidth={1.75} style={{ transform: "rotate(180deg)" }} />
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

type ProfileSettingsSheetProps = {
  me: any;
  displayName: string;
  handle: string;
  onEditProfile: () => void;
  onOpen: (path: string) => void;
  onDeleteAccount: () => void;
};

export function ProfileSettingsSheet({ me, displayName, handle, onEditProfile, onOpen, onDeleteAccount }: ProfileSettingsSheetProps) {
  return (
    <div className="pf-main-sheet">
      <h2 className="pf-main-sheetTitle">Settings</h2>

      <div className="pf-main-sheetProfile">
        <Avatar src={me?.image ?? undefined} alt={displayName} size={48} />
        <div className="pf-main-sheetProfileBody">
          <p className="pf-main-sheetProfileName">{displayName}</p>
          <p className="pf-main-sheetProfileHandle">{handle}</p>
        </div>
        <button type="button" onClick={onEditProfile} className="pf-main-sheetEditBtn">
          Edit Profile
        </button>
      </div>

      <SettingsGroup
        title="Account"
        rows={[
          {
            icon: <Mail size={18} strokeWidth={1.75} />,
            label: "Email",
            value: me?.email ?? "",
            onClick: onEditProfile,
          },
          {
            icon: <Shield size={18} strokeWidth={1.75} />,
            label: "Security",
            onClick: () => onOpen("/settings/security"),
          },
        ]}
      />
      <SettingsGroup
        title="Privacy & Content"
        rows={[
          {
            icon: <Globe size={18} strokeWidth={1.75} />,
            label: "Privacy",
            onClick: () => onOpen("/settings/privacy"),
          },
          {
            icon: <Flag size={18} strokeWidth={1.75} />,
            label: "Blocked accounts",
            onClick: () => onOpen("/settings/blocked"),
          },
          {
            icon: <Film size={18} strokeWidth={1.75} />,
            label: "Your videos",
            onClick: () => onOpen("/settings/media"),
          },
          {
            icon: <Bell size={18} strokeWidth={1.75} />,
            label: "Price alerts",
            onClick: () => onOpen("/alerts"),
          },
        ]}
      />
      <SettingsGroup
        title="Preferences"
        rows={[
          {
            icon: <Bell size={18} strokeWidth={1.75} />,
            label: "Notifications",
            onClick: () => onOpen("/settings/notifications"),
          },
          {
            icon: <Download size={18} strokeWidth={1.75} />,
            label: "Account data",
            value: "Download or delete",
            onClick: () => onOpen("/settings/account"),
          },
        ]}
      />
      <SettingsGroup
        title="Help & Support"
        rows={[
          {
            icon: <Flag size={18} strokeWidth={1.75} />,
            label: "Report a problem",
            onClick: () => onOpen("/settings/report"),
          },
          {
            icon: <FileText size={18} strokeWidth={1.75} />,
            label: "Legal & policies",
            onClick: () => onOpen("/settings/legal"),
          },
          {
            icon: <Info size={18} strokeWidth={1.75} />,
            label: "About Getnayi",
            onClick: () => onOpen("/about"),
          },
        ]}
      />

      <div className="pf-main-sheetActions">
        <button type="button" onClick={onDeleteAccount} className="pf-main-actionDanger">
          <Trash2 size={18} strokeWidth={1.75} />
          Delete Account
        </button>
        <button
          type="button"
          onClick={async () => {
            const { signOut } = await import("@/lib/supabase/actions");
            await signOut();
          }}
          className="pf-main-actionOut"
        >
          <LogOut size={18} strokeWidth={1.75} />
          Sign out
        </button>
      </div>

      <p className="pf-main-footnote">Getnayi v1.0</p>
    </div>
  );
}
