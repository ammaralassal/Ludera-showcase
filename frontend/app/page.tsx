import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <main className="text-center space-y-8">
        <h1 className="text-4xl">Ludera</h1>
        <p className="text-[var(--text-muted)] max-w-md">
          Discover indie games through short video clips.
          Play demos, follow developers, support creators.
        </p>

        <div className="flex flex-col gap-4 items-center">
          <Link href="/feed" className="btn btn-primary">
            Browse Games
          </Link>
          <Link href="/library" className="btn btn-secondary">
            Explore Library
          </Link>
          <Link href="/dev/create" className="btn btn-secondary">
            Create Developer Profile
          </Link>
          <Link href="/game/test" className="btn btn-secondary">
            View Game Page (Test)
          </Link>
        </div>
      </main>
    </div>
  );
}
