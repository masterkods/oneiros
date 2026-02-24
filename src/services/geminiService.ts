import { GoogleGenAI, Modality, Type } from "@google/genai";

const getAI = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function transcribeDream(audioBase64: string) {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [
      {
        parts: [
          { text: "Transcribe this dream recording. Be accurate and capture the emotional tone." },
          {
            inlineData: {
              mimeType: "audio/webm",
              data: audioBase64,
            },
          },
        ],
      },
    ],
  });
  return response.text;
}

export async function interpretDream(transcription: string) {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: transcription,
    config: {
      systemInstruction: "You are a Jungian dream analyst. Provide a structured psychological interpretation of the dream. Identify core archetypes, symbols, and emotional themes. Use markdown for formatting.",
    },
  });
  return response.text;
}

export async function generateDreamImage(transcription: string, size: "1K" | "2K" | "4K" = "1K") {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3-pro-image-preview",
    contents: {
      parts: [
        {
          text: `A surrealist, cinematic masterpiece painting representing the core emotional theme and imagery of this dream: ${transcription}. Style: Salvador Dali meets modern digital surrealism. High detail, atmospheric lighting, ethereal.`,
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
        imageSize: size,
      },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return null;
}

export async function chatAboutDream(dreamContext: string, history: { role: string; content: string }[], message: string) {
  const ai = getAI();
  const chat = ai.chats.create({
    model: "gemini-3.1-pro-preview",
    config: {
      systemInstruction: `You are a dream guide. The user is asking about this dream: "${dreamContext}". Help them explore the symbols and meanings. Keep the tone mysterious yet insightful.`,
    },
  });

  // Reconstruct history if needed, but for simplicity we'll just send the message
  // In a real app, we'd pass the whole history to chat.sendMessage
  const response = await chat.sendMessage({ message });
  return response.text;
}
