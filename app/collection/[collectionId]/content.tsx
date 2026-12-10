"use client";

import { Modal, ModalButton } from "@/app/ui/commons/modal";
import { DownloadIcon, EditIcon, TrashIcon } from "@/app/ui/commons/icons";
import { WarningAlert } from "@/app/ui/commons/snippets";
import { deleteCollection } from "@/app/api/actions/collections";
import { CopyToClipboard } from "@/app/clientExports";
import {
  PortalCollection,
  PortalOntologyOption,
  PortalTerminology,
  PortalCollectionJsonData,
} from "@/app/concepts";
import { useSession } from "next-auth/react";
import TerminologyInfoModal from "@/app/ui/collection/terminologyInfoModal";
import { useLocale } from "@/app/i18n";
import { collectionUiMessages } from "@/app/ui/collection/messages";
import { localizePath } from "@/app/libs/localePath";
import TerminologyTable from "@/app/ui/collection/terminologyTable";
import CollectionStatistics from "@/app/ui/collection/collectionStatistics";
import { normalizeOrcidId } from "@/app/concepts/orcid";
import OrcidLink from "@/app/ui/user/orcidLink";

export default function CollectionContentCmp(props: {
  collection: PortalCollectionJsonData;
}) {
  const locale = useLocale();
  const t = collectionUiMessages[locale];
  const session = useSession();
  const collection = PortalCollection.toObject(props.collection);
  const canManage = collection.canManage(
    session?.data?.user?.username,
    session?.data?.user?.orcid,
  );
  const creatorIdentity = collection.creatorIdentity();
  const creatorOrcid = normalizeOrcidId(collection.creator);

  const terminologyOptions: PortalOntologyOption[] =
    collection.terminologies.map((terminology) => ({
      ontologyId: terminology.label,
      providerId: terminology.source,
      description: "",
      uri: terminology.uri,
    }));

  function renderTerminology(option: PortalOntologyOption) {
    const terminology = new PortalTerminology();
    terminology.label = option.ontologyId;
    terminology.source = option.providerId;
    terminology.uri = option.uri;
    terminology.type = "DATABASE";
    return (
      <TerminologyInfoModal
        collectionId={props.collection.id}
        terminology={terminology}
        showSource={false}
      />
    );
  }

  function downloadCollectionJsonData() {
    const json = JSON.stringify(collection.toJson(), null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const filenameBase =
      props.collection.label || props.collection.id || "collection";

    link.href = url;
    link.download = `${filenameBase.replace(/[^a-z0-9-_]+/gi, "-")}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <div className="mb-4 flex flex-row flex-wrap items-center gap-2">
        <p className="text-3xl font-bold inline-block">
          {props.collection.label}
        </p>
        <span
          className="badge inline-block bg-black !text-white !font-bold px-1 py-1 dark:!bg-white dark:!text-black"
          title={t.visibility}
          aria-label={t.visibility}
        >
          {props.collection.isPublic ? t.publicLower : t.private}
        </span>
        <button
          aria-label={t.downloadCollectionJson}
          className="!bg-transparent p-0"
          onClick={downloadCollectionJsonData}
          title={t.downloadCollectionJson}
          type="button"
        >
          <DownloadIcon />
        </button>
      </div>
      <div className="grid grid-cols-10" key={"collection-card-header"}>
        <div className="col-span-9 flex flex-col flex-wrap gap-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4 break-words rounded border border-gray-300 bg-gray-100 p-3 dark:border-gray-600 dark:bg-gray-700">
              <div key={"collection-id-and-copy"} id="collection-id">
                <p className="font-bold">Collection ID:</p>
                <p key={"collection-id"} className="inline-block  text-sm">
                  {collection.collectionID}
                </p>
                <CopyToClipboard
                  small
                  textToCopy={collection.collectionID}
                  key={"copy"}
                />
              </div>
              <div key={"label-and-copy"} id="collection-id">
                <p className="font-bold">uuid:</p>
                <p key={"collection-id"} className="inline-block  text-sm">
                  {props.collection.id}
                </p>
                <CopyToClipboard
                  small
                  textToCopy={props.collection.id!}
                  key={"copy"}
                />
              </div>
              <div key={"collection-creator"}>
                <p className="font-bold">{t.createdBy}</p>
                <p className="flex items-center text-sm">
                  {creatorOrcid ? (
                    <OrcidLink id={creatorOrcid} />
                  ) : creatorIdentity.url ? (
                    <a
                      href={creatorIdentity.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {creatorIdentity.id}
                    </a>
                  ) : (
                    creatorIdentity.id
                  )}
                  {creatorOrcid && (
                    <CopyToClipboard small textToCopy={creatorOrcid} />
                  )}
                </p>
              </div>
              <div key={"collection-collaborators"}>
                <p className="font-bold">{t.collaborators}</p>
                <p className="text-sm">
                  {collection.collaborators.length
                    ? collection.collaborators.map((user, index) => (
                        <span key={user.username}>
                          {index > 0 && ", "}
                          {user.orcid ? (
                            <>
                              <OrcidLink id={user.orcid} />
                              <CopyToClipboard small textToCopy={user.orcid} />
                            </>
                          ) : (
                            `${user.username} (${t.noOrcidId})`
                          )}
                        </span>
                      ))
                    : t.none}
                </p>
              </div>
            </div>
            <CollectionStatistics statistics={collection.statistics} />
          </div>
          {props.collection.description && (
            <p
              key={"collection-desc"}
              className="bg-gray-100 p-4 dark:bg-gray-700 dark:!text-white"
            >
              {props.collection.description}
            </p>
          )}
          <div key={"collection-terminologies"}>
            <p className="mb-3 font-bold">{t.terminologies}</p>
            <TerminologyTable
              options={terminologyOptions}
              searchPlaceholder={t.terminologySearchPlaceholder}
              terminologyIdLabel={t.terminologyId}
              providerLabel={t.provider}
              descriptionLabel={t.description}
              previousPageLabel={t.previousPage}
              nextPageLabel={t.nextPage}
              pageLabel={t.pageOf}
              noResults={t.noTerminologiesFound}
              renderTerminology={renderTerminology}
            />
          </div>
        </div>
        <div
          className="col-span-1 flex flex-col flex-wrap items-end gap-2"
          key={"collection-actions"}
        >
          {canManage && (
            <>
              <ModalButton
                label={<TrashIcon />}
                targetModalId={"delete-collection-conf-" + props.collection.id}
                classNames="!bg-transparent !p-0 !text-white"
              />
              <a
                className="!bg-transparent text-end p-0"
                href={localizePath(
                  `/collection/edit/${props.collection.id}`,
                  locale,
                )}
                key={"edit-collection"}
              >
                <EditIcon />
              </a>
            </>
          )}
        </div>
      </div>
      {canManage && (
        <Modal
          id={"delete-collection-conf-" + props.collection.id}
          title={t.deleteCollection + props.collection.label}
          content={<WarningAlert message={t.deleteWarning} />}
          actionBtn
          actionBtnLabel={t.confirmDelete}
          actionBtnCallback={async () => {
            let resp = await deleteCollection(props.collection.id!);
            window.location.href = localizePath(
              `/collection/myCollections?deleted=${resp.status}`,
              locale,
            );
          }}
        />
      )}
    </>
  );
}
