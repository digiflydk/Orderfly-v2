const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../helpers/load-ts.cjs');
const f = require('../helpers/cart-fixture.cjs');
const snapshot = loadTs('src/lib/cart-snapshot.ts');
const restore = (choices, catalog = f.catalog(), scope = f.scope) => f.restoreCartItems(choices, catalog, scope);

test('snapshot contains choices only, safely parses and rejects corrupt/expired/oversized data', () => {
  const { items } = restore([{ ...f.choice, toppings: ['Cheese'] }]);
  const saved = { version: 1, brandId: 'b', locationId: 'l', deliveryType: 'pickup', includeBagFee: true, choices: f.cartChoices(items), savedAt: Date.now() };
  assert.equal(JSON.stringify(saved).includes('price'), false);
  assert.equal(JSON.stringify(saved).includes('email'), false);
  const read = data => snapshot.readCartSnapshot({ getItem: () => data });
  assert.deepEqual(read(JSON.stringify(saved)), saved);
  for (const invalid of ['{', 'x'.repeat(200001), JSON.stringify({ ...saved, version: 2 }), JSON.stringify({ ...saved, savedAt: 0 }), JSON.stringify({ ...saved, choices: [f.choice, f.choice] })]) assert.equal(read(invalid), null);
  assert.equal(snapshot.readCartSnapshot({ getItem: () => { throw Error('blocked'); } }), null);
  assert.equal(snapshot.requestedDelivery('?deliveryMethod=takeaway'), 'pickup');
  assert.equal(snapshot.requestedDelivery('?deliveryMethod=delivery'), 'delivery');
});

test('quantity, topping and combo selections survive with current catalog prices and names', () => {
  const catalog = f.catalog(); catalog.products[0].price = 90; catalog.toppings[0].price = 12;
  const { items, removed } = restore([{ ...f.choice, toppings: ['Cheese'], price: 1 }, f.comboChoice], catalog);
  assert.equal(removed, 0); assert.equal(items[0].quantity, 2); assert.equal(items[0].price, 90); assert.equal(items[0].itemTotal, 102);
  assert.deepEqual(items[1].comboSelections, [{ groupId: 'pg', groupName: 'Pizza', products: [{ id: 'pizza', name: 'Italiana' }] }]);
  assert.equal(restore([f.choice], catalog, { ...f.scope, deliveryType: 'delivery' }).items[0].price, 80);
});

test('deleted/inactive/wrong-brand/wrong-location, combo-only or restaurant-only products and unavailable toppings are removed', () => {
  for (const mutation of [c => c.products.splice(0), c => c.products[0].isActive = false, c => c.products[0].brandId = 'other', c => c.products[0].locationIds = ['other'], c => c.toppings[0].isActive = false, c => c.groups[0].minSelection = 2, c => c.products[0].dineInOnly = true, c => c.products[0].comboOnly = true]) {
    const catalog = f.catalog(); mutation(catalog);
    assert.equal(restore([{ ...f.choice, toppings: ['Cheese'] }], catalog).removed, 1);
  }
  assert.equal(restore([{ ...f.choice, toppings: ['unknown'] }]).removed, 1);
});

test('expired or no-longer-valid combo selections, including a restaurant-only component, are removed, including native Firestore dates', () => {
  for (const mutation of [c => c.combos[0].endDate = { toDate: () => new Date('2026-09-06') }, c => c.combos[0].orderTypes = ['delivery'], c => c.combos[0].productGroups[0].productIds = ['other'], c => c.products.find(p => p.id === 'pizza').dineInOnly = true]) {
    const catalog = f.catalog(); mutation(catalog);
    assert.equal(restore([f.comboChoice], catalog).removed, 1);
  }
});

test('current item offers apply; expired offers and browser-provided prices do not', () => {
  const catalog = f.catalog(); catalog.discounts = [{ ...f.discount }];
  assert.equal(restore([{ ...f.choice, id: 'pizza-offer', offered: true, price: 1 }], catalog).items[0].price, 60);
  catalog.discounts[0].endDate = new Date('2026-09-06');
  assert.equal(restore([{ ...f.choice, offered: true, price: 1 }], catalog).items[0].price, 75);
});

test('upsell is restored only while its offer and another product trigger remain valid', () => {
  const catalog = f.catalog(); catalog.products.push({ ...f.product, id: 'drink', productName: 'Drink', price: 20, toppingGroupIds: [] });
  catalog.upsells = [{ ...f.discount, offerType: 'product', offerProductIds: ['drink'], discountType: 'percentage', discountValue: 50, triggerConditions: [{ type: 'product_in_cart', referenceId: 'pizza' }] }];
  const drink = { ...f.choice, id: 'drink', cartItemId: 'drink-line', upsellId: 'd', offered: true };
  assert.equal(restore([f.choice, drink], catalog).items[1].price, 10);
  // Only an accepted upsell line (with an upsellId) gets the upsell price (#975).
  assert.equal(restore([f.choice, { ...drink, upsellId: undefined }], catalog).items[1].price, 20);
  assert.equal(restore([drink], catalog).items[0].price, 20);
  catalog.upsells[0].isActive = false;
  assert.equal(restore([f.choice, drink], catalog).items[1].price, 20);
});

test('restore action verifies native restaurant ownership and bounds selectors before catalog reads', async () => {
  let reads = 0;
  const db = { collection: name => ({ doc: id => ({ get: async () => { reads++; return { exists: true, data: () => ({ brandId: 'other' }) }; } }) }) };
  const { restoreCartAction } = loadTs('src/app/cart-actions.ts', {
    '@/lib/firebase-admin': { getAdminDb: () => db },
    '@/app/superadmin/standard-discounts/actions': {}, '@/lib/server/sold-out': {},
  });
  await assert.rejects(restoreCartAction({ ...f.scope, choices: [f.choice] }), /context is invalid/);
  assert.equal(reads, 2);
  await assert.rejects(restoreCartAction({ ...f.scope, choices: Array(101).fill(f.choice) }));
  await assert.rejects(restoreCartAction({ ...f.scope, brandId: '../other', choices: [] }));
  assert.equal(reads, 2);
});

test('follow-up discount survives refresh and requires the accepted parent to remain', () => {
 const catalog=f.catalog();
 catalog.products.push({...f.product,id:'soda',price:20,toppingGroupIds:[]},{...f.product,id:'dessert',price:50,toppingGroupIds:[]});
 const parent={...f.discount,id:'first',offerType:'product',offerProductIds:['soda'],discountType:'none',triggerConditions:[{type:'product_in_cart',referenceId:'pizza'}]};
 catalog.upsells=[parent,{...parent,id:'second',afterUpsellId:'first',offerProductIds:['dessert'],discountType:'percentage',discountValue:20,triggerConditions:[{type:'product_in_cart',referenceId:'soda'}]}];
 const soda={...f.choice,id:'soda',cartItemId:'soda-line',upsellId:'first',offered:true};
 const dessert={...f.choice,id:'dessert',cartItemId:'dessert-line',upsellId:'second',offered:true};
 const first=restore([f.choice,soda,dessert],catalog);
 assert.equal(first.items[2].price,40);
 assert.equal(restore(f.cartChoices(first.items),catalog).items[2].price,40);
 assert.equal(restore([f.choice,dessert],catalog).items[1].price,50);
 assert.equal(restore([f.choice,{...soda,upsellId:undefined},dessert],catalog).items[2].price,50);
 catalog.upsells[0].isActive=false;
 assert.equal(restore([f.choice,soda,dessert],catalog).items[2].price,50);
});

// "Udsolgt i dag" (docs/udsolgt-i-dag-analyse-og-plan.md): restore and checkout share one rule.
test('a sold-out product is removed as item, combo component and linked option; other products are kept', () => {
  const { validateCheckoutItems, checkoutItems } = loadTs('src/lib/checkout-items.ts');
  const catalog = f.catalog();
  catalog.products.push({ ...f.product, id: 'cola', productName: 'Cola', price: 20, toppingGroupIds: [] });
  catalog.toppings.push({ id: 'linked', toppingName: 'Cola', price: 0, isActive: true, groupId: 'g', locationIds: ['l'], productId: 'cola' });
  const linked = { ...f.choice, cartItemId: 'linked-line', toppings: ['linked'], toppingIds: ['linked'], toppingQuantities: [1] };
  const fresh = restore([f.choice, f.comboChoice, linked], catalog);
  assert.equal(fresh.removed, 0);
  const wire = checkoutItems(fresh.items);
  assert.equal(validateCheckoutItems(wire, catalog, f.scope).items.length, 3);
  const pizzaSoldOut = { ...catalog, soldOutProductIds: ['pizza'] };
  assert.equal(restore([f.choice], pizzaSoldOut).removed, 1, 'item');
  assert.equal(restore([f.comboChoice], pizzaSoldOut).removed, 1, 'combo component');
  assert.throws(() => validateCheckoutItems([wire[1]], pizzaSoldOut, f.scope), /no longer available/);
  const colaSoldOut = { ...catalog, soldOutProductIds: ['cola'] };
  const result = restore([f.choice, linked], colaSoldOut);
  assert.equal(result.removed, 1, 'linked option'); assert.equal(result.items[0].cartItemId, 'line');
  assert.throws(() => validateCheckoutItems([wire[2]], colaSoldOut, f.scope), /no longer available/);
  assert.equal(validateCheckoutItems([wire[0], wire[1]], colaSoldOut, f.scope).items.length, 2, 'another product\'s marking does not apply');
});

test('cart restore reads sold-out markings strictly and fails closed when they cannot be read', async () => {
  const query = { where: () => query, get: async () => ({ docs: [] }) };
  const db = { collection: name => ({ where: () => query, doc: () => ({ get: async () => ({ exists: true, data: () => (name === 'locations' ? { brandId: 'b', isActive: true } : {}) }) }) }),
    getAll: async (...refs) => refs.map(() => ({ exists: true, id: 'pizza', data: () => structuredClone(f.product) })) };
  let marking = ['pizza'], calls = [];
  const { restoreCartAction } = loadTs('src/app/cart-actions.ts', {
    '@/lib/firebase-admin': { getAdminDb: () => db },
    '@/app/superadmin/standard-discounts/actions': { getActiveStandardDiscounts: async () => [] },
    '@/lib/server/sold-out': { readSoldOutProductIds: async (...args) => { calls.push(args); if (marking instanceof Error) throw marking; return marking; } },
  });
  const choice = { ...f.choice, toppings: [] };
  assert.equal((await restoreCartAction({ ...f.scope, choices: [choice] })).removed, 1);
  assert.deepEqual(calls[0], ['b', 'l', { strict: true }]);
  marking = [];
  assert.equal((await restoreCartAction({ ...f.scope, choices: [choice] })).removed, 0);
  marking = Error('private database failure');
  await assert.rejects(restoreCartAction({ ...f.scope, choices: [choice] }), /private database failure/);
});
