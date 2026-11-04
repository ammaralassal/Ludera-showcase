"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

import ClipGameLink from "./clip-game-link";
import SaveGameButton from "./save-game-button";

interface GameDetails {
  id: string;
  gameId: string;
  gameTitle: string;
  developerName: string;
  developerUsername: string;
  description: string;
  genre: string;
  platform: string;
  releaseStatus: string;
  tags: string[];
}

interface GameDetailsModalProps {
  game: GameDetails | null;
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string | null;
}

export default function GameDetailsModal({
  game,
  isOpen,
  onClose,
  currentUserId,
}: GameDetailsModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  // Close on backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  if (!isOpen || !game) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={handleBackdropClick}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" />

      {/* Modal */}
      <div
        ref={modalRef}
        className="relative w-full max-w-lg bg-[var(--bg-secondary)] rounded-2xl overflow-hidden shadow-2xl"
        style={{
          animation: "modalEnter 200ms ease-out",
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors z-10"
          aria-label="Close"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Header */}
        <div className="p-6 pb-0">
          <h2 className="text-2xl font-semibold">{game.gameTitle}</h2>
          <Link
            href={`/user/${game.developerUsername}`}
            className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors"
            onClick={onClose}
          >
            @{game.developerName}
          </Link>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Description */}
          <div>
            <h3 className="text-sm text-[var(--text-muted)] mb-2">About</h3>
            <p className="text-[var(--text-primary)] leading-relaxed">
              {game.description}
            </p>
          </div>

          {/* Info grid */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm text-[var(--text-muted)] mb-1">Genre</h3>
              <p>{game.genre || "—"}</p>
            </div>
            <div>
              <h3 className="text-sm text-[var(--text-muted)] mb-1">Platform</h3>
              <p>{game.platform}</p>
            </div>
            <div>
              <h3 className="text-sm text-[var(--text-muted)] mb-1">Status</h3>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" />
                {game.releaseStatus}
              </span>
            </div>
          </div>

          {/* Tags */}
          <div>
            <h3 className="text-sm text-[var(--text-muted)] mb-2">Tags</h3>
            <div className="flex flex-wrap gap-2">
              {game.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-full bg-[var(--bg-elevated)] text-sm"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2 items-start">
            <ClipGameLink
              clipId={game.id}
              gameId={game.gameId}
              source="modal"
              className="btn btn-primary flex-1"
              onClick={onClose}
            >
              View game page
            </ClipGameLink>
            <SaveGameButton
              gameId={game.gameId}
              currentUserId={currentUserId}
              className="flex-1"
              size="md"
            />
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes modalEnter {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(10px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
