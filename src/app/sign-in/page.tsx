import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/AuthPage";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Sign in | ${APP_NAME}`,
  description: "Sign in or make an account to keep your house safe and share it with your family.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SignInPage({ searchParams }: Props) {
  const query = await searchParams;
  const next = typeof query.next === "string" ? query.next : undefined;
  const mode = query.mode === "sign-up" ? "sign-up" : "sign-in";
  return <AuthPage initialMode={mode} next={next} />;
}
