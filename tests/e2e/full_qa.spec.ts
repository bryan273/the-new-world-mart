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

test.describe('PENGUIN MART · 企鹅便利店 V4.0 Gold Master - Full E2E QA', () => {
  test('Gate 1: Bilingual Title, Intro Video, Step 1 Time Clock Waypoint, Counter +Z Window Bar, 4-Card Guide (ZH & EN) & CCTV NV', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await expect(page.locator('#title-screen')).toBeVisible();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().locale)).toBe('zh');
    await expect(page.locator('#btn-title-quick-lang')).toBeVisible();
    await expect(page.locator('#btn-fullscreen-title')).toBeVisible();
    await shot(page, '01_title_screen_zh.png');

    // Switch to English via 1-click pill & capture English Title Screen
    await page.locator('#btn-title-quick-lang').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().locale)).toBe('en');
    await shot(page, '01_title_screen_en.png');

    // Switch back to Simplified Chinese default
    await page.locator('#btn-title-quick-lang').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().locale)).toBe('zh');

    // Start Shift -> Capture Live In-Engine 3D Manager Handover Scene -> Skip into Tutorial
    await page.locator('#btn-play').click();
    await expect(page.locator('#opening-cinematic')).toBeVisible();
    await expect(page.locator('#intro-video-sub')).toBeVisible();
    await page.waitForTimeout(6500); // Beat 2: Face-to-face with Store Manager inside 3D Penguin Mart!
    await expect(page.locator('#btn-begin-shift')).toBeVisible();
    await shot(page, '02_intro_in_engine.png');
    await page.locator('#btn-begin-shift').click();
    await expect(page.locator('#opening-cinematic')).toBeHidden();
    await page.waitForTimeout(1400);

    // Verify rotated counter spawn (-5.0, 1.65) + no shutter button + audio loaded
    const initSt = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(initSt.playerPos.x).toBeCloseTo(-5.0, 1);
    expect(initSt.playerPos.z).toBeCloseTo(1.65, 1);
    expect(initSt.loadedAudioCount).toBeGreaterThanOrEqual(28);
    expect(await page.locator('#btn-toggle-shutter').count()).toBe(0);
    await expect(page.locator('#hud-waypoint')).toBeVisible();

    // Capture Counter POV facing +Z Sliding Glass Entrance & prop_window_bar_set.glb
    await shot(page, '03b_counter_pov_window_bar.png');

    // Capture 3D Countertop CRT close-up to verify 100% full-screen 256x144 live feed (zero half-screen crop!)
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-3.65, 1.85, Math.PI + 0.18));
    await page.waitForTimeout(1400);
    await shot(page, '03c_counter_crt_fullscreen.png');

    // Turn left toward West wall to capture Step 1 [▼ 绿色墙面打卡机] pointing to prop_time_clock_wall.glb
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-6.8, 2.1, Math.PI * 0.55));
    await page.waitForTimeout(350);
    await shot(page, '03_step1_time_clock_waypoint.png');

    // Return to counter & verify WASD movement
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI));
    await page.locator('#game-canvas').click({ position: { x: 300, y: 220 } });
    await page.waitForTimeout(150);
    const posBefore = await page.evaluate(() => window.__GAME_DEBUG__.getState().playerPos);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyD');
    const posAfter = await page.evaluate(() => window.__GAME_DEBUG__.getState().playerPos);
    expect(Math.hypot(posAfter.x - posBefore.x, posAfter.z - posBefore.z)).toBeGreaterThan(0.1);

    // Open Redesigned Diegetic Shift Clipboard ([Tab]) in ZH and EN!
    await page.keyboard.press('Tab');
    await expect(page.locator('#rulebook-modal')).toBeVisible();
    expect(await page.locator('#rulebook-modal .clipboard-rules-list .clipboard-rule-row').count()).toBe(4);
    await page.waitForTimeout(250);
    await shot(page, '04_rulebook_cards_zh.png');
    await page.evaluate(() => window.__GAME_DEBUG__.setLocale('en'));
    await page.waitForTimeout(200);
    await shot(page, '04_rulebook_cards_en.png');
    await page.evaluate(() => window.__GAME_DEBUG__.setLocale('zh'));
    await page.locator('#btn-close-rulebook').click();

    await expect(page.locator('#hud-rule-pinboard')).toBeVisible();

    // Open Live CCTV & toggle Night Vision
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

  test('Gate 2: Astra Seamless BasketMount_R, Sculpted 3D Hands + Bread + UV Penlight, Fake Rule #6, Placard Flip & Louver Cabinet', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await page.locator('#btn-play').click();
    await page.waitForTimeout(1650);
    await page.locator('#btn-begin-shift').click();
    await page.waitForTimeout(1100);

    // 1. Capture seamless shopper walking mid-stride carrying basket at hip height (BasketMount_R)
    await page.evaluate(() => {
      window.__GAME_DEBUG__.completePracticeScan();
      window.__GAME_DEBUG__.spawnQueueIndex(0);
      window.__GAME_DEBUG__.teleport(-1.9, 5.8, -0.55);
    });
    await page.waitForTimeout(1150);
    await shot(page, '06a_shopper_basket_mount.png');

    // Bring q1_wattan to counter & capture Astra 3D Hands holding Milk Bread + Left-Hand UV Penlight!
    await page.evaluate(() => {
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
      window.__GAME_DEBUG__.pickUpItem('item_bread');
      window.__GAME_DEBUG__.toggleUvLight();
    });
    await page.waitForTimeout(450);
    await shot(page, '06b_astra_hands_bread_uv.png');

    // Serve human cleanly -> +$20 wage
    await page.evaluate(() => {
      window.__GAME_DEBUG__.toggleUvLight();
      window.__GAME_DEBUG__.serveCurrentHumanCleanly();
    });
    let st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.customersServed).toBe(1);
    expect(st.wagesEarned).toBe(20);

    // 2. q2_nv_student -> Stay Calm & Serve (+$25)
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(1);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.serveCurrentHumanCleanly();
    });
    st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.customersServed).toBe(2);
    expect(st.wagesEarned).toBe(45);

    // 3. q4_polite_leaf (Leaf Money + 02:00 AM Fake Rule #6 + UV reveal + [R] Placard Flip!)
    await page.evaluate(() => {
      window.__GAME_DEBUG__.spawnQueueIndex(3);
      window.__GAME_DEBUG__.fastArriveCounter();
      window.__GAME_DEBUG__.teleport(-5.0, 1.65, Math.PI);
    });
    await page.waitForTimeout(450);
    await page.locator('#btn-uv-light').click();
    await expect(page.locator('#pinboard-fake-rule-6')).toBeVisible();
    await page.locator('#btn-polite-refusal').click();
    await page.waitForTimeout(350);
    await shot(page, '07_fake_rule6_uv_and_placard.png');

    await page.locator('#pinboard-fake-rule-6').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().fakeRule6Crossed)).toBe(true);

    st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
    expect(st.anomaliesRejected).toBe(1);
    expect(st.wagesEarned).toBe(60);

    // 4. Inside Enclosed Louver Cabinet [H] looking out through horizontal slats onto glossy store floor!
    await page.locator('#btn-toggle-hide').click();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().playerHiding)).toBe(true);
    await page.waitForTimeout(300);
    await shot(page, '08_louver_cabinet_slats.png');
    await page.locator('#btn-toggle-hide').click();

    // 5. Capture Rainy Neon Exterior with Penguin Mart storefront sign
    await page.evaluate(() => window.__GAME_DEBUG__.teleport(0.0, 15.2, 0.0));
    await page.waitForTimeout(300);
    await shot(page, '10_rainy_neon_exterior.png');

    expect(errors).toEqual([]);
  });

  test('Gate 3: 3-Strike Fired Ending & 10/10 Collectible Endings Gallery', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await page.locator('#btn-play').click();
    await page.waitForTimeout(1650);
    await page.locator('#btn-begin-shift').click();

    for (let strike = 1; strike <= 3; strike++) {
      await page.evaluate(() => {
        window.__GAME_DEBUG__.spawnQueueIndex(0);
        window.__GAME_DEBUG__.fastArriveCounter();
      });
      await page.locator('#btn-polite-refusal').click();
    }
    await expect(page.locator('#ending-screen')).toBeVisible();
    expect(await page.evaluate(() => window.__GAME_DEBUG__.getState().v2EndingCode)).toBe('E03');

    await page.locator('#btn-end-again').click();
    await page.waitForTimeout(1650);
    await page.locator('#btn-begin-shift').click();

    const allCodes = ['E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07', 'E08', 'E09', 'E10'] as const;
    for (const code of allCodes) {
      await page.evaluate((c) => window.__GAME_DEBUG__.triggerV2Ending(c), code);
      await expect(page.locator('#ending-screen')).toBeVisible();
    }

    await page.locator('#btn-end-title').click();
    await page.locator('#btn-endings-gallery').click();
    await expect(page.locator('#gallery-modal .gallery-card.unlocked')).toHaveCount(10);
    await page.waitForTimeout(300);
    await shot(page, '12_endings_gallery_10_of_10.png');

    expect(errors).toEqual([]);
  });

  test('Gate 4: Mobile Portrait Blocker & Mobile Landscape (844x390)', async ({ browser }) => {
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
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    await expect(page.locator('#portrait-blocker')).toBeHidden();

    await page.locator('#btn-play').click();
    await page.waitForTimeout(1650);
    await page.locator('#btn-begin-shift').click();
    await page.waitForTimeout(500);
    await expect(page.locator('.joy-zone')).toBeVisible();
    await expect(page.locator('#btn-polite-refusal')).toBeVisible();
    await expect(page.locator('#btn-uv-light')).toBeVisible();
    await shot(page, '16_mobile_landscape.png');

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
        uvLightOn: boolean;
        fakeRule6Active: boolean;
        fakeRule6Crossed: boolean;
        playerHiding: boolean;
        v2EndingCode: string | null;
        shelfStock: Record<string, number>;
        playerPos: { x: number; y: number; z: number };
        rulePhases: Record<string, string>;
        loadedAudioCount: number;
      };
      setLocale: (code: 'zh' | 'en' | 'id' | 'vi') => void;
      jumpToChapter: (ch: string) => void;
      spawnQueueIndex: (idx: number) => void;
      fastArriveCounter: () => void;
      serveCurrentHumanCleanly: () => void;
      politeRefusal: () => void;
      toggleUvLight: () => void;
      crossOutFakeRule6: () => void;
      pickUpItem: (id: string) => void;
      triggerLightning: () => void;
      toggleNightVision: () => void;
      toggleHide: () => void;
      restockAll: () => void;
      teleport: (x: number, z: number, yaw?: number) => void;
      triggerRule: (id: string) => void;
      recoverRule: (id: string) => void;
      completePracticeScan: () => void;
      triggerV2Ending: (code: string) => void;
    };
  }
}
