import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODEL = "gemini-3.5-flash-lite" as const;
const LLM_TIMEOUT_MS = 25_000;

export interface CallGeminiParams {
  geminiApiKey?: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  jsonSchema?: Record<string, unknown>;
}

export interface CallGeminiResult {
  text: string;
  engine: "gemini";
  status?: string;
}

function sanitizeError(err: unknown, apiKey?: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  return apiKey && apiKey.length >= 6 ? raw.replaceAll(apiKey, "[REDACTED]") : raw;
}

export async function callLlm({
  geminiApiKey,
  systemPrompt,
  userPrompt,
  jsonMode = false,
  jsonSchema,
}: CallGeminiParams): Promise<CallGeminiResult | null> {
  const apiKey = geminiApiKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create(
      {
        model: GEMINI_MODEL,
        store: false,
        generation_config: { thinking_level: "low" },
        system_instruction: systemPrompt,
        input: userPrompt,
        ...(jsonMode && jsonSchema
          ? {
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema: jsonSchema,
              },
            }
          : {}),
      },
      { timeout: LLM_TIMEOUT_MS, maxRetries: 0 }
    );

    const text = interaction.output_text?.trim() ?? "";
    return { text, engine: "gemini", status: interaction.status };
  } catch (err) {
    console.error("Gemini API error:", sanitizeError(err, apiKey));
    return null;
  }
}
