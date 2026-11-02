"use client";

import type { CSSProperties, ReactNode } from "react";
import { useBack } from "@/hooks/useBack";

/**
 * A back control rendered as a real link (href stays usable for copy/open-in-new-tab)
 * that POPS the entry it was reached from instead of pushing a duplicate.
 *
 * Why this exists: a page whose back control pushes (a plain <a>/<Link>, or
 * router.push) while the page it points back to uses useBack() traps the user  - 
 * the list page's Back pops to this page, this control pushes the list again,
 * and the two bounce between each other forever with no way out. Every back
 * control must pop; use this whenever the markup needs to stay an anchor.
 */
export function BackAnchor({
  href,
  className,
  label,
  style,
  children,
}: {
  href: string;
  className?: string;
  label?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const goBack = useBack(href);
  return (
    <a
      href={href}
      aria-label={label}
      className={className}
      style={style}
      onClick={(event) => {
        event.preventDefault();
        goBack();
      }}
    >
      {children}
    </a>
  );
}
