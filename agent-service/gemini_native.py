from __future__ import annotations

import base64
import asyncio
import json
from dataclasses import dataclass, field
from typing import Any, TypeVar

from browser_use.llm.messages import ContentPartTextParam, UserMessage
from browser_use.llm.views import ChatInvokeCompletion, ChatInvokeUsage

try:
    from google import genai
    from google.genai import types
except Exception:  # pragma: no cover - handled at runtime
    genai = None
    types = None

T = TypeVar("T")


def _get_attr(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _content_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for part in content:
            part_type = _get_attr(part, "type")
            if part_type == "text":
                parts.append(_get_attr(part, "text", ""))
            elif part_type == "refusal":
                parts.append(f"[Refusal] {_get_attr(part, 'refusal', '')}")
        return "\n".join([p for p in parts if p])
    return str(content)


def _image_part(url: str, media_type: str) -> Any:
    if types is None:
        raise ImportError("google-genai is required to use GeminiNativeWrapper.")
    if not url:
        return types.Part.from_text(text="")
    if url.startswith("data:") and "," in url:
        header, data = url.split(",", 1)
        mime_type = media_type
        if ";base64" in header and ":" in header:
            mime_type = header.split(":", 1)[1].split(";", 1)[0] or media_type
        try:
            image_bytes = base64.b64decode(data)
            return types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        except Exception:
            return types.Part.from_text(text=url)
    return types.Part.from_text(text=url)


def _content_parts(content: Any) -> list[Any]:
    if types is None:
        raise ImportError("google-genai is required to use GeminiNativeWrapper.")
    if isinstance(content, str):
        return [types.Part.from_text(text=content)]
    if isinstance(content, list):
        parts = []
        for part in content:
            part_type = _get_attr(part, "type")
            if part_type == "text":
                parts.append(types.Part.from_text(text=_get_attr(part, "text", "")))
            elif part_type == "refusal":
                parts.append(types.Part.from_text(text=f"[Refusal] {_get_attr(part, 'refusal', '')}"))
            elif part_type == "image_url":
                image_url = _get_attr(part, "image_url")
                url = _get_attr(image_url, "url", "")
                media_type = _get_attr(image_url, "media_type", "image/png")
                parts.append(_image_part(url, media_type))
        return parts
    return [types.Part.from_text(text=str(content))]


def _serialize_messages(messages: list[Any], include_system_in_user: bool) -> tuple[list[Any], str | None]:
    if types is None:
        raise ImportError("google-genai is required to use GeminiNativeWrapper.")
    formatted: list[Any] = []
    system_parts: list[str] = []

    for message in messages:
        role = _get_attr(message, "role")
        if role in ("system", "developer") or message.__class__.__name__ == "SystemMessage":
            text = _content_text(_get_attr(message, "content", ""))
            if include_system_in_user:
                system_parts.append(text)
            else:
                system_parts.append(text)
            continue

        if role == "assistant" or message.__class__.__name__ == "AssistantMessage":
            role = "model"
        else:
            role = "user"

        parts = _content_parts(_get_attr(message, "content", ""))

        if include_system_in_user and system_parts and role == "user" and not formatted:
            system_text = "\n\n".join(system_parts)
            parts = [types.Part.from_text(text=system_text)] + parts
            system_parts = []

        if parts:
            formatted.append(types.Content(role=role, parts=parts))

    system_instruction = None
    if not include_system_in_user and system_parts:
        system_instruction = "\n\n".join(system_parts)

    return formatted, system_instruction


def _schema_for_output(output_format: Any) -> Any:
    if hasattr(output_format, "model_json_schema"):
        return output_format.model_json_schema()
    if hasattr(output_format, "schema"):
        return output_format.schema()
    return {}


def _apply_json_instruction(messages: list[Any], output_format: Any) -> list[Any]:
    instruction = (
        "\n\nPlease respond with a valid JSON object that matches this schema:\n"
        f"{json.dumps(_schema_for_output(output_format))}"
    )

    modified = []
    for message in messages:
        if hasattr(message, "model_copy"):
            modified.append(message.model_copy(deep=True))
        else:
            modified.append(message)

    for message in reversed(modified):
        if _get_attr(message, "role") == "user":
            content = _get_attr(message, "content")
            if isinstance(content, str):
                message.content = content + instruction
            elif isinstance(content, list):
                message.content = list(content) + [ContentPartTextParam(text=instruction)]
            else:
                message.content = str(content) + instruction
            return modified

    modified.append(UserMessage(content=instruction))
    return modified


def _parse_json_response(text: str) -> Any:
    payload = text.strip()
    if payload.startswith("```json") and payload.endswith("```"):
        payload = payload[7:-3].strip()
    elif payload.startswith("```") and payload.endswith("```"):
        payload = payload[3:-3].strip()
    return json.loads(payload)


def _validate_output(output_format: Any, data: Any) -> Any:
    if hasattr(output_format, "model_validate"):
        return output_format.model_validate(data)
    if hasattr(output_format, "parse_obj"):
        return output_format.parse_obj(data)
    return output_format(**data)


@dataclass
class GeminiNativeWrapper:
    model: str
    api_key: str
    temperature: float | None = 0.2
    max_output_tokens: int | None = 4096
    include_system_in_user: bool = False
    config: dict[str, Any] | None = None
    _client: Any = field(default=None, init=False, repr=False)

    @property
    def provider(self) -> str:
        return "google"

    @property
    def name(self) -> str:
        return self.model

    @property
    def model_name(self) -> str:
        return self.model

    def _get_client(self) -> Any:
        if genai is None:
            raise ImportError("google-genai is required to use GeminiNativeWrapper.")
        if self._client is None:
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    def _get_usage(self, response: Any) -> ChatInvokeUsage | None:
        usage_meta = getattr(response, "usage_metadata", None)
        if not usage_meta:
            return None

        prompt_tokens = getattr(usage_meta, "prompt_token_count", 0) or 0
        completion_tokens = getattr(usage_meta, "candidates_token_count", 0) or 0
        total_tokens = getattr(usage_meta, "total_token_count", prompt_tokens + completion_tokens) or 0

        return ChatInvokeUsage(
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            prompt_cached_tokens=getattr(usage_meta, "cached_content_token_count", None),
            prompt_cache_creation_tokens=None,
            prompt_image_tokens=None,
        )

    def _get_stop_reason(self, response: Any) -> str | None:
        candidates = getattr(response, "candidates", None)
        if not candidates:
            return None
        finish_reason = getattr(candidates[0], "finish_reason", None)
        return str(finish_reason) if finish_reason is not None else None

    async def ainvoke(self, messages: list[Any], output_format: Any | None = None, **kwargs: Any) -> Any:
        if genai is None:
            raise ImportError("google-genai is required to use GeminiNativeWrapper.")

        if output_format is not None:
            messages = _apply_json_instruction(messages, output_format)

        contents, system_instruction = _serialize_messages(messages, self.include_system_in_user)

        config: dict[str, Any] = {}
        if self.config:
            config.update(self.config)
        if self.temperature is not None:
            config["temperature"] = self.temperature
        if self.max_output_tokens is not None:
            config["max_output_tokens"] = self.max_output_tokens
        if system_instruction:
            config["system_instruction"] = system_instruction

        response = await self._get_client().aio.models.generate_content(
            model=self.model,
            contents=contents,
            config=config,
        )

        usage = self._get_usage(response)
        stop_reason = self._get_stop_reason(response)
        text = response.text or ""

        if output_format is None:
            return ChatInvokeCompletion(completion=text, usage=usage, stop_reason=stop_reason)

        parsed = _parse_json_response(text)
        completion = _validate_output(output_format, parsed)
        return ChatInvokeCompletion(completion=completion, usage=usage, stop_reason=stop_reason)


def _serialize_proxy_messages(
    messages: list[Any], include_system_in_user: bool
) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    formatted: list[dict[str, Any]] = []
    system_parts: list[str] = []

    for message in messages:
        role = _get_attr(message, "role")
        if role in ("system", "developer") or message.__class__.__name__ == "SystemMessage":
            text = _content_text(_get_attr(message, "content", ""))
            if include_system_in_user:
                system_parts.append(text)
            else:
                system_parts.append(text)
            continue

        if role == "assistant" or message.__class__.__name__ == "AssistantMessage":
            role = "model"
        else:
            role = "user"

        parts: list[dict[str, str]] = []
        content = _get_attr(message, "content", "")
        if isinstance(content, str):
            parts.append({"text": content})
        elif isinstance(content, list):
            for part in content:
                part_type = _get_attr(part, "type")
                if part_type == "text":
                    parts.append({"text": _get_attr(part, "text", "")})
                elif part_type == "refusal":
                    parts.append({"text": f"[Refusal] {_get_attr(part, 'refusal', '')}"})
                elif part_type == "image_url":
                    image_url = _get_attr(part, "image_url")
                    url = _get_attr(image_url, "url", "")
                    parts.append({"text": f"[Image] {url}"})
        else:
            parts.append({"text": str(content)})

        if include_system_in_user and system_parts and role == "user" and not formatted:
            system_text = "\n\n".join(system_parts)
            parts.insert(0, {"text": system_text})
            system_parts = []

        if parts:
            formatted.append({"role": role, "parts": parts})

    system_instruction = None
    if not include_system_in_user and system_parts:
        system_instruction = {"parts": [{"text": "\n\n".join(system_parts)}]}

    return formatted, system_instruction


@dataclass
class GeminiProxyWrapper:
    model: str
    base_url: str
    api_key: str
    temperature: float | None = 0.2
    include_system_in_user: bool = False
    config: dict[str, Any] | None = None

    @property
    def provider(self) -> str:
        return "google"

    @property
    def name(self) -> str:
        return self.model

    @property
    def model_name(self) -> str:
        return self.model

    async def ainvoke(self, messages: list[Any], output_format: Any | None = None, **kwargs: Any) -> Any:
        if output_format is not None:
            messages = _apply_json_instruction(messages, output_format)

        contents, system_instruction = _serialize_proxy_messages(messages, self.include_system_in_user)

        data: dict[str, Any] = {"contents": contents, "generationConfig": {}}
        if self.temperature is not None:
            data["generationConfig"]["temperature"] = self.temperature
        if self.config:
            data.update(self.config)
        if system_instruction:
            data["systemInstruction"] = system_instruction

        base = self.base_url.rstrip("/")
        url = f"{base}/{self.model}:generateContent"

        def _sync_request() -> dict[str, Any]:
            import requests

            resp = requests.post(
                url,
                headers={"Content-Type": "application/json", "x-auth-key": self.api_key},
                json=data,
                timeout=120,
            )
            resp.raise_for_status()
            return resp.json()

        loop = asyncio.get_running_loop()
        resp_json = await loop.run_in_executor(None, _sync_request)

        if "error" in resp_json:
            raise ValueError(f"Gemini proxy error: {resp_json['error']}")

        candidate = resp_json.get("candidates", [])[0]
        parts = candidate.get("content", {}).get("parts", [])
        text = "".join([p.get("text", "") for p in parts]) if parts else ""

        if output_format is None:
            return ChatInvokeCompletion(completion=text, usage=None, stop_reason=None)

        parsed = _parse_json_response(text)
        completion = _validate_output(output_format, parsed)
        return ChatInvokeCompletion(completion=completion, usage=None, stop_reason=None)
