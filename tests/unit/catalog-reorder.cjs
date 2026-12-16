const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../helpers/load-ts.cjs');
const { reorderVisibleRows } = loadTs('src/lib/catalog/reorder.ts');

test('moves a row within the visible slots and reports only changed rows', () => {
  const visible = [{ id: 'a', sortOrder: 2 }, { id: 'b', sortOrder: 5 }, { id: 'c', sortOrder: 9 }];
  const { rows, changes } = reorderVisibleRows(visible, 'c', 'a');
  assert.deepEqual(rows.map(row => [row.id, row.sortOrder]), [['c', 2], ['a', 5], ['b', 9]]);
  assert.deepEqual(changes, [{ id: 'c', sortOrder: 2 }, { id: 'a', sortOrder: 5 }, { id: 'b', sortOrder: 9 }]);
});

test('keeps unchanged rows out of the update', () => {
  const visible = [{ id: 'a', sortOrder: 0 }, { id: 'b', sortOrder: 1 }, { id: 'c', sortOrder: 2 }, { id: 'd', sortOrder: 3 }];
  assert.deepEqual(reorderVisibleRows(visible, 'b', 'c').changes, [{ id: 'c', sortOrder: 1 }, { id: 'b', sortOrder: 2 }]);
});

test('renumbers from the lowest slot when orders are missing or duplicated', () => {
  const visible = [{ id: 'a', sortOrder: 4 }, { id: 'b', sortOrder: 4 }, { id: 'c' }];
  const { rows } = reorderVisibleRows(visible, 'a', 'c');
  assert.deepEqual(rows.map(row => [row.id, row.sortOrder]), [['b', 4], ['c', 5], ['a', 6]]);
});

test('ignores unknown or identical ids', () => {
  const visible = [{ id: 'a', sortOrder: 0 }];
  assert.deepEqual(reorderVisibleRows(visible, 'a', 'a').changes, []);
  assert.deepEqual(reorderVisibleRows(visible, 'x', 'a').changes, []);
});
