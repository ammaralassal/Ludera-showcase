"use client";

import { useEffect, useRef, type VideoHTMLAttributes } from "react";

import { attachClipWatch } from "../../lib/clipWatch";

type WatchedVideoProps = VideoHTMLAttributes<HTMLVideoElement> & {
  clipId?: string;
};

export default function WatchedVideo({ clipId, ...props }: WatchedVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !clipId) return;
    return attachClipWatch(el, clipId);
  }, [clipId]);

  return <video ref={ref} {...props} />;
}
