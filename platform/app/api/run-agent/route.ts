import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || 'http://localhost:8000';

interface RunAgentRequest {
    task: string;
    max_steps?: number;
    model?: string;
}

export async function POST(request: NextRequest) {
    const body: RunAgentRequest = await request.json();

    // Validate
    if (!body.task) {
        return Response.json({ error: 'Task is required' }, { status: 400 });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        async start(controller) {
            try {
                // Connect to Python agent service via WebSocket
                const ws = new WebSocket(`ws://${new URL(AGENT_SERVICE_URL).host}/ws/run`);

                ws.onopen = () => {
                    // Send task to agent
                    ws.send(JSON.stringify({
                        task: body.task,
                        max_steps: body.max_steps || 50,
                        model: body.model || 'gpt-4o',
                    }));

                    controller.enqueue(encoder.encode(`data: {"type":"status","message":"Connected to Agent Service"}\n\n`));
                };

                ws.onmessage = (event) => {
                    const data = JSON.parse(event.data);
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

                    if (data.type === 'done' || data.type === 'error') {
                        ws.close();
                        controller.close();
                    }
                };

                ws.onerror = (error) => {
                    controller.enqueue(encoder.encode(`data: {"type":"error","message":"WebSocket error: ${error}"}\n\n`));
                    controller.close();
                };

                ws.onclose = () => {
                    controller.close();
                };

            } catch (error) {
                controller.enqueue(encoder.encode(`data: {"type":"error","message":"${error}"}\n\n`));
                controller.close();
            }
        }
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
        },
    });
}
