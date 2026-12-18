import axios from 'axios';

const cohereApi = axios.create({
  baseURL: 'https://api.cohere.com/v2',
  headers: { 'Content-Type': 'application/json' },
  timeout: 25_000,
});

export type LlmErrorCode = 'TOKEN_LIMIT' | 'EMPTY_OUTPUT' | 'BROKE_LLM';

export class LlmError extends Error {
  code: LlmErrorCode;

  constructor(code: LlmErrorCode, message: string) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
  }
}

function classifyCohereError(err: unknown): LlmError | null {
  const axiosErr = err as {
    response?: { status?: number; data?: unknown };
    message?: string;
  };
  if (!axiosErr.response) return null;

  const status = axiosErr.response.status;
  const raw = axiosErr.response.data;
  const msg = typeof raw === 'string' ? raw : raw ? JSON.stringify(raw) : (axiosErr.message ?? '');

  if (
    status === 402 ||
    (status === 429 && /credit|quota|billing|trial|monthly|exceeded/i.test(msg)) ||
    /credit|quota|billing|trial/i.test(msg)
  ) {
    return new LlmError('BROKE_LLM', msg || 'LLM quota or billing limit reached.');
  }

  if (
    status === 413 ||
    ((status === 400 || status === 422) && /token|context|too long|max_tokens|length/i.test(msg))
  ) {
    return new LlmError('TOKEN_LIMIT', msg || 'Prompt exceeded LLM token limit.');
  }

  return null;
}

export async function generateRoast(prompt: string): Promise<string> {
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!trimmedPrompt) {
    throw new LlmError('EMPTY_OUTPUT', 'Roast prompt is empty.');
  }

  const apiKey = process.env.COHERE_API_KEY;
  if (!apiKey) throw new Error('COHERE_API_KEY is not configured');

  let data: {
    finish_reason?: string;
    message?: { content?: Array<{ text?: unknown }> };
  };

  try {
    const res = await cohereApi.post(
      '/chat',
      {
        model: 'command-r-plus-08-2024',
        messages: [{ role: 'user', content: trimmedPrompt }],
        temperature: 1.0,
        max_tokens: 450,
        stream: false,
      },
      { headers: { Authorization: `Bearer ${apiKey}` } }
    );
    data = res.data;
  } catch (err: unknown) {
    const classified = classifyCohereError(err);
    if (classified) throw classified;
    throw err;
  }

  const content = Array.isArray(data?.message?.content) ? data.message.content : [];
  const text = content
    .map((block) => (typeof block?.text === 'string' ? block.text : ''))
    .join('\n')
    .trim();

  if (!text) {
    if (data?.finish_reason === 'MAX_TOKENS') {
      throw new LlmError('TOKEN_LIMIT', 'LLM hit the token limit before producing a roast.');
    }
    throw new LlmError('EMPTY_OUTPUT', 'LLM returned no roast text.');
  }

  return text;
}
