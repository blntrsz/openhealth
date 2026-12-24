Let’s design the next domain called meal. Use @first-principles and @api-design

It is for logging the meals the use eats through the day. We want to llm to provide the macro informations, so we allow it to create ‘ingredients’ (e.g. Sugar). An ingredient is always for 100g(btw only metrics system is supported). An ingredient can have portion (e.g. Its name is a tablespoon but it’s always contains how much gram it is) and we have the meal (it can be breakfast, dinner, lunch or snack) and a meal is in a specific time and it contains ingredients and recipes.

Recipe is basically a pointer collection of portions+ingredients (e.g. A pancake recipe is basically 2 eggs, 100g flour, 1l of milk or something like this)
