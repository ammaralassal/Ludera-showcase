"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Animate children marked `data-flip-id` from their old position to their
 * new one whenever `orderKey` changes (FLIP). Positions are re-measured on
 * every render so expanding a row does not leave stale starting points.
 */
export function useFlip(containerRef: RefObject<HTMLElement | null>, orderKey: string) {
  const positions = useRef(new Map<string, number>());
  const lastKey = useRef(orderKey);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const nodes = container.querySelectorAll<HTMLElement>("[data-flip-id]");
    const next = new Map<string, number>();
    nodes.forEach((node) => next.set(node.dataset.flipId!, node.offsetTop));

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (orderKey !== lastKey.current && !reduced) {
      nodes.forEach((node) => {
        const before = positions.current.get(node.dataset.flipId!);
        const after = next.get(node.dataset.flipId!);
        if (before === undefined || after === undefined) return;
        const dy = before - after;
        if (Math.abs(dy) < 1) return;
        node.animate(
          [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
          { duration: 520, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
        );
      });
    }
    positions.current = next;
    lastKey.current = orderKey;
  });
}
