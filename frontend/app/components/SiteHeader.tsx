import Link from "next/link";

export default function SiteHeader() {
  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 50,
        width: "100%",
        height: "57px",
        display: "flex",
        alignItems: "center",
        paddingLeft: "24px",
        backgroundColor: "var(--bg-secondary)",
        borderBottom: "1px solid var(--bg-elevated)",
      }}
    >
      <Link
        href="/"
        style={{
          color: "var(--text-primary)",
          textDecoration: "none",
          fontSize: "1.22rem",
          fontWeight: 700,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          fontFamily: "var(--font-geist-mono), monospace",
        }}
      >
        Ludera
      </Link>
    </header>
  );
}
