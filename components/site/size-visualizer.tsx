"use client";

/**
 * "How big is it?" — the chosen size as a little figurine standing on its
 * free display base, next to a phone, all drawn to scale, with the other
 * sizes marked on a ruler. Figure heights come from the size labels
 * ("Small · 13 cm"); the base adds 3–4 cm. If a product's sizes don't say
 * cm, nothing is shown rather than guessing.
 */
/** Reference phone: iPhone 17 Pro Max — 163.4 × 78.0 mm (Apple spec, via Wikipedia). */
const PHONE_NAME = "iPhone 17 Pro Max";
const PHONE_CM = 16.3;
const PHONE_W_CM = 7.8;
/** Every figurine comes on a free display base this tall (cm). */
export const BASE_MIN_CM = 3;
export const BASE_MAX_CM = 4;
const BASE_DRAW_CM = (BASE_MIN_CM + BASE_MAX_CM) / 2;
const BOX_PX = 150;

export function parseCm(label: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s*cm\b/i.exec(label);
  const cm = m ? Number(m[1]) : NaN;
  return cm > 0 && cm < 200 ? cm : null;
}

export function SizeVisualizer({ sizes, selectedId, sparky = false }: { sizes: { id: string; label: string }[]; selectedId: string; sparky?: boolean }) {
  const parsed = sizes.flatMap((s) => {
    const cm = parseCm(s.label);
    return cm ? [{ id: s.id, label: s.label, cm }] : [];
  });
  if (!parsed.length) return null;
  const selected = parsed.find((s) => s.id === selectedId) ?? parsed[0];
  const figMax = Math.max(...parsed.map((s) => s.cm));
  const tallest = Math.max(PHONE_CM, figMax + BASE_MAX_CM);
  const px = BOX_PX / tallest;
  const total = (cm: number) => `${cm + BASE_MIN_CM}–${cm + BASE_MAX_CM}`;

  return (
    <div className="mt-4 rounded-2xl border border-border bg-surface p-4" data-testid="size-visualizer">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{sparky ? "Size check" : "How big is it?"}</p>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">≈{total(selected.cm)} cm</span> {sparky ? "tall including the base" : "tall on its base"}
        </p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {sparky ? (
          <>The figure is {selected.cm} cm, standing on a <span className="font-semibold text-mint">{BASE_MIN_CM}–{BASE_MAX_CM} cm name base (included)</span></>
        ) : (
          <>{selected.cm} cm figurine + <span className="font-semibold text-mint">free {BASE_MIN_CM}–{BASE_MAX_CM} cm display base</span></>
        )}
      </p>
      <div className="mt-3 flex items-end justify-center gap-10">
        {/* the phone, for scale */}
        <div className="flex flex-col items-center">
          <div
            aria-hidden="true"
            className="relative rounded-[12px] border-[3px] border-[#2b2c30] bg-gradient-to-b from-[#3a3c42] via-[#1d1e22] to-[#111214] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]"
            style={{ height: PHONE_CM * px, width: PHONE_W_CM * px }}
          >
            <span className="absolute top-1.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-black" />
          </div>
          <span className="mt-1.5 border-t-2 border-foreground/15 pt-1 text-[10px] whitespace-nowrap text-muted-foreground">{PHONE_NAME} · {PHONE_CM} cm</span>
        </div>

        {/* the figurine, scaled to the chosen size, with every size on a ruler */}
        <div className="flex flex-col items-center">
          <div className="relative" style={{ height: (figMax + BASE_DRAW_CM) * px, width: 100 }}>
            {parsed.map((s) => (
              <div
                key={s.id}
                aria-hidden="true"
                className={`absolute inset-x-0 border-t border-dashed transition-colors ${s.id === selected.id ? "border-accent" : "border-foreground/15"}`}
                style={{ bottom: (s.cm + BASE_DRAW_CM) * px }}
              >
                <span className={`absolute -top-2 right-0 translate-x-full pl-1 text-[10px] font-semibold whitespace-nowrap ${s.id === selected.id ? "text-accent" : "text-muted-foreground"}`}>
                  {total(s.cm)}
                </span>
              </div>
            ))}
            {/* the figurine, scaled to the chosen size, standing on the base */}
            <div
              className="absolute left-1/2 origin-bottom transition-transform duration-500 ease-[cubic-bezier(0.2,1.3,0.4,1)]"
              style={{ bottom: BASE_DRAW_CM * px, height: figMax * px, transform: `translateX(-50%) scale(${selected.cm / figMax})` }}
            >
              <svg viewBox="-6 3 72 86" className="h-full w-auto overflow-visible" role="img" aria-label={`A ${selected.cm} cm figurine on a ${BASE_MIN_CM}–${BASE_MAX_CM} cm base, next to an ${PHONE_NAME} (${PHONE_CM} cm)`}>
                <defs>
                  <linearGradient id="sv-gold" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#f0dcae" />
                    <stop offset="0.55" stopColor="#c9a96e" />
                    <stop offset="1" stopColor="#7e6638" />
                  </linearGradient>
                </defs>
                <rect x="19" y="62" width="9" height="27" rx="4" fill="url(#sv-gold)" />
                <rect x="32" y="62" width="9" height="27" rx="4" fill="url(#sv-gold)" />
                {/* left arm down, right arm up waving hi */}
                <g transform="rotate(14 15 42)">
                  <rect x="9" y="40" width="8" height="24" rx="4" fill="url(#sv-gold)" />
                  <circle cx="13" cy="64" r="4.6" fill="url(#sv-gold)" />
                </g>
                <g className="y3d-hi">
                  <rect x="43" y="18" width="8" height="25" rx="4" fill="url(#sv-gold)" transform="rotate(22 47 42)" />
                  <circle cx="56" cy="20" r="4.8" fill="url(#sv-gold)" />
                </g>
                <rect x="13" y="38" width="34" height="30" rx="12" fill="url(#sv-gold)" />
                <circle cx="30" cy="22" r="19" fill="url(#sv-gold)" />
                <circle cx="24" cy="23" r="2.2" fill="#3a2a14" />
                <circle cx="36" cy="23" r="2.2" fill="#3a2a14" />
                <path d="M25 30 q5 4 10 0" stroke="#3a2a14" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              </svg>
            </div>
            {/* the free name base */}
            <div
              aria-hidden="true"
              className="absolute inset-x-1 bottom-0 flex items-center justify-center rounded-[5px] bg-gradient-to-b from-[#2b2c30] to-[#0b0c0e] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
              style={{ height: BASE_DRAW_CM * px }}
            >
              <span className="text-[9px] font-bold tracking-wide text-white">YOUR NAME ❤️</span>
            </div>
          </div>
          <span className="mt-1.5 w-full border-t-2 border-foreground/15 pt-1 text-center text-[10px] whitespace-nowrap text-muted-foreground">
            {selected.label.split("·")[0].trim()} + free base
          </span>
        </div>
      </div>
    </div>
  );
}
