import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPolicies } from "@/lib/data/site";
import { policyTitle, type PolicySlug } from "@/lib/policies";

const prose =
  "space-y-4 leading-relaxed text-muted-foreground [&_a]:text-primary [&_a]:underline [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_h3]:font-semibold [&_h3]:text-foreground [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1";

/** A published policy page (Terms / Refunds / Shipping). 404 until published. */
export async function PolicyView({ slug }: { slug: PolicySlug }) {
  const page = (await getPolicies())[slug];
  if (!page.published || !page.body.trim()) notFound();
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-extrabold">{policyTitle(slug)}</h1>
      {page.updatedAt && (
        <p className="mt-2 text-sm text-muted-foreground">
          Last updated {new Date(page.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}
        </p>
      )}
      <div className={`mt-8 ${prose}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => <h2>{children}</h2>,
            a: ({ href, children }) => (
              <a href={href} target={href?.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">
                {children}
              </a>
            ),
            img: () => null,
          }}
        >
          {page.body}
        </ReactMarkdown>
      </div>
    </article>
  );
}
