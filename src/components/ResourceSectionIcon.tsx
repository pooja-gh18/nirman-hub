import {
  ArticleIcon,
  BookIcon,
  GlobeIcon,
  MovieIcon,
  SparkLeafIcon,
  VideoIcon,
} from "@/components/Icons";
import type { LanguageCode, ResourceSection, SectionIconKey } from "@/types/nirman";

export const SECTION_ICON_OPTIONS: { key: SectionIconKey; label: string }[] = [
  { key: "book", label: "Book" },
  { key: "movie", label: "Movie" },
  { key: "article", label: "Article" },
  { key: "video", label: "Video" },
  { key: "question", label: "Question" },
  { key: "action", label: "Action" },
  { key: "compass", label: "Compass" },
  { key: "heart", label: "Heart" },
  { key: "leaf", label: "Leaf" },
  { key: "lightbulb", label: "Idea" },
  { key: "users", label: "People" },
  { key: "sparkles", label: "Sparkles" },
];

export function getLocalizedSectionName(
  section: Pick<ResourceSection, "nameEn" | "nameHi" | "nameMr">,
  language: LanguageCode
): string {
  if (language === "hi") return section.nameHi?.trim() || section.nameEn;
  if (language === "mr") return section.nameMr?.trim() || section.nameEn;
  return section.nameEn;
}

export function ResourceSectionIcon({
  icon,
  className = "h-4.5 w-4.5",
}: {
  icon: string | null | undefined;
  className?: string;
}) {
  switch (icon) {
    case "book":
      return <BookIcon className={className} />;
    case "movie":
      return <MovieIcon className={className} />;
    case "article":
      return <ArticleIcon className={className} />;
    case "video":
      return <VideoIcon className={className} />;
    case "leaf":
      return <SparkLeafIcon className={className} />;
    case "question":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.6-2.4 2-2.4 3.4" />
          <circle cx="12" cy="16.8" r="0.6" fill="currentColor" />
        </svg>
      );
    case "action":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      );
    case "compass":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
        </svg>
      );
    case "heart":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
        </svg>
      );
    case "lightbulb":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M12 2a7 7 0 0 0-4 12.7V16a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-1.3A7 7 0 0 0 12 2z" />
        </svg>
      );
    case "users":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "sparkles":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
        </svg>
      );
    default:
      return <GlobeIcon className={className} />;
  }
}
