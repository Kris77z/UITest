import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET(req: NextRequest) {
    try {
        const tasksDir = path.resolve(process.cwd(), '../ui-tests/src/tasks');

        if (!fs.existsSync(tasksDir)) {
            return NextResponse.json({ tasks: [] });
        }

        const files = fs.readdirSync(tasksDir).filter(f => f.endsWith('.ts'));

        const tasks = files.map(file => {
            const content = fs.readFileSync(path.join(tasksDir, file), 'utf-8');
            const match = content.match(/class (\w+) extends Task/);
            const className = match ? match[1] : file.replace('.ts', '');

            // Basic param extraction logic (improved)
            // Look for `constructor` or `static method` args
            // For now, we just pass the file content substring to let LLM analyze it
            // or we do simple extraction. Let's send a simplified schema.

            return {
                name: className,
                filename: file,
                content: content.substring(0, 1000) // First 1000 chars often contain interfaces and static methods
            };
        });

        return NextResponse.json({ tasks });

    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
