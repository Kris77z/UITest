import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// browser-agent 服务地址
const BROWSER_AGENT_URL = process.env.BROWSER_AGENT_URL || 'http://localhost:8001';

/**
 * GET /api/browser-agent/skills
 * 
 * 获取所有可用的 Skills 列表
 */
export async function GET() {
    try {
        const response = await fetch(`${BROWSER_AGENT_URL}/api/skills`);
        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error('Skills list error:', error);
        return NextResponse.json(
            { skills: [], error: 'Browser agent service unavailable' },
            { status: 503 }
        );
    }
}
