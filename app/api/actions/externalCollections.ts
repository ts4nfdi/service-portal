import "server-only";
import {unstable_cache} from "next/cache";

import {PortalCollection, PortalCollectionJsonData} from "@/app/concepts";
import {ExternalCollection, ExternalCollectionOntology, ExternalCollectionStatistics} from "./types";

async function loadExternalData<T>(url: string): Promise<T | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await fetch(url, {next: {revalidate: 3600}, signal: AbortSignal.timeout(10000)});
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (error) {
            if (attempt === 1) console.error("External collection request failed", url, error);
        }
    }
    return null;
}

const loadExternalOntologies = unstable_cache(async (url: string): Promise<ExternalCollectionOntology[]> => {
    const data = await loadExternalData<{elements: ExternalCollectionOntology[]}>(url);
    if (!data) throw new Error("External collection ontologies are unavailable");
    return data.elements.map(({ontologyId, iri, definition, description}) => ({ontologyId, iri, definition, description}));
}, ["external-collection-ontologies"], {revalidate: 3600});

export async function getExternalCollectionList(): Promise<PortalCollectionJsonData[]> {
    if (!process.env.TIB_TS_URL) return [];
    const metadata = await loadExternalData<Record<string, ExternalCollection>>(
        "https://raw.githubusercontent.com/TIBHannover/TIB-Terminology-Service-Frontend-2.0/master/src/assets/collectionsText.json"
    );
    return Promise.all(Object.values(metadata ?? {}).map(async collection => {
        const query = new URLSearchParams({schema: "collection", classification: collection.id});
        const baseUrl = process.env.TIB_TS_URL!.replace(/\/$/, "");
        const [ontologies, statistics] = await Promise.all([
            loadExternalOntologies(`${baseUrl}/ontologies?${query}&size=1000&option=COMPOSITE`).catch(error => {
                console.error("External collection ontologies failed", collection.id, error);
                return [];
            }),
            loadExternalData<ExternalCollectionStatistics>(`${baseUrl}/statsby?${query}`),
        ]);
        return PortalCollection.fromExternal(collection, ontologies, statistics ?? undefined).toJson();
    }));
}
