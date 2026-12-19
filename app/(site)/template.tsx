import { MotionRuntime } from "@/components/site/motion-runtime";
import { PageFade } from "@/components/site/page-fade";

/** Re-mounts on every navigation, so each page you move to fades in (opacity
 * only: a transform here would break position: fixed bars inside pages) and
 * its scroll motion is wired up afresh. The first page of a visit is not
 * faded on Yours3D, so its main photo paints straight away (see PageFade). */
export default function SiteTemplate({ children }: { children: React.ReactNode }) {
  return (
    <PageFade>
      {children}
      <MotionRuntime />
    </PageFade>
  );
}
