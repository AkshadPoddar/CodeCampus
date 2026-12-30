import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

const Record = mongoose.model('DependencySecurityRecord', new mongoose.Schema({
  publicValue: String,
  privateValue: { type: String, select: false },
}));

describe('Mongoose dependency option prototype security regression', () => {
  it('keeps schema-level projections enabled when an own prototype key is supplied', () => {
    const query = Record.find().setOptions(JSON.parse('{"__proto__":{"schemaLevelProjections":false},"limit":2}'));
    expect(query.mongooseOptions().schemaLevelProjections).toBeUndefined();
    expect(query.getOptions().limit).toBe(2);
    expect(query.getOptions().schemaLevelProjections).toBeUndefined();
    expect(Object.getPrototypeOf(query.getOptions())).toBe(Object.prototype);
  });

  it('preserves supported tailable options without inheriting injected options', () => {
    const query = Record.find().tailable(JSON.parse('{"__proto__":{"middleware":false},"awaitData":true}'));
    expect(query.getOptions()).toMatchObject({ tailable: true, awaitData: true });
    expect(query.getOptions().middleware).toBeUndefined();
    expect(Object.getPrototypeOf(query.getOptions())).toBe(Object.prototype);
  });

  it('retains aggregate middleware behavior when copying options', () => {
    const aggregation = Record.aggregate([{ $match: {} }])
      .option(JSON.parse('{"__proto__":{"middleware":false},"allowDiskUse":true}'));
    expect(aggregation.options.allowDiskUse).toBe(true);
    expect(aggregation.options.middleware).toBeUndefined();
    expect(Object.getPrototypeOf(aggregation.options)).toBe(Object.prototype);
  });
});
