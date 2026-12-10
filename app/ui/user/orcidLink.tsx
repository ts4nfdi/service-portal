"use client";

import { useEffect, useState } from "react";
import { normalizeOrcidId, type OrcidIdentity } from "@/app/concepts/orcid";
import { useLocale } from "@/app/i18n";
import { commonMessages } from "@/app/ui/commons/messages";

const pending = new Map<string, Promise<OrcidIdentity | null>>();

export default function OrcidLink({ id }: { id: string }) {
  const orcid = normalizeOrcidId(id);
  const t = commonMessages[useLocale()];
  const [result, setResult] = useState<{
    id: string;
    identity: OrcidIdentity | null;
  } | null>(null);

  useEffect(() => {
    if (!orcid) return;
    let cancelled = false;
    if (!pending.has(orcid)) {
      pending.set(
        orcid,
        fetch(`/api/orcid/${orcid}`, { signal: AbortSignal.timeout(10000) })
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null)
          .finally(() => pending.delete(orcid)),
      );
    }
    void pending.get(orcid)!.then((identity) => {
      if (!cancelled) setResult({ id: orcid, identity });
    });
    return () => {
      cancelled = true;
    };
  }, [orcid]);

  if (!orcid) return <>{id}</>;

  return (
    <a
      href={`https://orcid.org/${orcid}`}
      target="_blank"
      rel="noopener noreferrer"
      title={orcid}
    >
      {result?.id === orcid ? (
        (result.identity?.name ?? orcid)
      ) : (
        <span role="status" className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block size-3 animate-spin rounded-full border-2 border-gray-300 border-t-gray-700 dark:border-gray-600 dark:border-t-gray-200"
          />
          <span className="sr-only">{t.loading}</span>
        </span>
      )}
      <span
        aria-hidden="true"
        className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-[#A6CE39] text-[10px] font-bold text-white dark:bg-[#A6CE39] dark:text-white"
      >
        iD
      </span>
    </a>
  );
}
