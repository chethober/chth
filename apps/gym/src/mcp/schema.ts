// The small subset of JSON Schema the tool inputs use, and a validator for it. Tools are declared
// with these schemas, so what a client is told and what the server enforces are the same thing.

export interface Schema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: readonly string[];
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: readonly string[];
  additionalProperties?: boolean;
}

/** The first problem with `value` against `schema`, or null when it fits. */
export function validate(schema: Schema, value: unknown, path = 'arguments'): string | null {
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') return `${path} must be a string`;
      if (schema.maxLength !== undefined && Array.from(value).length > schema.maxLength) return `${path} must be at most ${schema.maxLength} characters`;
      if (schema.enum && !schema.enum.includes(value)) return `${path} must be one of: ${schema.enum.join(', ')}`;
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) return `${path} has the wrong format`;
      return null;
    }
    case 'number':
    case 'integer': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return `${path} must be a number`;
      if (schema.type === 'integer' && !Number.isInteger(value)) return `${path} must be a whole number`;
      if (schema.minimum !== undefined && value < schema.minimum) return `${path} must be at least ${schema.minimum}`;
      if (schema.maximum !== undefined && value > schema.maximum) return `${path} must be at most ${schema.maximum}`;
      return null;
    }
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path} must be true or false`;
    case 'array': {
      if (!Array.isArray(value)) return `${path} must be an array`;
      if (schema.minItems !== undefined && value.length < schema.minItems) return `${path} needs at least ${schema.minItems} item(s)`;
      if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path} can have at most ${schema.maxItems} items`;
      if (schema.items) {
        for (let i = 0; i < value.length; i++) {
          const problem = validate(schema.items, value[i], `${path}[${i}]`);
          if (problem) return problem;
        }
      }
      return null;
    }
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return `${path} must be an object`;
      const record = value as Record<string, unknown>;
      for (const key of schema.required ?? []) {
        if (record[key] === undefined || record[key] === null) return `${path}.${key} is required`;
      }
      for (const [key, sub] of Object.entries(schema.properties ?? {})) {
        if (record[key] === undefined || record[key] === null) continue;
        const problem = validate(sub, record[key], path === 'arguments' ? key : `${path}.${key}`);
        if (problem) return problem;
      }
      return null;
    }
    default:
      return null;
  }
}
