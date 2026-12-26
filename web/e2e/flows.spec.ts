import { expect, test } from "@playwright/test";

test("the Lanela bill goes to held when the village says no tanker came", async ({ page, browser }) => {
  await page.goto("/control");
  await page.getByRole("tab", { name: /Bills/ }).click();
  await page.getByRole("button", { name: /Lanela[\s\S]*Not called yet/ }).first().click();
  await page.getByRole("button", { name: "Call the village" }).click();
  const link = await page.getByRole("link", { name: /Open/ }).getAttribute("href");

  // The villager's phone is a second browser with nothing shared but the link.
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  const phone = await context.newPage();
  await phone.goto(link!);
  await phone.getByRole("button", { name: /Answer the call/ }).click();
  await phone.getByRole("button", { name: /Did not come/ }).click();
  await phone.getByRole("button", { name: /Little/ }).click();
  await phone.getByRole("button", { name: /Right$/ }).click();
  await expect(phone.getByRole("heading", { name: /धन्यवाद/ })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Held for a check", exact: true })).toBeVisible();
  await context.close();
});

test("trips are planned and then approved, one and then the rest of the day", async ({ page }) => {
  await page.goto("/control");
  await page.getByRole("button", { name: "Plan tanker trips" }).click();
  await expect(page.getByText(/0 of \d+ trips approved/)).toBeVisible();
  await page.getByRole("button", { name: "Approve", exact: true }).first().click();
  await expect(page.getByText(/ 1 of \d+ trips approved/)).toBeVisible();
  await page.getByRole("button", { name: /^Approve all/ }).first().click();
  await expect(page.getByText(/ [2-9] of \d+ trips approved|\d{2} of \d+ trips approved/)).toBeVisible();
});

test("the lab runs and shows the cost beside the saving", async ({ page }) => {
  await page.goto("/lab");
  await expect(page.getByText("Honest bills held, waiting for an engineer")).toBeVisible();
  await page.getByLabel("Seed").fill("2");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
  await expect(page.getByRole("img", { name: /JAL SAKSHI, day/ })).toBeVisible();
});

test("changing an old entry breaks the ledger chain, in a copy only", async ({ page }) => {
  await page.goto("/ledger");
  await expect(page.getByText(/The chain is whole/)).toBeVisible();
  await page.getByRole("button", { name: "Change in a copy, entry 3", exact: true }).click();
  await expect(page.getByText(/The chain breaks at entry 3/)).toBeVisible();
  await page.getByRole("button", { name: "Show the real ledger" }).click();
  await expect(page.getByText(/The chain is whole/)).toBeVisible();
});

test("the keyboard reaches the control room's plan and a bill's drawer", async ({ page }) => {
  await page.goto("/control");
  await page.getByRole("button", { name: "Plan tanker trips" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Approve", exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: /Plan/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Bills/ })).toBeFocused();
  const row = page.getByRole("button", { name: /Lanela[\s\S]*Not called yet/ }).first();
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test("the video page has a film, captions and a way into the app", async ({ page, request }) => {
  await page.goto("/video");
  const film = page.locator("video");
  await expect(film).toBeVisible();
  // The film is over ten megabytes, so ask for its first bytes only.
  const head = await request.get("/JalSakshi_Demo.mp4", { headers: { range: "bytes=0-99" } });
  expect(head.status()).toBe(206);
  expect((await request.get("/JalSakshi_Demo.vtt")).ok()).toBe(true);
  await expect(page.getByRole("link", { name: "Open the control room" })).toBeVisible();
});
