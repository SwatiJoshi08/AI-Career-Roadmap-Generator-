import { config } from '../../config/env';
import { AiServiceError } from '../../common/errors';

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
}

export async function ollamaGenerateJson(prompt: string): Promise<string> {
  const url = `${config.OLLAMA_BASE_URL.replace(/\/+$/, '')}/api/chat`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.AI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.OLLAMA_MODEL,
        messages: [
          {
            role: 'system',
            content: 'You are a career planning assistant. Respond with valid JSON only.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        stream: false,
        format: 'json',
        options: {
          temperature: 0.3,
          num_predict: 2500,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AiServiceError(
        `Ollama request failed with status ${response.status} at ${config.OLLAMA_BASE_URL}`
      );
    }

    const data = (await response.json()) as OllamaChatResponse;
    const content = data?.message?.content;
    if (!content || typeof content !== 'string') {
      throw new AiServiceError(`Ollama returned an empty response from ${config.OLLAMA_BASE_URL}`);
    }

    return content;
  } catch (error) {
    if (error instanceof AiServiceError) {
      throw error;
    }

    const err = error as Error & { cause?: { code?: string }; code?: string };
    if (err.name === 'AbortError') {
      throw new AiServiceError(
        `Ollama request timed out after ${config.AI_TIMEOUT_MS}ms at ${config.OLLAMA_BASE_URL}`,
        error
      );
    }

    const code = err.code || err.cause?.code;
    if (code === 'ECONNREFUSED' || err.message?.includes('fetch failed')) {
      throw new AiServiceError(`Ollama not reachable at ${config.OLLAMA_BASE_URL}`, error);
    }

    throw new AiServiceError(
      `Ollama request failed at ${config.OLLAMA_BASE_URL}: ${err.message}`,
      error
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
