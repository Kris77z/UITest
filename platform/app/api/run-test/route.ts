import { NextRequest, NextResponse } from 'next/server';
import { execa } from 'execa';
import path from 'path';

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();
  const searchParams = req.nextUrl.searchParams;
  const type = searchParams.get('type') || 'smoke';

  let command = 'npm';
  let args = ['run', 'test:smoke'];

  if (type === 'full') {
    args = ['run', 'test:full'];
  } else if (type === 'visual') {
    args = ['run', 'test:visual'];
  } else if (type === 'axe') {
    args = ['run', 'test:axe'];
  }

  // Target directory: ../ui-tests
  const targetDir = path.resolve(process.cwd(), '../ui-tests');

  const customStream = new ReadableStream({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(`\x1b[36m> Starting ${type} test in ${targetDir}...\x1b[0m\n`));

        const subprocess = execa(command, args, {
          cwd: targetDir,
          env: {
            ...process.env,
            FORCE_COLOR: '1', // Ensure colors are preserved
          },
        });

        if (subprocess.stdout) {
          subprocess.stdout.on('data', (chunk) => {
            controller.enqueue(chunk);
          });
        }

        if (subprocess.stderr) {
          subprocess.stderr.on('data', (chunk) => {
            controller.enqueue(chunk);
          });
        }

        await subprocess;
        controller.enqueue(encoder.encode(`\n\x1b[32m> Test finished successfully.\x1b[0m\n`));
        controller.close();
      } catch (error: any) {
        controller.enqueue(encoder.encode(`\n\x1b[31m> Test failed: ${error.message}\x1b[0m\n`));
        if (error.stdout) controller.enqueue(encoder.encode(error.stdout));
        if (error.stderr) controller.enqueue(encoder.encode(error.stderr));
        controller.close();
      }
    },
  });

  return new NextResponse(customStream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}






