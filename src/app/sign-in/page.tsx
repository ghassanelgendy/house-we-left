import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/AuthPage";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Sign in | ${APP_NAME}`,
  description: "Sign in or make an account to keep your house safe and share it with your family.",
};

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <AuthPage />
    </Suspense>
  );
}
