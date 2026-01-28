"""
Browser Agent Hello World - 直接复用 browser-use 的 simple.py 模式

Setup:
1. pip install browser-use
2. Set OPENAI_API_KEY in .env
3. python scripts/hello_world.py
"""

import asyncio
import os

from dotenv import load_dotenv

load_dotenv()


async def main():
    """运行一个简单的 browser-use 任务"""
    # 延迟导入，确保环境变量先加载
    from browser_use import Agent
    from browser_use.llm import ChatOpenAI  # 从 browser_use.llm 导入（有懒加载机制）

    # 复用 agent-service 的 LLM 配置模式
    api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL")
    model = os.getenv("OPENAI_MODEL", "gpt-4o")

    # browser-use 的 ChatOpenAI 是 dataclass，参数不同
    llm = ChatOpenAI(
        model=model,
        api_key=api_key,
        base_url=base_url,
        temperature=0.0,
    )

    # 创建 Agent 并执行任务
    agent = Agent(
        task="访问 https://www.baidu.com，搜索 'browser-use'，并告诉我搜索结果页面的标题",
        llm=llm,
    )

    result = await agent.run()
    print("\n" + "=" * 50)
    print("执行结果:")
    print(result)
    print("=" * 50)


if __name__ == "__main__":
    asyncio.run(main())

