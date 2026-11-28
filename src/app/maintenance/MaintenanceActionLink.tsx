"use client";

import type { CSSProperties, MouseEvent, ReactNode } from "react";
import Link from "next/link";

type Props = {
  href: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

export function MaintenanceActionLink({ href, className, style, children }: Props) {
  const reload = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    window.location.assign(href);
  };

  return (
    <Link href={href} className={className} style={style} onClick={reload}>
      {children}
    </Link>
  );
}
