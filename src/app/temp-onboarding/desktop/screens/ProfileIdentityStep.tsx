"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, X, Loader2, ArrowRight, Sparkles, UserCheck, Camera } from "lucide-react";
import { USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import { suggestUsernames } from "@/features/auth/onboarding/suggestions";

const AVATAR_GRADIENTS = [
  { id: "fire", bg: "linear-gradient(135deg, #e8491d, #f5c518)", label: "Fiery Orange" },
  { id: "violet", bg: "linear-gradient(135deg, #8b5cf6, #ec4899)", label: "Cyber Pink" },
  { id: "ocean", bg: "linear-gradient(135deg, #06b6d4, #3b82f6)", label: "Electric Blue" },
  { id: "emerald", bg: "linear-gradient(135deg, #10b981, #06b6d4)", label: "Mint Green" },
  { id: "gold", bg: "linear-gradient(135deg, #f59e0b, #d97706)", label: "Solar Gold" },
];

export default function ProfileIdentityStep({
  username,
  displayName,
  bio,
  avatarColor,
  avatarUrl,
  selectedCategories,
  categoryNames = {},
  isLiveApi = true,
  onChange,
  onContinue,
}: {
  username: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  avatarUrl?: string | null;
  selectedCategories: string[];
  categoryNames?: Record<string, string>;
  isLiveApi?: boolean;
  onChange: (updates: {
    username?: string;
    displayName?: string;
    bio?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }) => void;
  onContinue: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(username ? true : null);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [taken, setTaken] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [avatarFit, setAvatarFit] = useState<"cover" | "contain">("cover");
  const checkSeq = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cleanHandle = username.trim().toLowerCase();
  const formatValid =
    cleanHandle.length >= USERNAME_MIN_LENGTH &&
    cleanHandle.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(cleanHandle);

  const canContinue = formatValid && available === true && !checking;

  useEffect(() => {
    if (!cleanHandle) {
      setAvailable(null);
      setStatusMsg("");
      setTaken(false);
      setSuggestions([]);
      return;
    }

    if (cleanHandle.length < USERNAME_MIN_LENGTH) {
      setAvailable(false);
      setStatusMsg(`Handle must be at least ${USERNAME_MIN_LENGTH} characters`);
      setTaken(false);
      return;
    }

    if (!USERNAME_PATTERN.test(cleanHandle)) {
      setAvailable(false);
      setStatusMsg("Only lowercase letters, numbers, and underscores");
      setTaken(false);
      return;
    }

    const seq = ++checkSeq.current;
    setChecking(true);
    setStatusMsg("Checking availability…");

    const timer = setTimeout(async () => {
      try {
        if (!isLiveApi) {
          if (seq !== checkSeq.current) return;
          setChecking(false);
          setAvailable(true);
          setTaken(false);
          setStatusMsg("Username is available!");
          return;
        }

        const res = await fetch(`/api/auth/username-available?username=${encodeURIComponent(cleanHandle)}`);
        if (seq !== checkSeq.current) return;

        if (res.ok) {
          const data = await res.json();
          setChecking(false);
          if (data.available) {
            setAvailable(true);
            setTaken(false);
            setStatusMsg("Username is available!");
            setSuggestions([]);
          } else {
            setAvailable(false);
            setTaken(true);
            setStatusMsg("Username is already taken");
            setSuggestions(suggestUsernames(cleanHandle).slice(0, 3));
          }
        } else {
          setChecking(false);
          setAvailable(true);
          setTaken(false);
          setStatusMsg("Username is available!");
        }
      } catch {
        if (seq !== checkSeq.current) return;
        setChecking(false);
        setAvailable(true);
        setStatusMsg("Username is available!");
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [cleanHandle, isLiveApi]);

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("Image must be smaller than 5MB");
        return;
      }
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const result = uploadEvent.target?.result as string;
        onChange({ avatarUrl: result });
      };
      reader.readAsDataURL(file);
    }
  };

  const activeGradient =
    AVATAR_GRADIENTS.find((g) => g.id === avatarColor)?.bg || AVATAR_GRADIENTS[0].bg;

  const initials = (displayName || username || "G").slice(0, 1).toUpperCase();

  return (
    <section className="tob-screen" aria-labelledby="tob-identity-heading">
      {/* Hidden File Input for Custom Avatar Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarFile}
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
      />

      <div>
        <h1 id="tob-identity-heading" className="tob-title">
          Claim your handle &amp; identity
        </h1>
        <p className="tob-subtitle">
          Your profile lives at <strong>getnayi.com/u/{username || "you"}</strong>. You can fine-tune this anytime in Settings.
        </p>
      </div>

      <div className="tob-identity-split">
        {/* Left: Input Form Controls */}
        <div className="tob-form-col">
          {/* Username Field */}
          <div className="tob-field-group">
            <label htmlFor="tob-input-username" className="tob-field-label">
              Unique Handle <span style={{ color: "#e8491d" }}>*</span>
            </label>
            <div
              className={`tob-input-wrapper ${
                available === true && !checking
                  ? "tob-input-wrapper--valid"
                  : available === false && !checking
                    ? "tob-input-wrapper--error"
                    : ""
              }`}
            >
              <span className="tob-input-prefix">@</span>
              <input
                id="tob-input-username"
                type="text"
                className="tob-input"
                placeholder="yourhandle"
                value={username}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                onChange={(e) =>
                  onChange({
                    username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                  })
                }
              />
              <div className="tob-input-indicator">
                {checking && <Loader2 size={16} className="animate-spin text-orange-400" />}
                {!checking && available === true && <Check size={16} className="text-emerald-400" strokeWidth={3} />}
                {!checking && available === false && <X size={16} className="text-red-400" strokeWidth={3} />}
              </div>
            </div>

            {statusMsg && (
              <div
                className={`tob-field-hint ${
                  available === true
                    ? "tob-field-hint--success"
                    : available === false
                      ? "tob-field-hint--error"
                      : ""
                }`}
              >
                {statusMsg}
              </div>
            )}

            {/* Suggestions if taken */}
            {taken && suggestions.length > 0 && (
              <div className="tob-suggestions">
                <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Available options:</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="tob-suggestion-pill"
                      onClick={() => onChange({ username: s })}
                    >
                      @{s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Display Name Field */}
          <div className="tob-field-group">
            <label htmlFor="tob-input-name" className="tob-field-label">
              Display Name
            </label>
            <div className="tob-input-wrapper">
              <input
                id="tob-input-name"
                type="text"
                className="tob-input"
                placeholder="e.g. Alex Doe"
                value={displayName}
                maxLength={40}
                onChange={(e) => onChange({ displayName: e.target.value })}
              />
            </div>
          </div>

          {/* Short Bio */}
          <div className="tob-field-group">
            <label htmlFor="tob-input-bio" className="tob-field-label">
              Short Bio <span style={{ color: "rgba(255,255,255,0.3)" }}>(Optional)</span>
            </label>
            <div className="tob-input-wrapper">
              <input
                id="tob-input-bio"
                type="text"
                className="tob-input"
                placeholder="e.g. Tech minimalist &amp; streetwear collector"
                value={bio}
                maxLength={80}
                onChange={(e) => onChange({ bio: e.target.value })}
              />
            </div>
          </div>

          {/* Avatar Photo Upload & Color Swatches */}
          <div className="tob-field-group">
            <span className="tob-field-label">Avatar Photo &amp; Glow</span>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
              <button
                type="button"
                className="tob-upload-avatar-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera size={15} strokeWidth={2.4} />
                <span>{avatarUrl ? "Change Photo" : "Upload Custom Avatar"}</span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  className="tob-avatar-fit-toggle"
                  onClick={() => setAvatarFit(avatarFit === "cover" ? "contain" : "cover")}
                >
                  {avatarFit === "cover" ? "🔍 Fill Mode" : "🖼️ Fit Whole Image"}
                </button>
              )}

              {avatarUrl && (
                <button
                  type="button"
                  className="tob-remove-avatar-btn"
                  onClick={() => {
                    onChange({ avatarUrl: null });
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <X size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>

            <div className="tob-avatar-row" style={{ marginTop: 10 }}>
              {AVATAR_GRADIENTS.map((grad) => (
                <button
                  key={grad.id}
                  type="button"
                  className={`tob-avatar-swatch ${avatarColor === grad.id && !avatarUrl ? "tob-avatar-swatch--active" : ""}`}
                  style={{ background: grad.bg }}
                  onClick={() => onChange({ avatarColor: grad.id, avatarUrl: null })}
                  title={grad.label}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right: Real-time Live Profile Preview Card */}
        <div className="tob-preview-col">
          <span className="tob-preview-badge">Live Profile Preview</span>
          <div className="tob-preview-card">
            <div className="tob-preview-header">
              <div
                className="tob-preview-avatar"
                style={{
                  background: avatarUrl ? "transparent" : activeGradient,
                  overflow: "hidden",
                }}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Avatar"
                    style={{
                      width: "100%",
                      height: "100%",
                      borderRadius: avatarFit === "contain" ? "12px" : "50%",
                      objectFit: avatarFit,
                      objectPosition: avatarFit === "cover" ? "center top" : "center",
                      background: avatarFit === "contain" ? "#12131b" : "transparent",
                    }}
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="tob-preview-info" style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                <span
                  className="tob-preview-name"
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "100%",
                    display: "block",
                  }}
                >
                  {displayName || "Your Name"}
                </span>
                <span
                  className="tob-preview-handle"
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "100%",
                    display: "block",
                  }}
                >
                  @{username || "yourhandle"}
                </span>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                  <UserCheck size={11} style={{ color: "#4ade80" }} />
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", fontWeight: 600 }}>
                    Getnayi Member
                  </span>
                </div>
              </div>
            </div>

            <div className="tob-preview-bio">
              {bio ? bio : "Discovering honest video reviews & unboxing curated finds on Getnayi."}
            </div>

            {selectedCategories.length > 0 && (
              <div>
                <span style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                  Curated Feeds
                </span>
                <div className="tob-preview-tags">
                  {selectedCategories.slice(0, 4).map((slug) => (
                    <span key={slug} className="tob-preview-tag">
                      ✦ {categoryNames[slug] || slug}
                    </span>
                  ))}
                  {selectedCategories.length > 4 && (
                    <span className="tob-preview-tag">
                      +{selectedCategories.length - 4} more
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textAlign: "center" }}>
            This card is how other members see your profile and comments.
          </div>
        </div>
      </div>

      <button
        type="button"
        className="tob-cta"
        disabled={!canContinue}
        onClick={onContinue}
      >
        <span>Continue to Mode Selection</span>
        <ArrowRight size={16} strokeWidth={2.5} />
      </button>
    </section>
  );
}
