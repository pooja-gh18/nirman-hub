import Image from "next/image";
import { SparkLeafIcon } from "@/components/Icons";

interface NirmanLogoProps {
  hasLogoImage?: boolean;
  variant?: "pill" | "plain";
  size?: "sm" | "lg";
}

export function NirmanLogo({
  hasLogoImage = false,
  variant = "pill",
  size = "sm",
}: NirmanLogoProps) {
  const isLarge = size === "lg";

  if (hasLogoImage) {
    return (
      <div
        className={`inline-flex items-center justify-center ${
          variant === "pill"
            ? "rounded-2xl bg-[#F7F2E8] px-2 py-1 shadow-sm"
            : ""
        }`}
      >
        <Image
          src="/logo.png"
          alt="NIRMAN logo"
          width={isLarge ? 240 : 83}
          height={isLarge ? 185 : 64}
          unoptimized
          className={
            isLarge
              ? "w-[240px] h-auto object-contain"
              : "h-16 w-auto object-contain"
          }
          priority
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${
        variant === "pill"
          ? "rounded-full bg-cream/90 backdrop-blur-sm px-3 py-1 shadow-sm"
          : "rounded-full bg-card/90 border border-line px-3 py-1 shadow-xs"
      }`}
    >
      <SparkLeafIcon className="h-3.5 w-3.5 text-leaf" />
      <span className="font-serif text-[12px] font-semibold tracking-wide text-mud">
        NIRMAN
      </span>
    </div>
  );
}
