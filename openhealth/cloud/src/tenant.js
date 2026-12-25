import { DurableObject } from "cloudflare:workers";
import { initSchema } from "./schema.js";
import { fail } from "./util.js";
import * as weight from "./storage/weight.js";
import * as lab from "./storage/lab.js";
import * as meal from "./storage/meal.js";

const ROLLBACK = Symbol("rollback");

export class TenantStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    initSchema(ctx.storage.sql);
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

  weightLog(person, kg) {
    return this.run((sql) => weight.log(sql, person, kg, Date.now()));
  }

  weightAdjust(person, id, kg) {
    return this.run((sql) => weight.adjust(sql, person, id, kg, Date.now()));
  }

  weightGetLatest(person) {
    return this.run((sql) => weight.getLatest(sql, person));
  }

  weightList(person, cursor) {
    return this.run((sql) => weight.list(sql, person, cursor));
  }

  labLog(person, report) {
    return this.run((sql) => lab.log(sql, person, report));
  }

  labGet(person, id) {
    return this.run((sql) => lab.get(sql, person, id));
  }

  labAdjust(person, id, revision, replacement, reason) {
    return this.run((sql) => lab.adjust(sql, person, id, revision, replacement, reason));
  }

  labRetract(person, id, revision, reason) {
    return this.run((sql) => lab.retract(sql, person, id, revision, reason));
  }

  labList(person, filter, cursor, limit) {
    return this.run((sql) => lab.list(sql, person, filter, cursor, limit));
  }

  mealWrite(person, request, change) {
    return this.run((sql) => meal.write(sql, person, request, change, Date.now()));
  }

  mealGet(person, stream, id, revision) {
    return this.run((sql) => meal.get(sql, person, stream, id, revision));
  }

  mealPreview(person, entry) {
    return this.run((sql) => meal.preview(sql, person, entry));
  }

  mealList(person, filter, cursor, limit) {
    return this.run((sql) => meal.list(sql, person, filter, cursor, limit));
  }

  mealSummary(person, start, end, groupBy) {
    return this.run((sql) => meal.summary(sql, person, start, end, groupBy));
  }
}
