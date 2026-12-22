"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { homePath } from "@/lib/i18n/locales";
import { useLocale } from "./LocaleProvider";

/** A link to the front page in the visitor's language. */
export function HomeLink(props: Omit<ComponentProps<typeof Link>, "href">) {
  const { locale } = useLocale();
  return <Link {...props} href={homePath(locale)} />;
}
