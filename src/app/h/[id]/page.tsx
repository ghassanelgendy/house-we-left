import type { Metadata } from "next";
import { CloudHouse } from "@/components/house/CloudHouse";
import { APP_NAME } from "@/lib/brand";
import { runtimeEnv } from "@/lib/server/env";

export const metadata: Metadata = {
  title: `A house | ${APP_NAME}`,
  robots: { index: false },
};

type Props = { params: Promise<{ id: string }> };

/** A house saved in an account, opened by its owner or by a relative who joined by link. */
export default async function CloudHousePage({ params }: Props) {
  const { id } = await params;
  return <CloudHouse houseId={id} describeEnabled={runtimeEnv("DESCRIBE_ENABLED") === "1"} />;
}
