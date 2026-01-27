"""
LLM selection helpers.
"""

import os
from typing import Any

from custom_llm import CustomGeminiLLM
from langchain_openai import ChatOpenAI


def get_llm(default_model: str = "gpt-4", temperature: float = 0.2) -> Any:
    """Return a configured LLM instance based on environment variables."""
    gemini_model = os.getenv("GEMINI_MODEL")
    gemini_base = os.getenv("GEMINI_BASE_URL") or ("https://ai.co.link/gemini-global" if gemini_model else None)
    api_key = os.getenv("OPENAI_API_KEY")

    if gemini_base and gemini_model:
        print(f"Generate using Custom Gemini: {gemini_model} at {gemini_base}")
        return CustomGeminiLLM(
            model_name=gemini_model,
            api_key=api_key,
            base_url=gemini_base,
            temperature=temperature,
        )

    print("Generate using Standard OpenAI")
    return ChatOpenAI(model=default_model, temperature=temperature)
