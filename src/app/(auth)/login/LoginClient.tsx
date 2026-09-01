"use client";
import { Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";

import { Suspense } from "react";
import { LoginForm } from "./parts/LoginForm";
import "@/features/auth/auth.css";

export function LoginClient() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginFallback() {
  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero">
            <div style={{width:64,height:64,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Video size={29} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          </div>
          <div className="au-header">
            <h1 className="au-title">Welcome back</h1>
            <p className="au-sub">Sign in to save videos, follow creators, and shop.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
