import type { Answer } from "@/lib/answer-blocks";

/**
 * Yours3D guide pages: the stand-alone answer near the top (lib/answer-blocks.ts),
 * written so a search engine or an AI answer can quote it whole.
 */
export function ShortAnswer({ answer }: { answer: Answer }) {
  return (
    <section aria-labelledby="short-answer-q" className="rounded-3xl border border-border bg-surface p-6" data-testid="short-answer">
      <p className="text-xs font-bold tracking-wide text-accent uppercase">In short</p>
      <h2 id="short-answer-q" className="mt-1 text-xl font-semibold text-balance">{answer.question}</h2>
      <p className="mt-3 text-[15px] leading-relaxed">{answer.answer}</p>
    </section>
  );
}
