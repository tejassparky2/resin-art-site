/**
 * Home hero: the Yours3D "3D Layer Y" printing itself layer by layer on a
 * glowing print bed (pure CSS — see .y3d-* in globals.css). The polygons are
 * the brand mark's own (public/brand/mark.svg), so it always matches the logo.
 */
export const Y_POLYGONS: [string, string][] = [
  ["#7E6638", "36.179,37.459 40.079,33.559 40.079,53.060 36.179,56.960"],
  ["#E6CD98", "7.763,13.500 11.663,9.600 23.921,9.600 20.021,13.500"],
  ["#7E6638", "20.021,13.500 23.921,9.600 33.950,25.201 30.050,29.101"],
  ["#E6CD98", "40.079,13.500 43.979,9.600 56.237,9.600 52.337,13.500"],
  ["#7E6638", "52.337,13.500 56.237,9.600 40.079,33.559 36.179,37.459"],
  ["#C9A96E", "7.763,13.500 20.021,13.500 22.635,17.568 37.464,17.568 40.079,13.500 52.337,13.500 49.594,17.568 10.506,17.568"],
  ["#C9A96E", "22.994,18.125 25.429,21.914 34.670,21.914 37.106,18.125 49.218,18.125 46.663,21.914 13.437,21.914 10.882,18.125"],
  ["#C9A96E", "25.787,22.471 28.223,26.260 31.877,26.260 34.312,22.471 46.287,22.471 43.732,26.260 16.368,26.260 13.813,22.471"],
  ["#C9A96E", "28.581,26.817 30.050,29.101 31.518,26.817 43.356,26.817 40.801,30.606 19.299,30.606 16.744,26.817"],
  ["#C9A96E", "40.425,31.163 37.870,34.952 22.230,34.952 19.675,31.163"],
  ["#C9A96E", "37.494,35.509 36.179,37.459 36.179,39.298 23.921,39.298 23.921,37.459 22.606,35.509"],
  ["#C9A96E", "36.179,39.855 36.179,43.643 23.921,43.643 23.921,39.855"],
  ["#C9A96E", "36.179,44.201 36.179,47.989 23.921,47.989 23.921,44.201"],
  ["#C9A96E", "36.179,48.547 36.179,52.335 23.921,52.335 23.921,48.547"],
  ["#C9A96E", "36.179,52.893 36.179,56.960 23.921,56.960 23.921,52.893"]
];

const FRONT = Y_POLYGONS.filter(([fill]) => fill.toUpperCase() === "#C9A96E").map(([, points]) => points);
const DEPTH = [3, 6, 9, 12, 15, 18];

export function PrintStage() {
  return (
    <div className="y3d-stage relative mx-auto aspect-square w-full max-w-[19rem] sm:max-w-[26rem]" aria-hidden="true">
      {/* glow + print bed */}
      <div className="absolute inset-x-0 bottom-0 h-3/4 bg-[radial-gradient(closest-side,rgb(201_169_110/0.32),transparent)]" />
      <div className="y3d-bed absolute inset-x-0 bottom-[2%] h-[62%] rounded-[40%]" />
      <div className="absolute inset-x-[18%] bottom-[14%] h-[10%] bg-[radial-gradient(closest-side,rgb(0_0_0/0.7),transparent)]" />

      {/* the print */}
      <div className="y3d-turn absolute inset-x-[16%] top-[8%] bottom-[18%]">
        <div className="y3d-extrude relative size-full">
          {/* depth: the Y's front silhouette repeated behind it, darker, like stacked print layers */}
          {DEPTH.map((z, i) => (
            <svg
              key={z}
              viewBox="6 8 52 51"
              className="y3d-build absolute inset-0 size-full"
              style={{ transform: `translateZ(${-z}px)` }}
            >
              {FRONT.map((points, j) => (
                <polygon key={j} fill={i % 2 ? "#6b5530" : "#7e6638"} points={points} />
              ))}
            </svg>
          ))}
          <svg viewBox="6 8 52 51" className="y3d-build absolute inset-0 size-full">
            {Y_POLYGONS.map(([fill, points], i) => (
              <polygon key={i} fill={fill} points={points} />
            ))}
          </svg>
          {/* print head riding up the layers */}
          <div className="y3d-head absolute inset-x-[4%] h-0">
            <div className="y3d-nozzle relative mx-auto w-14 -translate-y-full">
              <div className="mx-auto h-3 w-14 rounded-t-md bg-gradient-to-b from-[#3a3c42] to-[#1d1e21] shadow-lg" />
              <div className="mx-auto h-2 w-3 bg-gradient-to-b from-[#c9a96e] to-[#7e6638]" style={{ clipPath: "polygon(0 0,100% 0,65% 100%,35% 100%)" }} />
              <div className="mx-auto size-1.5 rounded-full bg-[#ffe7b0] shadow-[0_0_10px_3px_rgb(255_210_130/0.8)]" />
            </div>
          </div>
        </div>
      </div>

      {/* floating spec chips */}
      <div className="y3d-float absolute top-[6%] left-0 rounded-2xl border border-white/10 bg-[#1d1e22]/90 px-3 py-2 text-xs text-primary-foreground/80">
        <span className="block text-[10px] tracking-[0.18em] text-gold uppercase">Step 1</span>Your photo
      </div>
      <div className="y3d-float absolute top-[38%] right-0 rounded-2xl border border-white/10 bg-[#1d1e22]/90 px-3 py-2 text-xs text-primary-foreground/80 [animation-delay:-2s]">
        <span className="block text-[10px] tracking-[0.18em] text-gold uppercase">Step 2</span>Free 3D preview
      </div>
      <div className="y3d-float absolute bottom-[4%] left-[6%] flex items-center gap-2 rounded-full border border-white/10 bg-[#1d1e22]/90 px-3 py-1.5 text-xs text-primary-foreground/80 [animation-delay:-4s]">
        <span className="size-2 animate-pulse rounded-full bg-[#4ade80]" /> Printing in India
      </div>
    </div>
  );
}

/** Small looping print of the Y — the studio's "working on it" visual. */
export function MiniPrint({ className }: { className?: string }) {
  return (
    <div className={`y3d-stage relative ${className ?? ""}`} aria-hidden="true">
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(closest-side,rgb(201_169_110/0.35),transparent)]" />
      <div className="y3d-bed absolute inset-x-[-10%] bottom-[-6%] h-1/2 rounded-[40%]" />
      <div className="y3d-turn absolute inset-[12%]">
        <div className="relative size-full">
          <svg viewBox="6 8 52 51" className="y3d-build y3d-build-fast absolute inset-0 size-full">
            {Y_POLYGONS.map(([fill, points], i) => (
              <polygon key={i} fill={fill} points={points} />
            ))}
          </svg>
          <div className="y3d-head y3d-build-fast absolute inset-x-[10%] h-0">
            <div className="y3d-nozzle relative mx-auto w-7 -translate-y-full">
              <div className="mx-auto h-1.5 w-7 rounded-t-sm bg-[#2b2d32]" />
              <div className="mx-auto size-1 rounded-full bg-[#ffe7b0] shadow-[0_0_8px_2px_rgb(255_210_130/0.8)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
