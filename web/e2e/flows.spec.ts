import { expect, test, type Page } from "@playwright/test";

const ready = (page: Page) => expect(page.getByRole("button", { name: "+1 h" })).toBeEnabled();
const go = async (page: Page, name: string) => {
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

test("the demo path: a need, an approval, a well that drops, a new plan, a village that says no", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.goto("/control");
  await expect(page.getByRole("button", { name: /^Send \d+ loads to Lanela/ })).toBeVisible();

  // Read the reason, then approve.
  await page.getByRole("button", { name: /^Send \d+ loads to Lanela/ }).click();
  const why = page.getByRole("dialog");
  await expect(why.getByText("Chance of a dry tank in 48 h")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Approve: Send \d+ loads to Lanela/ }).click();
  await expect(page.getByRole("button", { name: /^Approve: Send \d+ loads to Lanela/ })).toBeHidden();
  await page.getByRole("button", { name: /^Approve plan/ }).click();
  await expect(page.getByText(/^Plan 1 approved$/)).toBeVisible();

  // The well loses capacity. Nothing moves until the engineer says so.
  await go(page, "Live operations");
  await page.getByRole("button", { name: "Report", exact: true }).click();
  await expect(page.getByRole("heading", { name: /\d+ trips change, \d+ stay/ })).toBeVisible();
  await expect(page.getByText("Unmet water, 72 h")).toBeVisible();
  await page.getByRole("button", { name: /^Approve plan \d/ }).click();
  await expect(page.getByRole("heading", { name: /Plan \d holds/ })).toBeVisible();

  // The village is asked on its own phone, which shares nothing with the desk but the link.
  await go(page, "Outcomes and audit");
  await page.getByRole("button", { name: /^Lanela.*B-15/ }).click();
  await page.getByRole("button", { name: "Call the village" }).click();
  const link = await page.getByRole("link", { name: /Open/ }).getAttribute("href");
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

test("time passes: trips finish, villages answer, and the outcome screens fill", async ({ page }) => {
  await page.goto("/planner");
  await page.getByRole("button", { name: "Approve all" }).click();
  await expect(page.getByRole("heading", { name: /open trips are approved/ })).toBeVisible();
  await page.getByRole("button", { name: "+24 h" }).click();
  await page.getByRole("button", { name: /Done$/ }).click();
  await expect(page.getByRole("list", { name: "Done" }).getByRole("listitem").first()).toBeVisible();
  await go(page, "Outcomes and audit");
  await expect(page.getByRole("heading", { name: /of open tanker hours were on a trip/ })).toBeVisible();
  await page.getByRole("button", { name: "Decisions" }).click();
  await expect(page.getByRole("list", { name: "Decisions" }).getByText(/approved/i).first()).toBeVisible();
});

test("a new reading reaches the forecast", async ({ page }) => {
  await page.goto("/intelligence");
  await page.getByRole("button", { name: /^Kanoi, risk/ }).click();
  await expect(page.getByRole("heading", { name: /^Kanoi (stays|falls|is)/ })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByRole("status").getByText(/reading/i)).toBeVisible();
  await expect(page.getByRole("list", { name: "Readings" }).getByText("Level sensor, just now").or(page.getByRole("list", { name: "Readings" }).getByText(/^Level sensor/)).first()).toBeVisible();
});

test("the lab compares four plans, then two weeks", async ({ page }) => {
  await page.goto("/lab");
  await expect(page.getByRole("heading", { name: /People go without .* if we replan/ })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Road closed to").selectOption("sam");
  await page.getByRole("button", { name: "Run 20 times" }).click();
  await expect(page.getByText(/road to Sam closed/)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "14 days" }).click();
  await expect(page.getByRole("img", { name: /JAL SAKSHI, day/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /fall from 46 to 11/ })).toBeVisible();
});

test("changing an old entry breaks the ledger chain, in a copy only", async ({ page }) => {
  await page.goto("/ledger"); // the address of the first release
  await expect(page).toHaveURL(/\/outcomes$/);
  await expect(page.getByText(/The chain is whole/)).toBeVisible();
  await page.getByRole("button", { name: /^Change in a copy, entry/ }).nth(2).click();
  await expect(page.getByText(/The chain breaks at entry \d+/)).toBeVisible();
  await page.getByRole("button", { name: "Show the real ledger" }).click();
  await expect(page.getByText(/The chain is whole/)).toBeVisible();
});

test("the keyboard opens a bill and comes back to it", async ({ page }) => {
  await page.goto("/outcomes");
  const row = page.getByRole("button", { name: /^Lanela.*B-15/ });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
});

test("the video page has a film, captions and a copy on Google Drive", async ({ page, request }) => {
  await page.goto("/video");
  await expect(page.locator("video")).toBeVisible();
  // The film is over ten megabytes, so ask for its first bytes only.
  const head = await request.get("/JalSakshi_Demo.mp4", { headers: { range: "bytes=0-99" } });
  expect(head.status()).toBe(206);
  expect((await request.get("/JalSakshi_Demo.vtt")).ok()).toBe(true);
  await expect(page.getByRole("link", { name: "Open in Google Drive" })).toHaveAttribute("href", /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,}\/view/);
});

test("the research link opens the dossier, and the home page starts a call", async ({ page, request }) => {
  const pdf = await request.get("/research", { headers: { range: "bytes=0-99" } });
  expect(pdf.headers()["content-type"]).toContain("pdf");
  await page.goto("/");
  // A PDF opens beside the site, so the reader never loses the page they were on.
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.getByRole("link", { name: "Research", exact: true }).click()]);
  await tab.close();
  await page.getByRole("button", { name: "Take a village call" }).click();
  await expect(page.getByRole("button", { name: /Answer the call/ })).toBeVisible();
});

const SCREENS = ["/", "/control", "/intelligence", "/planner", "/lab", "/live", "/outcomes", "/method"];
const SIZES = [
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
] as const;

/** Text or a block that is cut off by its own box, or that sticks out of the panel it belongs to. */
const clipped = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const name = (e: Element) => `${e.closest("section")?.getAttribute("aria-label") ?? ""}: ${(e.textContent ?? "").trim().slice(0, 40)}`;
    if (document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1) out.push("the page scrolls");
    for (const e of document.querySelectorAll("body *")) {
      if (e.closest(".maplibregl-map, .sr-only, video") || !e.clientHeight) continue;
      const c = getComputedStyle(e);
      const cut = e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2;
      if (cut && c.overflow !== "visible" && c.textOverflow !== "ellipsis" && !e.matches(".line-clamp-2")) out.push(`cut ${name(e)}`);
    }
    for (const panel of document.querySelectorAll(".panel")) {
      const box = panel.getBoundingClientRect();
      for (const e of panel.querySelectorAll("p, li, td, th, text, button, h2")) {
        if (e.closest(".maplibregl-map")) continue;
        const r = e.getBoundingClientRect();
        if (r.height && (r.bottom > box.bottom + 1.5 || r.right > box.right + 1.5)) out.push(`outside ${name(e)}`);
      }
    }
    return [...new Set(out)];
  });

for (const [width, height] of SIZES) {
  test(`every screen fits ${width} by ${height} without scrolling, before and during a day`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await page.goto("/control");
    await ready(page);
    for (const round of ["opening", "running"]) {
      if (round === "running") {
        await page.goto("/control");
        await page.getByRole("button", { name: /^Approve plan/ }).click();
        await page.goto("/live");
        await page.getByRole("button", { name: "Report", exact: true }).click();
        await expect(page.getByRole("heading", { name: /trips change/ })).toBeVisible();
        await page.waitForTimeout(1200);
        expect.soft(await clipped(page), "/live with a new plan").toEqual([]);
        await page.getByRole("button", { name: /^Approve plan \d/ }).click();
        await page.getByRole("button", { name: "+24 h" }).click();
        await expect(page.getByText("30 May 2026, 17:00")).toBeVisible();
      }
      for (const path of SCREENS) {
        await page.goto(path);
        if (path === "/lab") await expect(page.getByRole("heading", { name: /if we replan and|no better/ })).toBeVisible({ timeout: 30_000 });
        else await page.waitForTimeout(1200);
        await expect(page.locator(".bone")).toHaveCount(0, { timeout: 30_000 });
        expect.soft(await clipped(page), `${path}, ${round}`).toEqual([]);
        if (path === "/lab") {
          await page.getByRole("button", { name: "14 days" }).click();
          await expect(page.getByRole("img", { name: /JAL SAKSHI, day/ })).toBeVisible({ timeout: 30_000 });
          expect.soft(await clipped(page), "14 days").toEqual([]);
        }
      }
    }
  });
}

test("a phone gets one column and no sideways scroll", async ({ browser }) => {
  // A real phone zooms out to fit what sticks out, so the page's own width is what tells.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  for (const path of SCREENS) {
    await page.goto(path);
    await page.waitForTimeout(1200);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(390);
  }
});
