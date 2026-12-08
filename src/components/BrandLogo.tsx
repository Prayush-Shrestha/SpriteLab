import Link from "next/link";

export default function BrandLogo({
  subtitle = "DESKTOP PET STUDIO",
  href = "/",
}: {
  subtitle?: string;
  href?: string;
}) {
  return (
    <Link className="brand" href={href}>
      <span className="brand-logo-svg" aria-hidden="true">
        <svg viewBox="0 0 44 44" width="38" height="38" fill="none">
          {/* Little pet ears */}
          <path
            d="M10 15L8 6.5C7.8 5.4 9 4.7 9.9 5.3L17.5 10.5"
            fill="#FF5A36"
            stroke="#181A20"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M34 15L36 6.5C36.2 5.4 35 4.7 34.1 5.3L26.5 10.5"
            fill="#FF5A36"
            stroke="#181A20"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Rounded buddy head/monitor shell */}
          <rect
            x="5"
            y="10"
            width="34"
            height="28"
            rx="10"
            fill="#FF5A36"
            stroke="#181A20"
            strokeWidth="2.6"
          />
          {/* Warm cream visor screen */}
          <rect
            x="10.5"
            y="15.5"
            width="23"
            height="17"
            rx="5.5"
            fill="#FFF6DF"
            stroke="#181A20"
            strokeWidth="2.2"
          />
          {/* Cute pixel eyes */}
          <rect x="15.5" y="20.5" width="3.5" height="4.5" rx="1.2" fill="#181A20" />
          <rect x="25" y="20.5" width="3.5" height="4.5" rx="1.2" fill="#181A20" />
          {/* Eye shine dots */}
          <rect x="16.2" y="21.1" width="1.3" height="1.3" rx="0.4" fill="#FFFFFF" />
          <rect x="25.7" y="21.1" width="1.3" height="1.3" rx="0.4" fill="#FFFFFF" />
          {/* Rosy cheeks */}
          <rect x="12.5" y="25.5" width="3" height="1.8" rx="0.9" fill="#FF8C7A" />
          <rect x="28.5" y="25.5" width="3" height="1.8" rx="0.9" fill="#FF8C7A" />
          {/* Tiny happy smile */}
          <path
            d="M20 26.2C20.9 27.6 23.1 27.6 24 26.2"
            stroke="#181A20"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Tiny mint status pixel on top right */}
          <rect
            x="33"
            y="30"
            width="6"
            height="6"
            rx="2"
            fill="#149E6B"
            stroke="#181A20"
            strokeWidth="2"
          />
        </svg>
      </span>
      <span>
        sprite<span className="brand-light">lab</span>
        <small>{subtitle}</small>
      </span>
    </Link>
  );
}
