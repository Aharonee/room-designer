import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function open(page: Page) {
  await page.goto('./');
  await expect(page.locator('.plan-svg')).toBeVisible();
}
const view = (page: Page, name: '3D' | 'Closet designer' | 'Plan') =>
  page.locator('.topbar .segmented').getByRole('button', { name }).click();
const labels = (page: Page) => page.locator('[data-hit=label] text').allTextContents();

test('sample project loads and the wardrobe fits its niche', async ({ page }) => {
  await open(page);
  await expect(page.locator('.wall')).toHaveCount(8);
  await page.locator('.instance.closet [data-hit=instance]').click({ force: true });
  await expect(page.locator('.inspector .issue.ok')).toHaveText(/Fits/);
});

test('typing a wall length resizes the room and undo restores it', async ({ page }) => {
  await open(page);
  await page.locator('[data-hit=label]', { hasText: '410 cm' }).click({ force: true });
  await page.locator('.label-editor input').fill('4.6m');
  await page.keyboard.press('Enter');
  await expect.poll(() => labels(page)).toContain('460 cm');
  expect(await labels(page)).toContain('350 cm'); // side walls stay square
  await page.keyboard.press('Control+z');
  await expect.poll(() => labels(page)).toContain('410 cm');
});

test('closet designer: split a section and change its contents', async ({ page }) => {
  await open(page);
  await view(page, 'Closet designer');
  await page
    .getByRole('button', { name: /Open shelving/ })
    .first()
    .click();
  await page.locator('.el-section').first().click({ force: true });
  await page.getByRole('button', { name: /Columns/ }).click();
  await expect(page.locator('.el-section')).toHaveCount(2);
  await page.locator('.el-section').nth(1).click({ force: true });
  await page.getByRole('group', { name: 'Contents' }).locator('select').selectOption('shoes');
  await page.getByRole('button', { name: 'Cut list' }).click();
  await expect(page.locator('.cutlist')).toContainText('Shoe shelf');
});

test('placing a closet on top of the bed is flagged', async ({ page }) => {
  await open(page);
  await view(page, 'Closet designer');
  await page
    .getByRole('button', { name: /Chest of drawers/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Place in plan' }).click();
  const bed = await page.locator('.instance.furniture [data-hit=instance]').nth(0).boundingBox();
  await page.mouse.click(bed!.x + bed!.width / 2, bed!.y + bed!.height / 2);
  await expect(page.locator('.inspector .issue.error').first()).toContainText('Overlaps');
});

test('measure tool shows a distance', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Measure (M)' }).click();
  const box = (await page.locator('.plan-svg').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.measure text')).toHaveText(/cm/);
});

test('project export and import round-trip', async ({ page }, info) => {
  await open(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByRole('button', { name: /Export|Back up/ })
      .first()
      .click(),
  ]);
  const file = info.outputPath('project.json');
  await download.saveAs(file);
  expect(JSON.parse(readFileSync(file, 'utf8')).schemaVersion).toBe(1);
  await page.getByRole('button', { name: 'Projects' }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Import file' }).click(),
  ]);
  await chooser.setFiles(file);
  await expect(page.locator('.toast')).toContainText('Imported');
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('.table.projects tbody tr')).toHaveCount(2);
});

test('share link opens a copy of the project', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: /Copy share link/ }).click();
  await expect(page.locator('.toast')).toContainText('copied');
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toContain('#p=');
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator('.toast')).toContainText('Opened shared project');
  await expect(other.locator('.wall')).toHaveCount(8);
  expect(other.url()).not.toContain('#p=');
});

test('plan exports as a PNG image', async ({ page }) => {
  await open(page);
  await page.getByTitle('Export plan as an image').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'PNG image' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/plan\.png$/);
});

test('changes survive a reload', async ({ page }) => {
  await open(page);
  await page.locator('.project-name').fill('Renamed project');
  await page.locator('.project-name').press('Enter');
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.reload();
  await expect(page.locator('.project-name')).toHaveValue('Renamed project');
});

test('3D view renders without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await view(page, '3D');
  await expect(page.locator('.scene-3d canvas')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('trace image: import, set scale from a known length, lock', async ({ page }) => {
  await open(page);
  // A 400×200 px test drawing.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 200;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 400, 200);
    g.strokeRect(20, 20, 360, 160);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByTitle(/^Trace image/).click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: /Import image/ }).click(),
  ]);
  await chooser.setFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const img = page.locator('.underlay image');
  await expect(img).toBeVisible();
  await expect(page.locator('.plan-view')).toHaveClass(/tool-calibrate/);
  const widthBefore = Number(await img.getAttribute('width'));

  // Drag 200 screen px along the image and say it is 4 m.
  const box = (await page.locator('.plan-svg').boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 300, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, y, { steps: 5 });
  await page.mouse.up();
  const input = page.locator('.tool-options .length-input input');
  await input.fill('400');
  await input.press('Enter');
  await expect(page.locator('.plan-view')).toHaveClass(/tool-select/);
  const widthAfter = Number(await img.getAttribute('width'));
  expect(widthAfter).not.toBeCloseTo(widthBefore, 0);

  // Unlocked: dragging the image moves it. Locked: it no longer reacts.
  const xBefore = Number(await img.getAttribute('x'));
  const ib = (await img.boundingBox())!;
  await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2);
  await page.mouse.down();
  await page.mouse.move(ib.x + ib.width / 2 + 60, ib.y + ib.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(Number(await img.getAttribute('x'))).toBeGreaterThan(xBefore);
  await page.getByRole('checkbox', { name: 'Lock' }).check();
  await expect(img).not.toHaveAttribute('data-hit');
});

test('lowered ceiling: draw an area and the wardrobe under it no longer fits', async ({ page }) => {
  await open(page);
  // The sample wardrobe stands in the niche at the top of the room. Draw a low area over it.
  const closet = (await page.locator('.instance.closet [data-hit=instance]').boundingBox())!;
  await page.getByRole('button', { name: 'Lowered ceiling area (C)' }).click();
  await page.locator('.tool-options .length-input input').fill('200');
  await page.locator('.tool-options .length-input input').press('Enter');
  await page.mouse.move(closet.x - 20, closet.y - 20);
  await page.mouse.down();
  await page.mouse.move(closet.x + closet.width + 20, closet.y + closet.height + 60, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.ceiling-label')).toHaveText(/Lowered ceiling · 200 cm/);
  await expect(page.locator('.inspector h3')).toHaveText('Lowered ceiling');
  await page.locator('.instance.closet [data-hit=instance]').click({ force: true });
  await expect(page.locator('.inspector .issue.error')).toContainText(
    'lowered ceiling “Lowered ceiling” (200 cm)',
  );
});

test('room ceiling height can be set', async ({ page }) => {
  await open(page);
  await page
    .locator('.room')
    .first()
    .click({ force: true, position: { x: 200, y: 200 } });
  const field = page.getByRole('group', { name: 'Ceiling height' }).locator('input');
  await expect(field).toHaveValue('250');
  await field.fill('245');
  await field.press('Enter');
  await expect(field).toHaveValue('245');
});

test('sliding doors: add a pocket door and switch it to a barn door', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Door (D)' }).click();
  await page.getByRole('group', { name: 'Type' }).locator('select').selectOption('pocket');
  // Click the middle of the room's left wall from inside.
  const wall = (await page.locator('.wall').nth(3).boundingBox())!;
  await page.mouse.move(wall.x + wall.width / 2 + 3, wall.y + wall.height / 2);
  await page.mouse.click(wall.x + wall.width / 2 + 3, wall.y + wall.height / 2);
  await expect(page.locator('.feature.door.pocket')).toHaveCount(1);
  await expect(page.locator('.inspector h3')).toHaveText('Pocket door');
  await page
    .locator('.inspector')
    .getByRole('group', { name: 'Type' })
    .locator('select')
    .selectOption('barn');
  await expect(page.locator('.feature.door.barn')).toHaveCount(1);
  await expect(page.locator('.inspector').getByRole('button', { name: 'Other wall face' })).toBeVisible();
});

test('appliances: place a refrigerator from the library', async ({ page }) => {
  await open(page);
  await expect(page.locator('.sidebar h4', { hasText: 'Appliances' })).toBeVisible();
  const before = await page.locator('.instance.furniture').count();
  await page.getByRole('button', { name: 'Refrigerator' }).click();
  const box = (await page.locator('.plan-svg').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 40);
  await expect(page.locator('.instance.furniture')).toHaveCount(before + 1);
});

test('projects: create from apartment template and duplicate it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.locator('.tpl-card', { hasText: '1-Bedroom apartment' }).click();
  await expect(page.locator('.room')).toHaveCount(4);
  await expect(page.getByLabel('Project name')).toHaveValue('1-Bedroom Apartment');
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Duplicate 1-Bedroom Apartment' }).click();
  await expect(page.getByLabel('Project name')).toHaveValue('1-Bedroom Apartment (copy)');
});

test('room finishes: change floor finish and wall colour with undo', async ({ page }) => {
  await open(page);
  await page
    .locator('.room')
    .first()
    .click({ force: true, position: { x: 200, y: 200 } });
  await page.getByRole('button', { name: 'Rich walnut' }).click();
  await expect(page.locator('.finish-chip.on')).toContainText('Rich walnut');
  await page.getByRole('button', { name: 'Sage' }).click();
  await expect(page.locator('.color-swatch.on')).toHaveAttribute('title', 'Sage');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expect(page.locator('.color-swatch.on')).not.toHaveAttribute('title', 'Sage');
  await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await expect(page.locator('.finish-chip.on')).not.toContainText('Rich walnut');
});

test('library search and furniture size presets', async ({ page }) => {
  await open(page);
  await page.getByLabel('Search furniture').fill('bath');
  await expect(page.getByRole('button', { name: 'Bathtub' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bed' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Bathtub' }).click();
  const box = (await page.locator('.plan-svg').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 40);
  await page.locator('.inspector').getByRole('button', { name: '180 × 80' }).click();
  await expect(page.locator('.inspector').getByRole('group', { name: 'Width' }).locator('input')).toHaveValue('180');
});

test('wall tool: Escape before second click leaves no orphan node, typed length creates wall', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Draw walls (W)' }).click();
  const nodesBefore = await page.locator('.node').count();
  const wallsBefore = await page.locator('.wall').count();
  const box = (await page.locator('.plan-svg').boundingBox())!;
  const sx = box.x + 120;
  const sy = box.y + box.height - 90;
  await page.mouse.click(sx, sy);
  await page.keyboard.press('Escape');
  await expect(page.locator('.node')).toHaveCount(nodesBefore);

  await page.getByRole('button', { name: 'Draw walls (W)' }).click();
  await page.mouse.click(sx, sy);
  await page.mouse.move(sx + 160, sy);
  await page.keyboard.type('300');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('.wall')).toHaveCount(wallsBefore + 1);
  await expect(page.locator('.dim-label', { hasText: '300' })).toBeVisible();
});

test('context bar: duplicate and rotate placed object', async ({ page }) => {
  await open(page);
  const countBefore = await page.locator('.instance.furniture').count();
  await page.locator('.instance.furniture [data-hit=instance]').first().click({ force: true });
  await expect(page.locator('.context-bar')).toBeVisible();
  await page.locator('.context-bar').getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.locator('.instance.furniture')).toHaveCount(countBefore + 1);
  await page.locator('.context-bar').getByRole('button', { name: 'Rotate right (E)' }).click();
  await expect(page.locator('.inspector h3')).toBeVisible();
});

test('door tool: place an open archway passage', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Door (D)' }).click();
  await page.getByRole('group', { name: 'Type' }).locator('select').selectOption('opening');
  const wall = (await page.locator('.wall').nth(3).boundingBox())!;
  await page.mouse.move(wall.x + wall.width / 2 + 3, wall.y + wall.height / 2);
  await page.mouse.click(wall.x + wall.width / 2 + 3, wall.y + wall.height / 2);
  await expect(page.locator('.feature.door.opening-arch')).toHaveCount(1);
  await expect(page.locator('.inspector h3')).toHaveText('Open archway');
});

test('split view & smart cutaway toggle without page errors', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await open(page);
  await page.getByRole('button', { name: 'Split' }).click();
  await expect(page.locator('.scene-3d canvas')).toBeVisible();
  const cutaway = page.getByRole('button', { name: 'Smart cutaway (lower front-facing exterior walls)' });
  await expect(cutaway).toHaveAttribute('aria-pressed', 'false');
  await cutaway.click();
  await expect(cutaway).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.instance.furniture [data-hit=instance]').first().click({ force: true });
  await expect(page.locator('.context-bar')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

