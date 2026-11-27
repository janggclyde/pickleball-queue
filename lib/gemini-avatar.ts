import { GoogleGenAI } from "@google/genai";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

const CARTOON_AVATAR_PROMPT = `Transform the person in this photo into a vibrant, stylized 2D cartoony esports / sports trading-card portrait avatar.
Requirements:
- Keep the person's recognizable facial features, hairstyle, skin tone, glasses/accessories, and expression from the reference photo.
- Render in a clean, bold modern cel-shaded vector cartoon illustration style (inspired by Valorant agent portraits & arcade sports cards) with crisp linework, dynamic lighting, and expressive eyes.
- Dress them in sporty pickleball athletic wear (e.g. sleek jersey/polo) with subtle court-green and electric-lime accents, optionally holding or framed near a stylized pickleball paddle.
- Use a clean, dramatic dark-slate & emerald radial gradient background suitable for a square profile card avatar.
- Frame as a centered head-and-shoulders portrait, no text, no watermarks, no borders.`;

export async function generateCartoonAvatar(params: {
  imageBuffer: Buffer;
  mimeType: string;
  playerName: string;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to .env to enable AI cartoon player cards.",
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";

  const base64Data = params.imageBuffer.toString("base64");

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: params.mimeType,
            },
          },
          {
            text: `${CARTOON_AVATAR_PROMPT}\nPlayer name context (do not draw any text): ${params.playerName}`,
          },
        ],
      },
    ],
    config: {
      responseModalities: ["IMAGE", "TEXT"],
    },
  });

  const candidates = response.candidates ?? [];
  for (const candidate of candidates) {
    const parts = candidate.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        return {
          buffer: Buffer.from(part.inlineData.data, "base64"),
          mimeType: part.inlineData.mimeType || "image/png",
        };
      }
    }
  }

  throw new Error(
    "Gemini did not return an image. Please try another clear portrait photo.",
  );
}
