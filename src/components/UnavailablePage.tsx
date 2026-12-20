import type { ReactNode } from "react";
import { PageHeader } from "@/components/ui/PageHeader";

export function UnavailablePage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyCard>{message}</EmptyCard>
    </>
  );
}

/** In the place of a list that has nothing to show. */
export function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md bg-surface-container-low p-10 text-center text-body-medium text-on-surface-variant">
      {children}
    </div>
  );
}
