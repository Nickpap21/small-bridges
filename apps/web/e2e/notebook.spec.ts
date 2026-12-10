import { expect, test } from '@playwright/test';

/** Boards G01 and G07, the parent's notebook. */
test.describe('the notebook', () => {
  test('opens on the note from school and the class lesson', async ({ page }) => {
    await page.goto('/gonios');
    await expect(page.getByRole('banner')).toContainText('Γιάννης');
    await expect(page.getByRole('banner')).toContainText('Τρίτη 8 Δεκεμβρίου');
    await expect(page.getByRole('heading', { name: 'ΑΠΟ ΤΟ ΣΧΟΛΕΙΟ' })).toBeVisible();
    await expect(page.getByText('Θέλει βοήθεια:')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'ΤΟ ΜΑΘΗΜΑ ΤΗΣ ΤΑΞΗΣ' })).toBeVisible();
    await expect(page.getByText('πα + πί')).toBeVisible();
    await expect(page.locator('[data-lesson-object="duck"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' })).toBeVisible();
  });

  test('moves between its tabs, and back again with the back button', async ({ page }) => {
    await page.goto('/gonios');
    const tabs = page.getByRole('navigation', { name: 'Ενότητες' });
    await expect(tabs.getByRole('link')).toHaveText(['Σημειώσεις', 'Μαθήματα', 'Το παιδί']);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText('Σημειώσεις');

    await tabs.getByRole('link', { name: 'Το παιδί' }).click();
    await expect(page).toHaveURL(/\/gonios\/paidi$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Το παιδί');
    await expect(tabs.locator('[aria-current="page"]')).toHaveText('Το παιδί');

    await page.goBack();
    await expect(page.getByRole('heading', { name: 'ΑΠΟ ΤΟ ΣΧΟΛΕΙΟ' })).toBeVisible();
  });

  test('lets the parent choose how much the app moves', async ({ page }) => {
    await page.goto('/gonios/paidi');
    const motion = page.getByRole('group', { name: 'ΚΙΝΗΣΗ' });
    await expect(motion.getByRole('button', { pressed: true })).toHaveText('Ήρεμα');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'calm');

    await motion.getByRole('button', { name: 'Ακίνητα' }).click();
    await expect(motion.getByRole('button', { pressed: true })).toHaveText('Ακίνητα');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'still');
  });

  test('shows the three marks and the three ways to write', async ({ page }) => {
    await page.goto('/gonios/paidi');
    const marks = page.getByRole('group', { name: 'ΤΟ ΣΗΜΑΔΙ ΤΟΥ' });
    await expect(marks.getByRole('button')).toHaveCount(3);
    await expect(marks.getByRole('button', { pressed: true })).toHaveAccessibleName('Τρίγωνο');
    await marks.getByRole('button', { name: 'Κύκλος' }).click();
    await expect(marks.getByRole('button', { pressed: true })).toHaveAccessibleName('Κύκλος');
    await expect(page.getByRole('group', { name: 'ΠΩΣ ΓΡΑΦΕΙ' }).getByRole('button')).toHaveText(['Δάχτυλο', 'Κάρτες', 'Πλήκτρα']);
  });

  test('keeps what the parent chose on the device', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΤΟ ΣΗΜΑΔΙ ΤΟΥ' }).getByRole('button', { name: 'Τετράγωνο' }).click();
    await page.getByRole('group', { name: 'ΗΧΟΣ' }).getByRole('button', { name: 'Χαμηλά' }).click();
    await page.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { name: 'Κανονικά' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'normal');
    // Moving to another page of the notebook gives the device time to write.
    await page.getByRole('navigation', { name: 'Ενότητες' }).getByRole('link', { name: 'Σημειώσεις' }).click();
    await expect(page.getByRole('heading', { name: 'ΑΠΟ ΤΟ ΣΧΟΛΕΙΟ' })).toBeVisible();

    await page.goto('/gonios/paidi');
    await expect(page.getByRole('group', { name: 'ΤΟ ΣΗΜΑΔΙ ΤΟΥ' }).getByRole('button', { pressed: true })).toHaveAccessibleName('Τετράγωνο');
    await expect(page.getByRole('group', { name: 'ΗΧΟΣ' }).getByRole('button', { pressed: true })).toHaveText('Χαμηλά');
    await expect(page.getByRole('group', { name: 'ΚΙΝΗΣΗ' }).getByRole('button', { pressed: true })).toHaveText('Κανονικά');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'normal');
  });

  test('says plainly that the keyboard is not there yet', async ({ page }) => {
    await page.goto('/gonios/paidi');
    await page.getByRole('group', { name: 'ΠΩΣ ΓΡΑΦΕΙ' }).getByRole('button', { name: 'Πλήκτρα' }).click();
    await expect(page.getByText('Τα πλήκτρα έρχονται αργότερα. Μέχρι τότε το παιδί γράφει με κάρτες.')).toBeVisible();
  });

  test('opens the lesson from the note with one tap', async ({ page }) => {
    await page.goto('/gonios');
    await page.getByRole('button', { name: 'Άνοιξε το μάθημα «παπί»' }).click();
    await expect(page).toHaveURL(/\/paidi$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Γεια σου, Γιάννη!');
  });
});
