"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createGame } from "../../../../lib/gamesApi";

const PLATFORMS = ["PC", "Console", "Mobile", "Web", "Multi-platform"];

export default function CreateGamePage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({
    title: "",
    platform: "",
    description: "",
    demo_url: "",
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

    try {
      const game = await createGame(developerId, {
        title: formData.title,
        platform: formData.platform,
        description: formData.description || undefined,
        demo_url: formData.demo_url || undefined,
      });

      localStorage.setItem("game_id", game.game_id);
      router.push("/developer/clips");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-lg">
        <h1 className="mb-2">Create Your Game</h1>
        <p className="text-[var(--text-muted)] mb-8">
          Add your game to the platform, then upload gameplay clips.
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
              placeholder="https://example.com/demo"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-primary w-full"
          >
            {isSubmitting ? "Creating..." : "Create Game & Continue"}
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
