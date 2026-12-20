"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useListHref } from "./last-visit";

/** A link to a list that reopens it as it was left, with its filters and sorting. */
export function ListLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={useListHref(href)} className={className}>
      {children}
    </Link>
  );
}
