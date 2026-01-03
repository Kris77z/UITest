import { spawn } from 'child_process';
import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        start(controller) {
            // Send initial message
            controller.enqueue(encoder.encode(`data: {"type":"status","message":"Starting Playwright..."}\n\n`));

            // Spawn Playwright process
            const playwrightProcess = spawn('npx', ['playwright', 'test', '--project=chromium', '--reporter=line'], {
                cwd: process.cwd(),
                shell: true,
                env: { ...process.env, FORCE_COLOR: '0' }
            });

            playwrightProcess.stdout.on('data', (data: Buffer) => {
                const lines = data.toString().split('\n').filter(line => line.trim());
                lines.forEach(line => {
                    // Check for our special snapshot marker
                    if (line.includes('%%SNAPSHOT%%')) {
                        try {
                            const jsonStr = line.split('%%SNAPSHOT%%')[1];
                            const snapshotData = JSON.parse(jsonStr);
                            // Send as a dedicated snapshot event
                            const message = JSON.stringify({ type: 'snapshot', data: snapshotData });
                            controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                        } catch (e) {
                            // Fallback if parsing fails
                            const message = JSON.stringify({ type: 'log', message: line });
                            controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                        }
                    } else {
                        // Regular log line
                        const message = JSON.stringify({ type: 'log', message: line });
                        controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                    }
                });
            });

            playwrightProcess.stderr.on('data', (data: Buffer) => {
                const lines = data.toString().split('\n').filter(line => line.trim());
                lines.forEach(line => {
                    const message = JSON.stringify({ type: 'error', message: line });
                    controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                });
            });

            playwrightProcess.on('close', (code) => {
                const message = JSON.stringify({
                    type: 'done',
                    message: code === 0 ? 'All tests passed!' : `Tests finished with exit code ${code}`,
                    exitCode: code
                });
                controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                controller.close();
            });

            playwrightProcess.on('error', (err) => {
                const message = JSON.stringify({ type: 'error', message: `Process error: ${err.message}` });
                controller.enqueue(encoder.encode(`data: ${message}\n\n`));
                controller.close();
            });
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
