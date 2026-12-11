import type { Metadata } from "next";
import { HouseScreen } from "@/components/house/HouseScreen";
import { demoDescription, demoModelOutput } from "@/demo/description";
import {
  DEMO_HOUSE_ID, demoArabicNames, demoHouse, demoMemberNamesAr, demoPinTextAr, demoTitleAr,
} from "@/demo/house";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: `${demoHouse.title}, an example house | ${APP_NAME}`,
  description:
    "Walk through an invented example house room by room and read what each relative remembers there. Nothing to sign up for.",
};

/**
 * The heading (the house title) and the sentence saying the house is
 * invented are rendered by HouseScreen on the server from `initialTitle`,
 * so they follow the language switch like the rest of the screen.
 */
export default function DemoPage() {
  return (
    <HouseScreen
      houseId={DEMO_HOUSE_ID}
      mode="demo"
      initialTitle={demoHouse.title}
      localize={{
        title: demoTitleAr,
        roomName: demoArabicNames,
        memberName: demoMemberNamesAr,
        pinText: demoPinTextAr,
      }}
      replay={{ description: demoDescription, graph: demoModelOutput, speakerId: "aida" }}
    />
  );
}
