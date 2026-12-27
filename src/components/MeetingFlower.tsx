interface MeetingFlowerProps {
  attended: boolean;
  canToggle: boolean;
  className?: string;
}

/**
 * Reusable SVG marker for monthly meetings on the Journey path:
 * - Closed bud before attending
 * - Full bloom once marked attended
 */
export function MeetingFlower({
  attended,
  canToggle,
  className = "h-8 w-8 md:h-11 md:w-11",
}: MeetingFlowerProps) {
  if (attended) {
    // Full bloom flower
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <circle cx="24" cy="24" r="21" fill="#3F6B35" fillOpacity="0.16" />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 24 24)`}>
            <ellipse
              cx="24"
              cy="12.5"
              rx="6.2"
              ry="9"
              fill="#E57A9E"
              stroke="#B84B70"
              strokeWidth="1.2"
            />
            <ellipse cx="24" cy="15.5" rx="3.4" ry="5" fill="#FDE4EC" />
          </g>
        ))}
        <circle cx="24" cy="24" r="5.5" fill="#F3C132" stroke="#B8820E" strokeWidth="1.2" />
        <circle cx="22.3" cy="22.3" r="1.4" fill="#FFF7D6" />
      </svg>
    );
  }

  // Closed bud flower
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="24"
        cy="24"
        r="19"
        fill={canToggle ? "#E8892B" : "#C9B79B"}
        fillOpacity={canToggle ? "0.2" : "0.18"}
      />
      {/* Stem */}
      <path
        d="M24 38V28"
        stroke="#3F6B35"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Outer bud petals closed */}
      <path
        d="M24 10C18.5 16 17 24 24 29C31 24 29.5 16 24 10Z"
        fill={canToggle ? "#E58DA8" : "#D6C5B8"}
        stroke={canToggle ? "#B54D6F" : "#9A8370"}
        strokeWidth="1.3"
      />
      <path
        d="M24 14C21.5 18 21.5 23 24 27C26.5 23 26.5 18 24 14Z"
        fill={canToggle ? "#FCE4EC" : "#EFE6DE"}
      />
      {/* Green calyx sepals cupping the bud */}
      <path
        d="M16 24C18 28 21 30 24 30C27 30 30 28 32 24C28.5 26 26.5 26.5 24 26.5C21.5 26.5 19.5 26 16 24Z"
        fill="#3F6B35"
      />
    </svg>
  );
}
