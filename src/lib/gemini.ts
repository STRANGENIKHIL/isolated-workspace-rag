import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;

export const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export async function getEmbedding(text: string): Promise<number[]> {
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not set in environment variables.');
  }
  
  const modelsToTry = [
    { name: 'text-embedding-004', config: {} },
    { name: 'gemini-embedding-001', config: { outputDimensionality: 768 } },
    { name: 'gemini-embedding-2', config: { outputDimensionality: 768 } }
  ];
  
  let lastError: any = null;
  
  for (const modelSpec of modelsToTry) {
    try {
      const response = await ai.models.embedContent({
        model: modelSpec.name,
        contents: text,
        config: modelSpec.config
      });
      
      const values = response.embeddings?.[0]?.values;
      if (values) {
        return values;
      }
    } catch (error) {
      console.warn(`Warning: Embedding failed with model ${modelSpec.name}, trying next...`, (error as Error).message);
      lastError = error;
    }
  }
  
  console.error('All embedding models failed in fallback chain.');
  throw lastError || new Error('Failed to generate embedding with all models.');
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  // To avoid any batch array shape parsing discrepancies in the SDK,
  // we embed them in parallel using Promise.all.
  return Promise.all(texts.map(t => getEmbedding(t)));
}
