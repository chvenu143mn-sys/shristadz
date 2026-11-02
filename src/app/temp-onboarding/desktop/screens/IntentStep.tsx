"use client";

import React from "react";
import { Check, Compass, Video, Store, Sparkles } from "lucide-react";
import type { OnboardingRole } from "../../types";

type RoleOption = {
  id: OnboardingRole;
  title: string;
  badge: string;
  desc: string;
  icon: typeof Compass;
  iconVariant: "shop" | "creator" | "brand";
  perks: string[];
};

const ROLES: RoleOption[] = [
  {
    id: "user",
    title: "Watch & Discover",
    badge: "Recommended",
    desc: "Watch genuine creator reviews, discover trending products, and tap to view on 3rd-party stores.",
    icon: Compass,
    iconVariant: "shop",
    perks: ["Curated Video Discovery", "Direct Creator Store Links", "Zero Ads / Clean Feed"],
  },
  {
    id: "creator",
    title: "Creator (Application Required)",
    badge: "Apply for Review",
    desc: "Showcase authentic review videos featuring your own affiliate links to 3rd-party stores.",
    icon: Video,
    iconVariant: "creator",
    perks: ["Creator Application Gate", "Feature Your Affiliate Links", "Video Showcase Profile"],
  },
  {
    id: "brand",
    title: "Brand Merchant (Application Required)",
    badge: "Slot Showcase",
    desc: "Purchase sponsored display slots on the Deals page to feature your brand products.",
    icon: Store,
    iconVariant: "brand",
    perks: ["Brand Application Gate", "Purchase Deals Page Slots", "Verified Brand Showcase"],
  },
];

export default function IntentStep({
  selectedRole,
  onSelectRole,
  onContinue,
}: {
  selectedRole: OnboardingRole;
  onSelectRole: (role: OnboardingRole) => void;
  onContinue: () => void;
}) {
  return (
    <section className="tob-screen" aria-labelledby="tob-intent-heading">
      <div>
        <h1 id="tob-intent-heading" className="tob-title">
          How do you want to use Getnayi?
        </h1>
        <p className="tob-subtitle">
          Select your primary mode. You can seamlessly switch or unlock creator tools anytime in Settings.
        </p>
      </div>

      <div className="tob-modes-list" role="radiogroup" aria-label="Choose starting mode">
        {ROLES.map((role) => {
          const isActive = selectedRole === role.id;
          const IconComponent = role.icon;
          return (
            <div
              key={role.id}
              className={`tob-mode-card ${isActive ? "tob-mode-card--active" : ""}`}
              onClick={() => onSelectRole(role.id)}
              role="radio"
              aria-checked={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectRole(role.id);
                }
              }}
            >
              <div className={`tob-role-custom-icon tob-role-custom-icon--${role.iconVariant}`}>
                <IconComponent size={22} strokeWidth={2.4} />
              </div>

              <div className="tob-mode-content">
                <div className="tob-mode-top">
                  <span className="tob-mode-title">{role.title}</span>
                  <span className="tob-mode-badge">{role.badge}</span>
                </div>

                <div className="tob-mode-desc">{role.desc}</div>

                <div className="tob-mode-perks">
                  {role.perks.map((perk) => (
                    <span key={perk} className="tob-mode-perk-chip">
                      <Sparkles size={10} style={{ color: isActive ? "#ff7e54" : "rgba(255,255,255,0.4)" }} />
                      <span>{perk}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="tob-mode-radio">
                {isActive && <Check size={12} strokeWidth={3} />}
              </div>
            </div>
          );
        })}
      </div>

      <button type="button" className="tob-cta" onClick={onContinue}>
        <span>Continue to Summary</span>
      </button>
    </section>
  );
}
