import { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { encode } from "next-auth/jwt";

export const TEST_ORCID = "0000-0002-1825-0097";
export const TEST_ROR = "https://ror.org/03yrm5c26";

export async function authenticateTestUser(
  page: Page,
  baseUrl: string,
  token = "mock-jwt",
): Promise<void> {
  const value = await encode({
    secret: "test-secret",
    token: {
      sub: "test-user",
      token,
      username: "Test Curator",
      orcid: TEST_ORCID,
      expiration: "2099-01-01T00:00:00.000Z",
      authVersion: "gateway-expiration-v1",
    },
  });
  await page
    .context()
    .addCookies([
      {
        name: "next-auth.session-token",
        value,
        url: baseUrl,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
}

export async function acceptTrackingConsent(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem("matomoIsEnabled", "true");
  });
}

export async function isImageLoaded(
  page: Page,
  selectRule: string,
): Promise<boolean> {
  return await page.locator(selectRule).evaluate((img: HTMLImageElement) => {
    return img.complete && img.naturalWidth > 0;
  });
}

export async function readDownloadJson(downloadPath: string): Promise<unknown> {
  return JSON.parse(await readFile(downloadPath, "utf8"));
}
