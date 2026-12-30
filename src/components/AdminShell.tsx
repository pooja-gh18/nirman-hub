import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions/auth";
import { LogoutIcon } from "@/components/Icons";

interface AdminShellProps {
  children: ReactNode;
  activeTab?: "batches" | "resources" | "requests";
  pendingCount?: number;
}

export function AdminShell({
  children,
  activeTab = "batches",
  pendingCount = 0,
}: AdminShellProps) {
  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center overflow-x-clip">
      <div className="nirman-surface relative w-full max-w-[430px] md:max-w-none min-h-dvh flex flex-col shadow-[0_0_40px_rgba(107,74,50,0.14)] md:shadow-none">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 md:px-6 lg:px-8 py-3 bg-cream/92 backdrop-blur-md border-b border-line/80">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-8 w-8 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-line/80 overflow-hidden p-0.5">
              <Image
                src="/plant-logo.png"
                alt="NIRMAN"
                width={36}
                height={36}
                className="h-full w-full object-contain"
                priority
              />
            </span>
            <div className="min-w-0">
              <h1 className="font-serif text-[17px] lg:text-xl font-bold leading-tight text-mud truncate">
                NIRMAN Admin
              </h1>
              <p className="hidden sm:block text-[11px] lg:text-xs font-medium text-ink-muted truncate">
                Batches, resources &amp; progress
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <nav aria-label="Admin navigation" className="flex items-center gap-1">
              <Link
                href="/admin"
                className={`rounded-full px-3 py-1.5 text-xs font-bold border transition-colors ${
                  activeTab === "batches"
                    ? "bg-leaf text-cream border-leaf"
                    : "bg-card text-mud border-line hover:border-leaf-light"
                }`}
              >
                Batches
              </Link>
              <Link
                href="/admin/resources"
                className={`rounded-full px-3 py-1.5 text-xs font-bold border transition-colors ${
                  activeTab === "resources"
                    ? "bg-leaf text-cream border-leaf"
                    : "bg-card text-mud border-line hover:border-leaf-light"
                }`}
              >
                Resources
              </Link>
              <Link
                href="/admin/requests"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold border transition-colors ${
                  activeTab === "requests"
                    ? "bg-leaf text-cream border-leaf"
                    : "bg-card text-mud border-line hover:border-leaf-light"
                }`}
              >
                Requests
                {pendingCount > 0 && (
                  <span className="inline-flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-pending text-cream text-[10px] font-bold">
                    {pendingCount > 99 ? "99+" : pendingCount}
                  </span>
                )}
              </Link>
            </nav>

            <form action={signOutAction}>
              <button
                type="submit"
                className="tap-scale inline-flex items-center gap-1.5 rounded-full bg-card border border-line px-3 py-1.5 text-xs font-bold text-mud hover:bg-pending-soft hover:border-pending cursor-pointer"
              >
                <LogoutIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </form>
          </div>
        </header>

        <main className="flex-1 w-full lg:max-w-6xl lg:mx-auto pb-10">
          {children}
        </main>
      </div>
    </div>
  );
}
