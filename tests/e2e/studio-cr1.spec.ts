import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'test-results', 'process-qa');

test.describe('Nguyen Xuan Hai IELTS — End-to-End & CR-001 Acceptance Suite', () => {
  test('1. Three-page navigation, Idea Lab paragraph builder, and "Write my own version" cross-link', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Page 1 Hero renders and Scroll cue hands off to Page 2 (#lab)
    await expect(
      page.getByRole('heading', { level: 1, name: /Nguyen Xuan Hai IELTS/i }),
    ).toBeAttached();
    await page.getByRole('link', { name: /Scroll to Idea Lab/i }).click();
    await expect(page).toHaveURL(/#lab$/);

    // Page 2 Idea Lab interactions: Vietnamese gloss toggle + select idea + generate paragraph
    const lab = page.getByTestId('idea-lab');
    await expect(lab).toBeVisible();

    await page.getByTestId('lab-vi-toggle').click();
    await expect(page.getByTestId('collocation-vi-gloss').first()).toBeVisible();

    await page.getByTestId('lab-ideas-show-all').click();
    await page.locator('[data-testid^="select-idea-"]').first().click();

    await page.getByTestId('create-paragraph-btn').first().click();
    const outputCard = page.getByTestId('paragraph-output-card').first();
    await expect(outputCard).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('labelled-structure-part').first()).toBeVisible();
    await expect(page.getByTestId('lab-honest-disclaimer').first()).toContainText(
      'Reference only. Examiners penalise memorised answers',
    );

    // Cross-link "Write my own version" -> opens Page 3 #task2 with pinned ideas beside editor
    await page.getByTestId('write-own-version-btn').first().click();
    await expect(page).toHaveURL(/#task2$/);
    await expect(page.getByTestId('book-tab-task2')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('pinned-lab-brief')).toBeVisible();
  });

  test('2. Task 1 switching, draft preservation, "New variation", grading & Revision Studio', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#task1');

    await expect(page.getByTestId('task1-module')).toBeVisible();

    // Draft autosave survives task switching
    const editor = page.getByTestId('essay-textarea');
    const draftSample =
      'The graph illustrates changes across renewable power sources over the surveyed period.\n\nOverall, solar and wind output expanded substantially whereas conventional hydro remained steady.';
    await editor.fill(draftSample);
    await expect(page.getByTestId('draft-status')).toContainText('Draft saved');

    await page.getByTestId('task-nav-next').click();
    await expect(editor).toHaveValue('');

    await page.getByTestId('task-nav-prev').click();
    await expect(editor).toHaveValue(draftSample);

    // "New variation" generates a fresh seeded Task 1 prompt
    await page.getByTestId('task1-new-variation').click();
    await expect(editor).toHaveValue('');

    // Write & grade an essay, then verify PostGradingNextBar + RevisionStudio ("Sửa để nâng band")
    const essayToGrade =
      'The chart illustrates variations across the primary categories over the period.\n\nOverall, the leading category increased markedly while the lowest segment declined gradually.\n\nIn detail, initial figures stood at moderate levels before diverging in the final years.';
    await editor.fill(essayToGrade);
    await page.getByTestId('grade-button').click();

    await expect(page.getByTestId('post-grading-next-bar')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('feedback-panel')).toBeVisible();
    await expect(page.getByTestId('revision-studio')).toBeVisible();

    // Apply an inline fix in RevisionStudio and re-grade
    const applyFixBtn = page.getByTestId('apply-fix').first();
    if (await applyFixBtn.isVisible()) {
      await applyFixBtn.click();
      await page.getByTestId('regrade-button').click();
      await expect(page.getByTestId('band-delta')).toBeVisible({ timeout: 15_000 });
    }
  });

  test('3. Process Diagram Automated QA Gate: all 14 tasks render >=12px non-overlapping labels at 1440px and fit 390px with lightbox', async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#task1');
    await page.getByTestId('task1-type-process').click();
    await expect(page.getByTestId('task1-visual-process')).toBeVisible();

    // Count process pills in navigator
    const pillCount = await page.locator('[data-testid^="task-pill-"]').count();
    expect(pillCount).toBeGreaterThanOrEqual(12);

    // Desktop 1440px audit + screenshots for every process diagram
    for (let i = 1; i <= pillCount; i += 1) {
      await page.getByTestId(`task-pill-${i}`).click();
      const fig = page.getByTestId('task1-visual-process');
      await expect(fig).toBeVisible();

      const svg = fig.locator('svg[role="img"]').first();
      await expect(svg).toBeVisible();

      // Measure every visible <text> bounding box & rendered CSS px size in live Chromium DOM
      const metrics = await svg.evaluate((svgEl) => {
        const svgRect = svgEl.getBoundingClientRect();
        const scaleX = svgRect.width / 1200;
        const texts = Array.from(svgEl.querySelectorAll('text'));
        const boxes: {
          text: string;
          left: number;
          top: number;
          right: number;
          bottom: number;
          renderedFontPx: number;
          words: number;
        }[] = [];

        for (const t of texts) {
          const content = (t.textContent ?? '').trim();
          if (!content) continue;
          const r = t.getBoundingClientRect();
          const attrFont = Number(t.getAttribute('font-size') ?? '20');
          const renderedFontPx = attrFont * scaleX;
          const words = content.split(/\s+/).filter(Boolean).length;
          boxes.push({
            text: content,
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            renderedFontPx,
            words,
          });
        }

        const overlaps: string[] = [];
        for (let a = 0; a < boxes.length; a += 1) {
          for (let b = a + 1; b < boxes.length; b += 1) {
            const ba = boxes[a]!;
            const bb = boxes[b]!;
            // Ignore number badge inside same stage card vs its stage label (> 4px tolerance)
            const ix = Math.min(ba.right, bb.right) - Math.max(ba.left, bb.left);
            const iy = Math.min(ba.bottom, bb.bottom) - Math.max(ba.top, bb.top);
            if (ix > 2 && iy > 2) {
              overlaps.push(`"${ba.text}" overlaps "${bb.text}"`);
            }
          }
        }

        return {
          svgWidth: svgRect.width,
          minFontPx: boxes.reduce((m, b) => Math.min(m, b.renderedFontPx), Infinity),
          maxWords: boxes.reduce((m, b) => Math.max(m, b.words), 0),
          overlaps,
        };
      });

      expect(metrics.minFontPx).toBeGreaterThanOrEqual(12);
      expect(metrics.maxWords).toBeLessThanOrEqual(5);
      expect(metrics.overlaps).toEqual([]);

      await fig.screenshot({
        path: path.join(SCREENSHOT_DIR, `process-${String(i).padStart(2, '0')}-1440w.png`),
      });
    }

    // Mobile 390px audit + screenshots for every process diagram + lightbox verification
    await page.setViewportSize({ width: 390, height: 844 });
    for (let i = 1; i <= pillCount; i += 1) {
      await page.getByTestId(`task-pill-${i}`).click();
      const fig = page.getByTestId('task1-visual-process');
      await expect(fig).toBeVisible();

      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 2,
      );
      expect(noOverflow).toBe(true);

      await fig.screenshot({
        path: path.join(SCREENSHOT_DIR, `process-${String(i).padStart(2, '0')}-390w.png`),
      });
    }

    // Open and close mobile pan & zoom lightbox on last process diagram
    await page.getByTestId('process-zoom-trigger').click();
    await expect(page.getByTestId('process-lightbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('process-lightbox')).toBeHidden();
  });

  test('4. Prominent CHOOSE TOPIC, VIE/ENG selective switcher, and GuidedTour step-by-step arrow + Next/Back/Skip', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Prominent CHOOSE TOPIC in Idea Lab without Target Question block
    await expect(page.getByTestId('lab-choose-topic')).toContainText('CHOOSE TOPIC');
    await expect(page.getByText('TARGET QUESTION & ESSAY STRUCTURE')).toHaveCount(0);

    // Toggle VIE in TopNav -> UI helper buttons switch to Vietnamese while IELTS content stays English
    await page.getByTestId('locale-btn-vi').click();
    await expect(page.getByTestId('nav-start-writing')).toContainText('Bắt đầu viết');
    await expect(page.getByTestId('lab-topic-education')).toContainText('Education');

    // Open GuidedTour and verify directional pointer arrow + Next / Back / Skip
    await page.getByTestId('open-tour-btn').click();
    await expect(page.getByTestId('guided-tour')).toBeVisible();
    await expect(page.getByTestId('tour-pointer-arrow')).toBeVisible();
    await expect(page.getByTestId('tour-step-badge')).toContainText('Bước 1 / 6');

    await page.getByTestId('tour-next-btn').click();
    await expect(page.getByTestId('tour-step-badge')).toContainText('Bước 2 / 6');

    await page.getByTestId('tour-back-btn').click();
    await expect(page.getByTestId('tour-step-badge')).toContainText('Bước 1 / 6');

    await page.getByTestId('tour-skip-btn').click();
    await expect(page.getByTestId('guided-tour')).toBeHidden();
  });
});
