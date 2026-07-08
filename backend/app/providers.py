"""LLM provider abstraction — every AI feature calls `get_provider(...).chat()`.

Ollama (local) is the default so the app works fully offline. Cloud providers
(OpenAI, Anthropic, any OpenAI-compatible endpoint) are bring-your-own-key:
keys arrive per-request from the Electron main process (which holds them via
safeStorage) and are never persisted or logged here.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from abc import ABC, abstractmethod
from typing import Optional

DEFAULT_OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434")
DEFAULT_TIMEOUT = 300


class ProviderError(RuntimeError):
    pass


def _post_json(url: str, payload: dict, headers: dict, timeout: int = DEFAULT_TIMEOUT) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")[:500]
        raise ProviderError(f"{url} -> HTTP {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise ProviderError(f"{url} unreachable: {e.reason}") from e


def _get_json(url: str, timeout: int = 30) -> dict:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, OSError) as e:
        raise ProviderError(f"{url} unreachable: {e}") from e


class LLMProvider(ABC):
    """messages: [{role: system|user|assistant, content: str}] -> reply text."""

    @abstractmethod
    def chat(self, messages: list[dict], model: str, temperature: float = 0.3,
             max_tokens: int = 2048) -> str: ...


class OllamaProvider(LLMProvider):
    def __init__(self, base_url: str = DEFAULT_OLLAMA_URL) -> None:
        self.base_url = base_url.rstrip("/")

    def chat(self, messages, model, temperature=0.3, max_tokens=2048):
        data = _post_json(
            f"{self.base_url}/api/chat",
            {
                "model": model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature, "num_predict": max_tokens},
            },
            headers={},
        )
        return data.get("message", {}).get("content", "")

    def list_models(self) -> list[str]:
        data = _get_json(f"{self.base_url}/api/tags")
        return [m["name"] for m in data.get("models", [])]


class OpenAICompatProvider(LLMProvider):
    """OpenAI and any OpenAI-compatible /v1/chat/completions endpoint."""

    def __init__(self, api_key: str, base_url: str = "https://api.openai.com") -> None:
        if not api_key:
            raise ProviderError("missing API key for OpenAI-compatible provider")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")

    def chat(self, messages, model, temperature=0.3, max_tokens=2048):
        data = _post_json(
            f"{self.base_url}/v1/chat/completions",
            {"model": model, "messages": messages,
             "temperature": temperature, "max_tokens": max_tokens},
            headers={"Authorization": f"Bearer {self.api_key}"},
        )
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError("provider returned no choices")
        return choices[0].get("message", {}).get("content", "")


class AnthropicProvider(LLMProvider):
    def __init__(self, api_key: str, base_url: str = "https://api.anthropic.com") -> None:
        if not api_key:
            raise ProviderError("missing Anthropic API key")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")

    def chat(self, messages, model, temperature=0.3, max_tokens=2048):
        system = "\n".join(m["content"] for m in messages if m["role"] == "system")
        chat_messages = [m for m in messages if m["role"] != "system"]
        payload = {
            "model": model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "messages": chat_messages,
        }
        if system:
            payload["system"] = system
        data = _post_json(
            f"{self.base_url}/v1/messages",
            payload,
            headers={"x-api-key": self.api_key, "anthropic-version": "2023-06-01"},
        )
        blocks = data.get("content") or []
        return "".join(b.get("text", "") for b in blocks if b.get("type") == "text")


def get_provider(name: str, api_key: Optional[str] = None,
                 base_url: Optional[str] = None) -> LLMProvider:
    name = (name or "ollama").lower()
    if name == "ollama":
        return OllamaProvider(base_url or DEFAULT_OLLAMA_URL)
    if name in ("openai", "openai-compatible"):
        return OpenAICompatProvider(api_key or "", base_url or "https://api.openai.com")
    if name == "anthropic":
        return AnthropicProvider(api_key or "", base_url or "https://api.anthropic.com")
    raise ProviderError(f"unknown provider: {name}")
