# Meal requirements and references

On 2026-12-24 the project owner requested a [meal diary](../concepts/meal.md) with LLM-supplied macros per 100 g, metric quantities, named portions with gram weights, reusable recipes referencing ingredients, and timestamped meals in four categories. See the [original request](../../raw/meal.md). Personal catalogs, version pinning, optional cooked yield and the retry protocol are implementation choices.

- [USDA FoodData Central Foundation Foods documentation](https://fdc.nal.usda.gov/Foundation_Foods_Documentation/) describes food-specific gram weights and scaling per-100 g nutrients (BR-004).
- [Cronometer: Set Cooked Recipe Weight](https://support.cronometer.com/hc/en-us/articles/4406291608724-Set-Cooked-Recipe-Weight) documents a precedent for finished batch mass (BR-005).
- [EU Regulation 1169/2011, Annex XIV](https://eur-lex.europa.eu/eli/reg/2011/1169/2025-04-01) gives energy factors including fibre and polyols (BR-004).

[Wiki index](../index.md)
