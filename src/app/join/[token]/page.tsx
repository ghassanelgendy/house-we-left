import type { Metadata } from "next";
import { JoinPage } from "@/components/share/JoinPage";
import type { JoinView } from "@/components/share/JoinPage";
import { APP_NAME } from "@/lib/brand";
import { adminBackend } from "@/lib/server/admin";
import { lookupInvite } from "@/lib/server/join";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `You are invited | ${APP_NAME}`,
  robots: { index: false, follow: false },
  // The token is in this page's URL: never send it on as a Referer (next.config.ts sets the header too).
  referrer: "no-referrer",
};

type Props = { params: Promise<{ token: string }> };

/** What the invite link opens, read on the server so the token never needs a second request. */
async function view(token: string): Promise<JoinView> {
  const admin = adminBackend();
  if (!admin) return { state: "unavailable" };
  try {
    const found = await lookupInvite(admin, token);
    if (found.state === "live" || found.state === "full") {
      return { state: found.state, houseTitle: found.houseTitle, members: found.members };
    }
    return found.state === "missing" ? { state: "missing" } : { state: found.state, houseTitle: found.houseTitle };
  } catch {
    return { state: "unavailable" };
  }
}

export default async function JoinRoute({ params }: Props) {
  const { token } = await params;
  return <JoinPage token={token} view={await view(token)} />;
}
