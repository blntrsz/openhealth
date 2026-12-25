import { ok, fail } from "./util.js";
import { validateToolInput } from "./schema-validation.js";

export async function dispatchTool(stub, person, name, args) {
  if (args === undefined) args = {};
  if (!validateToolInput(name, args)) return fail("InvalidInput");

  try {
    switch (name) {
      case "weight.log":
        return await stub.weightLog(person, args.kg);
      case "weight.adjust":
        return await stub.weightAdjust(person, args.id, args.kg);
      case "weight.getLatest": {
        const env = await stub.weightGetLatest(person);
        if (!env.ok) return env;
        return ok({ measurement: env.value ?? null });
      }
      case "weight.list":
        return await stub.weightList(person, args.cursor ?? null);

      case "lab.log":
        return await stub.labLog(person, args.report);
      case "lab.get":
        return await stub.labGet(person, args.reportId);
      case "lab.adjust":
        return await stub.labAdjust(
          person,
          args.reportId,
          args.revision,
          args.observation,
          args.reason,
        );
      case "lab.retract":
        return await stub.labRetract(person, args.reportId, args.revision, args.reason);
      case "lab.list":
        return await stub.labList(
          person,
          { kind: "reports" },
          args.cursor ?? null,
          args.limit ?? 100,
        );
      case "lab.history":
        return await stub.labList(
          person,
          { kind: "biomarker", value: args.biomarker },
          args.cursor ?? null,
          args.limit ?? 100,
        );
      case "lab.getLatest": {
        const env = await stub.labList(
          person,
          { kind: "biomarker", value: args.biomarker },
          null,
          1,
        );
        if (!env.ok) return env;
        const items = Array.isArray(env.value)
          ? env.value
          : Array.isArray(env.value?.items)
            ? env.value.items
            : [];
        return ok({ item: items[0] ?? null });
      }
      case "lab.search":
        return await stub.labList(
          person,
          { kind: "search", value: args.query },
          args.cursor ?? null,
          args.limit ?? 100,
        );
      case "lab.flagged":
        return await stub.labList(
          person,
          { kind: "flagged" },
          args.cursor ?? null,
          args.limit ?? 100,
        );

      case "ingredient.create":
        return await stub.mealWrite(person, args.requestId, {
          kind: "ingredient",
          previous: null,
          ingredient: args.ingredient,
        });
      case "ingredient.update":
        return await stub.mealWrite(person, args.requestId, {
          kind: "ingredient",
          previous: { id: args.id, revision: args.revision },
          ingredient: args.ingredient,
        });
      case "ingredient.archive":
        return await stub.mealWrite(person, args.requestId, {
          kind: "archive",
          stream: "ingredient",
          previous: { id: args.id, revision: args.revision },
        });
      case "ingredient.get":
        return await stub.mealGet(
          person,
          "ingredient",
          args.id,
          args.revision ?? null,
        );
      case "ingredient.search":
        return await stub.mealList(
          person,
          { kind: "ingredients", query: args.query },
          args.cursor ?? null,
          args.limit ?? 25,
        );

      case "recipe.create":
        return await stub.mealWrite(person, args.requestId, {
          kind: "recipe",
          previous: null,
          recipe: args.recipe,
        });
      case "recipe.update":
        return await stub.mealWrite(person, args.requestId, {
          kind: "recipe",
          previous: { id: args.id, revision: args.revision },
          recipe: args.recipe,
        });
      case "recipe.archive":
        return await stub.mealWrite(person, args.requestId, {
          kind: "archive",
          stream: "recipe",
          previous: { id: args.id, revision: args.revision },
        });
      case "recipe.get":
        return await stub.mealGet(person, "recipe", args.id, args.revision ?? null);
      case "recipe.search":
        return await stub.mealList(
          person,
          { kind: "recipes", query: args.query },
          args.cursor ?? null,
          args.limit ?? 25,
        );

      case "meal.log":
        return await stub.mealWrite(person, args.requestId, {
          kind: "log",
          previous: null,
          entry: args.meal,
        });
      case "meal.adjust":
        return await stub.mealWrite(person, args.requestId, {
          kind: "log",
          previous: { id: args.id, revision: args.revision },
          entry: args.meal,
        });
      case "meal.retract":
        return await stub.mealWrite(person, args.requestId, {
          kind: "archive",
          stream: "diary",
          previous: { id: args.id, revision: args.revision },
        });
      case "meal.preview":
        return await stub.mealPreview(person, args.meal);
      case "meal.get":
        return await stub.mealGet(person, "diary", args.id, args.revision ?? null);
      case "meal.list":
        return await stub.mealList(
          person,
          {
            kind: "diary",
            start: args.from ?? null,
            end: args.to ?? null,
            type: args.type ?? null,
          },
          args.cursor ?? null,
          args.limit ?? 25,
        );
      case "meal.summary":
        return await stub.mealSummary(
          person,
          args.from,
          args.to,
          args.groupBy ?? null,
        );

      default:
        return fail("InvalidInput");
    }
  } catch {
    return fail("Storage");
  }
}
