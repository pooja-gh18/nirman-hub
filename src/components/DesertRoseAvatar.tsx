"use client";

import { useId, useState } from "react";
import { SparkLeafIcon } from "@/components/Icons";

interface DesertRoseAvatarProps {
  avatarUrl?: string | null;
  initials: string;
  alt: string;
  size?: "md" | "lg";
  showLeafBadge?: boolean;
}

const PETAL_COUNT = 12;

export function DesertRoseAvatar({
  avatarUrl,
  initials,
  alt,
  size = "lg",
  showLeafBadge = true,
}: DesertRoseAvatarProps) {
  const gradId = useId();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const isLarge = size === "lg";
  const showImage = Boolean(avatarUrl && avatarUrl !== failedUrl);

  const outerClass = isLarge ? "h-24 w-24" : "h-16 w-16";
  const innerClass = isLarge ? "h-16 w-16" : "h-11 w-11";
  const initialsClass = isLarge ? "text-xl" : "text-base";

  return (
    <div className={`relative shrink-0 flex items-center justify-center ${outerClass}`}>
      {/* Desert rose petal ring: white at the center, pink towards the petal tips */}
      <svg
        viewBox="0 0 120 120"
        className="pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_2px_6px_rgba(217,95,136,0.25)]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradId} cx="50%" cy="100%" r="100%">
            <stop offset="0%" stopColor="#FFFDF8" />
            <stop offset="35%" stopColor="#FCE4EC" />
            <stop offset="75%" stopColor="#F497B6" />
            <stop offset="100%" stopColor="#D95F88" />
          </radialGradient>
        </defs>
        <g transform="translate(60,60)">
          {Array.from({ length: PETAL_COUNT }).map((_, i) => {
            const angle = (360 / PETAL_COUNT) * i;
            return (
              <path
                key={i}
                d="M0,-14 C10,-26 16,-44 0,-56 C-16,-44 -10,-26 0,-14 Z"
                fill={`url(#${gradId})`}
                stroke="#E57A9E"
                strokeWidth="0.8"
                strokeOpacity="0.55"
                transform={`rotate(${angle})`}
              />
            );
          })}
          {/* Soft white inner collar around the avatar circle */}
          <circle cx="0" cy="0" r="35" fill="#FFFDF8" />
        </g>
      </svg>

      {/* Circular profile photo or initials */}
      <div
        className={`relative z-10 ${innerClass} rounded-full bg-cream border-2 border-card overflow-hidden flex items-center justify-center shadow-xs`}
      >
        {showImage && avatarUrl ? (
          /* Signed private Storage URLs & Google avatars both work cleanly with <img> */
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={avatarUrl}
            alt={alt}
            onError={() => setFailedUrl(avatarUrl)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span
            className={`font-serif font-bold text-mud tracking-tight ${initialsClass}`}
          >
            {initials}
          </span>
        )}
      </div>

      {showLeafBadge && (
        <span
          className="absolute bottom-1 right-1 z-20 inline-flex h-6 w-6 items-center justify-center rounded-full bg-leaf text-cream border-2 border-card shadow-xs"
          aria-hidden="true"
        >
          <SparkLeafIcon className="h-3 w-3" />
        </span>
      )}
    </div>
  );
}
