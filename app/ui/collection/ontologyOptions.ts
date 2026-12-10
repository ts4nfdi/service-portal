"use client";

import type { PortalOntologyOption } from "@/app/concepts";

export async function fetchOntologyOptions(): Promise<
  PortalOntologyOption[] | null
> {
  try {
    const response = await fetch("/api/ontology-options", {
      cache: "no-store",
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
