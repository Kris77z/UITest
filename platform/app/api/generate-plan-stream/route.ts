import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || 'http://localhost:8000';

interface GeneratePlanRequest {
    target_url?: string;
    project_path?: string;  // 目标项目路径
    code_context?: string;
    previous_plan?: string;
    user_feedback?: string;
    test_intent?: string;   // Light Mode 测试意图
    light_mode?: boolean;   // 是否启用轻量模式
}

/**
 * SSE Proxy for /api/generate-plan-stream
 * 
 * Forwards the request to the Python agent service and streams back the response.
 * This is needed because the browser can't directly connect to the Python service
 * due to CORS and port differences.
 */
export async function POST(request: NextRequest) {
    try {
        const body: GeneratePlanRequest = await request.json();

        // Forward to Python agent service (streaming endpoint)
        const response = await fetch(`${AGENT_SERVICE_URL}/api/generate-plan-stream`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                target_url: body.target_url || 'http://localhost:3002',
                project_path: body.project_path,  // 转发项目路径
                code_context: body.code_context,
                previous_plan: body.previous_plan,
                user_feedback: body.user_feedback,
                test_intent: body.test_intent,    // 转发测试意图
                light_mode: body.light_mode,      // 转发轻量模式标志
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            return new Response(
                `data: ${JSON.stringify({ type: 'error', message: errorText })}\n\n`,
                {
                    status: 200,
                    headers: {
                        'Content-Type': 'text/event-stream',
                        'Cache-Control': 'no-cache',
                        'Connection': 'keep-alive',
                    },
                }
            );
        }

        // Proxy the SSE stream
        const readable = response.body;
        if (!readable) {
            return new Response(
                `data: ${JSON.stringify({ type: 'error', message: 'No response body' })}\n\n`,
                {
                    status: 200,
                    headers: {
                        'Content-Type': 'text/event-stream',
                        'Cache-Control': 'no-cache',
                        'Connection': 'keep-alive',
                    },
                }
            );
        }

        // Return the proxied stream
        return new Response(readable, {
            status: 200,
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
                'X-Accel-Buffering': 'no',
            },
        });

    } catch (error) {
        console.error('Generate plan stream error:', error);
        return new Response(
            `data: ${JSON.stringify({ type: 'error', message: `Failed: ${error}` })}\n\n`,
            {
                status: 200,
                headers: {
                    'Content-Type': 'text/event-stream',
                    'Cache-Control': 'no-cache',
                    'Connection': 'keep-alive',
                },
            }
        );
    }
}
