/** Structured data for search engines, as the API builds it. `<` is escaped so the text cannot close the script. */
export function JsonLd({ data }: { data: unknown }) {
  if (!data) return null;

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
