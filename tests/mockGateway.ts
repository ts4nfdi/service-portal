import { createServer, type ServerResponse } from "node:http";
import ProvidersJson from "../app/provider/provider.json";
import { MOCK_COLLECTIONS } from "./fixtures/collections";
import { TEST_ORCID, TEST_ROR } from "./libs";

export const MOCK_GATEWAY_PORT = 32123;
export const MOCK_GATEWAY_BASE_URL = `http://127.0.0.1:${MOCK_GATEWAY_PORT}`;

export const MOCK_ONTOLOGIES = [
  {
    short_form: "alpha",
    source_name: "tib",
    descriptions: ["Alpha terminology"],
    iri: "https://example.test/alpha",
  },
  {
    short_form: "beta",
    source_name: "tib",
    descriptions: [],
    iri: "https://example.test/beta",
  },
  {
    short_form: "gamma",
    source_name: "ebi",
    descriptions: ["Gamma terminology"],
    iri: "https://example.test/gamma",
  },
  {
    short_form: "DDPHENO",
    source_name: "bioportal",
    descriptions: ["Dictyostelium phenotype terminology"],
    iri: null,
  },
];

const createdCollections = new Map<string, unknown>();

const mockProviders = Object.entries(ProvidersJson).map(([name, provider]) => ({
  type: provider.type,
  name,
  url: name === "bioportal" ? "https://data.bioontology.org" : provider.api,
  searchUrl: `${provider.api}/search`,
  artefactsUrl: `${provider.api}/artefacts`,
}));

export function startMockGateway() {
  let ontologyRequests = 0;
  let lastCompletedGeneration = -1;
  let ontologyResponse = {
    mode:
      process.env.PLAYWRIGHT_CACHE_STARTUP_EMPTY === "true" ? "empty" : "full",
    description: "Alpha terminology",
    hold: false,
    generation: 0,
  };
  const pendingOntologies: (() => void)[] = [];

  function ontologyState() {
    return {
      ...ontologyResponse,
      requests: ontologyRequests,
      pending: pendingOntologies.length,
      lastCompletedGeneration,
    };
  }

  function sendOntologies(response: ServerResponse) {
    const snapshot = { ...ontologyResponse };
    const send = () => {
      response.writeHead(snapshot.mode === "failure" ? 503 : 200, {
        "Content-Type": "application/json",
      });
      response.end(
        JSON.stringify(
          snapshot.mode === "failure"
            ? { error: "Gateway unavailable" }
            : snapshot.mode === "empty"
              ? []
              : MOCK_ONTOLOGIES.map((ontology) =>
                  ontology.short_form === "alpha"
                    ? { ...ontology, descriptions: [snapshot.description] }
                    : ontology,
                ),
        ),
      );
      lastCompletedGeneration = snapshot.generation;
    };
    if (snapshot.hold) pendingOntologies.push(send);
    else send();
  }

  const mockGateway = createServer((request, response) => {
    const requestUrl = new URL(request.url!, MOCK_GATEWAY_BASE_URL);
    if (requestUrl.pathname === "/__test__/ontology-cache") {
      if (request.method === "POST") {
        let body = "";
        request.on("data", (chunk) => {
          body += chunk;
        });
        request.on("end", () => {
          const update = JSON.parse(body);
          ontologyResponse = {
            mode: update.mode ?? ontologyResponse.mode,
            description: update.description ?? ontologyResponse.description,
            hold: update.hold ?? false,
            generation: ontologyResponse.generation + 1,
          };
          if (update.release)
            pendingOntologies.splice(0).forEach((send) => send());
          response.writeHead(200, { "Content-Type": "application/json" });
          response.end(JSON.stringify(ontologyState()));
        });
      } else {
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(ontologyState()));
      }
      return;
    }
    if (requestUrl.pathname === "/stats" && request.method === "POST") {
      response.writeHead(202);
      response.end();
      return;
    }
    if (requestUrl.pathname === "/auth/me") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          username: "Test Curator",
          primaryOrcid: TEST_ORCID,
          externalPersistentIdentifiers:
            request.headers.authorization === "Bearer mock-multiple-identities"
              ? [TEST_ORCID, TEST_ROR]
              : [TEST_ORCID],
        }),
      );
      return;
    }

    if (requestUrl.pathname === "/users/") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end("[]");
      return;
    }
    if (requestUrl.pathname === "/api-gateway/auth/sso/authorize") {
      const redirectUri = new URL(requestUrl.searchParams.get("redirect_uri")!);
      redirectUri.searchParams.set("code", "mock-oauth-code");
      response.writeHead(302, { Location: redirectUri.toString() });
      response.end();
      return;
    }

    if (
      requestUrl.pathname === "/auth/sso/token" &&
      request.method === "POST"
    ) {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          access_token: "mock-access-token",
          id_token:
            "header.eyJwcmVmZXJyZWRfdXNlcm5hbWUiOiJPQXV0aCBVc2VyIn0.signature",
          scope: "oidc",
          expires_in: "3600",
        }),
      );
      return;
    }

    if (
      requestUrl.pathname === "/auth/sso/login" &&
      request.method === "POST"
    ) {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          token: "mock-jwt",
          username: "OAuth User",
          expiration: "2099-01-01T00:00:00.000Z",
        }),
      );
      return;
    }

    if (
      request.method === "GET" &&
      (request.url === "/collections/" || request.url === "/users/collections/")
    ) {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(MOCK_COLLECTIONS));
      return;
    }

    if (request.url === "/config/databases") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(mockProviders));
      return;
    }

    if (requestUrl.pathname === "/api-gateway/artefacts") {
      ontologyRequests++;
      sendOntologies(response);
      return;
    }

    if (
      requestUrl.pathname === "/__test__/created-collection" &&
      request.method === "POST"
    ) {
      response.writeHead(204);
      response.end();
      return;
    }

    if (
      requestUrl.pathname === "/__test__/created-collection" &&
      request.method === "GET"
    ) {
      const label = requestUrl.searchParams.get("label") ?? "";
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(createdCollections.get(label) ?? null));
      return;
    }

    if (
      requestUrl.pathname === "/users/collections/" &&
      request.method === "POST"
    ) {
      let body = "";
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        const createdCollection = JSON.parse(body) as { label?: string };
        createdCollections.set(
          createdCollection.label ?? "",
          createdCollection,
        );
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(
          JSON.stringify({
            ...createdCollection,
            id: "created-test-collection",
          }),
        );
      });
      return;
    }

    response.writeHead(404, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "Not found" }));
  });

  mockGateway.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") {
      throw error;
    }
  });
  mockGateway.listen(MOCK_GATEWAY_PORT, "127.0.0.1").unref();
}
