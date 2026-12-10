import { expect, test, type APIRequestContext } from "@playwright/test";
import { MOCK_GATEWAY_BASE_URL, MOCK_ONTOLOGIES } from "./mockGateway";

const optionsUrl = `http://localhost:${process.env.PLAYWRIGHT_TEST_PORT ?? "3000"}/api/ontology-options`;
const controlUrl = `${MOCK_GATEWAY_BASE_URL}/__test__/ontology-cache`;
const baseline = "Alpha terminology";

type CacheState = {
  requests: number;
  pending: number;
  generation: number;
  lastCompletedGeneration: number;
};

async function state(request: APIRequestContext): Promise<CacheState> {
  return (await request.get(controlUrl)).json();
}

async function configure(
  request: APIRequestContext,
  update: {
    mode?: "full" | "empty" | "failure";
    description?: string;
    hold?: boolean;
    release?: boolean;
  },
): Promise<CacheState> {
  return (await request.post(controlUrl, { data: update })).json();
}

async function alphaDescription(
  request: APIRequestContext,
): Promise<string | undefined> {
  const response = await request.get(optionsUrl);
  expect(response.ok()).toBe(true);
  return (await response.json()).find(
    (option: { ontologyId: string }) => option.ontologyId === "alpha",
  )?.description;
}

test.describe.configure({ mode: "serial" });

test.afterAll(async ({ request }) => {
  await configure(request, {
    mode: "full",
    description: baseline,
    release: true,
  });
  await expect.poll(() => alphaDescription(request)).toBe(baseline);
});

if (process.env.PLAYWRIGHT_CACHE_STARTUP_EMPTY === "true") {
  test("an empty startup cache retries the gateway and shares concurrent recovery requests", async ({
    request,
    playwright,
  }) => {
    expect((await state(request)).requests).toBeGreaterThan(0);
    const empty = await request.get(optionsUrl);
    expect(empty.status()).toBe(200);
    expect(await empty.json()).toEqual([]);

    const failed = await configure(request, { mode: "failure" });
    await expect
      .poll(async () => (await state(request)).lastCompletedGeneration)
      .toBe(failed.generation);
    expect((await request.get(optionsUrl)).status()).toBe(502);

    const recovery = await configure(request, { mode: "full", hold: true });
    await expect.poll(async () => (await state(request)).pending).toBe(1);
    const otherClient = await playwright.request.newContext();
    const responses = Promise.all([
      request.get(optionsUrl),
      otherClient.get(optionsUrl),
    ]);
    try {
      await expect.poll(async () => (await state(request)).pending).toBe(1);
      expect((await state(request)).requests).toBe(recovery.requests + 1);
      await configure(request, { release: true });
      for (const response of await responses) {
        expect(response.status()).toBe(200);
        expect(await response.json()).toHaveLength(MOCK_ONTOLOGIES.length);
      }
    } finally {
      await configure(request, { release: true });
      await Promise.allSettled([responses]);
      await otherClient.dispose();
    }
  });
} else {
  test("startup warms one shared list and clients can use it during a background refresh", async ({
    request,
    playwright,
  }) => {
    expect((await state(request)).requests).toBeGreaterThan(0);
    expect(await alphaDescription(request)).toBe(baseline);
    await configure(request, { mode: "full", hold: true });
    const otherClient = await playwright.request.newContext();
    try {
      await expect.poll(async () => (await state(request)).pending).toBe(1);
      const before = await state(request);
      const responses = await Promise.all([
        request.get(optionsUrl),
        otherClient.get(optionsUrl),
      ]);
      for (const response of responses) {
        expect(response.status()).toBe(200);
        expect(response.headers()["cache-control"]).toBe("no-store");
        expect(await response.json()).toHaveLength(MOCK_ONTOLOGIES.length);
      }
      expect((await state(request)).requests).toBe(before.requests);
    } finally {
      await configure(request, { release: true });
      await otherClient.dispose();
    }
  });

  test("scheduled refresh replaces the shared list without a client fetching the gateway", async ({
    request,
  }) => {
    const updated = await configure(request, {
      mode: "full",
      description: "Updated alpha terminology",
    });
    await expect
      .poll(async () => (await state(request)).lastCompletedGeneration)
      .toBe(updated.generation);
    await expect
      .poll(() => alphaDescription(request))
      .toBe("Updated alpha terminology");
  });

  test("empty and failed refreshes retain the last good list and later recover", async ({
    request,
  }) => {
    for (const mode of ["empty", "failure"] as const) {
      const updated = await configure(request, { mode });
      await expect
        .poll(async () => (await state(request)).lastCompletedGeneration)
        .toBe(updated.generation);
      expect(await alphaDescription(request)).toBe("Updated alpha terminology");
    }
    const recovered = await configure(request, {
      mode: "full",
      description: baseline,
    });
    await expect
      .poll(async () => (await state(request)).lastCompletedGeneration)
      .toBe(recovered.generation);
    await expect.poll(() => alphaDescription(request)).toBe(baseline);
  });
}
