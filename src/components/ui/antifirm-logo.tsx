import { useId } from "react";

interface AntifirmLogoProps {
  size?: number;
  className?: string;
}

export function AntifirmLogo({ size = 32, className }: AntifirmLogoProps) {
  const maskId = useId();
  return (
    <svg width={size} height={size} viewBox="60 355 292 354" className={className}
      role="img" aria-label="Antifirm logo">
      <mask id={maskId} maskUnits="userSpaceOnUse" x="60" y="355" width="292" height="354">
        <image href="/antifirm-wordmark.svg" x="48" y="350" width="1418" height="380" />
      </mask>
      <rect x="60" y="355" width="292" height="354" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}
