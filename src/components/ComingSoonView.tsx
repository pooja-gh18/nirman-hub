import Link from "next/link";
import { CommunityIcon, LeafSprig, PhotosIcon } from "@/components/Icons";

interface ComingSoonViewProps {
  variant: "photos" | "community";
}

export function ComingSoonView({ variant }: ComingSoonViewProps) {
  const isPhotos = variant === "photos";

  return (
    <div className="px-4 py-6 space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-card border border-line p-6 text-center shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
        <LeafSprig className="pointer-events-none mx-auto mb-2 w-20 h-9 text-leaf-light" />

        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-pale text-leaf-dark ring-4 ring-leaf-light/30">
          {isPhotos ? (
            <PhotosIcon className="h-7 w-7" />
          ) : (
            <CommunityIcon className="h-7 w-7" />
          )}
        </span>

        <span className="mt-4 inline-block rounded-full bg-pending-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-pending">
          Coming Soon
        </span>

        <h2 className="mt-2 font-serif text-2xl font-bold text-mud">
          {isPhotos ? "Your Sweet Memories" : "NIRMAN Community"}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {isPhotos
            ? "Soon you'll be able to revisit favorite moments, campfires, and group photos from your batch workshops right here."
            : "Soon you'll connect with fellow NIRMAN Youth, share reflections, and join batch circles across Maharashtra and beyond."}
        </p>

        <Link
          href="/"
          className="tap-scale mt-5 inline-flex items-center justify-center rounded-2xl bg-leaf px-6 py-3 text-sm font-bold text-cream hover:bg-leaf-dark"
        >
          Back to Home
        </Link>
      </div>

      {/* Tasteful placeholder photo frames echoing the /design sketch */}
      {isPhotos && (
        <div className="space-y-3 opacity-80">
          <div className="h-36 rounded-3xl bg-cream border-2 border-dashed border-line flex flex-col items-center justify-center text-mud-soft">
            <PhotosIcon className="h-7 w-7 opacity-60" />
            <span className="mt-1.5 text-xs font-medium">
              Workshop 1.0 memories
            </span>
          </div>
          <div className="h-36 rounded-3xl bg-cream border-2 border-dashed border-line flex flex-col items-center justify-center text-mud-soft">
            <PhotosIcon className="h-7 w-7 opacity-60" />
            <span className="mt-1.5 text-xs font-medium">
              Batch circle moments
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
