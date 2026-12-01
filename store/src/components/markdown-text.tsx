import Link from "next/link";
import Markdown from "react-markdown";

/**
 * A text page's Markdown as the site shows it. No HTML from the text is drawn (react-markdown's default), and
 * `javascript:` links are dropped; a link to the site itself (/ru/catalog…) is a Next link, one elsewhere opens
 * in a new tab.
 */
export function MarkdownText({ children }: { children: string }) {
  return (
    <div className="page-prose">
      <Markdown
        components={{
          // The page's title is the only h1: a "#" in the text is a section.
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href = "", children }) =>
            href.startsWith("/") ? (
              <Link href={href}>{children}</Link>
            ) : (
              <a href={href} {...(/^https?:/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {children}
              </a>
            ),
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
