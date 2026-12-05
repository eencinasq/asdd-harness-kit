import { expect, test } from '@playwright/test';
import { LoginPage } from '../pages/login.page';

const email = process.env.QA_LOGIN_EMAIL ?? '';
const password = process.env.QA_LOGIN_PASSWORD ?? '';

test.describe('login', () => {
  test('signs in with valid credentials', { tag: '@TC-001' }, async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(email, password);
    await expect(login.accountMenu()).toBeVisible();
  });

  test('rejects a wrong password', { tag: '@TC-002' }, async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await login.signIn(email, 'not-the-password');
    await expect(login.error()).toHaveText('Invalid credentials');
  });

  // Deliberate orphan: no case link tag.
  test('shows the forgot-password link', async ({ page }) => {
    const login = new LoginPage(page);
    await login.open();
    await expect(page.getByTestId('forgot-password')).toBeVisible();
  });
});
