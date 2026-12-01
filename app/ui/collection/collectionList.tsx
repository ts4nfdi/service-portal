'use client'

import CollectionCard from "@/app/ui/collection/collectionCard";
import {SelectionInput, TextInput} from "@/app/ui/commons/snippets";
import {useSearchParams} from "next/navigation";
import {PortalCollection, PortalCollectionJsonData} from "@/app/concepts";
import {Pagination} from "@/app/clientExports";
import {DownloadIcon} from "@/app/ui/commons/icons";
import { useLocale } from "@/app/i18n";
import { collectionUiMessages } from "./messages";
import Link from "next/link";


const COLLECTION_LIST_PAGE_SIZE = 5;

export default function CollectionListCmp(props: {
    collections: PortalCollectionJsonData[],
    showDownloadButton?: boolean,
    createCollectionHref?: string,
    createCollectionLabel?: string
}) {
    const locale = useLocale();
    const t = collectionUiMessages[locale];
    const collections = props.collections.map((data: PortalCollectionJsonData) => PortalCollection.toObject(data));

    const searchParams = useSearchParams();
    const query = searchParams.get("q") ?? "";
    const requestedSort = searchParams.get("sort") ?? "internal-first";
    const sort = ["internal-first", "external-first", "alphabetical", "terminology-count", "classes", "properties", "namedIndividuals", "concepts"].includes(requestedSort)
        ? requestedSort : "internal-first";
    const collectionsList = collections.filter(collection =>
        [collection.label, collection.id, collection.description].some(value => value.toLowerCase().includes(query.toLowerCase()))
    ).sort((a, b) => {
        switch (sort) {
            case "external-first":
                return Number(b.isExternal) - Number(a.isExternal);
            case "alphabetical":
                return a.label.localeCompare(b.label, locale);
            case "terminology-count":
                return b.terminologies.length - a.terminologies.length;
            case "classes":
            case "properties":
            case "namedIndividuals":
            case "concepts":
                return (b.statistics?.[sort] ?? -1) - (a.statistics?.[sort] ?? -1);
            default:
                return Number(a.isExternal) - Number(b.isExternal);
        }
    });
    const pageSize = COLLECTION_LIST_PAGE_SIZE;
    const requestedPage = Number(searchParams.get("page") ?? 1);
    const currentPage = Number.isSafeInteger(requestedPage)
        ? Math.max(1, Math.min(requestedPage, Math.ceil(collectionsList.length / pageSize))) : 1;

    function updateListUrl(params: Record<string, string>) {
        const url = new URL(window.location.href);
        for (const [key, value] of Object.entries(params)) {
            if (value) url.searchParams.set(key, value);
            else url.searchParams.delete(key);
        }
        window.history.replaceState(null, "", url);
    }

  function downloadCollectionsJsonData() {
    const publicCollections = props.collections.filter((collection) => collection.isPublic);
    const json = JSON.stringify(publicCollections, null, 2);
        const blob = new Blob([json], {type: "application/json"});
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "my-collections.json";
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    }

    function handleNextPageClick(): undefined {
        let maxPage = Math.ceil(collectionsList.length / pageSize);
        if (currentPage < maxPage) {
            updateListUrl({page: String(currentPage + 1)});
        }
    }

    function handlePrevPageClick(): undefined {
        if (currentPage > 1) {
            updateListUrl({page: currentPage === 2 ? "" : String(currentPage - 1)});
        }
    }

    return (
        <>
            <div className="flex flex-col gap-4 my-5 md:flex-row md:items-end">
                <div className="min-w-0 md:w-2/5 md:shrink-0 [&_label]:mb-2 [&_label]:text-sm [&_label]:font-medium [&_label]:text-gray-900 dark:[&_label]:text-white [&_input]:!py-2.5">
                    <TextInput
                        id="filter"
                        name="collection-filter"
                        type="text"
                        labelText={t.searchLabel}
                        placeHolder={t.searchPlaceholder}
                        key={"collection-filter"}
                        required={false}
                        value={query}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                            updateListUrl({q: e.target.value, page: ""});
                        }}
                    />
                </div>
                <div className="min-w-0 md:flex-1">
                    <SelectionInput
                        id="collection-sort"
                        label={t.sort}
                        value={sort}
                        defaultValue="internal-first"
                        defaultOptionLabel={t.sortInternalFirst}
                        options={[
                            {value: "external-first", label: t.sortExternalFirst},
                            {value: "alphabetical", label: t.sortAlphabetical},
                            {value: "terminology-count", label: t.sortTerminologyCount},
                            {value: "classes", label: t.sortClasses},
                            {value: "properties", label: t.sortProperties},
                            {value: "namedIndividuals", label: t.sortNamedIndividuals},
                            {value: "concepts", label: t.sortConcepts},
                        ]}
                        onSelection={(e: React.ChangeEvent<HTMLSelectElement>) => {
                            updateListUrl({sort: e.target.value === "internal-first" ? "" : e.target.value, page: ""});
                        }}
                    />
                </div>
                <div className="min-w-0 md:flex-1">
                    <Pagination
                        className="!mt-0"
                        size={pageSize}
                        page={currentPage}
                        objectName={t.collections}
                        total={collectionsList.length}
                        handleNextPageClick={handleNextPageClick}
                        handlePrevPageClick={handlePrevPageClick}
                    />
                </div>
            </div>
            {(props.showDownloadButton || props.createCollectionHref) &&
              <div className="mb-2 flex items-center justify-start gap-2">
                {props.showDownloadButton &&
                <button
                  aria-label={t.downloadMyPublicJson}
                  className="btn !mb-0 !me-0 !p-2 !text-sm flex items-center gap-2"
                  onClick={downloadCollectionsJsonData}
                  title={t.downloadPublicJson}
                  type="button"
                >
                  <DownloadIcon/>
                  {t.downloadMyPublic}
                </button>
                }
                {props.createCollectionHref && props.createCollectionLabel &&
                  <Link href={props.createCollectionHref} className="btn !mb-0 !me-0 !p-2 !text-sm">
                    {props.createCollectionLabel}
                  </Link>
                }
              </div>
            }
            {collectionsList.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((col: PortalCollection) => {
                return (
                        <div className="pt-5" key={col.id}>
                            <CollectionCard collection={col}/>
                        </div>
                )
            })}
            <Pagination
                size={pageSize}
                page={currentPage}
                objectName={t.collections}
                total={collectionsList.length}
                handleNextPageClick={handleNextPageClick}
                handlePrevPageClick={handlePrevPageClick}
            />

        </>
    );
}
