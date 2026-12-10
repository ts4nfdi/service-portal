import "server-only";

import { getOntologyOptions } from "@/app/api/actions/providers";
import type { PortalOntologyOption } from "@/app/concepts";

type OntologyOptionsCache = {
  options: PortalOntologyOption[] | null;
  pending: Promise<PortalOntologyOption[] | null> | null;
  timer?: ReturnType<typeof setInterval>;
};

const server = globalThis as typeof globalThis & {
  ontologyOptionsCache?: OntologyOptionsCache;
};
const cache = (server.ontologyOptionsCache ??= {
  options: null,
  pending: null,
});

function refreshOntologyOptions(): Promise<PortalOntologyOption[] | null> {
  if (!cache.pending) {
    if (!cache.options?.length) {
      console.log("[Terminology cache] Cache miss: fetching from the gateway");
    }
    cache.pending = getOntologyOptions()
      .then((options) => {
        if (options?.length) cache.options = options;
        return options;
      })
      .catch(() => null)
      .finally(() => {
        cache.pending = null;
      });
  }
  return cache.pending;
}

export async function getCachedOntologyOptions(): Promise<
  PortalOntologyOption[] | null
> {
  if (cache.options?.length) return cache.options;
  if (cache.pending) {
    console.log(
      "[Terminology cache] Cache miss: waiting for the pending gateway request",
    );
  }
  return refreshOntologyOptions();
}

export function startOntologyOptionsCache() {
  if (cache.timer) return;
  void refreshOntologyOptions();
  const interval = Number(process.env.ONTOLOGY_OPTIONS_REFRESH_INTERVAL_MS);
  cache.timer = setInterval(
    () => {
      void refreshOntologyOptions();
    },
    Number.isInteger(interval) && interval > 0 && interval <= 2_147_483_647
      ? interval
      : 24 * 60 * 60 * 1000,
  );
  cache.timer.unref();
}
