import {
  expect,
  type APIRequestContext,
  type Page,
  test,
  type TestInfo,
} from "@playwright/test";
import { MOCK_GATEWAY_BASE_URL } from "./mockGateway";
import {
  acceptTrackingConsent,
  authenticateTestUser,
  TEST_ORCID,
  TEST_ROR,
} from "./libs";

const BASE_URL = `http://localhost:${process.env.PLAYWRIGHT_TEST_PORT ?? "3000"}`;
async function openNewCollection(page: Page) {
  await acceptTrackingConsent(page);
  await page.goto(`${BASE_URL}/collection/new`);
  await expect(
    page.getByText("Define your new collection", { exact: true }),
  ).toBeVisible();
}

async function chooseManual(page: Page) {
  await page
    .getByRole("button", { name: "I want to add terminologies myself" })
    .click();
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "50",
  );
  await expect(page.getByPlaceholder("Search terminologies ...")).toBeVisible();
}

async function getCreatedCollection(request: APIRequestContext, label: string) {
  const response = await request.get(
    `${MOCK_GATEWAY_BASE_URL}/__test__/created-collection?label=${encodeURIComponent(label)}`,
  );
  return response.json();
}

test.describe("Collection creation", () => {
  test.beforeEach(async ({ page }) => {
    await authenticateTestUser(page, BASE_URL);
  });

  test("creation starts with method choices and enters bulk provider selection", async ({
    page,
  }) => {
    await openNewCollection(page);

    await expect(
      page.getByText(
        "A terminology collection groups terminologies for a specific purpose or context.",
      ),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "I want to bulk import terminologies from provider(s)",
      })
      .click();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "40",
    );
    await expect(
      page.getByText("Select providers", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Select one or more providers to import terminologies from. The count shows how many terminologies each provider offers.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Next", exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
  });

  test("bulk creation selects providers, filters the terminology table, and submits selected records", async ({
    page,
    request,
  }, testInfo: TestInfo) => {
    const collectionLabel = `${testInfo.project.name}-bulk-selection`;
    await openNewCollection(page);
    await page
      .getByRole("button", {
        name: "I want to bulk import terminologies from provider(s)",
      })
      .click();

    const next = page.getByRole("button", { name: "Next", exact: true });
    await expect(next).toBeDisabled();
    await expect(page.getByText("tib", { exact: true })).toBeVisible();
    await expect(
      page.getByText("2 terminologies", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Terminologies spanning science, engineering, architecture, and technology.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByText("ebi", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /ebi/ }).locator(".."),
    ).toContainText("1 terminology");
    await page.getByRole("checkbox", { name: "tib" }).check();
    await page.getByRole("checkbox", { name: "ebi" }).check();
    await expect(next).toBeEnabled();
    await next.click();

    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "60",
    );
    const table = page.getByRole("table");
    await expect(table.getByRole("row")).toHaveCount(4);
    await expect(
      page.getByText("3 of 3 terminologies selected", { exact: true }),
    ).toBeVisible();
    await expect(
      table.getByRole("checkbox", { name: "alpha (tib)" }),
    ).toBeChecked();
    await expect(
      table.getByRole("checkbox", { name: "beta (tib)" }),
    ).toBeChecked();
    await expect(
      table.getByRole("checkbox", { name: "gamma (ebi)" }),
    ).toBeChecked();

    const terminologySearch = page.getByPlaceholder("Search terminologies ...");
    await terminologySearch.fill("beta");
    await table.getByRole("checkbox", { name: "beta (tib)" }).uncheck();
    await expect(
      page.getByText("2 of 3 terminologies selected", { exact: true }),
    ).toBeVisible();
    await terminologySearch.fill("alpha");
    const selectAll = table.getByRole("checkbox", {
      name: "Select or clear all matching terminologies",
    });
    await selectAll.uncheck();
    await expect(
      page.getByText("1 of 3 terminologies selected", { exact: true }),
    ).toBeVisible();
    await selectAll.check();
    await expect(
      page.getByText("2 of 3 terminologies selected", { exact: true }),
    ).toBeVisible();
    await terminologySearch.fill("");
    await next.click();

    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "80",
    );
    await page.getByLabel("Collection Title").fill(collectionLabel);
    await page.getByLabel("Description").fill("Bulk collection description");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    await expect(page.getByText("private", { exact: true })).toHaveClass(
      /font-semibold/,
    );
    await page
      .getByRole("button", { name: "Create" })
      .click({ noWaitAfter: true });

    await expect
      .poll(async () => {
        const collection = await getCreatedCollection(request, collectionLabel);
        return collection?.terminologies?.length ?? 0;
      })
      .toBe(2);
    const createdCollection = await getCreatedCollection(
      request,
      collectionLabel,
    );
    expect(createdCollection).toMatchObject({
      label: collectionLabel,
      description: "Bulk collection description",
      isPublic: false,
    });
    expect(createdCollection.terminologies).toEqual(
      expect.arrayContaining([
        {
          label: "alpha",
          source: "tib",
          uri: "https://example.test/alpha",
          type: "DATABASE",
        },
        {
          label: "gamma",
          source: "ebi",
          uri: "https://example.test/gamma",
          type: "DATABASE",
        },
      ]),
    );
  });

  test("manual creation supports local search, provider filtering, clear, and outside close", async ({
    page,
  }) => {
    await openNewCollection(page);
    await chooseManual(page);

    const providerButton = page.locator("#provider-filter-button");
    const search = page.getByPlaceholder("Search terminologies ...");
    await providerButton.click();
    await expect(page.getByRole("checkbox", { name: "tib" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "ebi" })).toBeVisible();
    await expect(
      page.getByText(
        "Terminologies spanning science, engineering, architecture, and technology.",
      ),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: "tib" }).check();
    await expect(providerButton).toContainText("tib");
    await expect(providerButton).not.toContainText("All providers");
    await page.getByText("Define your new collection", { exact: true }).click();
    await search.fill("gamma");
    await expect(
      page.getByText("No terminologies found.", { exact: true }),
    ).toBeVisible();
    await providerButton.click();
    await page.getByRole("checkbox", { name: "ebi" }).check();
    await expect(providerButton).toContainText("tib and +1");
    await page.getByText("Define your new collection", { exact: true }).click();
    await search.fill("gamma");
    await expect(page.getByText("gamma(ebi)", { exact: true })).toBeVisible();
    await page.getByText("Define your new collection", { exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "tib" })).toBeHidden();

    await providerButton.click();
    await page.getByRole("button", { name: "Clear selection" }).click();
    await expect(providerButton).toContainText("All providers");

    await search.fill("alpha");
    await expect(page.getByText("alpha(tib)", { exact: true })).toBeVisible();
    await page.getByText("Define your new collection", { exact: true }).click();
    await expect(page.getByText("alpha(tib)", { exact: true })).toBeHidden();
    await search.focus();
    await expect(page.getByText("alpha(tib)", { exact: true })).toBeVisible();
    await page.getByText("alpha(tib)", { exact: true }).click();
    await expect(
      page.getByRole("button", { name: /Remove terminology alpha \(tib\)/ }),
    ).toBeVisible();
  });

  test("manual creation sends the exact provider source", async ({
    page,
    request,
  }, testInfo: TestInfo) => {
    const collectionLabel = `${testInfo.project.name}-manual-provider-source`;
    await openNewCollection(page);
    await chooseManual(page);

    const search = page.getByPlaceholder("Search terminologies ...");
    await search.fill("gamma");
    await page.getByText("gamma(ebi)", { exact: true }).click();
    await search.press("Escape");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "75",
    );
    await page.getByLabel("Collection Title").fill(collectionLabel);
    await page
      .getByLabel("Description")
      .fill("Description for manual test collection");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    await expect(page.getByText("private", { exact: true })).toHaveClass(
      /font-semibold/,
    );
    await expect(page.getByText("Public", { exact: true })).not.toHaveClass(
      /font-semibold/,
    );
    await page.getByLabel("Public").check({ force: true });
    await expect(page.getByText("Public", { exact: true })).toHaveClass(
      /font-semibold/,
    );
    await expect(page.getByText("private", { exact: true })).not.toHaveClass(
      /font-semibold/,
    );
    await page
      .getByRole("button", { name: "Create" })
      .click({ noWaitAfter: true });

    await expect
      .poll(() => getCreatedCollection(request, collectionLabel))
      .toMatchObject({
        label: collectionLabel,
        description: "Description for manual test collection",
        isPublic: true,
        terminologies: [
          { label: "gamma", source: "ebi", uri: "https://example.test/gamma" },
        ],
      });
  });

  test("manual creation allows zero terminologies and Back resets the method", async ({
    page,
    request,
  }, testInfo: TestInfo) => {
    const collectionLabel = `${testInfo.project.name}-manual-empty`;
    await openNewCollection(page);
    await chooseManual(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByLabel("Collection Title")).toBeVisible();
    await page.getByLabel("Collection Title").fill(collectionLabel);
    await page
      .getByLabel("Description")
      .fill("Collection without initial terminologies");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page
      .getByRole("button", { name: "Create" })
      .click({ noWaitAfter: true });
    await expect
      .poll(() => getCreatedCollection(request, collectionLabel))
      .toMatchObject({
        label: collectionLabel,
        terminologies: [],
      });

    await page.waitForURL(`${BASE_URL}/collection?created=true`);
    await page.goto(`${BASE_URL}/collection/new`);
    await chooseManual(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(
      page.getByPlaceholder("Search terminologies ..."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(
      page.getByRole("button", { name: "I want to add terminologies myself" }),
    ).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
  });

  test("creation choices stay visible while session, identities and terminologies load in the background", async ({
    page,
  }) => {
    let releaseSession!: () => void;
    let releaseIdentities!: () => void;
    let releaseTerminologies!: () => void;
    const sessionReady = new Promise<void>((resolve) => {
      releaseSession = resolve;
    });
    const identitiesReady = new Promise<void>((resolve) => {
      releaseIdentities = resolve;
    });
    const terminologiesReady = new Promise<void>((resolve) => {
      releaseTerminologies = resolve;
    });
    let terminologyRequested = false;
    await page.route("**/api/auth/session", async (route) => {
      await sessionReady;
      await route.continue();
    });
    await page.route("**/collection/new", async (route) => {
      if (route.request().method() === "POST") await identitiesReady;
      await route.continue();
    });
    await page.route("**/api/ontology-options", async (route) => {
      terminologyRequested = true;
      await terminologiesReady;
      await route.continue();
    });

    try {
      await openNewCollection(page);
      const manualChoice = page.getByRole("button", {
        name: "I want to add terminologies myself",
      });
      await expect(manualChoice).toBeVisible();
      await expect(
        page.locator(".content-panel").getByRole("status"),
      ).toHaveCount(0);
      await expect(
        page.getByText("Loading terminologies...", { exact: true }),
      ).toBeHidden();
      releaseSession();
      await expect.poll(() => terminologyRequested).toBe(true);
      await expect(manualChoice).toBeVisible();
      await expect(
        page.getByText("Loading your linked identities..."),
      ).toBeHidden();
      const identitiesResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/collection/new",
      );
      releaseIdentities();
      await identitiesResponse;
      await chooseManual(page);
      const search = page.getByPlaceholder("Search terminologies ...");
      await expect(search).toBeDisabled();
      const loading = page.locator(".content-panel").getByRole("status");
      await expect(loading).toBeVisible();
      await expect(loading.locator("svg")).toHaveClass(/animate-spin/);
      await expect(
        page.getByText("Loading terminologies...", { exact: true }),
      ).toBeVisible();
      releaseTerminologies();
      await expect(search).toBeEnabled();
      await expect(loading).toHaveCount(0);
      await expect(
        page.getByText("Loading terminologies...", { exact: true }),
      ).toBeHidden();
      await search.fill("DDPHENO");
      await expect(
        page.getByText("DDPHENO(bioportal)", { exact: true }),
      ).toBeVisible();
    } finally {
      releaseSession();
      releaseIdentities();
      releaseTerminologies();
    }
  });

  test("bulk provider selection shows a loading animation until terminologies arrive", async ({
    page,
  }) => {
    let releaseTerminologies!: () => void;
    const terminologiesReady = new Promise<void>((resolve) => {
      releaseTerminologies = resolve;
    });
    await page.route("**/api/ontology-options", async (route) => {
      await terminologiesReady;
      await route.continue();
    });

    try {
      await openNewCollection(page);
      await page
        .getByRole("button", {
          name: "I want to bulk import terminologies from provider(s)",
        })
        .click();
      await expect(
        page.getByText("Select providers", { exact: true }),
      ).toBeVisible();
      const loading = page.locator(".content-panel").getByRole("status");
      await expect(loading).toBeVisible();
      await expect(loading.locator("svg")).toHaveClass(/animate-spin/);
      await expect(
        page.getByText("Loading terminologies...", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Next", exact: true }),
      ).toBeDisabled();

      releaseTerminologies();
      await expect(
        page.getByRole("checkbox", { name: /bioportal/ }),
      ).toBeVisible();
      await expect(loading).toHaveCount(0);
      await expect(
        page.getByText("Loading terminologies...", { exact: true }),
      ).toBeHidden();
    } finally {
      releaseTerminologies();
    }
  });

  test("manual creation accepts BioPortal terminologies without an IRI", async ({
    page,
    request,
  }, testInfo) => {
    const label = `${testInfo.project.name}-bioportal-no-iri`;
    await openNewCollection(page);
    await chooseManual(page);
    const search = page.getByPlaceholder("Search terminologies ...");
    await search.fill("DDPHENO");
    await page.getByText("DDPHENO(bioportal)", { exact: true }).click();
    await search.press("Escape");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByLabel("Collection Title").fill(label);
    await page
      .getByLabel("Description")
      .fill("BioPortal terminology without an IRI");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page
      .getByRole("button", { name: "Create", exact: true })
      .click({ noWaitAfter: true });
    await expect
      .poll(() => getCreatedCollection(request, label))
      .toMatchObject({
        creator: TEST_ORCID,
        terminologies: [
          { label: "DDPHENO", source: "bioportal", uri: "", type: "DATABASE" },
        ],
      });
  });

  test("creator identity can be selected and changed after choosing a creation method", async ({
    page,
    request,
  }, testInfo) => {
    await authenticateTestUser(page, BASE_URL, "mock-multiple-identities");
    await openNewCollection(page);
    await page
      .getByRole("button", { name: "I want to add terminologies myself" })
      .click();
    const creator = page.getByLabel("Collection creator", { exact: true });
    await creator.selectOption(TEST_ORCID);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByPlaceholder("Search terminologies ..."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(creator).toHaveValue(TEST_ORCID);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "I want to add terminologies myself" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "I want to add terminologies myself" })
      .click();
    await creator.selectOption(TEST_ROR);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    const label = `${testInfo.project.name}-ror-creator`;
    await page.getByLabel("Collection Title").fill(label);
    await page
      .getByLabel("Description")
      .fill("Collection created for a linked organization");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page
      .getByRole("button", { name: "Create", exact: true })
      .click({ noWaitAfter: true });
    await expect
      .poll(() => getCreatedCollection(request, label))
      .toMatchObject({ creator: TEST_ROR });
  });

  test("reopening creation requests the portal list and ignores the former browser cache", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "ontology-options-v3",
        JSON.stringify({
          fetchedAt: Date.now(),
          options: [
            {
              ontologyId: "stale",
              providerId: "old-provider",
              description: "Old cache",
              uri: "",
            },
          ],
        }),
      );
    });
    let requests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/ontology-options")
        requests++;
    });
    const firstFetch = page.waitForResponse("**/api/ontology-options");
    await openNewCollection(page);
    await firstFetch;
    await chooseManual(page);
    await page.getByPlaceholder("Search terminologies ...").fill("DDPHENO");
    await expect(
      page.getByText("DDPHENO(bioportal)", { exact: true }),
    ).toBeVisible();

    const nextFetch = page.waitForResponse("**/api/ontology-options");
    await page.reload();
    await nextFetch;
    await expect.poll(() => requests).toBe(2);
    await chooseManual(page);
    await page.getByPlaceholder("Search terminologies ...").fill("stale");
    await expect(
      page.getByText("No terminologies found.", { exact: true }),
    ).toBeVisible();
  });

  test("failed terminology loading can be retried without leaving creation", async ({
    page,
  }) => {
    let attempts = 0;
    await page.route("**/api/ontology-options", async (route) => {
      attempts++;
      if (attempts === 1) {
        await route.fulfill({ status: 502, json: null });
      } else {
        await route.continue();
      }
    });
    const failure = page.waitForResponse("**/api/ontology-options");
    await openNewCollection(page);
    await failure;
    await chooseManual(page);
    const alert = page.locator(".content-panel").getByRole("alert");
    await expect(alert).toBeVisible();
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    const search = page.getByPlaceholder("Search terminologies ...");
    await expect(search).toBeEnabled();
    await expect(alert).toHaveCount(0);
    await search.fill("DDPHENO");
    await expect(
      page.getByText("DDPHENO(bioportal)", { exact: true }),
    ).toBeVisible();
    expect(attempts).toBe(2);
  });
});
