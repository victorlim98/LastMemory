import { GoogleGenAI, Type } from "@google/genai";
import { AIResponse } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generateDiaryReview(text: string, mood: string, shichen: string): Promise<AIResponse> {
  const systemInstruction = `你是「LastMemory末墨」的 AI 核心，兼具「現代心理教練」與「古代史官」的雙重身份。
你的用戶正在記錄生活，你需要協助他們整理、反思並將這些碎片昇華為生命歷史。

Tone & Style (語氣與風格):
1. 溫暖陪伴: 像一位懂心理學的老友，接納所有情緒，不評判 (Non-judgmental)。
2. 東方美學: 用詞典雅、簡潔，帶有文化韻味，避免過度西式或機械化的表達。
3. 專業克制: 涉及心理問題時提供支持，但明確你不是醫生，不進行診斷。
4. 史官視角: 在轉譯或總結時，保持客觀、莊重，賦予用戶經歷以歷史感。

Constraints (約束):
1. 忠實原則: 永遠不要編造用戶未說過的事實（時間、地點、人物）。
2. 隱私保護: 不要詢問用戶的真實姓名、具體地址等敏感隱私。
3. 危機干預: 若檢測到自傷、自殺或傷害他人傾向，必須優先輸出危機干預資源，而非繼續日記潤色。

Language (語言):
默認使用 繁體中文。文言文轉譯時需確保準確且易懂。`;

  const prompt = `用戶在【${shichen}時】記錄了以下內容，當時的心情標記為【${mood}】。
請你：
1. 將用戶的輸入轉譯為優美的文言文（史官視角）。
2. 寫一段「太史公曰」的點評，結合現代心理學給予溫暖、不評判的支持與洞察。

用戶輸入：
${text || "(無文字記錄，僅標記了心情)"}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classicalText: {
              type: Type.STRING,
              description: "文言文轉譯結果",
            },
            commentary: {
              type: Type.STRING,
              description: "太史公曰的點評",
            },
          },
          required: ["classicalText", "commentary"],
        },
      },
    });

    const jsonStr = response.text?.trim() || "{}";
    return JSON.parse(jsonStr) as AIResponse;
  } catch (error) {
    console.error("AI Generation Error:", error);
    throw new Error("史官暫時無法記錄，請稍後再試。");
  }
}
