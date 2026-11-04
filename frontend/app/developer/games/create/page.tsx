"use client";

import { useState } from "react";
import Link from "next/link";
import { createGame, type Game } from "../../../../lib/gamesApi";
import { GENRES, parseGenre } from "../../../../lib/genres";

const PLATFORMS = ["PC", "Console", "Mobile", "Web", "Multi-platform"];

export default function CreateGamePage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedGame, setSubmittedGame] = useState<Game | null>(null);
  const [formData, setFormData] = useState({
    title: "",
    platform: "",
    genre: "",
    description: "",
    demo_url: "",
    cover_image_url: "",
  });

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    const developerId = localStorage.getItem("developer_id");
    if (!developerId) {
      setError("No developer account found. Please create an account first.");
      setIsSubmitting(false);
      return;
    }

    const genre = parseGenre(formData.genre);
    if (!genre) {
      setError("Pick a genre for your game.");
      setIsSubmitting(false);
      return;
    }

    try {
      const game = await createGame(developerId, {
        title: formData.title,
        platform: formData.platform,
        genre,
        description: formData.description || undefined,
        demo_url: formData.demo_url || undefined,
        cover_image_url: formData.cover_image_url || undefined,
      });

      localStorage.setItem("game_id", game.game_id);
      setSubmittedGame(game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Success state — game is now pending approval
  if (submittedGame) {
    const devUsername = localStorage.getItem("developer_username") ?? "";
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="w-full max-w-lg text-center">
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              backgroundColor: "#FFB40020",
              border: "1px solid #FFB40044",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 24px",
              fontSize: "1.75rem",
            }}
          >
            ⏳
          </div>
          <h1 className="mb-3">Game Submitted for Review</h1>
          <p className="text-[var(--text-muted)] mb-2">
            <strong style={{ color: "var(--text-primary)" }}>{submittedGame.title}</strong> has been submitted and is awaiting platform approval.
          </p>
          <p className="text-[var(--text-muted)] text-sm mb-8">
            You'll be able to upload gameplay clips once an admin approves your game. Check your developer profile to track the approval status.
          </p>

          <div
            style={{
              backgroundColor: "var(--bg-secondary)",
              border: "1px solid var(--bg-elevated)",
              borderRadius: "12px",
              padding: "16px 20px",
              marginBottom: "24px",
              textAlign: "left",
            }}
          >
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "4px" }}>Game</div>
            <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{submittedGame.title}</div>
            <div style={{ fontSize: "0.8125rem", color: "var(--text-muted)", marginTop: "4px" }}>
              {[submittedGame.platform, submittedGame.genre].filter(Boolean).join(" · ")}
            </div>
            <div style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{
                padding: "2px 10px",
                borderRadius: "6px",
                fontSize: "0.75rem",
                fontWeight: 600,
                backgroundColor: "#FFB40020",
                color: "#FFB400",
                border: "1px solid #FFB40044",
              }}>
                Awaiting Review
              </span>
            </div>
          </div>

          <div className="flex gap-3 justify-center">
            {devUsername && (
              <Link href={`/dev/${devUsername}`} className="btn btn-primary">
                View My Profile
              </Link>
            )}
            <Link href="/" className="btn btn-secondary">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-lg">
        <h1 className="mb-2">Create Your Game</h1>
        <p className="text-[var(--text-muted)] mb-2">
          Submit your game for platform approval. Once approved, you'll be able to upload gameplay clips.
        </p>

        {error && (
          <div className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="title">
              Game Title <span className="text-red-400">*</span>
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              maxLength={100}
              value={formData.title}
              onChange={handleChange}
              placeholder="My Awesome Game"
              spellCheck={false}
              autoComplete="off"
            />
          </div>

          <div>
            <label htmlFor="platform">
              Platform <span className="text-red-400">*</span>
            </label>
            <select
              id="platform"
              name="platform"
              required
              value={formData.platform}
              onChange={handleChange}
            >
              <option value="" disabled>
                Select a platform
              </option>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="genre">
              Genre <span className="text-red-400">*</span>
            </label>
            <select
              id="genre"
              name="genre"
              required
              value={formData.genre}
              onChange={handleChange}
            >
              <option value="" disabled>
                Select a genre
              </option>
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={500}
              value={formData.description}
              onChange={handleChange}
              placeholder="Tell players about your game..."
            />
            <span className="text-xs text-[var(--text-muted)] mt-1 block">
              {formData.description.length}/500
            </span>
          </div>

          <div>
            <label htmlFor="demo_url">Demo URL</label>
            <input
              id="demo_url"
              name="demo_url"
              type="url"
              value={formData.demo_url}
              onChange={handleChange}
              placeholder="https://itch.io/embed-upload/1234567"
            />
            <span className="text-xs text-[var(--text-muted)] mt-1 block">
              An itch.io HTML5 embed or a hosted <code>.html</code> build plays right on
              your game page. Steam and itch.io store pages open in a new tab.
            </span>
          </div>

          <div>
            <label htmlFor="cover_image_url">Cover Image URL</label>
            <input
              id="cover_image_url"
              name="cover_image_url"
              type="url"
              value={formData.cover_image_url}
              onChange={handleChange}
              placeholder="https://picsum.photos/seed/my-game/600/900"
            />
            <span className="text-xs text-[var(--text-muted)] mt-1 block">
              Optional &mdash; portrait (2:3) image works best. Leave blank for a
              generated placeholder.
            </span>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-primary w-full"
          >
            {isSubmitting ? "Submitting..." : "Submit Game for Approval"}
          </button>
        </form>

        <p className="text-center text-[var(--text-muted)] text-sm mt-8">
          <Link href="/" className="hover:text-[var(--accent-primary)]">
            Back to Home
          </Link>
        </p>
      </div>
    </div>
  );
}
