const SOUND_PREF_KEY = "getnayi:feed-sound-unmuted";

export function getSoundPref(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(SOUND_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundPref(soundOn: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (soundOn) sessionStorage.setItem(SOUND_PREF_KEY, "1");
    else sessionStorage.removeItem(SOUND_PREF_KEY);
  } catch {
    // The preference is cosmetic  -  without storage the app falls back to its default on the next load.
  }
}
