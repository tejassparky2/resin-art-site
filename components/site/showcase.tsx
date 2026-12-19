import { ArrowRight } from "lucide-react";
import type { ShowcaseSet } from "@/lib/showcase";
import { cn } from "@/lib/utils";

/**
 * Photo → design → finished print, side by side. The third column is always
 * a real photo of the real print (see lib/showcase.ts), and says so.
 */
export function Showcase({ sets, heading = "Real results: your photo, the design, the finished print", compact = false, className }: {
  sets: ShowcaseSet[];
  heading?: string;
  compact?: boolean;
  className?: string;
}) {
  if (!sets.length) return null;
  return (
    <section className={cn("space-y-5", className)} data-testid="showcase" aria-labelledby="showcase-heading">
      <div>
        <h2 id="showcase-heading" className={compact ? "text-lg font-semibold" : "text-2xl font-semibold"}>{heading}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Every &ldquo;finished print&rdquo; picture below is a real photo of a real piece from our Bengaluru studio, not a render.
        </p>
      </div>
      <div className="grid gap-5">
        {sets.map((s) => {
          const printAlt = `${s.title}: real photo of the finished 3D printed miniature statue, made in Bengaluru`;
          if (!s.photo || !s.design) {
            // Print only: the photo beside its caption.
            return (
              <figure key={s.id} className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)] sm:flex-row sm:items-center">
                <div className={cn("w-full shrink-0", s.printSize ? "sm:w-72" : "sm:w-56")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.print} alt={printAlt} loading="lazy" decoding="async" width={s.printSize?.[0] ?? 720} height={s.printSize?.[1] ?? 900} className={cn("w-full rounded-2xl bg-white", s.printSize ? "h-auto" : "aspect-[4/5] object-cover")} />
                  <p className="mt-1.5 text-center text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Finished print (real photo)</p>
                </div>
                <figcaption className="text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">{s.title}.</span> {s.caption}
                </figcaption>
              </figure>
            );
          }
          const stages = [
            { label: "Your photo", src: s.photo, alt: `Customer's original photo used for the ${s.title}` },
            { label: "Design preview", src: s.design, alt: `Approved 3D design preview for the ${s.title}` },
            { label: "Finished print (real photo)", src: s.print, alt: printAlt },
          ];
          return (
            <figure key={s.id} className="rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]">
              <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start gap-1.5 sm:gap-3">
                {stages.map((st, i) => (
                  <div key={st.label} className="contents">
                    {i > 0 && <ArrowRight className="mt-[45%] size-4 shrink-0 text-accent sm:size-5" aria-hidden="true" />}
                    <div className="min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={st.src} alt={st.alt} loading="lazy" decoding="async" width={720} height={1181} className="aspect-[3/4] w-full rounded-2xl bg-white object-cover" />
                      <p className="mt-1.5 text-center text-[10px] font-semibold tracking-wide text-muted-foreground uppercase sm:text-[11px]">{st.label}</p>
                    </div>
                  </div>
                ))}
              </div>
              <figcaption className="mt-3 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{s.title}.</span> {s.caption}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
