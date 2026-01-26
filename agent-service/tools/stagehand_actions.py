"""
Stagehand Semantic Actions Module

Provides AI-powered semantic browser actions as a fallback/enhancement
to standard Playwright selectors.

Usage:
    from tools.stagehand_actions import StagehandActions
    
    actions = StagehandActions()
    await actions.init_local()
    
    # Semantic action
    await actions.act("click the login button")
    
    # Semantic extraction
    data = await actions.extract("extract user info", {"name": "string", "email": "string"})
"""

import os
import asyncio
from typing import Any, Dict, Optional
from dataclasses import dataclass


@dataclass
class StagehandConfig:
    """Configuration for Stagehand."""
    model_name: str = "openai/gpt-4o"
    server: str = "local"  # "local" or "browserbase"
    headless: bool = False
    timeout: float = 60.0


class StagehandActions:
    """
    Wrapper for Stagehand semantic actions.
    
    Provides act(), extract(), and observe() methods that use natural language
    to interact with web pages.
    """
    
    def __init__(self, config: StagehandConfig = None):
        self.config = config or StagehandConfig()
        self._client = None
        self._session = None
        self._initialized = False
    
    async def init_local(self) -> bool:
        """
        Initialize Stagehand in local mode.
        
        Returns:
            True if initialization successful, False otherwise.
        """
        try:
            from stagehand import AsyncStagehand
            
            # Check for required API key
            api_key = os.getenv("OPENAI_API_KEY") or os.getenv("MODEL_API_KEY")
            if not api_key:
                print("⚠️ Stagehand: No OPENAI_API_KEY or MODEL_API_KEY found")
                return False
            
            self._client = AsyncStagehand(
                model_api_key=api_key,
            )
            
            # Create local session
            self._session = await self._client.sessions.create(
                model_name=self.config.model_name,
                server=self.config.server,
            )
            
            self._initialized = True
            print(f"✅ Stagehand initialized (session: {self._session.id})")
            return True
            
        except ImportError:
            print("⚠️ Stagehand not installed. Run: pip install stagehand")
            return False
        except Exception as e:
            print(f"⚠️ Stagehand init failed: {e}")
            return False
    
    async def navigate(self, url: str) -> bool:
        """Navigate to a URL."""
        if not self._initialized:
            return False
        try:
            await self._session.navigate(url=url)
            return True
        except Exception as e:
            print(f"⚠️ Stagehand navigate failed: {e}")
            return False
    
    async def act(self, instruction: str) -> Dict[str, Any]:
        """
        Perform a semantic action on the page.
        
        Args:
            instruction: Natural language instruction, e.g., "click the login button"
            
        Returns:
            Result dict with success status and message.
        """
        if not self._initialized:
            return {"success": False, "error": "Stagehand not initialized"}
        
        try:
            response = await self._session.act(
                input={"instruction": instruction}
            )
            return {
                "success": True,
                "message": response.data.result.message if response.data.result else "Action completed",
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    async def extract(self, instruction: str, schema: Dict[str, Any]) -> Dict[str, Any]:
        """
        Extract structured data from the page using natural language.
        
        Args:
            instruction: What to extract, e.g., "extract the product name and price"
            schema: JSON schema for the expected output structure
            
        Returns:
            Extracted data or error dict.
        """
        if not self._initialized:
            return {"success": False, "error": "Stagehand not initialized"}
        
        try:
            # Convert simple schema to JSON Schema format
            json_schema = self._to_json_schema(schema)
            
            response = await self._session.extract(
                instruction=instruction,
                schema=json_schema,
            )
            return {
                "success": True,
                "data": response.data.result,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    async def observe(self, instruction: str) -> Dict[str, Any]:
        """
        Observe the page and find possible actions.
        
        Args:
            instruction: What to look for, e.g., "find all form inputs"
            
        Returns:
            List of possible actions or error dict.
        """
        if not self._initialized:
            return {"success": False, "error": "Stagehand not initialized"}
        
        try:
            response = await self._session.observe(
                instruction=instruction,
            )
            results = response.data.result or []
            return {
                "success": True,
                "actions": [r.to_dict() if hasattr(r, 'to_dict') else r for r in results],
                "count": len(results),
            }
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    async def close(self):
        """Close the Stagehand session."""
        if self._session:
            try:
                await self._session.end()
                print("✅ Stagehand session closed")
            except Exception:
                pass
        self._initialized = False
        self._session = None
        self._client = None
    
    def _to_json_schema(self, simple_schema: Dict[str, Any]) -> Dict[str, Any]:
        """
        Convert a simple schema to JSON Schema format.
        
        Example:
            {"name": "string", "price": "number"}
            ->
            {"type": "object", "properties": {"name": {"type": "string"}, ...}}
        """
        if "type" in simple_schema and simple_schema["type"] == "object":
            return simple_schema  # Already JSON Schema format
        
        properties = {}
        for key, value in simple_schema.items():
            if isinstance(value, str):
                properties[key] = {"type": value}
            elif isinstance(value, dict):
                properties[key] = value
            else:
                properties[key] = {"type": "string"}
        
        return {
            "type": "object",
            "properties": properties,
            "required": list(simple_schema.keys()),
        }
    
    @property
    def is_initialized(self) -> bool:
        return self._initialized


# Global instance for tool integration
_stagehand_instance: Optional[StagehandActions] = None


def get_stagehand() -> Optional[StagehandActions]:
    """Get the global Stagehand instance."""
    return _stagehand_instance


async def init_stagehand(config: StagehandConfig = None) -> StagehandActions:
    """Initialize and return the global Stagehand instance."""
    global _stagehand_instance
    if _stagehand_instance is None or not _stagehand_instance.is_initialized:
        _stagehand_instance = StagehandActions(config)
        await _stagehand_instance.init_local()
    return _stagehand_instance


async def close_stagehand():
    """Close the global Stagehand instance."""
    global _stagehand_instance
    if _stagehand_instance:
        await _stagehand_instance.close()
        _stagehand_instance = None
