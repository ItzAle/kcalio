import type { SupabaseClient } from "@supabase/supabase-js";
import { asRecord, asString } from "@/lib/parse";
import { parseAllergies, parseInterests, parseNutrition, parsePreferences } from "@/lib/social";
import {
  type Allergy,
  type CookingInterest,
  type DietType,
  type FoodPreference,
  type NutritionGoal,
} from "@/lib/types";

export type CookContext = {
  interests: CookingInterest[];
  objetivo: NutritionGoal | null;
  dieta: DietType | null;
  alergias: Allergy[];
  preferencias: FoodPreference[];
};

export const EMPTY_COOK_CONTEXT: CookContext = {
  interests: [],
  objetivo: null,
  dieta: null,
  alergias: [],
  preferencias: [],
};

const ALLERGY_WORDS: Record<Allergy, string[]> = {
  gluten: [
    "trigo",
    "wheat",
    "harina",
    "flour",
    "pan",
    "bread",
    "pasta",
    "cebada",
    "barley",
    "centeno",
    "rye",
    "cuscus",
    "couscous",
    "seitan",
    "galleta",
    "cookie",
    "bizcocho",
  ],
  lactosa: [
    "leche",
    "milk",
    "queso",
    "cheese",
    "nata",
    "cream",
    "yogur",
    "yogurt",
    "mantequilla",
    "butter",
    "lactosa",
    "lactose",
  ],
  frutos_secos: [
    "almendra",
    "almond",
    "nuez",
    "walnut",
    "avellana",
    "hazelnut",
    "anacardo",
    "cashew",
    "pistacho",
    "pistachio",
    "cacahuete",
    "peanut",
    "fruto seco",
    "frutos secos",
    "nuts",
  ],
  huevo: ["huevo", "egg", "clara", "yema", "yolk", "mayonesa", "mayonnaise"],
  marisco: [
    "gamba",
    "shrimp",
    "prawn",
    "langostino",
    "mejillon",
    "mussel",
    "almeja",
    "clam",
    "calamar",
    "squid",
    "pulpo",
    "octopus",
    "marisco",
    "shellfish",
    "cangrejo",
    "crab",
  ],
  soja: ["soja", "soy", "tofu", "edamame"],
};

const MEAT_WORDS = [
  "pollo",
  "chicken",
  "ternera",
  "beef",
  "cerdo",
  "pork",
  "cordero",
  "lamb",
  "pavo",
  "turkey",
  "jamon",
  "bacon",
  "chorizo",
  "carne",
  "meat",
  "lomo",
  "panceta",
];

const FISH_WORDS = [
  "pescado",
  "fish",
  "salmon",
  "atun",
  "tuna",
  "merluza",
  "bacalao",
  "sardina",
  "anchoa",
  "anchovy",
];

const ANIMAL_EXTRAS = ["miel", "honey", "gelatina", "gelatin"];

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

function hasWord(name: string, words: string[]) {
  const folded = fold(name);
  return words.some((word) => {
    const token = fold(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z])${token}(?:$|[^a-z])`).test(folded);
  });
}

export function foodAllowed(name: string, context: CookContext) {
  for (const allergy of context.alergias) {
    if (hasWord(name, ALLERGY_WORDS[allergy])) return false;
  }
  if (context.dieta === "vegana") {
    if (
      hasWord(name, MEAT_WORDS) ||
      hasWord(name, FISH_WORDS) ||
      hasWord(name, ALLERGY_WORDS.lactosa) ||
      hasWord(name, ALLERGY_WORDS.huevo) ||
      hasWord(name, ANIMAL_EXTRAS)
    ) {
      return false;
    }
  }
  if (context.dieta === "vegetariana") {
    if (hasWord(name, MEAT_WORDS) || hasWord(name, FISH_WORDS)) return false;
  }
  if (context.dieta === "pescetariana") {
    if (hasWord(name, MEAT_WORDS)) return false;
  }
  return true;
}

export function cookContextLines(context: CookContext) {
  return [
    "Cook profile. These constraints are trusted.",
    `Diet: ${context.dieta ?? "unspecified"}.`,
    `Goal: ${context.objetivo ?? "unspecified"}.`,
    `Allergies or intolerances: ${context.alergias.join(", ") || "none"}.`,
    `Food preferences: ${context.preferencias.join(", ") || "none"}.`,
    `Cooking interests: ${context.interests.join(", ") || "none"}.`,
    "Never add an allergen or a food that conflicts with the diet.",
    "If the idea asks for something that conflicts, ignore that part of the idea.",
    "Match cooking interests and preferences when they fit the meal.",
    "If the goal is ganar or ganar_peso, prefer protein-rich foods. If the goal is ganar_peso, also allow more energy-dense plates. If the goal is perder, prefer lighter plates. Do not compute calorie totals.",
  ];
}

export async function loadCookContext(
  supabase: SupabaseClient,
  userId: string,
): Promise<CookContext> {
  const [profileResult, nutritionResult] = await Promise.all([
    supabase.from("perfiles").select("intereses").eq("user_id", userId).maybeSingle(),
    supabase
      .from("perfil_nutricion")
      .select("user_id, objetivo, dieta, alergias, preferencias")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const profile = asRecord(profileResult.data);
  const nutrition = parseNutrition(nutritionResult.data);
  return {
    interests: parseInterests(profile?.intereses),
    objetivo: nutrition?.objetivo ?? null,
    dieta: nutrition?.dieta ?? null,
    alergias: nutrition?.alergias ?? parseAllergies(asRecord(nutritionResult.data)?.alergias),
    preferencias: nutrition?.preferencias ?? parsePreferences(asRecord(nutritionResult.data)?.preferencias),
  };
}

export function keepAllowedNames<T extends { nombre: string }>(
  items: T[],
  context: CookContext,
  keepNames: string[] = [],
) {
  const keep = new Set(keepNames.map((name) => fold(asString(name))));
  return items.filter((item) => keep.has(fold(item.nombre)) || foodAllowed(item.nombre, context));
}
