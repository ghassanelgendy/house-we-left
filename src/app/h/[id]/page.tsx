import type { Metadata } from "next";
import { HouseScreen } from "@/components/house/HouseScreen";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `A house | ${APP_NAME}`,
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

/** A house saved in an account, opened by its owner or by a relative who joined by link. */
export default async function CloudHousePage({ params }: Props) {
  const { id } = await params;
  return <HouseScreen houseId={id} mode="cloud" />;
}
