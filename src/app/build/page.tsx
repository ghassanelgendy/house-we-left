import type { Metadata } from "next";
import { connection } from "next/server";
import { BuildStart } from "@/components/build/BuildStart";
import { APP_NAME } from "@/lib/brand";
import { runtimeEnv } from "@/lib/server/env";

export const metadata: Metadata = {
  title: `Rebuild a house | ${APP_NAME}`,
  description:
    "Answer a few questions about the rooms and watch the floor plan of a remembered home draw itself. Kept in your browser, with no account.",
};

/**
 * The heading and everything else follow the language switch, so they live
 * in the client part. DESCRIBE_ENABLED is read per request (not baked in at
 * build time), so switching describing on or off needs no rebuild.
 */
export default async function BuildPage() {
  await connection();
  return <BuildStart describeEnabled={runtimeEnv("DESCRIBE_ENABLED") === "1"} />;
}
