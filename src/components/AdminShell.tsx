import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { LogoutIcon, SparkLeafIcon } from "@/components/Icons";

interface AdminShellProps {
  children: ReactNode;
}

export function AdminShell({ children }: AdminShellProps) {
  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center">
      <div className="nirman-surface relative w-full max-w-[430px] min-h-dvh flex flex-col shadow-[0_0_40px_rgba(107,74,50,0.14)]">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 bg-cream/92 backdrop-blur-md border-b border-line/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf text-cream">
              <SparkLeafIcon className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-serif text-[17px] font-bold leading-tight text-mud truncate">
                NIRMAN Admin
              </h1>
              <p className="text-[11px] font-medium text-ink-muted truncate">
                Batches, pre-workshop &amp; progress
              </p>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="tap-scale inline-flex items-center gap-1.5 rounded-full bg-card border border-line px-3 py-1.5 text-xs font-bold text-mud hover:bg-pending-soft hover:border-pending cursor-pointer"
            >
              <LogoutIcon className="h-3.5 w-3.5" />
              Logout
            </button>
          </form>
        </header>

        <main className="flex-1 pb-8">{children}</main>
      </div>
    </div>
  );
}
