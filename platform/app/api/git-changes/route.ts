import { NextRequest, NextResponse } from "next/server";

/**
 * API Route: /api/git-changes
 * 
 * Detects Git changes in the target project.
 * Supports custom project path and branch comparison.
 * 
 * Query params:
 *   - project_path: Path to the Git repository
 *   - compare_branch: Branch to compare against (default: auto-detect main/develop/master)
 */

export async function GET(request: NextRequest) {
    const agentServiceUrl = process.env.AGENT_SERVICE_URL || "http://localhost:8000";
    const { searchParams } = new URL(request.url);

    // Forward query params to agent service
    const projectPath = searchParams.get("project_path") || "";
    const compareBranch = searchParams.get("compare_branch") || "";

    try {
        // Build URL with query params
        const url = new URL(`${agentServiceUrl}/api/git-changes`);
        if (projectPath) {
            url.searchParams.set("project_path", projectPath);
        }
        if (compareBranch) {
            url.searchParams.set("compare_branch", compareBranch);
        }

        // Call the agent service to get Git changes
        const response = await fetch(url.toString(), {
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
