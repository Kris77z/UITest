import { Page } from '@playwright/test';

/**
 * Captures a screenshot and logs it in a special format for the API to parse.
 * This is used to stream visual updates to the frontend during test execution.
 */
export async function capture(page: Page, stepName: string) {
    try {
        // Take a compressed JPEG screenshot to keep the payload size manageable for SSE
        const buffer = await page.screenshot({
            quality: 50,
            type: 'jpeg',
            scale: 'css'
        });

        const base64 = buffer.toString('base64');

        // Output with a special prefix so the API route knows this is a snapshot, not a regular log
        // format: %%SNAPSHOT%%{"step":"Login Page","image":"..."}    
        console.log(`%%SNAPSHOT%%${JSON.stringify({ step: stepName, image: base64 })}`);
    } catch (error) {
        console.error(`Failed to capture snapshot for step ${stepName}:`, error);
    }
}
