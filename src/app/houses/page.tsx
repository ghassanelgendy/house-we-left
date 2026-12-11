import type { Metadata } from "next";
import { HousesPage } from "@/components/auth/HousesPage";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Your houses | ${APP_NAME}`,
  description: "The houses kept in your account.",
  robots: { index: false },
};

export default function Houses() {
  return <HousesPage />;
}
