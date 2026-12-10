"use client";

import { Loading } from "@/app/ui/commons/snippets";
import { useCallback, useEffect, useRef, useState } from "react";
import { AutoCompleteSelectedTermType } from "@/app/ui/widgets/types";
import {
  createCollection,
  getCollectionCreatorIdentities,
} from "@/app/api/actions/collections";
import { fetchOntologyOptions } from "@/app/ui/collection/ontologyOptions";
import {
  CollectionCreatorIdentity,
  PortalCollection,
  PortalOntologyOption,
  PortalTerminology,
  PortalUser,
} from "@/app/concepts";
import { useSession } from "next-auth/react";
import LoginFormWrapper from "@/app/user/login/page";
import { getUserList } from "@/app/api/actions/users";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/app/i18n";
import { collectionUiMessages } from "@/app/ui/collection/messages";
import { localizePath } from "@/app/libs/localePath";
import BulkProviderSelection from "@/app/ui/collection/bulkProviderSelection";
import TerminologyTable from "@/app/ui/collection/terminologyTable";
import { filterOptionsByProviders } from "@/app/ui/collection/terminologyOptions";
import { updateUserOrcid } from "@/app/api/auth/orcid";
import OrcidField from "@/app/ui/user/orcidField";
import {
  CollaboratorField,
  CollectionDetailsFields,
  CollectionVisibilityField,
  TerminologySelectionField,
} from "@/app/ui/collection/collectionFormFields";

type CreationMethod = "manual" | "bulk";
type ManualStep = 1 | 2 | 3;
type BulkStep = 1 | 2 | 3 | 4;

export default function NewCollection({
  debugMode = false,
}: {
  debugMode?: boolean;
}) {
  const locale = useLocale();
  const t = collectionUiMessages[locale];

  const session = useSession();

  const searchParams = useSearchParams();

  const [selectedTerminologies, setSelectedTerminologies] = useState<
    AutoCompleteSelectedTermType[]
  >([]);
  const [formIsSubmitted, setFormIsSubmited] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [selectedCollaborators, setSelectedCollaborators] = useState<string[]>(
    [],
  );
  const [creationMethod, setCreationMethod] = useState<CreationMethod>();
  const [manualStep, setManualStep] = useState<ManualStep>(1);
  const [bulkStep, setBulkStep] = useState<BulkStep>(1);
  const [ontologyOptions, setOntologyOptions] = useState<
    PortalOntologyOption[]
  >([]);
  const [ontologyOptionsLoaded, setOntologyOptionsLoaded] = useState(false);
  const [ontologyOptionsLoading, setOntologyOptionsLoading] = useState(false);
  const [ontologyOptionsFailed, setOntologyOptionsFailed] = useState(false);
  const [selectedManualTerminologies, setSelectedManualTerminologies] =
    useState<PortalOntologyOption[]>([]);
  const [selectedBulkProviders, setSelectedBulkProviders] = useState<string[]>(
    [],
  );
  const [selectedBulkTerminologies, setSelectedBulkTerminologies] = useState<
    PortalOntologyOption[]
  >([]);
  const [collectionTitle, setCollectionTitle] = useState("");
  const [collectionDescription, setCollectionDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [confirmedOrcid, setConfirmedOrcid] = useState("");
  const [accountIdentities, setAccountIdentities] = useState<
    CollectionCreatorIdentity[] | null
  >(null);
  const [creatorIdentity, setCreatorIdentity] = useState("");
  const [orcidStepComplete, setOrcidStepComplete] = useState(false);
  const [orcidLoadFailed, setOrcidLoadFailed] = useState(false);
  const [orcidLoadAttempt, setOrcidLoadAttempt] = useState(0);
  const [savingOrcid, setSavingOrcid] = useState(false);
  const [orcidSaveFailed, setOrcidSaveFailed] = useState(false);
  const needsOrcid = !orcidStepComplete;
  const ontologyRequestInFlight = useRef(false);
  const submissionInFlight = useRef(false);

  async function saveOrcid(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmedOrcid || savingOrcid) return;
    setSavingOrcid(true);
    setOrcidSaveFailed(false);
    try {
      if (!(await updateUserOrcid(confirmedOrcid))) {
        setOrcidSaveFailed(true);
        return;
      }
      await session.update();
      const identities = await getCollectionCreatorIdentities();
      if (!identities?.some(({ id }) => id === confirmedOrcid)) {
        setOrcidSaveFailed(true);
        return;
      }
      setAccountIdentities(identities);
      setCreatorIdentity(confirmedOrcid);
      setOrcidStepComplete(true);
    } catch {
      setOrcidSaveFailed(true);
    } finally {
      setSavingOrcid(false);
    }
  }

  const loadOntologyOptions = useCallback(async () => {
    if (ontologyRequestInFlight.current) {
      return;
    }
    ontologyRequestInFlight.current = true;
    setOntologyOptionsLoading(true);
    setOntologyOptionsFailed(false);
    try {
      const options = await fetchOntologyOptions();
      if (!options) {
        setOntologyOptionsFailed(true);
        return;
      }
      setOntologyOptions(options);
      setOntologyOptionsLoaded(true);
    } catch {
      setOntologyOptionsFailed(true);
    } finally {
      ontologyRequestInFlight.current = false;
      setOntologyOptionsLoading(false);
    }
  }, []);

  async function submit() {
    if (
      needsOrcid ||
      !accountIdentities?.some(({ id }) => id === creatorIdentity) ||
      submissionInFlight.current
    ) {
      return;
    }
    submissionInFlight.current = true;
    try {
      let pCollection = new PortalCollection();
      pCollection.description = collectionDescription;
      pCollection.label = collectionTitle;
      pCollection.collaborators = selectedCollaborators.map((orcid: string) => {
        const user = users.find((user) => user.orcid === orcid);
        if (!user) throw new Error("Collaborator not found");
        return { username: user.username, orcid, role: "ADMIN" };
      });
      pCollection.isPublic = isPublic;
      pCollection.terminologies = selectedTerminologies.map(
        (terminology: AutoCompleteSelectedTermType) => {
          let t = new PortalTerminology();
          t.label = terminology.label ?? "";
          t.uri = terminology.iri ?? "";
          t.source = terminology.source ?? "";
          t.type = "DATABASE";
          return t;
        },
      );

      setFormIsSubmited(true);
      setLoading(true);

      let res = await createCollection(pCollection.toJson(), creatorIdentity);
      if (!res.status) {
        submissionInFlight.current = false;
        setFormIsSubmited(false);
        setLoading(false);
        return;
      }
      if (searchParams.get("from") === "my-collections") {
        window.location.href = localizePath(
          `/collection/myCollections?created=${res.status}`,
          locale,
        );
      } else {
        window.location.href = localizePath(
          `/collection/?created=${res.status}`,
          locale,
        );
      }
    } catch {
      submissionInFlight.current = false;
      setFormIsSubmited(false);
      setLoading(false);
      return;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function onSelect(selectedList: string[], _selectedItem: string) {
    setSelectedCollaborators(selectedList);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function onRemove(selectedList: string[], _removedItem: string) {
    setSelectedCollaborators(selectedList);
  }

  function selectManualTerminologies(options: PortalOntologyOption[]) {
    setSelectedManualTerminologies(options);
    setCollectionTerminologies(options);
  }

  function selectBulkTerminologies(options: PortalOntologyOption[]) {
    setSelectedBulkTerminologies(options);
    setCollectionTerminologies(options);
  }

  function setCollectionTerminologies(options: PortalOntologyOption[]) {
    setSelectedTerminologies(
      options.map((option) => ({
        label: option.ontologyId,
        iri: option.uri,
        source: option.providerId,
      })),
    );
  }

  function goBack() {
    if (creationMethod === "manual" && manualStep > 1) {
      setManualStep((manualStep - 1) as ManualStep);
      return;
    }
    if (creationMethod === "bulk" && bulkStep > 1) {
      setBulkStep((bulkStep - 1) as BulkStep);
      return;
    }
    if (!(accountIdentities?.length === 1 && accountIdentities[0].isPrimary)) {
      setOrcidStepComplete(false);
      return;
    }
    resetCreationMethod();
  }

  function goToManualDetails() {
    setManualStep(2);
  }

  function goToBulkTerminologies() {
    const options = filterOptionsByProviders(
      ontologyOptions,
      selectedBulkProviders,
    );
    selectBulkTerminologies(options);
    setBulkStep(2);
  }

  function goToVisibility(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    const form = event.currentTarget.form;
    const description = form?.elements.namedItem(
      "collection-desc",
    ) as HTMLTextAreaElement | null;
    description?.setCustomValidity(
      collectionDescription.trim() ? "" : t.descriptionRequired,
    );
    if (form?.reportValidity()) {
      if (creationMethod === "manual") {
        setManualStep(3);
      } else {
        setBulkStep(4);
      }
    }
  }

  function resetCreationMethod() {
    setCreationMethod(undefined);
    setManualStep(1);
    setBulkStep(1);
    setSelectedTerminologies([]);
    setSelectedManualTerminologies([]);
    setSelectedBulkProviders([]);
    setSelectedBulkTerminologies([]);
  }

  function renderCreationMethodSelection() {
    return (
      <div className="mt-10">
        <p className="mb-5 text-gray-700 dark:text-gray-200">
          {t.creationIntro}
        </p>
        <p className="mb-5 text-lg font-medium text-gray-900 dark:text-white">
          {t.chooseCreationMethod}
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <button
            type="button"
            className="min-h-32 rounded-lg border-2 border-gray-300 bg-white p-6 text-left text-lg font-semibold text-gray-900 transition-colors hover:border-ts4nfdi-brand-color hover:bg-gray-50 focus:outline-none focus:ring-4 focus:ring-ts4nfdi-brand-color/30 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:border-ts4nfdi-brand-color dark:hover:bg-gray-700 dark:focus:ring-ts4nfdi-brand-color"
            onClick={() => setCreationMethod("manual")}
          >
            {t.addTerminologiesMyself}
          </button>
          <button
            type="button"
            className="min-h-32 rounded-lg border-2 border-gray-300 bg-white p-6 text-left text-lg font-semibold text-gray-900 transition-colors hover:border-ts4nfdi-brand-color hover:bg-gray-50 focus:outline-none focus:ring-4 focus:ring-ts4nfdi-brand-color/30 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:hover:border-ts4nfdi-brand-color dark:hover:bg-gray-700 dark:focus:ring-ts4nfdi-brand-color"
            onClick={() => setCreationMethod("bulk")}
          >
            {t.bulkImportTerminologies}
          </button>
        </div>
      </div>
    );
  }

  function renderBulkProviderStep() {
    return (
      <div className="form-input-group">
        <p className="mb-4 text-gray-700 dark:text-gray-200">
          {t.bulkProviderSelectionHelp}
        </p>
        {!ontologyOptionsLoaded && !ontologyOptionsFailed && (
          <div>
            <Loading />
            <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-300">
              {t.loadingTerminologies}
            </p>
          </div>
        )}
        {ontologyOptionsFailed && (
          <OntologyLoadError onRetry={loadOntologyOptions} />
        )}
        {!ontologyOptionsFailed && (
          <BulkProviderSelection
            options={ontologyOptions}
            selected={selectedBulkProviders}
            descriptions={t.providerDescriptions}
            label={t.selectProviders}
            countLabel={t.providerTerminologyCount}
            countSingularLabel={t.providerTerminologyCountSingular}
            onChange={setSelectedBulkProviders}
          />
        )}
      </div>
    );
  }

  function renderCurrentStep() {
    if (creationMethod === "manual" && manualStep === 1) {
      return (
        <TerminologySelectionField
          messages={t}
          options={ontologyOptions}
          selected={selectedManualTerminologies}
          loaded={ontologyOptionsLoaded}
          failed={ontologyOptionsFailed}
          onRetry={loadOntologyOptions}
          onChange={selectManualTerminologies}
        />
      );
    }
    if (creationMethod === "bulk" && bulkStep === 1) {
      return renderBulkProviderStep();
    }
    if (creationMethod === "bulk" && bulkStep === 2) {
      return (
        <div className="form-input-group">
          <p className="mb-4 text-gray-700 dark:text-gray-200">
            {t.bulkTerminologySelectionHelp}
          </p>
          <TerminologyTable
            editMode
            options={selectedBulkOptions}
            selected={selectedBulkTerminologies}
            searchPlaceholder={t.terminologySearchPlaceholder}
            selectAllLabel={t.selectAllTerminologies}
            terminologyIdLabel={t.terminologyId}
            providerLabel={t.provider}
            descriptionLabel={t.description}
            selectedCountLabel={t.selectedTerminologyCount}
            previousPageLabel={t.previousPage}
            nextPageLabel={t.nextPage}
            pageLabel={t.pageOf}
            noResults={t.noTerminologiesFound}
            onChange={selectBulkTerminologies}
          />
        </div>
      );
    }
    if (isDetailsStep) {
      return (
        <CollectionDetailsFields
          messages={t}
          title={collectionTitle}
          description={collectionDescription}
          onTitleChange={setCollectionTitle}
          onDescriptionChange={setCollectionDescription}
        />
      );
    }
    if (isVisibilityStep) {
      return (
        <>
          <CollectionVisibilityField
            messages={t}
            isPublic={isPublic}
            onChange={setIsPublic}
          />
          <CollaboratorField
            messages={t}
            users={users}
            selected={selectedCollaborators}
            onChange={setSelectedCollaborators}
          />
        </>
      );
    }
  }

  function renderNextAction() {
    if (creationMethod === "manual" && manualStep === 1)
      return (
        <button type="button" className="btn" onClick={goToManualDetails}>
          {t.next}
        </button>
      );
    if (creationMethod === "manual" && manualStep === 2)
      return (
        <button type="button" className="btn" onClick={goToVisibility}>
          {t.next}
        </button>
      );
    if (creationMethod === "bulk" && bulkStep === 1)
      return (
        <button
          type="button"
          className="btn disabled:cursor-not-allowed disabled:opacity-50"
          disabled={selectedBulkProviders.length === 0}
          onClick={goToBulkTerminologies}
        >
          {t.next}
        </button>
      );
    if (creationMethod === "bulk" && bulkStep === 2)
      return (
        <button type="button" className="btn" onClick={() => setBulkStep(3)}>
          {t.next}
        </button>
      );
    if (creationMethod === "bulk" && bulkStep === 3)
      return (
        <button type="button" className="btn" onClick={goToVisibility}>
          {t.next}
        </button>
      );
    return (
      <button
        type="button"
        className="btn disabled:cursor-not-allowed disabled:opacity-50"
        disabled={loading}
        onClick={() => void submit()}
      >
        {t.create}
      </button>
    );
  }

  function OntologyLoadError({ onRetry }: { onRetry: () => void }) {
    return (
      <div className="text-center" role="alert">
        <p className="text-red-700 dark:text-red-400">
          {t.terminologyLoadError}
        </p>
        <button type="button" className="btn !p-1 !text-sm" onClick={onRetry}>
          {t.retry}
        </button>
      </div>
    );
  }

  useEffect(() => {
    if (!session.data?.user.token) return;
    let cancelled = false;
    setAccountIdentities(null);
    setCreatorIdentity("");
    setConfirmedOrcid("");
    setOrcidStepComplete(false);
    setOrcidLoadFailed(false);
    setOrcidSaveFailed(false);
    getCollectionCreatorIdentities()
      .then((identities) => {
        if (cancelled) return;
        if (identities === null) {
          setOrcidLoadFailed(true);
          return;
        }
        setAccountIdentities(identities);
        if (identities.length === 1 && identities[0].isPrimary) {
          setCreatorIdentity(identities[0].id);
          setOrcidStepComplete(true);
        }
      })
      .catch(() => {
        if (!cancelled) setOrcidLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [session.data?.user.token, orcidLoadAttempt]);

  useEffect(() => {
    if (
      (!debugMode && !session.data?.user.token) ||
      ontologyOptionsLoaded ||
      ontologyOptionsLoading ||
      ontologyOptionsFailed
    ) {
      return;
    }
    loadOntologyOptions();
  }, [
    debugMode,
    loadOntologyOptions,
    ontologyOptionsFailed,
    ontologyOptionsLoaded,
    ontologyOptionsLoading,
    session.data?.user.token,
  ]);

  useEffect(() => {
    if (!(
      (creationMethod === "manual" && manualStep === 3) ||
      (creationMethod === "bulk" && bulkStep === 4)
    ))
      return;
    getUserList().then((resp) => {
      if (resp.status) {
        setUsers(resp.content);
      }
    });
  }, [bulkStep, creationMethod, manualStep]);

  const progressSteps = [
    t.creationMethodStep,
    ...(creationMethod === "bulk" ? [t.providerSelectionStep] : []),
    t.terminologySelectionStep,
    t.nameDescriptionStep,
    t.visibilityCollaboratorsStep,
  ];
  const progressStep =
    creationMethod === "manual"
      ? manualStep + 1
      : creationMethod === "bulk"
        ? bulkStep + 1
        : 1;
  const progressPercent = Math.round(
    (progressStep / progressSteps.length) * 100,
  );
  const progressWidth = (
    progressSteps.length === 5
      ? ["w-1/5", "w-2/5", "w-3/5", "w-4/5", "w-full"]
      : ["w-1/4", "w-1/2", "w-3/4", "w-full"]
  )[progressStep - 1];
  const isDetailsStep =
    (creationMethod === "manual" && manualStep === 2) ||
    (creationMethod === "bulk" && bulkStep === 3);
  const isVisibilityStep =
    (creationMethod === "manual" && manualStep === 3) ||
    (creationMethod === "bulk" && bulkStep === 4);
  const selectedBulkOptions = filterOptionsByProviders(
    ontologyOptions,
    selectedBulkProviders,
  );

  if (session.status !== "loading" && !session.data?.user.token) {
    return (
      <>
        <LoginFormWrapper />
      </>
    );
  }

  return (
    <div>
      <a
        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded text-2xl font-normal text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-ts4nfdi-brand-color dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white"
        href={localizePath(
          searchParams.get("from") === "my-collections"
            ? "/collection/myCollections/"
            : "/collection/",
          locale,
        )}
        aria-label={t.cancel}
        title={t.cancel}
      >
        <span aria-hidden="true">×</span>
      </a>
      <p className="header-2">{t.defineNew}</p>
      {needsOrcid && creationMethod && (
        <div className="form-input-group mt-10 space-y-4">
          <h2 className="header-4">{t.creatorOrcidStep}</h2>
          {orcidLoadFailed ? (
            <div role="alert">
              <p className="text-red-700 dark:text-red-300">
                {t.orcidLoadError}
              </p>
              <button
                type="button"
                className="btn"
                onClick={() => setOrcidLoadAttempt((attempt) => attempt + 1)}
              >
                {t.retry}
              </button>
            </div>
          ) : accountIdentities === null ? (
            <p role="status">{t.loadingCreatorOrcids}</p>
          ) : accountIdentities.length ? (
            <>
              <p>{t.chooseCreatorOrcid}</p>
              <label
                htmlFor="creator-identity"
                className="block text-gray-900 dark:text-white"
              >
                {t.creatorOrcidStep}
              </label>
              <select
                id="creator-identity"
                value={creatorIdentity}
                onChange={(event) => setCreatorIdentity(event.target.value)}
              >
                <option value="">{t.chooseCreatorOrcidPlaceholder}</option>
                {accountIdentities.map(({ id }) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn disabled:cursor-not-allowed disabled:opacity-50 dark:disabled:opacity-50"
                disabled={!creatorIdentity}
                onClick={() => setOrcidStepComplete(true)}
              >
                {t.next}
              </button>
            </>
          ) : (
            <form onSubmit={saveOrcid} className="space-y-4">
              <p>{t.orcidNeeded}</p>
              <fieldset disabled={savingOrcid}>
                <OrcidField
                  onConfirm={(value) => {
                    setConfirmedOrcid(value);
                    setOrcidSaveFailed(false);
                  }}
                />
              </fieldset>
              {orcidSaveFailed && (
                <p role="alert" className="text-red-700 dark:text-red-300">
                  {t.orcidUpdateUnavailable}
                </p>
              )}
              <button
                type="submit"
                className="btn disabled:cursor-not-allowed disabled:opacity-50 dark:disabled:opacity-50"
                disabled={!confirmedOrcid || savingOrcid}
              >
                {t.saveOrcidAndContinue}
              </button>
            </form>
          )}
          <button
            type="button"
            className="btn"
            disabled={savingOrcid}
            onClick={resetCreationMethod}
          >
            {t.back}
          </button>
        </div>
      )}
      {(!needsOrcid || !creationMethod) && (
        <>
          <div className="mt-8" aria-label={t.creationProgress}>
            <div className="mb-2 flex flex-col gap-1 text-sm font-medium text-gray-700 dark:text-gray-200 md:flex-row md:justify-between">
              {progressSteps.map((step, index) => (
                <span
                  key={step}
                  aria-current={index === progressStep - 1 ? "step" : undefined}
                  className={
                    index === progressStep - 1 ? "font-bold" : undefined
                  }
                >
                  {step}
                </span>
              ))}
            </div>
            <div className="h-2.5 w-full rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className={`${progressWidth} h-2.5 rounded-full bg-ts4nfdi-brand-color transition-all dark:bg-ts4nfdi-brand-color`}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                aria-valuetext={progressSteps[progressStep - 1]}
                aria-label={t.creationProgress}
              />
            </div>
          </div>
          {loading && <Loading />}
          {!creationMethod && renderCreationMethodSelection()}
          {creationMethod && !formIsSubmitted && (
            <form
              className="mt-10"
              onSubmit={(event) => event.preventDefault()}
              onKeyDown={(event) =>
                event.key === "Enter" && event.preventDefault()
              }
            >
              {renderCurrentStep()}
              <div className="flex justify-between gap-2">
                <button
                  type="button"
                  className="btn !bg-gray-200 !text-gray-900 hover:!bg-gray-300 dark:!bg-gray-600 dark:!text-white dark:hover:!bg-gray-500"
                  onClick={goBack}
                >
                  {t.back}
                </button>
                {renderNextAction()}
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
