"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

import { reportClipClickThrough, type ClickThroughSource } from "@/lib/clipAnalytics";

type Props = Omit<ComponentProps<typeof Link>, "href"> & {
  clipId: string;
  gameId: string;
  source: ClickThroughSource;
};

/**
 * A link from a clip to its game page. Records a click-through (CAP-52)
 * without waiting for it, so navigation is never blocked.
 */
export default function ClipGameLink({ clipId, gameId, source, onClick, ...props }: Props) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    try {
      reportClipClickThrough(clipId, source);
    } catch {
      // Analytics must never stop the navigation.
    }
    onClick?.(event);
  };

  return <Link href={`/game/${gameId}`} onClick={handleClick} {...props} />;
}
