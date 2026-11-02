'use client';
import { useEffect } from 'react';

type ReticleDevProps = {
  /**
   * Passed from the server layout, NOT read from a NEXT_PUBLIC_ var.
   * A NEXT_PUBLIC_ prefix inlines the value into the client bundle for every
   * build where it is set; passing it as a prop keeps the token server-side
   * and only ever sends it when this dev-only component actually renders.
   */
  token?: string;
  root?: string;
};

/** Dev-only: connect Reticle + install the React adapter, after hydration. */
export function ReticleDev({ token, root }: ReticleDevProps) {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    void import('@reticlehq/react').then(({ reticle, install, registerCapabilities }) => {
      install();
      // Both supplied by withReticle() in next.config. The bridge rejects a connect with no token;
      // the root makes source paths repo-relative instead of absolute.
      reticle.connect({ projectId: 'shristy-16d94bce', ...(token ? { token } : {}), ...(root ? { root } : {}) });

      // ── Start with ONE flow. ──────────────────────────────────────────────────────────────────
      // Registering a store is the highest-value line here: it lets the agent check what the app
      // BELIEVES, not just what it rendered. Pass the STORE, not `() => store.getState()`  -  the store
      // form wires `subscribe` too, so every mutation emits a diff; the getter form is read-only.
      // No state library detected. If you add one, register it here  -  see docs/usage.md.
      registerCapabilities({
        testids: [], // none found  -  add data-testid to your key elements
        signals: [], // names you pass to reticle.signal()
        stores: [], // the keys you registered above
      });
    });
  }, [token, root]);
  return null;
}
