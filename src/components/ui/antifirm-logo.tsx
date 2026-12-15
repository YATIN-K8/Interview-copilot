import { useId } from "react";

interface AntifirmLogoProps {
  size?: number;
  className?: string;
}

export function AntifirmLogo({ size = 32, className }: AntifirmLogoProps) {
  return (
    <svg width={size} height={size} viewBox="60 355 414 354" className={className}
      role="img" aria-label="Antifirm logo">
      <path fill="currentColor" d="M 285.322 364.098 C 245.274 369.058, 213.068 423.391, 189.233 526.204 L 186.519 537.907 180.510 540.077 C 141.314 554.226, 93.828 588.232, 76.220 614.760 C 68.472 626.434, 65.862 634.258, 65.247 647.652 C 63.006 696.433, 115.536 718.185, 156 685.232 C 178.524 666.889, 192.500 638.054, 207.358 579.274 L 211.598 562.500 218.549 560.697 C 227.873 558.278, 246.532 557.399, 255.699 558.948 C 269.108 561.212, 282.638 569.516, 281.600 574.845 C 277.115 597.883, 276.249 625.131, 279.494 641.117 C 286.527 675.768, 319.977 686.689, 348.333 663.593 C 359 655, 368 640, 375 625 C 383 607, 360 594, 351.199 610.464 C 333.657 642.283, 315.143 653.353, 309.860 635.180 C 306.868 624.884, 309.176 588.390, 313.176 582.760 C 315.902 578.921, 316.505 573.775, 314.975 567.397 C 313.342 560.589, 319.135 528.433, 329.501 486.768 C 343.288 431.353, 344.065 411.989, 333.377 390.133 C 327.009 377.108, 313.002 366.080, 300.784 364.470 C 292.395 363.365, 291.429 363.341, 285.322 364.098 Z M 288 394.922 C 263.911 399.817, 241.598 441.392, 223.018 516 C 221.854 520.675, 220.702 525.183, 220.457 526.018 C 220.070 527.339, 222.570 527.533, 239.756 527.518 C 261.109 527.499, 268.571 528.740, 281.514 534.464 C 285.491 536.223, 287.207 536.581, 287.497 535.715 C 287.722 535.047, 289.304 527.750, 291.013 519.500 C 292.723 511.250, 297.438 490.775, 301.491 474 C 305.544 457.225, 309.388 439.277, 310.032 434.117 C 313.340 407.637, 304.328 391.605, 288 394.922 Z M 159.754 584.250 C 118.765 607.221, 95.861 630.493, 95.587 649.445 C 95.342 666.454, 111.521 674.870, 128.500 666.565 C 139.999 660.941, 150.792 648.255, 158.693 631.078 C 166.569 613.955, 178.262 576, 175.661 576 C 175.008 576, 167.850 579.712, 159.754 584.250 Z" />
      <svg x="393.6" y="606.6" width="76.8" height="76.8" viewBox="1404.8 627.8 50.4 50.4" overflow="hidden">
        <image href="/antifirm-wordmark.svg" x="48" y="350" width="1418" height="380" />
      </svg>
    </svg>
  );
}

export function AntifirmWordmark({ className }: Pick<AntifirmLogoProps, "className">) {
  const maskId = useId();
  return (
    <svg width={120} height={32} viewBox="48 350 1418 380" className={className}
      role="img" aria-label="Antifirm">
      <mask id={maskId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="48" y="350" width="1418" height="380">
        <image href="/antifirm-wordmark.svg" x="48" y="350" width="1418" height="380" />
      </mask>
      <rect x="48" y="350" width="1356" height="380" fill="currentColor" mask={`url(#${maskId})`} />
      {/* Keep the smoke in its original colours while the lettering follows the theme. */}
      <svg x="1404.8" y="627.8" width="50.4" height="50.4" viewBox="1404.8 627.8 50.4 50.4" overflow="hidden">
        <image href="/antifirm-wordmark.svg" x="48" y="350" width="1418" height="380" />
      </svg>
    </svg>
  );
}

export function InterviewBrand() {
  return (
    <span className="flex shrink-0 items-center">
      <AntifirmLogo size={26} className="sm:hidden" />
      <AntifirmWordmark className="hidden w-28 sm:block" />
    </span>
  );
}
