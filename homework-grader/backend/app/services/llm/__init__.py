"""
Gemini LLM client.

The installed SDK (google-generativeai 0.3.x) has no native JSON mode, so
`generate_json` asks for JSON in the prompt, extracts the outermost object
from the reply, and retries once with a repair instruction if parsing fails.
"""

import json
import re
from typing import Dict

import google.generativeai as genai
from loguru import logger

from app.config import settings

# Structured assessments are long; never let a low global default truncate the JSON.
MIN_JSON_OUTPUT_TOKENS = 8192


class LLMResponseError(RuntimeError):
    """The model replied, but not with usable output."""


def _extract_json(text: str) -> Dict:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object in response")
    data = json.loads(cleaned[start:end + 1])
    if not isinstance(data, dict):
        raise ValueError("response JSON is not an object")
    return data


class GeminiClient:
    def __init__(self):
        genai.configure(api_key=settings.gemini_api_key)
        self.model_name = settings.gemini_model
        self.model = genai.GenerativeModel(settings.gemini_model)
        logger.info(f"Gemini client initialized with model: {settings.gemini_model}")

    def generate(self, prompt: str, *, temperature: float, max_output_tokens: int) -> str:
        response = self.model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=temperature,
                max_output_tokens=max_output_tokens,
            ),
        )
        try:
            return response.text
        except ValueError as e:  # raised when the reply was blocked or empty
            raise LLMResponseError(f"The AI model returned no text ({e})") from e

    def generate_json(self, prompt: str, *, temperature: float = 0.2) -> Dict:
        max_tokens = max(settings.llm_max_tokens, MIN_JSON_OUTPUT_TOKENS)
        reply = self.generate(prompt, temperature=temperature, max_output_tokens=max_tokens)
        try:
            return _extract_json(reply)
        except ValueError as first_error:
            logger.warning(f"Gemini returned invalid JSON ({first_error}); retrying once")

        repair_prompt = (
            f"{prompt}\n\nYour previous reply could not be parsed as JSON. "
            "Reply again with ONLY the JSON object, no prose and no markdown fences."
        )
        reply = self.generate(repair_prompt, temperature=0.0, max_output_tokens=max_tokens)
        try:
            return _extract_json(reply)
        except ValueError as e:
            raise LLMResponseError("The AI model did not return valid structured feedback") from e


gemini_client = GeminiClient()
