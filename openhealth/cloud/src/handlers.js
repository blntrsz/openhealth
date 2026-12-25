import { fail } from "./util.js";
import { validateToolInput } from "./schema-validation.js";

export async function dispatchTool(stub, person, name, args) {
  if (args === undefined) args = {};
  if (!validateToolInput(name, args)) return fail("InvalidInput");

  try {
    return await stub.tool(person, name, args);
  } catch {
    return fail("Storage");
  }
}
