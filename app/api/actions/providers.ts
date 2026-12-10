"use server";

import { getHttpHeaderForGateway } from "@/app/libs/server_utils";
import { Source, SourcesJson } from "@/app/api/actions/types";
import {
  PortalOntologyOption,
  PortalProvider,
  PortalSourcesJsonData,
} from "@/app/concepts";
import SourcesJsonMetadata from "../../provider/provider.json";
import SourcesJsonMetadataDe from "../../provider/provider.de.json";

export async function getAllProviders(
  locale: "en" | "de" = "en",
): Promise<PortalSourcesJsonData[]> {
  try {
    let resp = await fetch(
      (process.env.GATEWAY_BASE_URL! as string) + "/config/databases",
      {
        headers: await getHttpHeaderForGateway(),
      },
    );
    if (!resp.ok) {
      return [];
    }
    let sources: Source[] = await resp.json();
    let portalSources = [];
    let extraMetadata = (
      locale === "de" ? SourcesJsonMetadataDe : (SourcesJsonMetadata as unknown)
    ) as SourcesJson;
    for (let source of sources) {
      let pdb = new PortalProvider(source);
      let registry = extraMetadata[pdb.name];
      if (pdb.name === "bioportal") {
        pdb.url = registry?.api ?? pdb.url;
      }
      pdb.description = registry?.description ?? "";
      pdb.contactUrl = registry?.contactUrl ?? "";
      pdb.title = registry?.title ?? "";
      pdb.logo = registry?.logo ?? "";
      pdb.logo_background_color = registry?.logo_background_color ?? "white";
      pdb.homePage = registry?.homepage ?? "";
      pdb.logoW = registry?.logoW ?? 0;
      pdb.logoH = registry?.logoH ?? 0;
      portalSources.push(pdb.toJson());
    }
    return portalSources;
  } catch {
    return [];
  }
}

export async function getSourcesListOfTerminologies(
  dbName: string,
): Promise<{ label: string; iri: string }[]> {
  try {
    let resp = await fetch(
      (process.env.GATEWAY_BASE_URL! as string) +
        `/artefacts?database=${dbName}&showResponseConfiguration=false`,
      {
        headers: await getHttpHeaderForGateway(),
      },
    );
    let dbAndTerminologies = await resp.json();
    let results = [];
    for (let terminology of dbAndTerminologies) {
      results.push({
        label: terminology["short_form"],
        iri: terminology["iri"],
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function getOntologyOptions(): Promise<
  PortalOntologyOption[] | null
> {
  try {
    const resp = await fetch(
      process.env.ONTOLOGY_OPTIONS_URL ??
        `${process.env.GATEWAY_BASE_URL?.replace(/\/$/, "")}/artefacts`,
      { cache: "no-store", signal: AbortSignal.timeout(60_000) },
    );
    if (!resp.ok) {
      return null;
    }
    const data = await resp.json();
    return data
      .map(
        (ontology: {
          short_form?: string | null;
          source_name?: string | null;
          descriptions?: string | string[] | null;
          iri?: string | null;
        }) => ({
          ontologyId: ontology.short_form ?? "",
          providerId: ontology.source_name ?? "",
          description: Array.isArray(ontology.descriptions)
            ? ontology.descriptions.join(" ")
            : (ontology.descriptions ?? ""),
          uri: ontology.iri ?? "",
        }),
      )
      .filter((ontology: PortalOntologyOption) => ontology.ontologyId);
  } catch {
    return null;
  }
}

export async function getListOfRegistriesFromBartoc(): Promise<any[]> {
  try {
    let resp = await fetch(
      "https://raw.githubusercontent.com/gbv/bartoc.org/main/data/registries.ndjson",
    );
    if (!resp.ok) {
      return [];
    }
    let registriesText = await resp.text();
    let registries = [];
    for (let line of registriesText.split("\n")) {
      let registry = JSON.parse(line);
      if ("API" in registry) {
        registries.push(registry);
      }
    }
    return registries;
  } catch {
    return [];
  }
}
