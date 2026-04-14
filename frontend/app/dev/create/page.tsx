"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function CreateProfilePage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [userId, setUserId] = useState<string | null>(null);

  // If already registered, skip to the appropriate next step
  useEffect(() => {
    const devId = localStorage.getItem("developer_id");
    if (devId) {
      const gameId = localStorage.getItem("game_id");
      if (gameId) {
        router.replace("/developer/clips");
      } else {
        router.replace("/developer/games/create");
      }
    }
  }, [router]);

  // Step 1: Account data
  const [accountData, setAccountData] = useState({
    username: "",
    email: "",
    password: "",
  });

  // Step 2: Profile data
  const [profileData, setProfileData] = useState({
    studio_name: "",
    bio: "",
    steam_url: "",
    itch_url: "",
    twitter_url: "",
    avatar_url: "",
    banner_url: "",
  });

  const handleAccountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAccountData({ ...accountData, [e.target.name]: e.target.value });
  };

  const handleProfileChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setProfileData({ ...profileData, [e.target.name]: e.target.value });
  };

  // Step 1: Create user account
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/users/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...accountData,
          is_developer: true,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || "Failed to create account");
      }

      const user = await res.json();
      setUserId(user.user_id);
      localStorage.setItem("developer_id", user.user_id);
      localStorage.setItem("currentUserId", user.user_id);
      localStorage.setItem("developer_username", accountData.username);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Create developer profile
  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    if (!userId) {
      setError("No user account found. Please start over.");
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/profiles/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...profileData,
          user_id: userId,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || "Failed to create profile");
      }

      router.push("/developer/games/create");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-8">
      <div className="w-full max-w-lg">
        {/* Progress indicator */}
        <div className="flex items-center gap-4 mb-8">
          <div className={`flex items-center gap-2 ${step === 1 ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"}`}>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${step === 1 ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-secondary)]"}`}>
              1
            </span>
            Account
          </div>
          <div className="flex-1 h-px bg-[var(--bg-elevated)]" />
          <div className={`flex items-center gap-2 ${step === 2 ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"}`}>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${step === 2 ? "bg-[var(--accent-primary)] text-white" : "bg-[var(--bg-secondary)]"}`}>
              2
            </span>
            Profile
          </div>
        </div>

        <h1 className="mb-2">
          {step === 1 ? "Create Developer Account" : "Setup Your Profile"}
        </h1>
        <p className="text-[var(--text-muted)] mb-8">
          {step === 1
            ? "First, create your account to get started."
            : "Now, let's set up your public developer profile."}
        </p>

        {error && (
          <div className="p-4 rounded-lg bg-red-500/10 text-red-400 text-sm mb-6">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleCreateAccount} className="space-y-6">
            <div>
              <label htmlFor="username">
                Username <span className="text-red-400">*</span>
              </label>
              <input
                id="username"
                name="username"
                type="text"
                required
                value={accountData.username}
                onChange={handleAccountChange}
                placeholder="your_username"
                spellCheck={false}
                autoComplete="username"
              />
            </div>

            <div>
              <label htmlFor="email">
                Email <span className="text-red-400">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={accountData.email}
                onChange={handleAccountChange}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password">
                Password <span className="text-red-400">*</span>
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                minLength={6}
                value={accountData.password}
                onChange={handleAccountChange}
                placeholder="Min 6 characters"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary w-full"
            >
              {isSubmitting ? "Creating..." : "Create Account & Continue"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateProfile} className="space-y-6">
            <div>
              <label htmlFor="studio_name">
                Studio / Developer Name <span className="text-red-400">*</span>
              </label>
              <input
                id="studio_name"
                name="studio_name"
                type="text"
                required
                minLength={3}
                maxLength={50}
                value={profileData.studio_name}
                onChange={handleProfileChange}
                placeholder="Your studio or developer name"
                spellCheck={false}
                autoComplete="off"
              />
            </div>

            <div>
              <label htmlFor="bio">Bio</label>
              <textarea
                id="bio"
                name="bio"
                rows={4}
                maxLength={500}
                value={profileData.bio}
                onChange={handleProfileChange}
                placeholder="Tell players about yourself..."
              />
              <span className="text-xs text-[var(--text-muted)] mt-1 block">
                {profileData.bio.length}/500
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="steam_url">Steam URL</label>
                <input
                  id="steam_url"
                  name="steam_url"
                  type="url"
                  value={profileData.steam_url}
                  onChange={handleProfileChange}
                  placeholder="https://store.steampowered.com/..."
                />
              </div>

              <div>
                <label htmlFor="itch_url">Itch.io URL</label>
                <input
                  id="itch_url"
                  name="itch_url"
                  type="url"
                  value={profileData.itch_url}
                  onChange={handleProfileChange}
                  placeholder="https://username.itch.io"
                />
              </div>

              <div>
                <label htmlFor="twitter_url">Twitter URL</label>
                <input
                  id="twitter_url"
                  name="twitter_url"
                  type="url"
                  value={profileData.twitter_url}
                  onChange={handleProfileChange}
                  placeholder="https://twitter.com/username"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="avatar_url">Avatar URL</label>
                <input
                  id="avatar_url"
                  name="avatar_url"
                  type="url"
                  value={profileData.avatar_url}
                  onChange={handleProfileChange}
                  placeholder="https://example.com/avatar.jpg"
                />
              </div>

              <div>
                <label htmlFor="banner_url">Banner URL</label>
                <input
                  id="banner_url"
                  name="banner_url"
                  type="url"
                  value={profileData.banner_url}
                  onChange={handleProfileChange}
                  placeholder="https://example.com/banner.jpg"
                />
              </div>
            </div>

            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn btn-secondary flex-1"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn btn-primary flex-1"
              >
                {isSubmitting ? "Creating..." : "Create Profile"}
              </button>
            </div>
          </form>
        )}

        <p className="text-center text-[var(--text-muted)] text-sm mt-8">
          <Link href="/" className="hover:text-[var(--accent-primary)]">
            Back to Home
          </Link>
        </p>
      </div>
    </div>
  );
}
