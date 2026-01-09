import fs from 'fs';
import path from 'path';
import { test } from '@playwright/test';
import { runPlan, PlanRunError } from '../src/plan/runner';
import type { Plan, PlanRunResult } from '../src/plan/types';

const resolvePlanPath = (): string => {
  const envPath = process.env.PLAN_PATH;
  if (envPath) {
    return path.resolve(envPath);
  }
  return path.resolve(process.cwd(), 'docs', 'plan-samples', 'login.json');
};

const loadPlan = (planPath: string): Plan => {
  if (!fs.existsSync(planPath)) {
    throw new Error(`Plan file not found at ${planPath}. Set PLAN_PATH to override.`);
  }
  const raw = fs.readFileSync(planPath, 'utf-8');
  return JSON.parse(raw) as Plan;
};

test('plan runner executes a DSL plan', async ({ page }, testInfo) => {
  const planPath = resolvePlanPath();
  const plan = loadPlan(planPath);
  const baseUrl = plan.baseUrl ?? (testInfo.project.use?.baseURL as string | undefined);
  const showOverlay = process.env.PLAN_OVERLAY !== 'false';
  const stepDelayMs = process.env.PLAN_STEP_DELAY
    ? Number(process.env.PLAN_STEP_DELAY)
    : undefined;
  const keepOpenMs = process.env.PLAN_KEEP_OPEN_MS
    ? Number(process.env.PLAN_KEEP_OPEN_MS)
    : 0;

  const artifactsDir = path.join(testInfo.outputDir, 'plan-run');
  await fs.promises.mkdir(artifactsDir, { recursive: true });
  const resultPath = path.join(artifactsDir, 'plan-results.json');

  let runResult: PlanRunResult | null = null;

  try {
    runResult = await runPlan(page, plan, {
      artifactsDir,
      baseUrl,
      showOverlay,
      stepDelayMs,
    });
  } catch (error) {
    if (error instanceof PlanRunError) {
      runResult = error.result;
    }
    throw error;
  } finally {
    if (keepOpenMs > 0) {
      await page.waitForTimeout(keepOpenMs);
    }
    if (runResult) {
      await fs.promises.writeFile(resultPath, JSON.stringify(runResult, null, 2));
    }
  }
});
