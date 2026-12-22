import { buildMenu, recipesFromRows } from "@/lib/menu";
import { asRecord, parseDistribucion, parseProductos } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_DISTRIBUTION, MEAL_TYPES } from "@/lib/types";

export async function POST(request: Request) {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const record = asRecord(body);
  const distribution =
    parseDistribucion(record?.distribucion) ??
    (record?.distribucion == null ? DEFAULT_DISTRIBUTION : null);
  if (!distribution) {
    return Response.json({ error: "invalid_distribution" }, { status: 400 });
  }

  const [recipesResult, productsResult] = await Promise.all([
    supabase
      .from("recetas")
      .select("id, user_id, nombre, tipo_comida, tiempo_min, ingredientes, preparacion, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("productos").select("*").order("nombre"),
  ]);

  if (recipesResult.error || productsResult.error) {
    return Response.json({ error: "supabase" }, { status: 500 });
  }

  const menu = buildMenu(
    distribution,
    recipesFromRows(recipesResult.data),
    parseProductos(productsResult.data),
  );

  for (const meal of MEAL_TYPES) {
    if (!menu.comidas[meal]) menu.comidas[meal] = [];
  }

  return Response.json(menu);
}
