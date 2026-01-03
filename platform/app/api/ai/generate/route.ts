import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { randomUUID } from 'crypto';

// Read .env from ui-tests directory
const envPath = path.resolve(process.cwd(), '../ui-tests/.env');
dotenv.config({ path: envPath });

const SYSTEM_PROMPT = `You are an expert Autonomous Test Generator.
Your job is to translate a natural language test requirement into a valid Playwright + Testla Screenplay Typescript test file.

Existing Tasks (Capabilities) you can import from \`../../src/tasks\`:
- \`Navigate\` from '@testla/screenplay-playwright/web'
- \`FormValidation\` (params: email, password, expectError)
- \`ModalToggle\` (params: boolean [shouldClose])
- \`DropdownSearch\` (params: query, optionText)
- \`ToastCheck\` (params: expectedText)

Rules:
1. Always import \`test\` and \`expect\` from '@playwright/test'.
2. Always import \`Actor\` from '@testla/screenplay'.
3. Always import \`BrowseTheWeb\` from '@testla/screenplay-playwright/web'.
4. Use the \`actorFor\` helper: \`const actorFor = (page) => Actor.named('User').can(BrowseTheWeb.using(page));\`
5. Output ONLY the raw TypeScript code. No markdown code blocks. No explanations.
6. The test should be wrapped in \`test.describe\` and \`test\`.
7. Add the tag '@smoke' to the test title so it runs in the smoke suite.
8. If the user mentions a specific website, use \`Navigate.to('URL')\`.
`;

export async function POST(req: NextRequest) {
    try {
        const { requirement } = await req.json();

        if (!requirement) {
            return NextResponse.json({ error: 'Requirement is required' }, { status: 400 });
        }

        const apiKey = process.env.AI_API_KEY;
        if (!apiKey) {
            return NextResponse.json({ error: 'AI_API_KEY not configured' }, { status: 500 });
        }

        const client = new OpenAI({
            baseURL: 'https://ai.co.link/openai/v1',
            apiKey: apiKey,
            defaultHeaders: { 'x-auth-key': apiKey }
        });

        const completion = await client.chat.completions.create({
            model: 'gpt-5.1',
            messages: [
                { role: 'system', content: SYSTEM_PROMPT },
                { role: 'user', content: requirement }
            ],
            stream: false, // We need full content to write to file
        });

        const code = completion.choices[0].message.content || '';

        // Clean up code (remove markdown fences if AI ignores prompt)
        const cleanCode = code.replace(/```typescript/g, '').replace(/```/g, '').trim();

        // Generate filename
        const filename = `gen_${randomUUID().substring(0, 8)}.spec.ts`;
        const targetPath = path.resolve(process.cwd(), `../ui-tests/tests/generated/${filename}`);

        // Ensure dir exists
        const dir = path.dirname(targetPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        fs.writeFileSync(targetPath, cleanCode);

        return NextResponse.json({ success: true, filename, code: cleanCode });

    } catch (error: any) {
        console.error('AI Generate Error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
