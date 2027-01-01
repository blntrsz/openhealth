import { DurableObject } from "cloudflare:workers";
import { fail } from "./util.js";
import { createStore } from "./wasm.js";

const ROLLBACK = Symbol("rollback");

export class TenantStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // createStore/migrateStore require this transactionSync wrapper so schema
    // upgrades and row rebuilds roll back atomically on failure.
    this.dispatch = ctx.storage.transactionSync(() => createStore(ctx.storage.sql));
  }

  run(fn) {
    const sql = this.ctx.storage.sql;
    let failed;
    try {
      return this.ctx.storage.transactionSync(() => {
        const value = fn(sql);
        if (value?.ok !== true || !Object.hasOwn(value, "value")) {
          failed = value?.ok === false && typeof value.error === "string" ? value : fail("Storage");
          throw ROLLBACK;
        }
        return value;
      });
    } catch {
      return failed === undefined ? fail("Storage") : failed;
    }
  }

  tool(person, name, args) {
    return this.run(() => this.dispatch(person, name, args));
  }
}
