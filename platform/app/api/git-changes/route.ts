import { NextResponse } from "next/server";

/**
 * API Route: /api/git-changes
 * 
 * Detects local Git changes in the target project.
 * This is a LOCAL-ONLY operation - no network required.
 */

export async function GET() {
    const agentServiceUrl = process.env.AGENT_SERVICE_URL || "http://localhost:8000";

    try {
        // Call the agent service to get Git changes
        const response = await fetch(`${agentServiceUrl}/api/git-changes`, {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
            },
        });

        if (!response.ok) {
            return NextResponse.json({
                success: false,
                error: `Agent service returned ${response.status}`,
            });
        }

        const data = await response.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error("Git changes detection failed:", error);
        return NextResponse.json({
            success: false,
            error: "无法连接 Agent Service 获取 Git 变更",
        });
    }
}
