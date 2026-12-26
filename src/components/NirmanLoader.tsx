interface NirmanLoaderProps {
  /** Centers vertically in the viewport (used by loading.tsx and page Suspense). */
  fullScreen?: boolean;
  /** Smaller inline version for modals/panels (e.g., admin reflections panel). */
  compact?: boolean;
  className?: string;
}

/**
 * Lightweight, CSS-only animated SVG loader inspired by the NIRMAN plant logo:
 * soil mound appears -> seed sprouts -> stem grows -> 3 green leaves open one by one,
 * each holding a small white human figure. Respects prefers-reduced-motion.
 */
export function NirmanLoader({
  fullScreen = false,
  compact = false,
  className = "",
}: NirmanLoaderProps) {
  const sizeClass = compact ? "w-14 h-14" : "w-24 h-24";
  const wrapClass = fullScreen
    ? "min-h-dvh w-full flex items-center justify-center bg-cream-dark"
    : compact
    ? "py-6 w-full flex items-center justify-center"
    : "min-h-[40dvh] w-full flex items-center justify-center";

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`${wrapClass} ${className}`.trim()}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={sizeClass}
        aria-hidden="true"
      >
        {/* 1. Soil mound */}
        <path
          className="nirman-loader-soil"
          d="M28 98C36 86 50 83 60 83C70 83 84 86 92 98C82 103 38 103 28 98Z"
          fill="#6B4A32"
        />

        {/* 2. Seed sprouting */}
        <ellipse
          className="nirman-loader-seed"
          cx="60"
          cy="86"
          rx="5.5"
          ry="4"
          fill="#8D6B52"
        />

        {/* 3. Gently curved stem (echoing the logo's living stem) */}
        <path
          className="nirman-loader-stem"
          d="M60 87C60 76 63 67 60 56C58 48 56 42 56 36"
          stroke="#7FB33A"
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* 4a. Left leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-1"
          style={{ transformOrigin: "57px 62px" }}
        >
          <path
            d="M57 62C42 63 29 53 26 35C41 37 54 45 57 62Z"
            fill="#92C53A"
          />
          <circle cx="38" cy="44" r="2.2" fill="#FFFDF8" />
          <path
            d="M36 53C40 50 45 48 51 54M40 51L37 47M43 50L47 46"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* 4b. Top leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-2"
          style={{ transformOrigin: "56px 40px" }}
        >
          <path
            d="M56 40C44 31 44 16 58 8C71 17 71 31 56 40Z"
            fill="#92C53A"
          />
          <circle cx="58" cy="18" r="2.2" fill="#FFFDF8" />
          <path
            d="M57 34C57 29 57 25 58 22M57 27L53 23M57 27L62 23"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* 4c. Right leaf + white figure */}
        <g
          className="nirman-loader-leaf nirman-loader-leaf-3"
          style={{ transformOrigin: "61px 55px" }}
        >
          <path
            d="M61 55C70 43 85 41 96 52C84 65 70 67 61 55Z"
            fill="#92C53A"
          />
          <circle cx="82" cy="52" r="2.2" fill="#FFFDF8" />
          <path
            d="M65 54C71 53 75 53 79 54M72 53L76 49M72 53L76 58"
            stroke="#FFFDF8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}
