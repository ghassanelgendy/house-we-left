import type { Metadata } from "next";
import { LocalHouse } from "@/components/build/LocalHouse";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Your house | ${APP_NAME}`,
  // The house lives in one visitor's browser; there is nothing here for a search engine.
  robots: { index: false },
};

export default async function LocalHousePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LocalHouse houseId={id} />;
}
