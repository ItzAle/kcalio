import type { Workbook } from "exceljs";
import type { DishType, NavidadCompraItem, NavidadPlato, Unit } from "@/lib/types";
import { purposeForItem } from "@/lib/navidad";

type ExcelBrowserModule = {
  Workbook: new () => Workbook;
};

function asExcelBrowser(value: unknown): ExcelBrowserModule | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { default?: unknown; Workbook?: unknown };
  const candidate = record.default && typeof record.default === "object" ? record.default : value;
  if (!candidate || typeof candidate !== "object") return null;
  const excel = candidate as { Workbook?: unknown };
  if (typeof excel.Workbook !== "function") return null;
  return excel as ExcelBrowserModule;
}

export type NavidadExcelLabels = {
  sheetShopping: string;
  sheetByDish: string;
  sheetDishes: string;
  product: string;
  quantity: string;
  unit: string;
  category: string;
  purpose: string;
  bought: string;
  notes: string;
  dish: string;
  type: string;
  link: string;
  ingredient: string;
  servings: string;
  yes: string;
  no: string;
  categories: Record<string, string>;
  units: Record<Unit, string>;
  dishTypes: Record<DishType, string>;
};

function cell(value: string | number) {
  return value;
}

export async function buildNavidadWorkbook(
  dishes: NavidadPlato[],
  shopping: NavidadCompraItem[],
  labels: NavidadExcelLabels,
) {
  const ExcelJS = asExcelBrowser(await import("exceljs/dist/exceljs.min.js"));
  if (!ExcelJS) {
    throw new Error("excel");
  }
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FATFIT";

  const shoppingSheet = workbook.addWorksheet(labels.sheetShopping);
  shoppingSheet.columns = [
    { header: labels.product, key: "product", width: 28 },
    { header: labels.quantity, key: "quantity", width: 12 },
    { header: labels.unit, key: "unit", width: 12 },
    { header: labels.category, key: "category", width: 16 },
    { header: labels.purpose, key: "purpose", width: 36 },
    { header: labels.bought, key: "bought", width: 12 },
    { header: labels.notes, key: "notes", width: 28 },
  ];
  for (const item of shopping) {
    shoppingSheet.addRow({
      product: cell(item.nombre),
      quantity: cell(item.cantidad),
      unit: cell(labels.units[item.unidad]),
      category: cell(labels.categories[item.categoria] ?? item.categoria),
      purpose: cell(purposeForItem(item)),
      bought: cell(item.comprado ? labels.yes : labels.no),
      notes: "",
    });
  }

  const byDishSheet = workbook.addWorksheet(labels.sheetByDish);
  byDishSheet.columns = [
    { header: labels.dish, key: "dish", width: 28 },
    { header: labels.type, key: "type", width: 14 },
    { header: labels.link, key: "link", width: 40 },
    { header: labels.ingredient, key: "ingredient", width: 28 },
    { header: labels.quantity, key: "quantity", width: 12 },
    { header: labels.unit, key: "unit", width: 12 },
    { header: labels.category, key: "category", width: 16 },
  ];
  for (const dish of dishes) {
    if (dish.ingredientes.length === 0) {
      byDishSheet.addRow({
        dish: cell(dish.nombre),
        type: cell(labels.dishTypes[dish.tipo]),
        link: cell(dish.enlace ?? ""),
        ingredient: "",
        quantity: "",
        unit: "",
        category: "",
      });
      continue;
    }
    for (const ingredient of dish.ingredientes) {
      byDishSheet.addRow({
        dish: cell(dish.nombre),
        type: cell(labels.dishTypes[dish.tipo]),
        link: cell(dish.enlace ?? ""),
        ingredient: cell(ingredient.nombre),
        quantity: cell(ingredient.cantidad),
        unit: cell(labels.units[ingredient.unidad]),
        category: cell(labels.categories[ingredient.categoria] ?? ingredient.categoria),
      });
    }
  }

  const dishesSheet = workbook.addWorksheet(labels.sheetDishes);
  dishesSheet.columns = [
    { header: labels.dish, key: "dish", width: 28 },
    { header: labels.type, key: "type", width: 14 },
    { header: labels.link, key: "link", width: 40 },
    { header: labels.servings, key: "servings", width: 12 },
    { header: labels.notes, key: "notes", width: 36 },
  ];
  for (const dish of dishes) {
    dishesSheet.addRow({
      dish: cell(dish.nombre),
      type: cell(labels.dishTypes[dish.tipo]),
      link: cell(dish.enlace ?? ""),
      servings: cell(dish.raciones),
      notes: cell(dish.notas ?? ""),
    });
  }

  for (const sheet of workbook.worksheets) {
    sheet.getRow(1).font = { bold: true };
  }

  return workbook;
}

export async function downloadNavidadExcel(
  dishes: NavidadPlato[],
  shopping: NavidadCompraItem[],
  labels: NavidadExcelLabels,
  filename = "fatfit-navidad.xlsx",
) {
  const workbook = await buildNavidadWorkbook(dishes, shopping, labels);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
