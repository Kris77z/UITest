
from typing import Any, List, Optional, Dict
import requests
import json
import asyncio
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage, AIMessage
from langchain_core.outputs import ChatResult, ChatGeneration

class CustomGeminiLLM(BaseChatModel):
    """
    A custom LangChain ChatModel that talks to a Google-format Gemini proxy
    via REST API (without using Google SDK).
    """
    base_url: str
    model_name: str
    api_key: str
    
    @property
    def _llm_type(self) -> str:
        return "custom-gemini"

    async def _agenerate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        """Asynchronous generation using run_in_executor for the sync requests call."""
        
        # 1. Convert LangChain messages to Gemini 'contents' format
        contents = []
        system_instruction = None

        for msg in messages:
            role = "user"
            if isinstance(msg, AIMessage):
                role = "model"
            elif isinstance(msg, SystemMessage):
                system_instruction = {"parts": [{"text": msg.content}]}
                continue 
            
            contents.append({
                "role": role,
                "parts": [{"text": msg.content}]
            })

        # 2. Build Request Data
        # Ensure no double slash if base_url ends with /
        base = self.base_url.rstrip("/")
        url = f"{base}/{self.model_name}:generateContent"
        
        headers = {
            "Content-Type": "application/json",
            "x-auth-key": self.api_key
        }
        data: Dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": 0.7
            }
        }
        if system_instruction:
           data["systemInstruction"] = system_instruction

        # 3. Define sync function for requests
        def _sync_request():
            resp = requests.post(url, headers=headers, json=data, timeout=60)
            resp.raise_for_status()
            return resp.json()

        try:
            # Note: on_llm_start is called by the wrapper, no need to call it manually.

            # 4. Run sync request in executor to avoid blocking event loop
            loop = asyncio.get_running_loop()
            resp_json = await loop.run_in_executor(None, _sync_request)
            
            # 5. Parse Response
            if "error" in resp_json:
                raise ValueError(f"Gemini API returned error: {resp_json['error']}")
                
            candidate = resp_json.get("candidates", [])[0]
            content_parts = candidate.get("content", {}).get("parts", [])
            text_result = "".join([p.get("text", "") for p in content_parts])
            
            # Simulate streaming token (one bulk token) so callbacks like stdout work
            if run_manager:
                await run_manager.on_llm_new_token(text_result)

            return ChatResult(generations=[ChatGeneration(message=AIMessage(content=text_result))])

        except Exception as e:
            raise ValueError(f"Error calling Custom Gemini API: {e}")

    def _generate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        # Fallback for sync calls
        import asyncio
        return asyncio.run(self._agenerate(messages, stop, run_manager, **kwargs))
