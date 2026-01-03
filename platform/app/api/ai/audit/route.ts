import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Read .env from ui-tests directory
const envPath = path.resolve(process.cwd(), '../ui-tests/.env');
console.log('--- DEBUG START ---');
console.log('CWD:', process.cwd());
console.log('Env Path:', envPath);
console.log('File Exists:', fs.existsSync(envPath));

dotenv.config({ path: envPath });
// Debug: Log all keys roughly or just check specific one
console.log('AI_API_KEY present:', !!process.env.AI_API_KEY);
console.log('--- DEBUG END ---');

export async function POST(req: NextRequest) {
    try {
        const { logs } = await req.json();

        if (!logs) {
            return NextResponse.json({ error: 'Logs are required' }, { status: 400 });
        }

        // Check key
        const apiKey = process.env.AI_API_KEY;
        if (!apiKey) {
            console.error('Missing AI_API_KEY. Env dump:', { ...process.env, AI_API_KEY: '***' });
            return NextResponse.json({ error: 'AI_API_KEY not configured in .env' }, { status: 500 });
        }

        const client = new OpenAI({
            baseURL: 'https://ai.co.link/openai/v1',
            apiKey: apiKey,
            defaultHeaders: {
                'x-auth-key': apiKey
            }
        });

        const stream = await client.chat.completions.create({
            model: 'gpt-5.1',
            messages: [
                {
                    role: 'system',
                    content: `You are an expert QA Automation Engineer. Analyze the provided Playwright execution logs.
          Identify if the test passed or failed.
          If failed, pinpoint the root cause (e.g., Timeout, Selector Not Found, Assertion Failed).
          Provide 2-3 specific, actionable suggestions to fix the issue.
          
          Respond ONLY in strict JSON format:
          {
            "status": "success" | "failure",
            "summary": "Brief explanation of what happened",
            "rootCause": "The technical reason for failure (or null if success)",
            "suggestions": ["suggestion 1", "suggestion 2"],
            "confidence": number (0-100)
          }
          Do not include markdown formatting like \`\`\`json. Just the raw JSON string.`
                },
                {
                    role: 'user',
                    content: logs.substring(0, 5000) // Truncate to prevent context overflow
                }
            ],
            stream: true,
        });

        const encoder = new TextEncoder();

        // Create a TransformStream to process chunks
        const customStream = new ReadableStream({
            async start(controller) {
                try {
                    for await (const chunk of stream) {
                        const content = chunk.choices[0]?.delta?.content || '';
                        if (content) {
                            controller.enqueue(encoder.encode(content));
                        }
                    }
                    controller.close();
                } catch (err) {
                    controller.error(err);
                }
            }
        });

        return new NextResponse(customStream, {
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Transfer-Encoding': 'chunked'
            }
        });

    } catch (error: any) {
        console.error('AI Audit Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
