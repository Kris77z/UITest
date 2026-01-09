export type PlanTarget = {
  testId?: string;
  role?: string;
  name?: string;
  text?: string;
  css?: string;
};

export type PlanStep =
  | { op: 'goto'; url: string }
  | { op: 'click'; target: PlanTarget }
  | { op: 'type'; target: PlanTarget; text: string }
  | { op: 'drag'; target: PlanTarget; toTarget: PlanTarget }
  | { op: 'use_session'; session: string }
  | {
      op: 'expect';
      type: 'visible' | 'hidden' | 'text' | 'url' | 'title' | 'enabled' | 'disabled';
      target?: PlanTarget;
      text?: string;
      value?: string;
      mode?: 'exact' | 'contains';
      timeoutMs?: number;
      pollMs?: number;
    }
  | { op: 'wait'; ms?: number; target?: PlanTarget };

export type Plan = {
  suite: string;
  baseUrl?: string;
  visualDiff?: {
    enabled?: boolean;
    threshold?: number;
    baselineDir?: string;
    ignoreRegions?: Array<{ x: number; y: number; width: number; height: number }>;
  };
  steps: PlanStep[];
};

export type PlanPatch = {
  op: 'insert_before' | 'insert_after' | 'replace' | 'delete';
  stepIndex: number;
  step?: PlanStep;
  reason?: string;
};

export type PlanStepResult = {
  index: number;
  op: PlanStep['op'];
  action: string;
  status: 'passed' | 'failed';
  session?: string;
  url?: string;
  title?: string;
  screenshotPath?: string;
  selectorHints?: {
    target?: string[];
    toTarget?: string[];
  };
  baselinePath?: string;
  diffPath?: string;
  diffRatio?: number;
  diffPassed?: boolean;
  baselineMissing?: boolean;
  errorType?: string;
  remediation?: string[];
  patches?: PlanPatch[];
  error?: string;
};

export type PlanRunResult = {
  suite: string;
  baseUrl?: string;
  startedAt: string;
  finishedAt?: string;
  steps: PlanStepResult[];
};
