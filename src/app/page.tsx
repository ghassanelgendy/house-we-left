import { APP_NAME, TAGLINE } from "@/lib/brand";

export default function Home() {
  return (
    <main style={{ padding: "var(--margin)" }}>
      <h1 style={{ fontSize: "var(--step-head)" }}>{APP_NAME}</h1>
      <p style={{ marginTop: 24, maxWidth: "46ch" }}>{TAGLINE}</p>
    </main>
  );
}
