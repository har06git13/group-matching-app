import { GoogleGenAI } from "@google/genai";

export const MODEL_NAME = "gemini-2.5-flash";
export const PROMPT_VERSION = "v1";

export async function callGemini(prompt: string): Promise<string> {
  const project = process.env.GOOGLE_CLOUD_PROJECT;
  const location = process.env.GOOGLE_CLOUD_LOCATION ?? "asia-northeast1";

  if (!project) {
    throw new Error(
      "GOOGLE_CLOUD_PROJECT が設定されていません。.env を確認してください。",
    );
  }

  const ai = new GoogleGenAI({ vertexai: true, project, location });

  let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
  try {
    response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.7,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Gemini Enterprise Agent Platform 呼び出しに失敗しました: ${msg}`,
    );
  }

  const text = response.text;
  if (!text) {
    throw new Error(
      "Gemini Enterprise Agent Platform からテキストが返されませんでした",
    );
  }

  return text;
}
