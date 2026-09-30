import type { Metadata } from "next";
import UserProfileView from "./UserProfileView";
import { loadProfilePageData } from "./loadProfilePageData";

type PageProps = { params: Promise<{ username: string }> };

// Profiles change whenever their owner saves; never serve a stale theme.
export const dynamic = "force-dynamic";

async function loadInitial(username: string) {
  try {
    return await loadProfilePageData(username);
  } catch {
    // API unreachable from the Next server — let the client try instead.
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const data = await loadInitial(decodeURIComponent(username));
  if (!data || data === "not_found") return { title: "Ludera" };
  return {
    title: `${data.profile.display_name} (@${data.profile.username}) · Ludera`,
    description: data.profile.bio ?? undefined,
  };
}

export default async function UserProfilePage({ params }: PageProps) {
  const { username: rawUsername } = await params;
  const username = decodeURIComponent(rawUsername);
  const initial = await loadInitial(username);

  // key: remount when navigating between profiles so state re-seeds.
  return <UserProfileView key={username} username={username} initial={initial} />;
}
