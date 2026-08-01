const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ARTIFACTS_DIR = process.env.E2E_ARTIFACTS_DIR || path.join(__dirname, 'test-results', 'artifacts');
if (!fs.existsSync(ARTIFACTS_DIR)) fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

(async () => {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Helper: dismiss the "Welcome to Aural!" onboarding modal if present
  async function dismissModal() {
    try {
      const remindBtn = page.getByText('Remind me next time');
      if (await remindBtn.isVisible({ timeout: 2000 })) {
        await remindBtn.click();
        await page.waitForTimeout(500);
        console.log("Dismissed onboarding modal");
      }
    } catch (_) {}
  }

  try {
    // ── 1. Register ───────────────────────────────────────────────────────────
    console.log("Navigating to register page...");
    await page.goto('http://localhost:3000/register');
    await page.waitForTimeout(1500);

    const randomNum = Math.floor(Math.random() * 100000);
    const testEmail = `e2e_test_${randomNum}@example.com`;
    console.log(`Registering new user: ${testEmail}`);

    await page.fill('input[type="email"]', testEmail);
    await page.fill('input[type="password"]', 'Test1234!');
    await page.locator('button[type="submit"]').click();

    console.log("Waiting for dashboard redirect...");
    await page.waitForURL('**/dashboard**', { timeout: 20000 });
    console.log("Registered! URL:", page.url());
    await dismissModal();

    // ── 2. Interviews list ────────────────────────────────────────────────────
    console.log("Navigating to interviews list...");
    await page.goto('http://localhost:3000/interviews');
    await page.waitForTimeout(2000);
    await dismissModal();
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'interviews_list.png') });
    console.log("Interviews page loaded:", page.url());

    // ── 3. Create interview via Manual tab ───────────────────────────────────
    console.log("Creating new interview...");
    await page.goto('http://localhost:3000/interviews/new');
    await page.waitForTimeout(2500);
    await dismissModal();

    // Switch to Manual tab (avoids needing an AI prompt)
    const manualTab = page.locator('button, [role="tab"]').filter({ hasText: /^manual$/i }).first();
    if (await manualTab.isVisible({ timeout: 3000 }).catch(() => false)) {
      await manualTab.click();
      await page.waitForTimeout(1000);
      console.log("Switched to Manual tab");
    }
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'new_interview_page.png') });

    // Fill in the title field - it's the first input[type="text"] on the Manual form
    const titleInput = page.locator('input[type="text"]').first();
    if (await titleInput.isVisible({ timeout: 2000 }).catch(() => false)) {
      await titleInput.click();
      await titleInput.fill('E2E Test Interview');
      const val = await titleInput.inputValue();
      console.log(`Filled in interview title: "${val}"`);
    } else {
      // fallback: try any visible input
      const anyInput = page.locator('input').first();
      await anyInput.click();
      await anyInput.fill('E2E Test Interview');
      console.log("Filled fallback input");
    }

    // Scroll to bottom to find the submit button
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'new_interview_scrolled.png') });

    // Try several button selectors to find the create button
    const createSelectors = [
      'button:has-text("Create Interview")',
      'button:has-text("Generate Interview")',
      'button[type="submit"]:has-text("Create")',
      'button:has-text("Create")',
      'button[type="submit"]',
    ];
    let clicked = false;
    for (const sel of createSelectors) {
      const btn = page.locator(sel).first();
      if (await btn.isVisible({ timeout: 2000 }).catch(() => false)) {
        const txt = await btn.textContent();
        console.log(`Clicking button: "${txt?.trim()}"`);
        await btn.scrollIntoViewIfNeeded();
        await btn.click();
        clicked = true;
        break;
      }
    }
    if (!clicked) console.log("WARNING: No create button found");

    console.log("Waiting for interview redirect...");
    await page.waitForURL('**/interviews/**', { timeout: 25000 });
    const currentUrl = page.url();
    const interviewId = currentUrl.split('/interviews/')[1]?.split('/')[0]?.split('?')[0] || 'unknown';
    console.log(`Interview created! ID: ${interviewId}, URL: ${currentUrl}`);
    await dismissModal();
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'interview_created.png') });

    // ── 4. Human Interview flow ───────────────────────────────────────────────
    console.log("Testing Human Interview Flow...");
    await page.goto(`http://localhost:3000/interviews/${interviewId}`);
    await page.waitForTimeout(3000);
    await dismissModal();
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'interview_detail.png') });

    const startBtn = page.locator('button, a').filter({ hasText: /start interview/i }).first();
    if (await startBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await startBtn.click();
      await page.waitForTimeout(1500);
    } else {
      console.log("No 'Start Interview' button found");
    }
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'after_start_click.png') });

    const humanBtn = page.locator('button, div, label').filter({ hasText: /human interview/i }).first();
    if (await humanBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await humanBtn.click();
      await page.waitForTimeout(500);
    }
    const launchBtn = page.locator('button').filter({ hasText: /launch/i }).first();
    if (await launchBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await launchBtn.click();
    }

    console.log("Waiting for Human Interview Workspace...");
    await page.waitForURL('**/human-interview/**', { timeout: 20000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'human_interview_flow.png'), fullPage: true });
    console.log("Human Interview workspace loaded!");

    // ── 5. AI Interview flow ──────────────────────────────────────────────────
    console.log("Testing AI Interview Flow...");
    await page.goto(`http://localhost:3000/interviews/${interviewId}`);
    await page.waitForTimeout(3000);
    await dismissModal();

    const startBtn2 = page.locator('button, a').filter({ hasText: /start interview/i }).first();
    if (await startBtn2.isVisible({ timeout: 5000 }).catch(() => false)) {
      await startBtn2.click();
      await page.waitForTimeout(1500);
    }
    const aiBtn = page.locator('button, div, label').filter({ hasText: /automated|ai interview/i }).first();
    if (await aiBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await aiBtn.click();
      await page.waitForTimeout(500);
    }
    const launchBtn2 = page.locator('button').filter({ hasText: /launch/i }).first();
    if (await launchBtn2.isVisible({ timeout: 5000 }).catch(() => false)) {
      await launchBtn2.click();
    }

    console.log("Waiting for AI Interview Workspace...");
    await page.waitForURL('**/i/**', { timeout: 20000 });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'ai_interview_flow.png'), fullPage: true });
    console.log("AI Interview workspace loaded!");

    console.log("\n✅ SUCCESS — All flows completed!");

  } catch (err) {
    console.error("❌ Test failed:", err.message);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, 'error_state.png') });
  } finally {
    await browser.close();
  }
})();
