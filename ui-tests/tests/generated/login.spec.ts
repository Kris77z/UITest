import { test } from '@playwright/test';
import { Actor } from '@testla/screenplay';
import { BrowseTheWeb, Navigate } from '@testla/screenplay-playwright/web';
import { LoginForm } from '../../src/tasks/LoginForm';

const actorFor = (page) => Actor.named('UX Tester').can(BrowseTheWeb.using(page));

test.describe('Login form submission', () => {
  test('@smoke requires email', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/'));
    await user.attemptsTo(
      LoginForm.withCredentials({
        email: '',
        password: 'any-pass',
        expectError: 'Email is required',
      }),
    );
  });

  test('@smoke requires password', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/'));
    await user.attemptsTo(
      LoginForm.withCredentials({
        email: 'user@example.com',
        password: '',
        expectError: 'Password is required',
      }),
    );
  });

  test('@smoke rejects invalid credentials', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/'));
    await user.attemptsTo(
      LoginForm.withCredentials({
        email: 'invalid@example.com',
        password: 'wrong-pass',
        expectError: 'Invalid email or password',
      }),
    );
  });

  test('@smoke accepts valid credentials', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/'));
    await user.attemptsTo(
      LoginForm.withCredentials({
        email: 'test@example.com',
        password: 'password123',
      }),
    );
  });
});
