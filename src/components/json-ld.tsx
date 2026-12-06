import type { MarkdownPathname } from "@/lib/markdown-pages";

import { getJsonLd } from "@/lib/json-ld";

interface JsonLdProps {
  pathname: MarkdownPathname;
}

export function JsonLd({ pathname }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(getJsonLd(pathname)).replace(/</g, "\\u003c"),
      }}
    />
  );
}
