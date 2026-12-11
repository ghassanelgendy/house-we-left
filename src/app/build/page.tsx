import type { Metadata } from "next";
import { BuildStart } from "@/components/build/BuildStart";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Rebuild a house | ${APP_NAME}`,
  description:
    "Answer a few questions about the rooms and watch the floor plan of a remembered home draw itself. Kept in your browser, with no account.",
};

/** The heading and everything else follow the language switch, so they live in the client part. */
export default function BuildPage() {
  return <BuildStart />;
}
