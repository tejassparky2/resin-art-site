import type { Metadata } from "next";
import { MotionCheck } from "@/components/site/motion-check";

export const metadata: Metadata = { title: "Display check", robots: { index: false, follow: false } };

export default function MotionCheckPage() {
  return <MotionCheck />;
}
