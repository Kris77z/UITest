import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// browser-agent 服务地址
const BROWSER_AGENT_URL = process.env.BROWSER_AGENT_URL || 'http://localhost:8001';

interface SmokeTestRequest {
    url: string;
    headless?: boolean;
}

/**
 * POST /api/browser-agent/smoke-test
 * 
 * 执行冒烟测试 - 运行所有确定性 Skills
 * 这是 "隐形守护者" 模式的前端入口
 */
export async function POST(request: NextRequest) {
    try {
        const body: SmokeTestRequest = await request.json();

        const response = await fetch(`${BROWSER_AGENT_URL}/api/skills/smoke-test`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            return NextResponse.json(
                { passed: false, error: `Browser agent returned ${response.status}` },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('Smoke test proxy error:', error);
        return NextResponse.json(
            { passed: false, error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
