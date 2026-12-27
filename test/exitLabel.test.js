import test from 'node:test';
import assert from 'node:assert/strict';
import { exitLabel } from '../src/render/osm/under/plan.js';

test("an entrance's number is read out of its name", () => {
  for (const [name, no, left] of [['4', '4'], ['１番出口', '1'], ['10番出口', '10'], ['出口　5', '5'], ['Exit 5', '5'], ['Exit 2a', '2A'], ['A3', 'A3'], ['Sortie 2', '2'], ['久屋大通4番出入口', '4', '久屋大通'], ['地下鉄伏見駅 伏見地下街出入口C', 'C', '伏見駅'],
    ['西08', '西8'], ['西12c', '西12c'], ['天神南04', '4', '天神南'], ['天神16(アクロス福岡)', '16', '天神'], ['天神駅5番出入り口', '5', '天神駅']]) {
    const r = exitLabel(name, name); assert.equal(r.no, no, name); assert.equal(r.name, left, name);
  }
});
test('a name that is a name stays', () => {
  for (const name of ['北口', 'ユニモール', '太閤通', 'Marble Arch', 'Broadway & 42 St', 'Exit Street', 'Place 1789', '渋谷109', 'Gate 7 (north)', '新宿三丁目']) assert.deepEqual(exitLabel(name, 'x'), { name, en: 'x' });
  assert.equal(exitLabel(undefined).no, undefined);
});
