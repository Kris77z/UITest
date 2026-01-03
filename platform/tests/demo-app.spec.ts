import { test, expect } from '@playwright/test';
import { capture } from '../utils/capture';

test.describe('Demo App Tests', () => {

    test('Login Success Flow', async ({ page }) => {
        // 1. Visit Login Page
        await page.goto('/');
        await expect(page.getByTestId('login-title')).toBeVisible();
        await capture(page, 'Visit Login Page');

        // 2. Fill Credentials
        await page.getByTestId('email-input').fill('test@example.com');
        await page.getByTestId('password-input').fill('password123');
        await capture(page, 'Fill Credentials');

        // 3. Submit
        await page.getByTestId('submit-button').click();
        await capture(page, 'Click Login');

        // 4. Verify Dashboard
        await expect(page).toHaveURL('/dashboard');
        await expect(page.getByTestId('user-email')).toContainText('test@example.com');
        await expect(page.getByTestId('welcome-card')).toBeVisible();
        await capture(page, 'Dashboard Loaded');
    });

    test('Login Validation Error', async ({ page }) => {
        await page.goto('/');
        await capture(page, 'Visit Verification Page');

        await page.getByTestId('submit-button').click();

        await expect(page.getByTestId('error-message')).toContainText('Email is required');
        await page.getByTestId('email-input').fill('test@example.com');
        await page.getByTestId('submit-button').click();
        await expect(page.getByTestId('error-message')).toContainText('Password is required');
        await capture(page, 'Validation Errors Shown');
    });

    test('Invalid Credentials', async ({ page }) => {
        await page.goto('/');

        await page.getByTestId('email-input').fill('wrong@user.com');
        await page.getByTestId('password-input').fill('wrongpass');
        await capture(page, 'Fill Invalid Creds');

        await page.getByTestId('submit-button').click();

        await expect(page.getByTestId('error-message')).toContainText('Invalid email or password');
        await capture(page, 'Error Message Displayed');
    });
});
