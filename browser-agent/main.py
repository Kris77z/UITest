"""
Browser Agent Service - 基于 browser-use 的视觉测试智能体 API

这是一个精简的 FastAPI 服务，封装 browser-use 能力，提供 REST API。
"""

import asyncio
import os
from contextlib import asynccontextmanager
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()

# ==========================================
# Models (复用 agent-service 的模式)
# ==========================================


class TaskRequest(BaseModel):
    """执行任务请求"""
    task: str  # 自然语言任务描述
    url: Optional[str] = None  # 可选的起始 URL
    headless: bool = True  # 是否无头模式


class TaskResponse(BaseModel):
    """任务执行结果"""
    success: bool
    output: Optional[str] = None
    error: Optional[str] = None


class SkillRequest(BaseModel):
    """执行 Skill 请求"""
    skill: str  # Skill 名称
    url: str  # 目标 URL
    headless: bool = True
    options: dict = {}  # 额外参数，如 {"as_baseline": true}


class SmokeTestRequest(BaseModel):
    """冒烟测试请求 (执行所有确定性 Skills)"""
    url: str
    headless: bool = True


# ==========================================
# Lifespan & App
# ==========================================


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    print("🚀 Browser Agent Service starting...")
    yield
    print("👋 Browser Agent Service shutting down...")


app = FastAPI(
    title="Browser Agent Service",
    description="AI-Powered Visual Browser Testing Agent",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# LLM Helper (复用 agent-service/llm_utils.py 逻辑)
# ==========================================


def get_llm():
    """返回配置好的 LLM 实例 - 使用 browser-use 原生的 ChatOpenAI"""
    from browser_use.llm import ChatOpenAI

    api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL")
    model = os.getenv("OPENAI_MODEL", "gpt-4o")

    return ChatOpenAI(
        model=model,
        api_key=api_key,
        base_url=base_url,
        temperature=0.0,
    )


# ==========================================
# Routes
# ==========================================


@app.get("/health")
async def health():
    """健康检查"""
    return {"status": "ok", "service": "browser-agent"}


@app.post("/api/run-task", response_model=TaskResponse)
async def run_task(request: TaskRequest):
    """
    执行浏览器任务

    这是核心 API，接收自然语言任务描述，调用 browser-use 执行。
    """
    try:
        from browser_use import Agent

        llm = get_llm()

        # 构建任务描述
        task = request.task
        if request.url:
            task = f"首先访问 {request.url}，然后 {task}"

        # 创建并执行 Agent
        agent = Agent(
            task=task,
            llm=llm,
        )

        result = await agent.run()

        return TaskResponse(
            success=True,
            output=str(result),
        )

    except Exception as e:
        import traceback
        traceback.print_exc()
        return TaskResponse(
            success=False,
            error=str(e),
        )


# ==========================================
# Skills API
# ==========================================


@app.get("/api/skills")
async def list_skills():
    """
    列出所有可用的 Skills
    """
    from skills import get_all_skills
    
    skills = get_all_skills()
    return {
        "skills": [
            {
                "name": s["name"],
                "description": s["description"],
                "category": s["category"],
                "deterministic": s["deterministic"],
            }
            for s in skills.values()
        ]
    }


@app.post("/api/skills/run")
async def run_skill(request: SkillRequest):
    """
    执行单个 Skill
    """
    from executor import execute_skill
    
    result = await execute_skill(
        skill_name=request.skill,
        url=request.url,
        headless=request.headless,
        options=request.options,
    )
    
    return result.to_dict()


@app.post("/api/skills/smoke-test")
async def run_smoke_test(request: SmokeTestRequest):
    """
    执行冒烟测试 - 运行所有确定性 Skills
    
    这是 "隐形守护者" 模式的核心：
    - 自动执行所有不需要 LLM 的基础检查
    - 返回汇总结果
    """
    from executor import execute_all_deterministic_skills, summarize_results
    
    results = await execute_all_deterministic_skills(
        url=request.url,
        headless=request.headless,
    )
    
    return summarize_results(results)


# ==========================================
# Entry Point
# ==========================================

if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8001"))

    uvicorn.run(app, host=host, port=port)
