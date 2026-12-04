import { getJsonLd } from "@/lib/json-ld";

interface JsonLdProps {
  pathname: string;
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
