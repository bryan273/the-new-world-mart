import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SHOT_DIR = path.resolve(process.cwd(), 'tests/e2e/screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
});

async function shot(page: import('@playwright/test').Page, name: string) {
  await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage: false });
}

test.describe('THE NEW WORLD MART V2 (Kopdes Shift Anomalies Overhaul) - Full E2E QA', () => {
  test('Gate 1: Title, Endings Gallery, 4 Languages, Settings, 3D Props Store, Rulebook & CCTV Night Vision', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await expect(page.locator('#title-screen')).toBeVisible();
    await shot(page, '01_title_screen.png');

    // Open Endings Gallery on Title Screen
    await page.locator('#btn-endings-gallery').click();
    await expect(page.locator('#gallery-modal')).toBeVisible();
    expect(await page.locator('#gallery-modal .gallery-card').count()).toBe(10);
    await shot(page, '01b_endings_gallery_locked.png');
    await page.locator('#btn-close-gallery').click();
    await expect(page.locator('#title-screen')).toBeVisible();

    // Test 4-Language live toggle
    for (const lang of ['id', 'vi', 'zh', 'en'] as const) {
      await page.locator(`#title-lang-bar [data-lang="${lang}"]`).click();
      const cur = await page.evaluate(() => window.__GAME_DEBUG__.getState().locale);
      expect(cur).toBe(lang);
    }

    // Settings persistence test
    await page.locator('#btn-settings').click();
    await expect(page.locator('#settings-modal')).toBeVisible();
    await page.locator('#ctrl-reduced').check();
    await shot(page, '02_settings_modal.png');
    await page.locator('#btn-close-settings').click();

    // Start Shift -> Opening Cinematic -> Clock In -> Wait for 28 .glb props to settle
    await page.locator('#btn-play').click();
    await expect(page.locator('#opening-cinematic')).toBeVisible();
    await page.locator('#btn-begin-shift').click();
    await expect(page.locator('#opening-cinematic')).toBeHidden();
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().loadedAudioCount)).toBeGreaterThanOrEqual(19);
    await shot(page, '03_store_overview.png');

    // WASD + Focus recovery test
    await page.locator('#game-canvas').click({ position: { x: 300, y: 220 } });
    await page.waitForTimeout(150);
    const posBefore = await page.evaluate(() => window.__GAME_DEBUG__.getState().playerPos);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(750);
    await page.keyboard.up('KeyD');
    const posAfter = await page.evaluate(() => window.__GAME_DEBUG__.getState().playerPos);
    expect(Math.hypot(posAfter.x - posBefore.x, posAfter.z - posBefore.z)).toBeGreaterThan(0.1);

    // Open Rulebook (includes Kopdes V2 Shift Guide + 9 Rules)
    await page.locator('#btn-hud-rulebook').click();
    await expect(page.locator('#rulebook-modal')).toBeVisible();
    await shot(page, '04_rulebook_modal.png');
    await page.locator('#btn-close-rulebook').click();

    // Open Live CCTV & toggle Night Vision (NV-IR)
    await page.locator('#btn-hud-cctv').click();
    await expect(page.locator('#cctv-modal')).toBeVisible();
    await page.locator('[data-cam="1"]').click();
    await page.locator('#btn-cctv-nv').click();
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().cctvNightVision)).toBe(true);
    await shot(page, '05_cctv_night_vision.png');
    await page.locator('#btn-close-cctv').click();

    expect(errors).toEqual([]);
  });

  test('Gate 2: Kopdes Physical Cashier Serve vs Red Reject Bell, Leaf Money, Hide & Shutter', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await page.locator('#btn-play').click();
    await page.locator('#btn-begin-shift').click();
    await page.waitForTimeout(700);

    // Human Shopper (Mr. Wattan): first capture mid-stride carrying 3D basket, then at counter!
    expect(await page.locator('#btn-hud-bell').count()).toBe(0);
    await page.evaluate(() => {
      window.__GAME_DEBUG__.completePracticeScan();
      window.__GAME_DEBUG__.spawnQueueIndex(0);
      window.__GAME_DEBUG__.teleport(-1.9, 3.2, -2.72);
    });
    await page.waitForTimeout(1400);
    await shot(page, '06a_shopper_carrying_basket.png');

    await page.evaluate(() => {
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-4.3, 6.95, 0);
    });
    await page.waitForTimeout(950);
    await shot(page, '06_kopdes_counter_human_basket.png');

    // Verify [E] prompt is docked strictly at bottom-center (NEVER covering face or POS screen!)
    const promptBox = await page.locator('#btn-hud-interact').boundingBox();
    if (promptBox) {
      expect(promptBox.y).toBeGreaterThan(540);
    }

    // Also capture close-up of Live 3D Countertop CRT + Clerk Back Wall & Exterior Rainy Street
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-5.65, 6.9, 0.35));
    await page.waitForTimeout(450);
    await shot(page, '03b_counter_live_crt.png');

    await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 9.2, Math.PI));
    await page.waitForTimeout(260);
    await shot(page, '10b_rainy_street_exterior.png');

    // Trigger exterior lightning flash illuminating Watcher silhouette across the wet street!
    await page.evaluate(() => window.__GAME_DEBUG__.triggerLightning());
    await page.waitForTimeout(45);
    await shot(page, '10c_lightning_watcher_silhouette.png');

    await page.evaluate(() => {
      window.__GAME_DEBUG__.teleport(-4.28, 6.92, 0);
      window.__GAME_DEBUG__.pickUpItem('item_bread');
    });
    await page.waitForTimeout(260);
    await shot(page, '06c_cashier_3d_hands_holding_bread.png');

    // Verify shelf stock depleted from 4 -> 3 on Aisle 1
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().shelfStock.aisle1)).toBe(3);

    // Serve human cleanly -> +$20 wage, 0 strikes
    await page.evaluate(() => window.__GAME_DEBUG__.serveCurrentHumanCleanly());
    let st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.customersServed).toBe(1);
    expect(st.wagesEarned).toBe(20);
    expect(st.strikes).toBe(0);

    // 2. Anomaly Shopper (Night Student - Invisible on CCTV Night Vision!) -> Ring RED REJECT BELL!
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(1);
      window.__GAME_DEBUG__.fastArriveCounter();
    });
    await page.waitForTimeout(400);
    await page.locator('#btn-reject-anomaly').click();
    st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.anomaliesRejected).toBe(1);
    expect(st.wagesEarned).toBe(35); // +$15 hazard bonus
    expect(st.strikes).toBe(0);

    // 3. Leaf-Money Anomaly (Polite Woman) -> Ring RED REJECT BELL!
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(3);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-4.4, 6.85, 0);
    });
    await page.waitForTimeout(450);
    await shot(page, '07_kopdes_leaf_money_anomaly.png');
    await page.locator('#btn-reject-anomaly').click();
    st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.anomaliesRejected).toBe(2);
    expect(st.strikes).toBe(0);

    // 4. Test Under-Counter Hide & Rolling Counter Shutter + Gudang Restock
    await page.locator('#btn-toggle-shutter').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().shutterClosed)).toBe(true);
    await page.locator('#btn-toggle-shutter').click();

    await page.locator('#btn-toggle-hide').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().playerHiding)).toBe(true);
    await shot(page, '08_under_counter_hide.png');
    await page.locator('#btn-toggle-hide').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().playerHiding)).toBe(false);

    await page.evaluate(() => window.__GAME_DEBUG__.restockAll());
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().shelfStock.aisle1)).toBe(4);

    expect(errors).toEqual([]);
  });

  test('Gate 3: 3-Strike Fired Ending, All 9 Rules, Boss Phases & All 10 Collectible Endings Gallery', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await page.locator('#btn-play').click();
    await page.locator('#btn-begin-shift').click();

    // Wrongly kick 3 innocent humans -> 3 Strikes -> E03: TERMINATED!
    for (let strike = 1; strike <= 3; strike++) {
      await page.evaluate(() => {
        window.__GAME_DEBUG__.spawnQueueIndex(0);
        window.__GAME_DEBUG__.fastArriveCounter();
      });
      await page.locator('#btn-reject-anomaly').click();
    }
    await expect(page.locator('#ending-screen')).toBeVisible();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().v2EndingCode)).toBe('E03');
    await shot(page, '09_ending_e03_fired_3_strikes.png');

    // Restart shift & verify all 9 Rules + Boss Lockdown + Unlock all 10 Endings (E01..E10)
    await page.locator('#btn-end-again').click();
    await page.locator('#btn-begin-shift').click();

    for (const rid of ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09'] as const) {
      await page.evaluate((r) => window.__GAME_DEBUG__.triggerRule(r), rid);
      expect(await page.evaluate((r) => window.__GAME_DEBUG__.getState().rulePhases[r], rid)).toBe('manifestation');
      await page.evaluate((r) => window.__GAME_DEBUG__.recoverRule(r), rid);
      expect(await page.evaluate((r) => window.__GAME_DEBUG__.getState().rulePhases[r], rid)).toBe('recovered');
    }

    await page.evaluate(() => {
      window.__GAME_DEBUG__.jumpToChapter('boss_lockdown');
      window.__GAME_DEBUG__.teleport(0, 2.5, Math.PI);
    });
    await page.waitForTimeout(450);
    await shot(page, '10_boss_lockdown.png');

    // Deterministic check of all 10 Collectible Endings (E01..E10)
    const allCodes = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10'] as const;
    for (const code of allCodes) {
      await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
      await expect(page.locator('#ending-screen')).toBeVisible();
    }
    await shot(page, '11_ending_e10_perfect_inspector.png');

    // Return to Title & verify Endings Gallery shows 10/10 Unlocked with all 10 WebP thumbnails loaded!
    await page.locator('#btn-end-title').click();
    await page.locator('#btn-endings-gallery').click();
    await expect(page.locator('#gallery-modal .gallery-card.unlocked')).toHaveCount(10);
    await expect(page.locator('#gallery-modal .gallery-thumb')).toHaveCount(10);
    await page.waitForTimeout(350);
    const loadedThumbs = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLImageElement>('#gallery-modal .gallery-thumb')).filter(
        (img) => img.complete && img.naturalWidth > 200
      ).length
    );
    expect(loadedThumbs).toBe(10);
    await shot(page, '12_endings_gallery_10_of_10.png');

    expect(errors).toEqual([]);
  });

  test('Gate 4: Mobile Portrait Blocker (390x844) & Mobile Landscape (844x390 & 932x430) with Reject Bell', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await expect(page.locator('#portrait-blocker')).toBeVisible();
    await shot(page, '15_mobile_portrait_blocker.png');

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    await expect(page.locator('#portrait-blocker')).toBeHidden();

    await page.locator('#btn-play').click();
    await page.locator('#btn-begin-shift').click();
    await page.waitForTimeout(500);
    await expect(page.locator('.joy-zone')).toBeVisible();
    await expect(page.locator('#btn-reject-anomaly')).toBeVisible();
    await shot(page, '16_mobile_landscape.png');

    await page.setViewportSize({ width: 932, height: 430 });
    await page.waitForTimeout(250);
    await expect(page.locator('.joy-zone')).toBeVisible();

    expect(errors).toEqual([]);
    await context.close();
  });
});

declare global {
  interface Window {
    __GAME_DEBUG__: {
      getState: () => {
        chapter: string;
        locale: string;
        strikes: number;
        wagesEarned: number;
        customersServed: number;
        anomaliesRejected: number;
        cctvNightVision: boolean;
        shutterClosed: boolean;
        playerHiding: boolean;
        v2EndingCode: string | null;
        shelfStock: Record<string, number>;
        playerPos: { x: number; y: number; z: number };
        rulePhases: Record<string, string>;
        loadedAudioCount: number;
      };
      jumpToChapter: (ch: string) => void;
      spawnQueueIndex: (idx: number) => void;
      fastArriveCounter: () => void;
      serveCurrentHumanCleanly: () => void;
      ringRejectBell: () => void;
      pickUpItem: (id: string) => void;
      triggerLightning: () => void;
      toggleNightVision: () => void;
      toggleHide: () => void;
      toggleShutter: () => void;
      restockAll: () => void;
      teleport: (x: number, z: number, yaw?: number) => void;
      triggerRule: (id: string) => void;
      recoverRule: (id: string) => void;
      completePracticeScan: () => void;
      triggerV2Ending: (code: string) => void;
    };
  }
}
