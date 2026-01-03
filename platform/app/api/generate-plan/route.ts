import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || 'http://localhost:8000';

interface GeneratePlanRequest {
    target_url?: string;
    code_context?: string;
    previous_plan?: string;
    user_feedback?: string;
    model?: string;
}

export async function POST(request: NextRequest) {
    try {
        const body: GeneratePlanRequest = await request.json();

        // Forward to Python agent service
        const response = await fetch(`${AGENT_SERVICE_URL}/api/generate-plan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                target_url: body.target_url || 'http://localhost:3002',
                code_context: body.code_context,
                previous_plan: body.previous_plan,
                user_feedback: body.user_feedback,
                model: body.model || 'gpt-4o',
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            return NextResponse.json(
                { error: `Agent service error: ${errorText}` },
                { status: response.status }
            );
        }

        const data = await response.json();
        return NextResponse.json(data);

    } catch (error) {
        console.error('Generate plan error:', error);
        return NextResponse.json(
            { error: `Failed to generate plan: ${error}` },
            { status: 500 }
        );
    }
}
