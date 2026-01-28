import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// browser-agent 服务地址
const BROWSER_AGENT_URL = process.env.BROWSER_AGENT_URL || 'http://localhost:8001';

interface RunTaskRequest {
    task: string;
    url?: string;
    headless?: boolean;
}

/**
 * POST /api/browser-agent/run
 * 
 * 代理请求到 browser-agent 服务的 /api/run-task 接口
 */
export async function POST(request: NextRequest) {
    try {
        const body: RunTaskRequest = await request.json();

        const response = await fetch(`${BROWSER_AGENT_URL}/api/run-task`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            return NextResponse.json(
                { success: false, error: `Browser agent returned ${response.status}` },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('Browser agent proxy error:', error);
        return NextResponse.json(
            { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}

/**
 * GET /api/browser-agent/run
 * 
 * 健康检查
 */
export async function GET() {
    try {
        const response = await fetch(`${BROWSER_AGENT_URL}/health`);
        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { status: 'error', message: 'Browser agent service unavailable' },
            { status: 503 }
        );
    }
}
