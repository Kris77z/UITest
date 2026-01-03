import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import mime from 'mime-types';

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ path?: string[] }> }
) {
    const resolvedParams = await params;
    const pathSegments = resolvedParams.path || [];

    // Default to index.html if no path provided
    const relativePath = pathSegments.length > 0 ? pathSegments.join('/') : 'index.html';

    // Security check: prevent directory traversal
    if (relativePath.includes('..')) {
        return new NextResponse('Forbidden', { status: 403 });
    }

    // Resolve file path: ../ui-tests/playwright-report/{relativePath}
    // Note: process.cwd() is 'platform'
    const reportDir = path.resolve(process.cwd(), '../ui-tests/playwright-report');
    const filePath = path.join(reportDir, relativePath);

    // Check if file exists
    if (!fs.existsSync(filePath)) {
        return new NextResponse('Report not found. Please run a test first.', { status: 404 });
    }

    // Determine content type
    const contentType = mime.lookup(filePath) || 'application/octet-stream';

    try {
        const fileBuffer = fs.readFileSync(filePath);
        return new NextResponse(fileBuffer, {
            headers: {
                'Content-Type': contentType,
                // Cache control to ensure we see latest results
                'Cache-Control': 'no-cache, no-store, must-revalidate',
            }
        });
    } catch (err) {
        console.error("Error serving report file:", err);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
