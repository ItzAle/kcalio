"use client";

import { useState } from "react";

export function ExerciseGif({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span className={`block bg-background ${className ?? ""}`} aria-hidden />;
  }
  return (
    <img
      src={src}
      alt={alt}
      width={480}
      height={480}
      loading="lazy"
      className={className ?? "aspect-square h-auto w-full object-contain"}
      onError={() => setFailed(true)}
    />
  );
}
