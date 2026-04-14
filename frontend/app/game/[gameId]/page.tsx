"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getGame, type Game } from "../../../lib/gamesApi";
import { fetchFeed, type VideoClip } from "../../../lib/videosApi";
import {
  getFriendsPlayingGame,
  type FriendsPlayingData,
} from "../../../lib/followsApi";
import FriendsPlayingTag from "../../components/friends-playing-tag";

export default function GameDetailPage() {
  const params = useParams();
  const gameId = params.gameId as string;
  const [game, setGame] = useState<Game | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [friendsPlaying, setFriendsPlaying] =
    useState<FriendsPlayingData | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [developerId, setDeveloperId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setCurrentUserId(localStorage.getItem("currentUserId"));
    setDeveloperId(localStorage.getItem("developer_id"));
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const [gameData, feedData] = await Promise.all([
          getGame(gameId),
          fetchFeed(20, 0, gameId),
        ]);
        setGame(gameData);
        setClips(feedData.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load game");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [gameId]);

  // Fetch friends playing data
  useEffect(() => {
    async function loadFriendsPlaying() {
      if (!currentUserId || !gameId) return;

      try {
        const data = await getFriendsPlayingGame(gameId, currentUserId);
        setFriendsPlaying(data);
      } catch (error) {
        console.error("Failed to fetch friends playing data:", error);
      }
    }

    loadFriendsPlaying();
  }, [currentUserId, gameId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--text-muted)]">Loading...</p>
      </div>
    );
  }

  if (error || !game) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-[var(--text-muted)]">{error || "Game not found"}</p>
        <Link href="/feed" className="btn btn-primary">
          Back to Feed
        </Link>
      </div>
    );
  }

  const isOwner =
    developerId !== null && developerId === game.developer_id;
  const isPending = game.approval_status === "pending_approval";
  const isRejected = game.approval_status === "rejected";

  return (
    <div className="min-h-screen">
      <div className="max-w-3xl mx-auto px-6 py-12 space-y-8">
        {isOwner && (isPending || isRejected) && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: "10px",
              backgroundColor: isPending ? "rgba(217,119,6,0.12)" : "rgba(220,38,38,0.12)",
              border: isPending ? "1px solid rgba(217,119,6,0.4)" : "1px solid rgba(220,38,38,0.4)",
              color: isPending ? "#f59e0b" : "#f87171",
              fontSize: "0.875rem",
            }}
          >
            <strong style={{ fontWeight: 600 }}>
              {isPending ? "Awaiting admin review." : "Game rejected."}
            </strong>{" "}
            {isPending
              ? "This page is only visible to you until an admin approves the game."
              : game.rejection_reason
                ? `Reason: ${game.rejection_reason}`
                : "Visit your developer profile to resubmit."}
          </div>
        )}

        {/* Game header */}
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h1>{game.title}</h1>
              <div className="flex gap-3 mt-2 text-sm text-[var(--text-muted)]">
                <span>{game.platform}</span>
                <span>&middot;</span>
                <span>{game.status}</span>
              </div>
            </div>

            {/* Friends Playing Tag */}
            {friendsPlaying && friendsPlaying.friends_playing.length > 0 && (
              <FriendsPlayingTag
                friends={friendsPlaying.friends_playing}
                variant="full"
              />
            )}
          </div>

          {game.description && (
            <p className="mt-4 text-[var(--text-muted)] leading-relaxed">
              {game.description}
            </p>
          )}
          {game.demo_url && (
            <a
              href={game.demo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary mt-4 inline-flex"
            >
              Play Demo
            </a>
          )}
        </div>

        {/* Clips section */}
        <div>
          <h2 className="mb-4">Gameplay Clips ({clips.length})</h2>
          {clips.length === 0 ? (
            <div className="card">
              <p className="text-[var(--text-muted)] text-center py-8">
                No clips yet
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {clips.map((clip) => (
                <div key={clip.clip_id} className="card overflow-hidden">
                  <video
                    src={clip.playback_url}
                    controls
                    className="w-full rounded-lg aspect-video object-contain bg-black"
                  />
                  <p className="mt-2 font-medium">{clip.title}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <Link
          href="/feed"
          className="text-sm text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
        >
          &larr; Back to Feed
        </Link>
      </div>
    </div>
  );
}
