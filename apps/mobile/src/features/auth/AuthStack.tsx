/**
 * AuthStack — simple state-based stack for all auth screens.
 * Manages currentScreen state and passes navigate/goBack as props.
 */

import React, { useState } from "react";
import { useAuth } from "./AuthContext";
import type { AuthScreen } from "../../navigation/types";
import { LoginScreen } from "./screens/LoginScreen";
import { SignupScreen } from "./screens/SignupScreen";
import { ForgotPasswordScreen } from "./screens/ForgotPasswordScreen";
import { OnboardingScreen } from "./screens/OnboardingScreen";

export function AuthStack() {
  const [currentScreen, setCurrentScreen] = useState<AuthScreen>("login");
  const [history, setHistory] = useState<AuthScreen[]>([]);
  // After successful auth, Supabase auth state change fires RootNavigator automatically.
  // onAuthSuccess for screens that sign in directly (LoginScreen / SignupScreen).
  // After onboarding, we also just rely on the existing session.

  const navigate = (screen: AuthScreen) => {
    setHistory((prev) => [...prev, currentScreen]);
    setCurrentScreen(screen);
  };

  const goBack = () => {
    setHistory((prev) => {
      const next = [...prev];
      const previous = next.pop();
      if (previous) setCurrentScreen(previous);
      return next;
    });
  };

  const navProps = { navigate, goBack };

  switch (currentScreen) {
    case "signup":
      return (
        <SignupScreen
          {...navProps}
          onAuthSuccess={() => navigate("onboarding")}
        />
      );
    case "forgot":
      return <ForgotPasswordScreen {...navProps} />;
    case "onboarding":
      return (
        <OnboardingScreen
          {...navProps}
          onComplete={() => {
            // Session already exists; RootNavigator will re-render to MainTabs
          }}
        />
      );
    case "login":
    default:
      return <LoginScreen {...navProps} onAuthSuccess={() => {}} />;
  }
}
