'use client'

import CollectionCard from "@/app/ui/collection/collectionCard";
import {SelectionInput, TextInput} from "@/app/ui/commons/snippets";
import {useState} from "react";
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
    const t = collectionUiMessages[useLocale()];
    const collections = props.collections.map((data: PortalCollectionJsonData) => PortalCollection.toObject(data));

    const [query, setQuery] = useState("");
    const [origin, setOrigin] = useState("all");
    const collectionsList = collections.filter(collection =>
        (origin === "all" || collection.isExternal === (origin === "external")) &&
        [collection.label, collection.id, collection.description].some(value => value.toLowerCase().includes(query))
    );
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = COLLECTION_LIST_PAGE_SIZE;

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
            setCurrentPage(currentPage + 1);
        }
    }

    function handlePrevPageClick(): undefined {
        if (currentPage > 1) {
            setCurrentPage(currentPage - 1);
        }
    }

    return (
        <>
            <div className="flex flex-col gap-4 my-5 md:flex-row">
                <div className="min-w-0 flex-1 [&_label]:mb-2 [&_label]:text-sm [&_label]:font-medium [&_label]:text-gray-900 dark:[&_label]:text-white [&_input]:!py-2.5">
                    <TextInput
                        id="filter"
                        name="collection-filter"
                        type="text"
                        labelText={t.searchLabel}
                        placeHolder={t.searchPlaceholder}
                        key={"collection-filter"}
                        required={false}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                            setQuery(e.target.value.toLowerCase());
                            setCurrentPage(1);
                        }}
                    />
                </div>
                <div className="md:w-48">
                    <SelectionInput
                        id="collection-origin"
                        label={t.origin}
                        value={origin}
                        defaultValue="all"
                        defaultOptionLabel={t.allOrigins}
                        options={[
                            {value: "internal", label: t.internalOrigin},
                            {value: "external", label: t.externalOrigin},
                        ]}
                        onSelection={(e: React.ChangeEvent<HTMLSelectElement>) => {
                            setOrigin(e.target.value);
                            setCurrentPage(1);
                        }}
                    />
                </div>
                <div className="md:w-1/4">
                    <Pagination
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
