"use client";

import { Anchor } from "@mantine/core";
import Link from "next/link";
import type { ReactNode } from "react";

export function AppLink({
  href,
  children,
  external,
  prefetch = false,
  className,
}: {
  href: string;
  children: ReactNode;
  external?: boolean;
  prefetch?: boolean;
  className?: string;
}) {
  if (external) {
    return (
      <Anchor href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </Anchor>
    );
  }
  return (
    <Anchor component={Link} href={href} prefetch={prefetch} className={className}>
      {children}
    </Anchor>
  );
}
