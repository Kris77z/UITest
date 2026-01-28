// Shared types for UnifiedTestFlow components

export interface AnalysisResult {
    summary: string;
    complexity: string;
    key_findings: string[];
    risks: string[];
}

export interface TestPlan {
    analysis?: AnalysisResult;
    reasoning: string;
    scenarios: { name: string; steps: string[]; expected: string }[];
    raw_plan: string;
}

export interface ServiceStatus {
    agentService?: { ok?: boolean; url?: string; configured?: boolean };
    demoApp?: { ok?: boolean; url?: string; configured?: boolean };
}

export interface GitChangeInfo {
    success: boolean;
    summary?: string;
    affected_routes?: string[];
    changes?: {
        modified: string[];
        added: string[];
        untracked: string[];
    };
    error?: string;
    base_branch?: string;    // 对比的基准分支
    project_path?: string;   // 检测的项目路径
}

export interface StreamingMessage {
    type: "status" | "result" | "error";
    timestamp?: string;
    message?: string;
    data?: any;
}

export interface ScenarioStatus {
    index: number;
    name: string;
    status: 'pending' | 'running' | 'passed' | 'failed';
    result?: string;
    stepsCount?: number;
}

export type ViewMode = 'hero' | 'prepare' | 'planning' | 'executing';
