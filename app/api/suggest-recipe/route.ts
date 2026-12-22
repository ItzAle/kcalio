import { GoogleGenAI } from "@google/genai";
import { generateStructuredJson, IngestFailure } from "@/lib/gemini-ingest";
import {
  createPrompt,
  createResponseSchema,
  parseCreatedRecipe,
  parseRecipeRequest,
  parseSuggestedIngredients,
  suggestPrompt,
  suggestResponseSchema,
} from "@/lib/recipe-ai";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

function failureResponse(error: unknown) {
  if (error instanceof IngestFailure) {
    return Response.json({ error: error.code }, { status: 502 });
  }
  const message = error instanceof Error ? error.message : "";
  console.error("suggest-recipe", message.slice(0, 500));
  return Response.json({ error: "gemini" }, { status: 502 });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
    return Response.json({ error: "config" }, { status: 500 });
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const recipeRequest = parseRecipeRequest(body);
  if (!recipeRequest) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  if (!recipeRequest.prompt && recipeRequest.selected.length === 0) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const ai = new GoogleGenAI({ apiKey });
  try {
    if (recipeRequest.mode === "suggest") {
      const text = await generateStructuredJson(
        ai,
        model,
        [{ text: suggestPrompt(recipeRequest) }],
        suggestResponseSchema,
      );
      const ingredients = parseSuggestedIngredients(JSON.parse(text));
      if (ingredients.length === 0) {
        return Response.json({ error: "empty" }, { status: 502 });
      }
      return Response.json({ ingredients });
    }

    const text = await generateStructuredJson(
      ai,
      model,
      [{ text: createPrompt(recipeRequest) }],
      createResponseSchema,
    );
    const recipe = parseCreatedRecipe(JSON.parse(text), recipeRequest.tipo_comida);
    if (!recipe) {
      return Response.json({ error: "empty" }, { status: 502 });
    }
    return Response.json({ recipe });
  } catch (error) {
    return failureResponse(error);
  }
}
