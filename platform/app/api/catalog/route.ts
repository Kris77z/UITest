import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
    try {
        const tasksDir = path.resolve(process.cwd(), '../ui-tests/src/tasks');

        if (!fs.existsSync(tasksDir)) {
            return NextResponse.json({ tasks: [] });
        }

        const files = fs.readdirSync(tasksDir).filter(file => file.endsWith('.ts'));

        const tasks = files.map(file => {
            const content = fs.readFileSync(path.join(tasksDir, file), 'utf-8');
            const name = file.replace('.ts', '');

            // Basic heuristic to extract params type definition (use [\\s\\S] to avoid dotAll flag)
            const typeMatch = content.match(/type\\s+(\\w+)\\s*=\\s*{([\\s\\S]+?)}/);

            return {
                id: name,
                name: name.replace(/([A-Z])/g, ' $1').trim(), // Add space before caps
                filename: file,
                params: typeMatch ? typeMatch[2].trim().split('\n').map(l => l.trim()) : [],
                content: content // sending full content for detailed view if needed
            };
        });

        return NextResponse.json({ tasks });
    } catch (error) {
        console.error('Failed to scan tasks:', error);
        return NextResponse.json({ error: 'Failed to scan tasks' }, { status: 500 });
    }
}
