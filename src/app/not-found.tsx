import type { Metadata } from "next";
import { NotFoundView } from "@/components/keep/NotFoundView";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: `Page not found | ${APP_NAME}` };

export default function NotFound() {
  return <NotFoundView />;
}
