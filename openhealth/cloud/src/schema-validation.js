import { toolSchemas } from "./tool-schemas.js";

const schemasByName = new Map(
  toolSchemas.map((tool) => [tool.name, tool.inputSchema]),
);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function sameValue(left, right) {
  if (left === right) return true;
  if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) return false;
    for (let i = 0; i < left.length; i += 1) {
      if (!sameValue(left[i], right[i])) return false;
    }
    return true;
  }
  if (isObject(left) && isObject(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!hasOwn(right, key)) return false;
      if (!sameValue(left[key], right[key])) return false;
    }
    return true;
  }
  return false;
}

function stringLength(value) {
  return Array.from(value).length;
}

function daysInMonth(year, month) {
  if (month === 2) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function validDate(year, month, day) {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

function matchesFormat(format, value) {
  if (format === "date") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (format === "date-time") {
    const match =
      /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/.exec(
        value,
      );
    if (!match) return false;
    if (!validDate(Number(match[1]), Number(match[2]), Number(match[3]))) return false;
    if (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6]) > 60) return false;
    if (match[8] !== undefined) {
      if (Number(match[9]) > 23 || Number(match[10]) > 59) return false;
    }
    return true;
  }
  return true;
}

function matchesType(type, value) {
  switch (type) {
    case "object":
      return isObject(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value)
      );
    case "null":
      return value === null;
    default:
      return false;
  }
}

export function validateSchema(schema, value) {
  if (!schema || typeof schema !== "object") return true;

  if (hasOwn(schema, "const")) {
    if (!sameValue(value, schema.const)) return false;
  }
  if (Array.isArray(schema.enum)) {
    if (!schema.enum.some((option) => sameValue(value, option))) return false;
  }
  if (Array.isArray(schema.oneOf)) {
    let matches = 0;
    for (const option of schema.oneOf) {
      if (validateSchema(option, value)) {
        matches += 1;
        if (matches > 1) return false;
      }
    }
    if (matches !== 1) return false;
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => matchesType(type, value))) return false;
  }

  if (typeof value === "string") {
    const length = stringLength(value);
    if (schema.minLength !== undefined && length < schema.minLength) return false;
    if (schema.maxLength !== undefined && length > schema.maxLength) return false;
    if (typeof schema.format === "string" && !matchesFormat(schema.format, value)) {
      return false;
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    if (schema.minimum !== undefined && value < schema.minimum) return false;
    if (schema.maximum !== undefined && value > schema.maximum) return false;
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      return false;
    }
    if (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum) {
      return false;
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) return false;
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return false;
    if (schema.items !== undefined) {
      for (const item of value) {
        if (!validateSchema(schema.items, item)) return false;
      }
    }
  }

  if (isObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (!hasOwn(value, key)) return false;
      }
    }
    const properties =
      schema.properties && typeof schema.properties === "object"
        ? schema.properties
        : null;
    for (const key of Object.keys(value)) {
      if (properties && hasOwn(properties, key)) {
        if (!validateSchema(properties[key], value[key])) return false;
      } else if (schema.additionalProperties === false) {
        return false;
      } else if (
        schema.additionalProperties &&
        typeof schema.additionalProperties === "object"
      ) {
        if (!validateSchema(schema.additionalProperties, value[key])) return false;
      }
    }
  }

  return true;
}

export function validateToolInput(name, args) {
  if (typeof name !== "string") return false;
  const schema = schemasByName.get(name);
  if (!schema) return false;
  return validateSchema(schema, args);
}
