import path from 'path';
import fs from 'fs/promises';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { injectAxe, getViolations } from '@axe-core/playwright';
import type { Plan, PlanPatch, PlanRunResult, PlanStep, PlanStepResult, PlanTarget } from './types';

export class PlanRunError extends Error {
  readonly result: PlanRunResult;
  readonly stepIndex: number;

  constructor(message: string, result: PlanRunResult, stepIndex: number) {
    super(message);
    this.name = 'PlanRunError';
    this.result = result;
    this.stepIndex = stepIndex;
  }
}

type RunOptions = {
  baseUrl?: string;
  artifactsDir: string;
  showOverlay?: boolean;
  stepDelayMs?: number;
};

const DEFAULT_SCREENSHOT_NAME = 'step';
type AxeImpact = 'minor' | 'moderate' | 'serious' | 'critical';
const IMPACT_ORDER: AxeImpact[] = ['minor', 'moderate', 'serious', 'critical'];

type StepExecutionResult = {
  violations?: Array<{
    id: string;
    impact?: string;
    description?: string;
    nodes?: Array<{ target: string[]; failureSummary?: string }>;
  }>;
  a11yPassed?: boolean;
};

const describeTarget = (target?: PlanTarget): string => {
  if (!target) return 'unknown-target';
  if (target.testId) return `testId=${target.testId}`;
  if (target.role) return `role=${target.role}${target.name ? ` name=${target.name}` : ''}`;
  if (target.text) return `text=${target.text}`;
  if (target.css) return `css=${target.css}`;
  return 'unknown-target';
};

const resolveLocator = (page: Page, target: PlanTarget): Locator => {
  if (target.testId) {
    return page.getByTestId(target.testId);
  }
  if (target.role) {
    return page.getByRole(target.role as never, {
      name: target.name,
    });
  }
  if (target.text) {
    return page.getByText(target.text);
  }
  if (target.css) {
    return page.locator(target.css);
  }
  throw new Error('Unsupported target selector. Provide testId, role, text, or css.');
};

const resolveUrl = (url: string, baseUrl?: string): string => {
  if (!baseUrl) return url;
  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return url;
  }
};

const actionLabel = (step: PlanStep): string => {
  if (step.op === 'use_session') {
    return `${step.op}(${step.session})`;
  }
  if ('target' in step && step.target) {
    if ('toTarget' in step && step.toTarget) {
      return `${step.op}(${describeTarget(step.target)} -> ${describeTarget(step.toTarget)})`;
    }
    return `${step.op}(${describeTarget(step.target)})`;
  }
  if ('url' in step && step.url) {
    return `${step.op}(${step.url})`;
  }
  if ('text' in step && step.text) {
    return `${step.op}(${step.text})`;
  }
  return step.op;
};

const buildSelectorHints = (
  step: PlanStep,
): { target?: string[]; toTarget?: string[] } => {
  const collect = (target?: PlanTarget): string[] | undefined => {
    if (!target) return undefined;
    const hints: string[] = [];
    if (target.testId) hints.push(`testId=${target.testId}`);
    if (target.role) hints.push(`role=${target.role}`);
    if (target.name) hints.push(`name=${target.name}`);
    if (target.text) hints.push(`text=${target.text}`);
    if (target.css) hints.push(`css=${target.css}`);
    return hints.length > 0 ? hints : undefined;
  };

  return {
    target: 'target' in step ? collect(step.target) : undefined,
    toTarget: 'toTarget' in step ? collect(step.toTarget) : undefined,
  };
};

const stepScreenshotPath = (dir: string, index: number): string => {
  const fileName = `${DEFAULT_SCREENSHOT_NAME}-${String(index + 1).padStart(2, '0')}.png`;
  return path.join(dir, fileName);
};

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 80) || 'suite';

const resolveBaselinePath = (plan: Plan, index: number): string => {
  const dir =
    plan.visualDiff?.baselineDir ??
    path.join(process.cwd(), 'visual-baselines');
  const suiteDir = path.join(dir, slugify(plan.suite));
  const fileName = `${DEFAULT_SCREENSHOT_NAME}-${String(index + 1).padStart(2, '0')}.png`;
  return path.join(suiteDir, fileName);
};

const applyIgnoreRegions = (
  image: PNG,
  regions: Array<{ x: number; y: number; width: number; height: number }>,
): void => {
  for (const region of regions) {
    const startX = Math.max(0, Math.floor(region.x));
    const startY = Math.max(0, Math.floor(region.y));
    const endX = Math.min(image.width, startX + Math.floor(region.width));
    const endY = Math.min(image.height, startY + Math.floor(region.height));
    for (let y = startY; y < endY; y += 1) {
      for (let x = startX; x < endX; x += 1) {
        const idx = (image.width * y + x) << 2;
        image.data[idx] = 0;
        image.data[idx + 1] = 0;
        image.data[idx + 2] = 0;
        image.data[idx + 3] = 255;
      }
    }
  }
};

const computeVisualDiff = async (
  currentPath: string,
  baselinePath: string,
  diffPath: string,
  threshold: number,
  ignoreRegions?: Array<{ x: number; y: number; width: number; height: number }>,
): Promise<{ diffRatio: number; diffPassed: boolean }> => {
  const [currentBuffer, baselineBuffer] = await Promise.all([
    fs.readFile(currentPath),
    fs.readFile(baselinePath),
  ]);
  const current = PNG.sync.read(currentBuffer);
  const baseline = PNG.sync.read(baselineBuffer);

  if (current.width !== baseline.width || current.height !== baseline.height) {
    return { diffRatio: 1, diffPassed: false };
  }

  if (ignoreRegions && ignoreRegions.length > 0) {
    applyIgnoreRegions(current, ignoreRegions);
    applyIgnoreRegions(baseline, ignoreRegions);
  }

  const diff = new PNG({ width: current.width, height: current.height });
  const diffPixels = pixelmatch(
    baseline.data,
    current.data,
    diff.data,
    current.width,
    current.height,
    { threshold: 0.1 },
  );
  const diffRatio = diffPixels / (current.width * current.height);
  await fs.mkdir(path.dirname(diffPath), { recursive: true });
  await fs.writeFile(diffPath, PNG.sync.write(diff));
  return { diffRatio, diffPassed: diffRatio <= threshold };
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error);
};

const classifyError = (message: string): string => {
  const lower = message.toLowerCase();
  if (lower.includes('accessibility') || lower.includes('a11y')) {
    return 'A11yViolation';
  }
  if (lower.includes("timeout")) {
    if (lower.includes("navigation") || lower.includes("page.goto")) return "NavigationTimeout";
    return "Timeout";
  }
  if (lower.includes("target closed") || lower.includes("page closed") || lower.includes("browser closed")) {
    return "BrowserClosed";
  }
  if (lower.includes("strict mode violation")) return "SelectorAmbiguous";
  if (lower.includes("element is not attached") || lower.includes("detached from the dom")) {
    return "ElementDetached";
  }
  if (lower.includes("not visible")) return "ElementNotVisible";
  if (lower.includes("not enabled")) return "ElementNotEnabled";
  if (lower.includes("not attached")) return "ElementNotFound";
  if (lower.includes("intercepts pointer events") || lower.includes("covered")) return "ElementCovered";
  if (lower.includes("element is not stable")) return "ElementNotStable";
  if (lower.includes("expect") || lower.includes("tohave") || lower.includes("assert")) return "AssertionFailed";
  if (lower.includes("selector") || lower.includes("locator")) return "ElementNotFound";
  return "Unknown";
};

const remediationHints = (errorType: string): string[] => {
  switch (errorType) {
    case "A11yViolation":
      return [
        "Fix critical/serious accessibility violations reported by axe (labels, contrast, roles).",
        "Use accessible names (aria-label/role) and ensure interactive elements are keyboard reachable.",
      ];
    case "SelectorAmbiguous":
      return [
        "Refine the selector with role + name or data-testid.",
        "Use a unique data-testid on the intended element.",
      ];
    case "ElementNotFound":
      return [
        "Confirm the selector (data-testid/role/text) exists on the target page.",
        "Add a stable data-testid or aria-label to the element.",
        "Ensure the page or container has loaded before interacting.",
      ];
    case "ElementNotVisible":
      return [
        "Scroll the element into view or wait for it to become visible.",
        "Check if the element is hidden behind tabs/accordions.",
      ];
    case "ElementNotEnabled":
      return [
        "Wait for the element to become enabled before interacting.",
        "Check for form validation or loading state blocking input.",
      ];
    case "ElementDetached":
      return [
        "Retry after UI re-render completes.",
        "Avoid stale references by re-locating the element before action.",
      ];
    case "ElementCovered":
      return [
        "Check for overlays/modals covering the target element.",
        "Scroll the element into view before clicking.",
        "Wait for animations to complete before interaction.",
      ];
    case "ElementNotStable":
      return [
        "Wait for animations/layout shifts to complete before interaction.",
        "Reduce motion or add a small delay before the step.",
      ];
    case "Timeout":
      return [
        "Increase the step timeout or add an explicit wait for visibility.",
        "Verify navigation or API responses are not blocking rendering.",
      ];
    case "NavigationTimeout":
      return [
        "Confirm the target URL is reachable and not blocked by auth.",
        "Wait for URL change before assertions.",
      ];
    case "BrowserClosed":
      return [
        "Ensure the browser/page stays open for the duration of the run.",
        "Check for crashes or premature teardown in the test runner.",
      ];
    case "AssertionFailed":
      return [
        "Verify the expected text/state matches the UI.",
        "Check if the app uses async loading and wait for stable state.",
      ];
    default:
      return ["Review the error message and adjust selector or timing."];
  }
};

const suggestPatches = (step: PlanStep, stepIndex: number, errorType: string): PlanPatch[] => {
  const patches: PlanPatch[] = [];
  const hasTarget = 'target' in step && step.target;

  if (errorType === 'SelectorAmbiguous' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', target: step.target },
      reason: 'Wait for a stable DOM and refine selector if still ambiguous.',
    });
  }

  if (errorType === 'ElementNotFound' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', target: step.target },
      reason: 'Wait for target to appear before interacting.',
    });
  }

  if (errorType === 'ElementNotVisible' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', target: step.target },
      reason: 'Wait for the element to be visible before interacting.',
    });
  }

  if (errorType === 'ElementNotEnabled' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'expect', type: 'enabled', target: step.target },
      reason: 'Ensure the element is enabled before interacting.',
    });
  }

  if (errorType === 'ElementDetached' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', target: step.target },
      reason: 'Wait for re-render to settle before action.',
    });
  }

  if (errorType === 'ElementCovered') {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', ms: 500 },
      reason: 'Wait for animations/overlays to clear before interaction.',
    });
  }

  if (errorType === 'ElementNotStable') {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', ms: 300 },
      reason: 'Let layout shifts/animations settle before interaction.',
    });
  }

  if (errorType === 'Timeout') {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', ms: 1000 },
      reason: 'Add a short delay before the step to allow UI to settle.',
    });
  }

  if (errorType === 'NavigationTimeout' && step.op === 'goto') {
    patches.push({
      op: 'replace',
      stepIndex,
      step: { op: 'goto', url: step.url },
      reason: 'Retry navigation; consider increasing navigation timeout.',
    });
    if (step.url.startsWith('/')) {
      patches.push({
        op: 'insert_after',
        stepIndex,
        step: { op: 'expect', type: 'url', text: step.url, mode: 'contains', timeoutMs: 2000 },
        reason: 'Assert the expected URL after navigation to catch redirects early.',
      });
    }
  }

  if (errorType === 'AssertionFailed' && step.op === 'expect' && hasTarget) {
    patches.push({
      op: 'insert_before',
      stepIndex,
      step: { op: 'wait', target: step.target },
      reason: 'Wait for UI state to settle before asserting.',
    });
  }

  return patches;
};

const runA11yCheck = async (
  page: Page,
  step: Extract<PlanStep, { op: 'ux_check' }>,
): Promise<StepExecutionResult> => {
  await injectAxe(page);
  const rawViolations = await getViolations(page, {
    runOnly: step.runOnly ?? ['wcag2a', 'wcag2aa'],
  });
  const minImpact = step.impactThreshold ?? 'serious';
  const filtered = rawViolations.filter((v) => {
    if (!v.impact) return true;
    const idx = IMPACT_ORDER.indexOf(v.impact as AxeImpact);
    const thresholdIdx = IMPACT_ORDER.indexOf(minImpact);
    return idx >= thresholdIdx;
  });
  const violations = filtered.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.description,
    nodes: v.nodes?.map((n) => ({
      target: (n.target as string[]) ?? [],
      failureSummary: n.failureSummary,
    })),
  }));
  return {
    violations,
    a11yPassed: violations.length === 0,
  };
};

const executeStep = async (page: Page, step: PlanStep, baseUrl?: string): Promise<StepExecutionResult> => {
  switch (step.op) {
    case 'goto': {
      await page.goto(resolveUrl(step.url, baseUrl));
      return {};
    }
    case 'click': {
      const locator = resolveLocator(page, step.target);
      await locator.click();
      return {};
    }
    case 'type': {
      const locator = resolveLocator(page, step.target);
      await locator.fill(step.text);
      return {};
    }
    case 'drag': {
      const source = resolveLocator(page, step.target);
      const destination = resolveLocator(page, step.toTarget);
      await source.dragTo(destination);
      return {};
    }
    case 'expect': {
      const expected = step.value ?? step.text ?? '';
      const mode = step.mode ?? 'exact';
      switch (step.type) {
        case 'visible': {
          if (!step.target) throw new Error('expect.visible requires target');
          await expect(resolveLocator(page, step.target)).toBeVisible();
          return {};
        }
        case 'hidden': {
          if (!step.target) throw new Error('expect.hidden requires target');
          await expect(resolveLocator(page, step.target)).toBeHidden();
          return {};
        }
        case 'text': {
          if (!step.target) throw new Error('expect.text requires target');
          await expect(resolveLocator(page, step.target)).toHaveText(expected);
          return {};
        }
        case 'enabled': {
          if (!step.target) throw new Error('expect.enabled requires target');
          await expect(resolveLocator(page, step.target)).toBeEnabled();
          return {};
        }
        case 'disabled': {
          if (!step.target) throw new Error('expect.disabled requires target');
          await expect(resolveLocator(page, step.target)).toBeDisabled();
          return {};
        }
        case 'url': {
          if (!expected) throw new Error('expect.url requires value or text');
          if (step.timeoutMs || step.pollMs || step.mode) {
            const timeoutMs = step.timeoutMs ?? 1000;
            const pollMs = step.pollMs ?? 100;
            const deadline = Date.now() + timeoutMs;
            let matched = false;
            while (Date.now() < deadline) {
              const current = page.url();
              if (mode === 'contains') {
                matched = current.includes(expected);
              } else if (expected.startsWith('/')) {
                try {
                  matched = new URL(current).pathname === expected;
                } catch {
                  matched = current === expected;
                }
              } else {
                matched = current === expected;
              }
              if (matched) break;
              await page.waitForTimeout(pollMs);
            }
            if (!matched) {
              throw new Error(`expect.url timed out waiting for ${expected}`);
            }
            return {};
          }
          await expect(page).toHaveURL(expected);
          return {};
        }
        case 'title': {
          if (!expected) throw new Error('expect.title requires value or text');
          await expect(page).toHaveTitle(expected);
          return {};
        }
        default:
          throw new Error(`Unsupported expect type: ${step.type}`);
      }
    }
    case 'wait': {
      if (step.ms) {
        await page.waitForTimeout(step.ms);
        return {};
      }
      if (step.target) {
        await resolveLocator(page, step.target).waitFor({ state: 'visible' });
        return {};
      }
      throw new Error('wait requires ms or target');
    }
    case 'use_session': {
      return {};
    }
    case 'ux_check': {
      return runA11yCheck(page, step);
    }
    default:
      throw new Error(`Unsupported step op: ${(step as PlanStep).op}`);
  }
};

const ensureOverlay = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    if (document.getElementById('plan-overlay-root')) return;

    const style = document.createElement('style');
    style.textContent = `
      @keyframes planPulse {
        0% { box-shadow: 0 0 0 0 rgba(59,130,246,0.15), inset 0 0 0 1px rgba(59,130,246,0.35); }
        50% { box-shadow: 0 0 0 10px rgba(59,130,246,0.2), inset 0 0 0 1px rgba(59,130,246,0.55); }
        100% { box-shadow: 0 0 0 0 rgba(59,130,246,0.15), inset 0 0 0 1px rgba(59,130,246,0.35); }
      }
      @keyframes planBlink {
        0%, 100% { opacity: 0.3; }
        50% { opacity: 1; }
      }
    `;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'plan-overlay-root';
    root.style.position = 'fixed';
    root.style.inset = '0';
    root.style.pointerEvents = 'none';
    root.style.zIndex = '2147483647';
    root.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

    const label = document.createElement('div');
    label.id = 'plan-overlay-label';
    label.style.position = 'absolute';
    label.style.left = '16px';
    label.style.top = '16px';
    label.style.padding = '8px 12px';
    label.style.background = 'rgba(15, 23, 42, 0.9)';
    label.style.color = '#e2e8f0';
    label.style.border = '1px solid rgba(148, 163, 184, 0.4)';
    label.style.borderRadius = '10px';
    label.style.fontSize = '12px';
    label.style.boxShadow = '0 8px 24px rgba(0,0,0,0.35)';

    const frame = document.createElement('div');
    frame.id = 'plan-overlay-frame';
    frame.style.position = 'absolute';
    frame.style.inset = '12px';
    frame.style.borderRadius = '18px';
    frame.style.animation = 'planPulse 1.4s ease-in-out infinite';

    const highlight = document.createElement('div');
    highlight.id = 'plan-overlay-highlight';
    highlight.style.position = 'absolute';
    highlight.style.border = '2px solid rgba(59, 130, 246, 0.9)';
    highlight.style.borderRadius = '10px';
    highlight.style.boxShadow = '0 0 0 4px rgba(59, 130, 246, 0.2)';
    highlight.style.transition = 'all 120ms ease-out';
    highlight.style.display = 'none';

    const pointer = document.createElement('div');
    pointer.id = 'plan-overlay-pointer';
    pointer.style.position = 'absolute';
    pointer.style.width = '14px';
    pointer.style.height = '14px';
    pointer.style.borderRadius = '999px';
    pointer.style.background = 'rgba(248, 250, 252, 0.95)';
    pointer.style.border = '2px solid rgba(15, 23, 42, 0.9)';
    pointer.style.boxShadow = '0 6px 16px rgba(0,0,0,0.25)';
    pointer.style.transform = 'translate(-50%, -50%)';
    pointer.style.transition = 'left 120ms ease-out, top 120ms ease-out';
    pointer.style.display = 'none';

    const status = document.createElement('div');
    status.id = 'plan-overlay-status';
    status.style.position = 'absolute';
    status.style.left = '50%';
    status.style.bottom = '18px';
    status.style.transform = 'translateX(-50%)';
    status.style.padding = '6px 12px';
    status.style.background = 'rgba(15, 23, 42, 0.9)';
    status.style.color = '#e2e8f0';
    status.style.border = '1px solid rgba(148, 163, 184, 0.4)';
    status.style.borderRadius = '999px';
    status.style.fontSize = '12px';
    status.style.display = 'flex';
    status.style.alignItems = 'center';
    status.style.gap = '8px';
    status.style.boxShadow = '0 8px 24px rgba(0,0,0,0.35)';

    const dot = document.createElement('span');
    dot.id = 'plan-overlay-status-dot';
    dot.textContent = '●';
    dot.style.color = '#ef4444';
    dot.style.animation = 'planBlink 1s ease-in-out infinite';
    status.appendChild(dot);

    const statusText = document.createElement('span');
    statusText.id = 'plan-overlay-status-text';
    statusText.textContent = 'AI Running';
    status.appendChild(statusText);

    root.appendChild(label);
    root.appendChild(frame);
    root.appendChild(highlight);
    root.appendChild(pointer);
    root.appendChild(status);
    document.body.appendChild(root);
  });
};

const setOverlayStatus = async (page: Page, text: string, active: boolean): Promise<void> => {
  await page.evaluate(
    ({ statusText, isActive }) => {
      const statusEl = document.getElementById('plan-overlay-status');
      const textEl = document.getElementById('plan-overlay-status-text');
      const frameEl = document.getElementById('plan-overlay-frame');
      if (textEl) textEl.textContent = statusText;
      if (statusEl) statusEl.style.display = isActive ? 'flex' : 'none';
      if (frameEl) frameEl.style.display = isActive ? 'block' : 'none';
    },
    { statusText: text, isActive: active },
  );
};

const visualizeStep = async (page: Page, step: PlanStep, showOverlay?: boolean): Promise<void> => {
  if (!showOverlay) return;
  await ensureOverlay(page);

  let box: { x: number; y: number; width: number; height: number } | null = null;
  if ('target' in step && step.target) {
    const locator = resolveLocator(page, step.target);
    try {
      await locator.scrollIntoViewIfNeeded();
    } catch {
      // ignore
    }
    try {
      box = await locator.boundingBox();
    } catch {
      box = null;
    }
  }

  const label = actionLabel(step);
  await page.evaluate(
    ({ labelText, boxValue }) => {
      const labelEl = document.getElementById('plan-overlay-label');
      if (labelEl) labelEl.textContent = labelText;

      const highlightEl = document.getElementById('plan-overlay-highlight');
      const pointerEl = document.getElementById('plan-overlay-pointer');

      if (!highlightEl || !pointerEl) return;

      if (!boxValue) {
        highlightEl.style.display = 'none';
        pointerEl.style.display = 'none';
        return;
      }

      highlightEl.style.display = 'block';
      highlightEl.style.left = `${boxValue.x}px`;
      highlightEl.style.top = `${boxValue.y}px`;
      highlightEl.style.width = `${boxValue.width}px`;
      highlightEl.style.height = `${boxValue.height}px`;

      pointerEl.style.display = 'block';
      pointerEl.style.left = `${boxValue.x + boxValue.width / 2}px`;
      pointerEl.style.top = `${boxValue.y + boxValue.height / 2}px`;
    },
    { labelText: label, boxValue: box },
  );
};

export const runPlan = async (
  page: Page,
  plan: Plan,
  options: RunOptions,
): Promise<PlanRunResult> => {
  const browser = page.context().browser();
  const sessions = new Map<string, { page: Page; owned: boolean }>();
  let currentSession = 'default';
  let currentPage = page;
  sessions.set(currentSession, { page, owned: false });

  const result: PlanRunResult = {
    suite: plan.suite,
    baseUrl: plan.baseUrl ?? options.baseUrl,
    startedAt: new Date().toISOString(),
    steps: [],
  };
  const a11yViolationsByStep: Array<{ index: number; violations: NonNullable<PlanStepResult['violations']> }> = [];

  const showOverlay = options.showOverlay ?? true;
  const stepDelayMs = options.stepDelayMs ?? 0;

  try {
    for (let index = 0; index < plan.steps.length; index += 1) {
      const step = plan.steps[index];
      if (step.op === 'use_session') {
        const existing = sessions.get(step.session);
        if (existing) {
        currentSession = step.session;
        currentPage = existing.page;
      } else {
        if (!browser) {
          throw new Error('Browser instance unavailable for new session');
        }
        const context = await browser.newContext();
        const newPage = await context.newPage();
        sessions.set(step.session, { page: newPage, owned: true });
        currentSession = step.session;
        currentPage = newPage;
      }
    }
      const stepResult: PlanStepResult = {
        index,
        op: step.op,
        action: actionLabel(step),
        status: 'passed',
        session: currentSession,
        selectorHints: buildSelectorHints(step),
      };
    let stepError: unknown = null;

    try {
      if (step.op !== 'goto' && step.op !== 'use_session') {
        await visualizeStep(currentPage, step, showOverlay);
        await setOverlayStatus(currentPage, `AI Running · ${actionLabel(step)}`, showOverlay);
        if (stepDelayMs > 0) {
          await currentPage.waitForTimeout(stepDelayMs);
        }
      }
      const execResult = await executeStep(currentPage, step, result.baseUrl);
      if (execResult?.violations) {
        stepResult.violations = execResult.violations;
      }
      if (execResult?.a11yPassed !== undefined) {
        stepResult.a11yPassed = execResult.a11yPassed;
      }
      if (execResult?.violations && execResult.violations.length > 0) {
        stepResult.status = 'failed';
        stepResult.error = `Accessibility violations: ${execResult.violations.length}`;
        stepResult.errorType = 'A11yViolation';
        stepResult.remediation = remediationHints('A11yViolation');
        stepError = new Error(stepResult.error);
      }
      if (step.op === 'goto') {
        await visualizeStep(currentPage, step, showOverlay);
        await setOverlayStatus(currentPage, `AI Running · ${actionLabel(step)}`, showOverlay);
        if (stepDelayMs > 0) {
          await currentPage.waitForTimeout(stepDelayMs);
        }
      }
    } catch (error) {
      stepError = error;
      stepResult.status = 'failed';
      const message = getErrorMessage(error);
      stepResult.error = message;
      stepResult.errorType = classifyError(message);
      stepResult.remediation = remediationHints(stepResult.errorType);
      stepResult.patches = suggestPatches(step, index, stepResult.errorType);
    } finally {
      try {
        stepResult.url = currentPage.url();
      } catch {
        stepResult.url = undefined;
      }
      try {
        stepResult.title = await currentPage.title();
      } catch {
        stepResult.title = undefined;
      }
      const screenshotPath = stepScreenshotPath(options.artifactsDir, index);
      try {
        await currentPage.screenshot({ path: screenshotPath, fullPage: true });
        stepResult.screenshotPath = screenshotPath;
      } catch {
        stepResult.screenshotPath = undefined;
      }

      const visualDiff = plan.visualDiff?.enabled ?? false;
      if (visualDiff && stepResult.screenshotPath) {
        const baselinePath = resolveBaselinePath(plan, index);
        stepResult.baselinePath = baselinePath;
        try {
          await fs.access(baselinePath);
          const diffPath = path.join(
            options.artifactsDir,
            `diff-${String(index + 1).padStart(2, '0')}.png`,
          );
          const threshold = plan.visualDiff?.threshold ?? 0.01;
          const { diffRatio, diffPassed } = await computeVisualDiff(
            stepResult.screenshotPath,
            baselinePath,
            diffPath,
            threshold,
            plan.visualDiff?.ignoreRegions,
          );
          stepResult.diffPath = diffPath;
          stepResult.diffRatio = diffRatio;
          stepResult.diffPassed = diffPassed;
        } catch {
          stepResult.baselineMissing = true;
        }
      }

      result.steps.push(stepResult);
    }

      if (stepError) {
        result.finishedAt = new Date().toISOString();
        await setOverlayStatus(currentPage, 'AI Paused', showOverlay);
        throw new PlanRunError(getErrorMessage(stepError), result, index);
      }

      if (stepResult.violations && stepResult.violations.length > 0) {
        a11yViolationsByStep.push({ index, violations: stepResult.violations });
      }
    }

    if (showOverlay) {
      await setOverlayStatus(currentPage, 'AI Completed', true);
    }
    if (a11yViolationsByStep.length > 0) {
      const total = a11yViolationsByStep.reduce((sum, s) => sum + s.violations.length, 0);
      result.a11ySummary = {
        totalViolations: total,
        stepsWithViolations: a11yViolationsByStep.length,
        violationsByStep: a11yViolationsByStep,
      };
    }
    result.finishedAt = new Date().toISOString();
    return result;
  } finally {
    for (const session of sessions.values()) {
      if (session.owned) {
        try {
          await session.page.context().close();
        } catch {
          // ignore
        }
      }
    }
  }
};
