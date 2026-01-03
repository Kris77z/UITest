import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { randomUUID } from 'crypto';

// Read .env from ui-tests directory
const envPath = path.resolve(process.cwd(), '../ui-tests/.env');
dotenv.config({ path: envPath });

const PLANNER_SYSTEM_PROMPT = `You are a Test Architect using the Screenplay Pattern (Testla).
Your goal is to plan a test scenario based on the USER's requirement and the AVAILABLE TASKS.

Context:
- The user will provide a high-level requirement (e.g. "Test login failure").
- You will receive a list of defined Tasks (e.g. FormValidation, ModalToggle).
- You DO NOT generate code yet. You generate a "Test Plan".

Instructions:
1. Analyze the available tasks and how they fit the requirement.
2. Outline the steps of the test using the Actor/Task terminology.
3. If a required Task is missing, note it.
4. Respond in JSON format:
{
  "title": "Short descriptive title",
  "steps": ["Step 1: Actor navigates to...", "Step 2: Actor attempts to FormValidation..."],
  "missingTasks": ["Name of any task you wish existed but doesn't"],
  "feasibility": "High" | "Medium" | "Low"
}
`;

const CODER_SYSTEM_PROMPT = `You are a Testla Screenplay Code Generator.
You will receive a "Test Plan" (JSON) and the content of available TASKS.
Generate the valid TypeScript Playwright test file.

Rules:
1. Imports: 
   - \`import { test, expect } from '@playwright/test';\`
   - \`import { Actor } from '@testla/screenplay';\`
   - \`import { BrowseTheWeb, Navigate } from '@testla/screenplay-playwright/web';\`
   - Import used Tasks from \`../src/tasks/TaskName\`.
2. Setup:
   - \`const actorFor = (page) => Actor.named('User').can(BrowseTheWeb.using(page));\`
3. Structure:
   - \`test.describe\` -> \`test\` -> \`await user.attemptsTo(...)\`
4. Use the specific static methods found in the Task definitions (e.g. \`FormValidation.withData(...)\`).
5. Output ONLY the code.
`;

export async function POST(req: NextRequest) {
    try {
        const { action, requirement, plan, tasks } = await req.json();

        // Check key
        const apiKey = process.env.AI_API_KEY;
        if (!apiKey) return NextResponse.json({ error: 'AI_API_KEY missing' }, { status: 500 });

        const client = new OpenAI({
            baseURL: 'https://ai.co.link/openai/v1',
            apiKey: apiKey,
            defaultHeaders: { 'x-auth-key': apiKey }
        });

        if (action === 'plan') {
            const taskDescriptions = tasks.map((t: any) =>
                `Task: ${t.name}\nFile: ${t.filename}\nSnippet: ${t.content}`
            ).join('\n---\n');

            const completion = await client.chat.completions.create({
                model: 'gpt-5.1',
                messages: [
                    { role: 'system', content: PLANNER_SYSTEM_PROMPT },
                    { role: 'user', content: `Requirement: "${requirement}"\n\nAvailable Tasks:\n${taskDescriptions}` }
                ]
            });

            // Clean JSON
            let content = completion.choices[0].message.content || '{}';
            content = content.replace(/```json/g, '').replace(/```/g, '').trim();

            return NextResponse.json(JSON.parse(content));
        }

        if (action === 'generate') {
            const completion = await client.chat.completions.create({
                model: 'gpt-5.1',
                messages: [
                    { role: 'system', content: CODER_SYSTEM_PROMPT },
                    { role: 'user', content: `Plan: ${JSON.stringify(plan)}\n\nAvailable Tasks (Context): ${JSON.stringify(tasks)}` }
                ]
            });

            const code = completion.choices[0].message.content || '';
            const cleanCode = code.replace(/```typescript/g, '').replace(/```/g, '').trim();

            // Save
            const filename = `gen_${randomUUID().substring(0, 8)}.spec.ts`;
            const targetPath = path.resolve(process.cwd(), `../ui-tests/tests/generated/${filename}`);
            const dir = path.dirname(targetPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(targetPath, cleanCode);

            return NextResponse.json({ success: true, filename, code: cleanCode });
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

    } catch (error: any) {
        console.error('AI Architect Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
