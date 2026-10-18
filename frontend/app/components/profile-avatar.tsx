"use client";

import { useEffect, useState } from "react";

type ProfileAvatarProps = {
  src: string | null;
  name: string;
  size?: number;
  radius?: string;
  ring?: string;
};

/**
 * Avatar with a fixed footprint (no layout shift) that falls back to the
 * user's initial when there is no image or the URL fails to load.
 */
export default function ProfileAvatar({
  src,
  name,
  size = 96,
  radius = "50%",
  ring = "var(--bg-elevated)",
}: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false);

  // Reset when the URL changes (e.g. live preview while editing).
  useEffect(() => setFailed(false), [src]);

  const frame = {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: radius,
    border: `3px solid ${ring}`,
    backgroundColor: "var(--bg-elevated)",
    flexShrink: 0,
  } as const;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        style={{ ...frame, objectFit: "cover", display: "block" }}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={name}
      style={{
        ...frame,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: `${Math.round(size / 3)}px`,
        color: "var(--text-muted)",
        userSelect: "none",
      }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}
