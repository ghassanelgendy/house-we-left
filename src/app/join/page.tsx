import type { Metadata } from "next";
import { CodeJoinPage } from "@/components/share/CodeJoinPage";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Join a house | ${APP_NAME}`,
};

export default function JoinByCodeRoute() {
  return <CodeJoinPage />;
}
