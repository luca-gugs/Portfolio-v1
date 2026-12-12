import Link from "next/link";

import { Page } from "~/components/Page";

/** Shown for an address with no page. The dog has a look for it. */
export default function NotFound() {
  return (
    <Page
      title="Page not found · Luca Guglielmi"
      description="There is no page at this address."
    >
      <Link
        href="/"
        className="inline-flex items-center gap-[6px] text-[13px] tracking-[-0.008em] text-muted transition-colors hover:text-ink"
      >
        <span aria-hidden="true">&larr;</span>
        <span>Back</span>
      </Link>
      <h1 className="m-0 mt-[26px] text-[22px] font-bold tracking-[-0.03em]">
        Page not found
      </h1>
      <p className="mt-[14px] text-[15px] leading-[1.6] tracking-[-0.008em] text-body">
        There is no page at this address.
      </p>
    </Page>
  );
}
