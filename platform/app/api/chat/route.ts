import { openai } from '@ai-sdk/openai';
import { streamText, tool } from 'ai';
import { z } from 'zod';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

export async function POST(req: Request) {
    const { messages } = await req.json();

    // In a real app, we would use the OpenAI model.
    // For this demo, to ensure it works without API keys and follows the specific script,
    // we will use a "mock" approach if needed, but let's try to set it up correctly first.

    // Note: Since we are in a demo environment where we might not have keys,
    // we can use a "simulator" function to yield chunks that mimic the AI SDK stream if the key is missing.
    // However, the cleanest way to "simulate" with full type safety is harder without a real model.
    //
    // STRATEGY: We will assume we CANNOT call OpenAI. We will return a predefined stream based on the conversation turn.
    // We will manually construct the data stream that the Vercel AI SDK client expects.
    // The client expects specific parts like text chunks, tool call chunks, etc.

    // But wait, constructing the raw stream is complex. 
    // An easier way is to implement a custom "Model" that implements the LanguageModelV1 interface,
    // but that's also heavy.

    // ALTERNATIVE: Use a simple heuristic.
    // If the last message is "user", we determine the next "AI" action.

    const lastMessage = messages[messages.length - 1];
    const context = messages.length; // primitive turn counter

    // We'll use the DataStreamWriter from 'ai' if available or just Response.
    // actually 'ai' exports `LangChainAdapter` etc, but let's try to use `streamText` with a dummy provider if we can.
    //
    // Let's just try to Mock the process by using the `simulate` pattern.

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            // Helper to enqueue text
            const sendText = async (text: string) => {
                // 0: text part
                controller.enqueue(encoder.encode(`0:${JSON.stringify(text)}\n`));
                await new Promise(r => setTimeout(r, 50));
            };

            // Helper to enqueue tool call
            const sendToolCall = async (toolCallId: string, toolName: string, args: any) => {
                // 9: tool_call_start
                controller.enqueue(encoder.encode(`9:${JSON.stringify({
                    toolCallId,
                    toolName,
                    args
                })}\n`));
                await new Promise(r => setTimeout(r, 100));
            };

            // Helper to enqueue tool results (usually client sends this, but here we are simulating the assistant invoking it)
            // Actually, the assistant *requests* the tool. The client *executes* and sends result back.
            // But for UI rendering, the assistant sending the tool call is enough to trigger the UI component.

            if (context <= 1) {
                // FIRST TURN: User just said "Test setup"
                await sendText("收到，正在分析项目结构...\n");

                // Call Scan Tool
                const scanId = `call_${Math.random().toString(36).substring(2)}`;
                await sendToolCall(scanId, 'scanProject', { path: './src' });

                // In a real loop, we'd wait for the client to send the result of 'scanProject'. 
                // But here we want to drive the conversation forward. 
                // The AI SDK `tool-call` part will show the UI.
                // We'll stop here and let the client render the "Scanning..." state.

            } else if (JSON.stringify(messages).includes('scanProject')) {
                // SECOND TURN: Scan finished (simulated by client sending result back or us inferring)
                // To simplify, let's assume we just proceed to Plan.

                await sendText("代码分析完成。根据逻辑，我制定了以下测试方案：");
                const planId = `call_${Math.random().toString(36).substring(2)}`;
                await sendToolCall(planId, 'generatePlan', {
                    focus: 'auth',
                    scenarios: [
                        'Login Page UI check',
                        'Invalid credentials',
                        'Successful login',
                        'Protected route access'
                    ]
                });
            } else if (lastMessage.content.includes('执行') || lastMessage.content.includes('run') || lastMessage.content.includes('ok')) {
                // THIRD TURN: Execution
                await sendText("开始执行测试计划...");
                const execId = `call_${Math.random().toString(36).substring(2)}`;
                await sendToolCall(execId, 'executeTests', { planId: 'current' });
            } else {
                // General chat
                await sendText("已更新方案。你可以随时点击执行。");
            }

            controller.close();
        }
    });

    return new Response(stream, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Vercel-AI-Data-Stream': 'v1' },
    });
}
