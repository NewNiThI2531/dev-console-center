interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/brand-icon.png"
      alt="Console Center"
      width={22}
      height={22}
      className={`w-[22px] h-[22px] rounded-[4px] object-cover shrink-0 ${className}`}
    />
  );
}
