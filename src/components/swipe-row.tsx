import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Cards that swipe sideways on phones and sit in a grid on wider screens. */
export function SwipeRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 py-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SwipeItem({ children }: { children: ReactNode }) {
  return <div className="w-[82%] shrink-0 snap-start sm:w-auto">{children}</div>;
}
