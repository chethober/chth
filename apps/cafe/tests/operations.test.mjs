import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from 'miniflare';
const bundle = await build({ entryPoints: ['src/server.ts'], bundle: true, format: 'esm', platform: 'browser', loader: { '.sql': 'text' }, write: false });
const mf = new Miniflare(convertV4MiniflareOptions({ log: new Log(LogLevel.NONE), modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-01', d1Databases: { DB: 'test-cafe' }, kvNamespaces: ['KV'], bindings: { ADMIN_PASSWORD: 'test-admin-password', PANEL_PASSWORD: 'test-panel-password', SESSION_SECRET: 'test-session-secret-with-at-least-32-characters', CAFE_DEV_PROXY: 'true' } }));
let checks = 0;
const check = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
let cookie = '';
const request = (path, body, authenticated = false, method) => mf.dispatchFetch(`http://localhost${path}`, {
  method: method || (body === undefined ? 'GET' : 'POST'),
  headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(authenticated ? { Cookie: cookie } : {}) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) })
});
try {
  for (const host of ['localhost', 'chth.cafe', 'admin.chth.cafe', 'panel.chth.cafe']) {
    for (const path of ['/admin', '/admin/settings', '/panel', '/panel/orders']) {
      check((await mf.dispatchFetch(`http://${host}${path}`)).status, 404);
    }
  }
  const embeddedMigration = await readFile('src/services/operationsMigration.ts','utf8');
  check(embeddedMigration.slice(embeddedMigration.indexOf('`')+1,embeddedMigration.lastIndexOf('`')),await readFile('migrations/0002_operations.sql','utf8')+(await readFile('migrations/0003_sync_and_indexes.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0004_cancel_keeps_stock.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0005_customers.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0006_events.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0009_release_1_2.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0011_chth_login.sql','utf8')).replace(/^--.*\n/,'')+(await readFile('migrations/0012_customer_mcp.sql','utf8')).replace(/^--.*\n/,''));
  const db = await mf.getD1Database('DB');
  // Start with the old schema to exercise the upgrade path, then seed real D1.
  const schema = (await readFile('schema.sql','utf8')).replace(/^--.*$/gm,'').replace(/  time_zone TEXT[^\n]*\n/g,'').replace(/  allergens TEXT[^\n]*\n/g,'').replace(/  dietary_labels TEXT[^\n]*\n/g,'').replace(/  customer_id TEXT[^\n]*\n/g,'').replace(/  stock_categories TEXT[^\n]*\n/g,'').replace(/  shout_out TEXT[^\n]*\n/g,'').replace(/  guest_note TEXT[^\n]*\n/g,'').replace(/  for_person TEXT[^\n]*\n/g,'').replace(/  discount_amount REAL NOT NULL DEFAULT 0, --[^\n]*\n/g,'').replace(/  [a-z_]+ [^\n]*-- v1\.2(?:\.1)?:[^\n]*\n/g,'');
  const statements = schema.match(/CREATE TRIGGER[\s\S]*?\nEND;|CREATE TABLE[\s\S]*?;|INSERT[\s\S]*?;/g);
  for (const sql of statements) if (!/CREATE TRIGGER|CREATE TABLE IF NOT EXISTS (inventory_movements|reconciliations|order_requests|customers|events|event_bookings|promotions|customer_ledger|variant_recipes|suppliers|purchase_orders|purchase_order_lines|menu_waitlist)/.test(sql)) await db.prepare(sql).run();
  // Databases created before cancelling stopped restocking still carry this trigger; the Worker must drop it.
  await db.prepare("CREATE TRIGGER order_cancel_restore AFTER UPDATE OF status ON orders WHEN NEW.status = 'cancelled' BEGIN SELECT 1; END").run();
  await db.prepare("UPDATE settings SET telegram_bot_token='private-test-token', telegram_chat_id='private-chat', notify_sales=0,notify_shifts=0,notify_low_stock=0").run();
  check((await request('/api/orders')).status,401);
  check((await request('/api/admin/settings')).status,401);
  check((await request('/api/staff')).status,401);
  check((await request('/api/settings',{},false,'PUT')).status,401);
  check((await request('/api/auth/login',{password:'wrong'})).status,401);
  let response = await request('/api/auth/login',{password:'test-admin-password'});
  check(response.status,200); cookie=response.headers.get('set-cookie').split(';')[0];
  assert.match(response.headers.get('set-cookie'),/HttpOnly/i); checks++;
  check((await (await request('/api/auth/session',undefined,true)).json()).authenticated,true);
  const panelRequest = (path, body, panelCookie = '', method) => mf.dispatchFetch(`http://panel.localhost${path}`, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', Cookie: panelCookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  check((await panelRequest('/api/auth/login', {password:'test-admin-password'})).status,401);
  check((await request('/api/auth/login', {password:'test-panel-password'})).status,401);
  const proxiedPanel = await mf.dispatchFetch('http://localhost/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cafe-Dev-Host': 'panel.localhost:3000', Origin: 'http://chth.cafe', 'X-Cafe-Dev-Origin': encodeURIComponent('http://panel.localhost:3000') },
    body: JSON.stringify({ password: 'test-panel-password' })
  });
  check(proxiedPanel.status, 200);
  assert.match(proxiedPanel.headers.get('set-cookie'), /cafe_panel_session=/); checks++;
  check((await mf.dispatchFetch('https://admin.chth.cafe/api/auth/session', { headers: { 'X-Cafe-Dev-Host': 'panel.localhost:3000' } }).then(r => r.json())).workspace, 'admin');
  check((await mf.dispatchFetch('http://localhost/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cafe-Dev-Host': 'panel.localhost:3000', Origin: 'http://other.localhost:3000' }, body: JSON.stringify({ password: 'test-panel-password' }) })).status, 403);
  const panelLogin = await panelRequest('/api/auth/login', {password:'test-panel-password'});
  check(panelLogin.status,200);
  const panelCookie = panelLogin.headers.get('set-cookie').split(';')[0];
  check((await (await panelRequest('/api/auth/session',undefined,panelCookie)).json()).workspace,'panel');
  check((await panelRequest('/api/orders',undefined,panelCookie)).status,200);
  check((await panelRequest('/api/menu/items/item-espresso/stock',{isInStock:true},panelCookie,'PUT')).status,200);
  check((await panelRequest('/api/menu/items/item-espresso',{price:1},panelCookie,'PUT')).status,403);
  check((await panelRequest('/api/admin/settings',undefined,panelCookie)).status,403);
  check((await panelRequest('/api/admin/menu',undefined,panelCookie)).status,403);
  check((await panelRequest('/api/settings',{},panelCookie,'PUT')).status,403);
  check((await panelRequest('/api/staff',{},panelCookie)).status,403);
  check((await panelRequest('/api/expenses',undefined,panelCookie)).status,403);
  check((await panelRequest('/api/analytics',undefined,panelCookie)).status,403);
  // Customer club: the panel signs members up and corrects them, only the admin deletes them.
  check((await request('/api/customers')).status,401);
  check((await request('/api/customers',{name:'Sneaky',phone:'09120000000'})).status,401);
  response = await panelRequest('/api/customers',{name:'  Sara Ahmadi ',phone:'0912 111-2233',notes:'Oat milk'},panelCookie); check(response.status,200);
  const sara = (await response.json()).data; check(sara.name,'Sara Ahmadi'); check(sara.phone,'09121112233'); assert.match(sara.id,/^cus-/); checks++;
  check((await panelRequest('/api/customers',{name:'Someone',phone:'۰۹۱۲۱۱۱۲۲۳۳'},panelCookie)).status,409);
  for (const phone of ['+98 912 111 2233','+98 0912 111 2233','0098 912-111-2233']) check((await panelRequest('/api/customers',{name:'Someone',phone},panelCookie)).status,409);
  check((await panelRequest('/api/customers',{name:'',phone:'09120000000'},panelCookie)).status,400);
  check((await panelRequest('/api/customers',{name:'Short',phone:'12'},panelCookie)).status,400);
  check((await panelRequest(`/api/customers/${sara.id}`,{notes:'Oat milk, no sugar'},panelCookie,'PUT')).status,200);
  check((await panelRequest(`/api/customers/${sara.id}`,undefined,panelCookie,'DELETE')).status,403);
  check((await (await panelRequest('/api/customers',undefined,panelCookie)).json()).data.map(c=>[c.name,c.notes]),[['Sara Ahmadi','Oat milk, no sugar']]);
  check((await panelRequest('/api/orders',undefined,cookie)).status,401);
  check((await mf.dispatchFetch('http://localhost/api/orders',{headers:{Cookie:panelCookie}})).status,401);
  check((await panelRequest('/api/auth/logout',{},panelCookie)).status,200);
  check((await panelRequest('/api/orders',undefined,panelCookie)).status,401);
  check((await request('/api/orders',undefined,true)).status,200);
  check(await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name='order_cancel_restore'").first(),null);
  const publicConfig = await (await request('/api/settings',undefined,true)).json();
  check(publicConfig.data.telegramBotToken,undefined); check(publicConfig.data.telegramChatId,undefined);
  check(publicConfig.data.timeZone,'Asia/Tehran');
  const privateConfig = await (await request('/api/admin/settings',undefined,true)).json();
  check(privateConfig.data.telegramBotToken,'private-test-token');
  const publicMenu = await (await request('/api/menu',undefined,true)).json();
  check(publicMenu.data[0].items[0].profitMargin,undefined);
  check((await request('/api/admin/menu')).status,401);
  const hours = Object.fromEntries(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,{open:'00:00',close:'23:59',closed:false}]));
  check((await request('/api/settings',{openHours:JSON.stringify(hours), timeZone:'Asia/Tehran'},true,'PUT')).status,200);
  check((await request('/api/settings',{timeZone:'invalid'},true,'PUT')).status,400);
  // Persist appearance directly to D1 to simulate settings saved by another Worker.
  const savedAppearance = JSON.stringify({ paperTone: 'sage', typography: 'modern', bodyFont: 'system', borderRadius: 16, density: 'compact', motion: 'reduced' });
  await db.prepare('UPDATE settings SET appearance = ? WHERE id = ?').bind(savedAppearance, 'cafe_config').run();
  response = await request('/api/settings', { contactPhone: '555-0123' }, true, 'PUT');
  check(response.status, 200);
  check(JSON.parse((await response.json()).data.appearance), JSON.parse(savedAppearance));
  check(JSON.parse((await db.prepare('SELECT appearance FROM settings WHERE id = ?').bind('cafe_config').first()).appearance), JSON.parse(savedAppearance));
  const replacementAppearance = JSON.stringify({ ...JSON.parse(savedAppearance), paperTone: 'rose' });
  check((await request('/api/settings', { appearance: replacementAppearance }, true, 'PUT')).status, 200);
  check(JSON.parse((await db.prepare('SELECT appearance FROM settings WHERE id = ?').bind('cafe_config').first()).appearance), JSON.parse(replacementAppearance));
  response = await request('/api/menu/items/item-espresso',{allergens:'none',dietaryLabels:'vegan, caffeine'},true,'PUT'); check(response.status,200);
  const menu = await (await request('/api/menu')).json();
  const espresso = menu.data.flatMap(c=>c.items).find(i=>i.id==='item-espresso'); check(espresso.allergens,'none'); check(espresso.dietaryLabels,'vegan, caffeine');
  const orderInput = () => ({ id:`public-${crypto.randomUUID()}`,customerName:'Table 4',orderType:'dine_in',paymentMethod:'cash',status:'completed',discountAmount:100,taxAmount:-500,items:[{menuItemId:'item-espresso',itemName:'Fake name',quantity:1,unitPrice:120,variants:[]}] });
  const underpriced=orderInput();underpriced.items[0].unitPrice=0;
  check((await request('/api/orders',underpriced)).status,409);
  const input=orderInput(); response=await request('/api/orders',input); check(response.status,200);
  const order=(await response.json()).data; check(order.subtotal,120);check(order.taxAmount,10.2);check(order.discountAmount,0);check(order.status,'pending');check(order.totalAmount,130.2);
  check((await db.prepare('SELECT item_name FROM order_items WHERE order_id=?').bind(order.id).first()).item_name,'Espresso');
  const retry=await (await request('/api/orders',input)).json();check(retry.data.id,order.id);check(retry.data.orderNumber,order.orderNumber);
  const collision={...input,customerName:'someone else'}; check((await request('/api/orders',collision)).status,409);
  // Menu names in other languages: only known languages and fields are kept, trimmed.
  response=await request('/api/menu/categories',{id:'cat-staff',name:'Staff drinks',icon:'Coffee',isPrivate:true,translations:{fa:{name:' نوشیدنی کارکنان '},xx:{name:'nope'},ar:{name:''}}},true);check(response.status,200);
  response=await request('/api/menu/items',{item:{id:'item-staff-tea',categoryId:'cat-staff',name:'Staff tea',description:'For the team',basePrice:10,isInStock:true,translations:{fa:{name:'چای کارکنان',description:'برای تیم',extra:'x'},ru:{description:'Для команды'}}},variants:[]},true);check(response.status,200);
  const adminMenu=(await (await request('/api/admin/menu',undefined,true)).json()).data;
  const staffCat=adminMenu.find(c=>c.id==='cat-staff');
  check(staffCat.isPrivate,true);check(staffCat.translations,{fa:{name:'نوشیدنی کارکنان'}});
  check(staffCat.items[0].translations,{fa:{name:'چای کارکنان',description:'برای تیم'},ru:{description:'Для команды'}});
  // Private categories: staff see them, guests neither see nor order them.
  check((await (await request('/api/menu')).json()).data.some(c=>c.id==='cat-staff'),false);
  check((await (await request('/api/menu',undefined,true)).json()).data.some(c=>c.id==='cat-staff'),true);
  const staffTea=()=>({...orderInput(),items:[{menuItemId:'item-staff-tea',itemName:'Staff tea',quantity:1,unitPrice:10,variants:[]}]});
  check((await request('/api/orders',staffTea())).status,409);
  const staffTeaOrder={...staffTea(),id:`ord-${crypto.randomUUID()}`,discountAmount:0};
  check((await request('/api/orders',staffTeaOrder,true)).status,200);
  await db.prepare('DELETE FROM order_items WHERE order_id=?').bind(staffTeaOrder.id).run();await db.prepare('DELETE FROM orders WHERE id=?').bind(staffTeaOrder.id).run();
  // Making it public again shows it; leaving translations out keeps them, sending {} clears them.
  check((await request('/api/menu/categories/cat-staff',{isPrivate:false},true,'PUT')).status,200);
  check((await (await request('/api/menu')).json()).data.find(c=>c.id==='cat-staff').translations,{fa:{name:'نوشیدنی کارکنان'}});
  check((await request('/api/menu/categories/cat-staff',{translations:{}},true,'PUT')).status,200);
  check((await (await request('/api/menu')).json()).data.find(c=>c.id==='cat-staff').translations,{});
  check((await request('/api/menu/categories/cat-staff',undefined,true,'DELETE')).status,200);
  // Staff orders link to a member and take their name; public orders cannot claim one.
  const member=(await (await request('/api/customers',undefined,true)).json()).data[0];
  check((await request('/api/customers',{name:'Reza',phone:'09121112233'},true)).status,409);
  response=await request('/api/orders',{...orderInput(),id:`ord-${crypto.randomUUID()}`,customerName:'Table 9',customerId:member.id},true); check(response.status,200);
  const memberOrder=(await response.json()).data; check(memberOrder.customerId,member.id); check(memberOrder.customerName,'Sara Ahmadi');
  check((await (await request('/api/orders',undefined,true)).json()).data.find(o=>o.id===memberOrder.id).customerId,member.id);
  check((await request('/api/orders',{...orderInput(),id:`ord-${crypto.randomUUID()}`,customerId:'cus-missing'},true)).status,400);
  response=await request('/api/orders',{...orderInput(),customerId:member.id}); check(response.status,200);
  const publicClaim=(await response.json()).data; check(publicClaim.customerId,null); check(publicClaim.customerName,'Table 4');
  check((await request(`/api/customers/${member.id}`,{phone:'abc'},true,'PUT')).status,400);
  check((await request(`/api/customers/${member.id}`,undefined,true,'DELETE')).status,200);
  check((await db.prepare('SELECT customer_id, customer_name FROM orders WHERE id=?').bind(memberOrder.id).first()),{customer_id:null,customer_name:'Sara Ahmadi'});
  check((await (await request('/api/customers',undefined,true)).json()).data,[]);
  // Remove these orders so the later reconciliation totals stay as they were.
  for (const id of [memberOrder.id,publicClaim.id]) check((await request(`/api/orders/${id}`,undefined,true,'DELETE')).status,200);
  check((await request(`/api/orders/${order.id}/tracking?token=wrong`)).status,404);
  response=await request(`/api/orders/${order.id}/tracking?token=${order.trackingToken}`); check(response.status,200); const tracking=(await response.json()).data;check(tracking.status,'pending');check(tracking.customer_name,undefined);
  check((await request(`/api/orders/${order.id}/status`,{status:'preparing'},true,'PUT')).status,200);
  check((await request(`/api/orders/${order.id}/status`,{status:'ready'},true,'PUT')).status,200);
  check((await request(`/api/orders/${order.id}/status`,{status:'completed'},true,'PUT')).status,200);
  check((await request(`/api/orders/${order.id}/status`,{status:'arbitrary'},true,'PUT')).status,400);
  const stockBefore=Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity);
  const matcha=orderInput();matcha.discountAmount=0;matcha.items=[{menuItemId:'item-iced-matcha',itemName:'Matcha',quantity:1,unitPrice:280,variants:['var-mc-oat']}];
  response=await request('/api/orders',matcha);check(response.status,200);
  const matchaOrder=(await response.json()).data;
  check(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity),stockBefore-0.015);
  check((await request('/api/orders',matcha)).status,200);
  check(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity),stockBefore-0.015);
  const stock1 = async () => Number(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity).toFixed(6));
  const near = value => Number(value.toFixed(6));
  // Cancelling keeps ingredients deducted, deleting returns them.
  check((await request(`/api/orders/${matchaOrder.id}/status`,{status:'cancelled'},true,'PUT')).status,200);
  check(await stock1(),near(stockBefore-0.015));
  const prepared={...matcha,id:`public-${crypto.randomUUID()}`};
  const preparedOrder=(await (await request('/api/orders',prepared)).json()).data;
  check((await request(`/api/orders/${preparedOrder.id}/status`,{status:'preparing'},true,'PUT')).status,200);
  check((await request(`/api/orders/${preparedOrder.id}/status`,{status:'cancelled'},true,'PUT')).status,200);
  check(await stock1(),near(stockBefore-0.03));
  check((await request(`/api/orders/${preparedOrder.id}`,undefined,true,'DELETE')).status,200);
  check(await stock1(),near(stockBefore-0.015));
  check(await db.prepare('SELECT id FROM orders WHERE id=?').bind(preparedOrder.id).first(),null);
  check(await db.prepare('SELECT id FROM order_items WHERE order_id=?').bind(preparedOrder.id).first(),null);
  check((await request(`/api/orders/${preparedOrder.id}`,undefined,true,'DELETE')).status,404);
  check(await stock1(),near(stockBefore-0.015));
  check((await request(`/api/orders/${matchaOrder.id}`,undefined,true,'DELETE')).status,200);
  check(await stock1(),near(stockBefore));
  // An order cancelled under the old restock-on-cancel rule is not restocked twice.
  const legacy={...matcha,id:`public-${crypto.randomUUID()}`};
  const legacyOrder=(await (await request('/api/orders',legacy)).json()).data;
  await db.prepare("INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,order_id,created_at) SELECT 'return-'||id,stock_item_id,'return',-quantity,'Cancelled before preparation',order_id,created_at FROM inventory_movements WHERE order_id=? AND kind='consumption'").bind(legacyOrder.id).run();
  await db.prepare("UPDATE orders SET status='cancelled' WHERE id=?").bind(legacyOrder.id).run();
  check(await stock1(),near(stockBefore));
  check((await request(`/api/orders/${legacyOrder.id}`,undefined,true,'DELETE')).status,200);
  check(await stock1(),near(stockBefore));
  const staffCookie=(await panelRequest('/api/auth/login',{password:'test-panel-password'})).headers.get('set-cookie').split(';')[0];
  check((await panelRequest(`/api/orders/${matchaOrder.id}`,undefined,staffCookie,'DELETE')).status,403);
  // Atomic rollback: no order survives when one ingredient is insufficient.
  const impossible={...matcha,id:`public-${crypto.randomUUID()}`,items:[{...matcha.items[0],quantity:100}]};
  await db.prepare("UPDATE stock_items SET quantity=0 WHERE id='stock-1'").run();
  check((await request('/api/orders',impossible)).status,409);check(await db.prepare('SELECT id FROM orders WHERE id=?').bind(impossible.id).first(),null);
  check((await request('/api/inventory-movements',{stockItemId:'stock-1',kind:'purchase',quantity:2,notes:'delivery'},true)).status,200);
  check((await request('/api/inventory-movements',{stockItemId:'stock-1',kind:'waste',quantity:-0.5,notes:'spill'},true)).status,200);
  check(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity),1.5);
  check((await request('/api/inventory-movements',{stockItemId:'stock-1',kind:'waste',quantity:1,notes:'invalid'},true)).status,400);
  check((await request('/api/stock/stock-1',{quantity:3},true,'PUT')).status,200);
  check(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity),3);
  check((await request('/api/stock/stock-1',{quantity:-2},true,'PUT')).status,400);
  // A material with stock history (its movements reference it) can still be deleted, together with its history and recipes.
  response=await request('/api/stock',{id:'stock-doomed',name:'Doomed syrup',category:'Syrups & Flavors',quantity:4,unit:'liters',unitCost:2,minThreshold:1},true);check(response.status,200);
  await db.prepare("INSERT INTO recipes (id,menu_item_id,stock_item_id,quantity_required) VALUES ('rcp-doomed','item-espresso','stock-doomed',0.1)").run();
  check((await request('/api/stock/stock-doomed',undefined,true,'DELETE')).status,200);
  check(await db.prepare("SELECT id FROM stock_items WHERE id='stock-doomed'").first(),null);
  check(await db.prepare("SELECT id FROM recipes WHERE stock_item_id='stock-doomed'").first(),null);
  check(await db.prepare("SELECT id FROM inventory_movements WHERE stock_item_id='stock-doomed'").first(),null);
  // Material categories: the admin keeps the list; renaming moves materials along, and a category with materials stays.
  check((await (await request('/api/admin/settings',undefined,true)).json()).data.stockCategories,null);
  const usedCategories=(await db.prepare('SELECT DISTINCT category FROM stock_items ORDER BY category').all()).results.map(r=>r.category);
  response=await request('/api/stock-categories',{categories:[...usedCategories,' Cleaning ','cleaning','']},true,'PUT');check(response.status,200);
  check((await response.json()).data,[...usedCategories,'Cleaning']);
  check((await request('/api/stock-categories',{categories:['Cleaning']},true,'PUT')).status,409);
  check((await request('/api/stock-categories',{categories:['x'.repeat(61)]},true,'PUT')).status,400);
  check((await panelRequest('/api/stock-categories',{categories:usedCategories},staffCookie,'PUT')).status,403);
  response=await request('/api/stock-categories/rename',{from:'Cleaning',to:'Cleaning supplies'},true);check(response.status,200);
  check((await response.json()).data.categories,[...usedCategories,'Cleaning supplies']);
  // Renaming onto an existing category, in any case, merges the two.
  response=await request('/api/stock-categories/rename',{from:'Produce',to:'cleaning SUPPLIES'},true);check(response.status,200);
  check((await response.json()).data,{categories:[...usedCategories.filter(c=>c!=='Produce'),'Cleaning supplies'],name:'Cleaning supplies'});
  check((await db.prepare("SELECT category FROM stock_items WHERE id='stock-7'").first()).category,'Cleaning supplies');
  check(JSON.parse((await (await request('/api/admin/settings',undefined,true)).json()).data.stockCategories),[...usedCategories.filter(c=>c!=='Produce'),'Cleaning supplies']);
  check((await (await request('/api/settings')).json()).data.stockCategories,undefined);
  // Line discounts: the order's discountAmount is every line discount plus the order discount.
  const stockNow=async()=>Number(Number((await db.prepare("SELECT quantity FROM stock_items WHERE id='stock-1'").first()).quantity).toFixed(6));
  const stockStart=await stockNow();
  const matchaLine=(quantity,discountAmount=0)=>({menuItemId:'item-iced-matcha',itemName:'Matcha',quantity,unitPrice:280,variants:['var-mc-oat'],discountAmount});
  const staffOrder={id:`ord-${crypto.randomUUID()}`,customerName:'Table 2',orderType:'dine_in',paymentMethod:'card',discountAmount:110,items:[matchaLine(2,60)]};
  check((await request('/api/orders',{...staffOrder,id:`ord-${crypto.randomUUID()}`,discountAmount:20},true)).status,400);
  check((await request('/api/orders',{...staffOrder,id:`ord-${crypto.randomUUID()}`,discountAmount:600,items:[matchaLine(2,600)]},true)).status,400);
  response=await request('/api/orders',staffOrder,true);check(response.status,200);
  const discounted=(await response.json()).data;
  check([discounted.subtotal,discounted.discountAmount,discounted.taxAmount,discounted.totalAmount],[560,110,38.25,488.25]);
  check(await db.prepare('SELECT discount_amount, item_total FROM order_items WHERE order_id=?').bind(discounted.id).first(),{discount_amount:60,item_total:500});
  check(await stockNow(),near(stockStart-0.03));
  // Public orders cannot discount lines.
  response=await request('/api/orders',{...staffOrder,id:`public-${crypto.randomUUID()}`,paymentMethod:'cash',discountAmount:0,items:[matchaLine(1,100)]});check(response.status,200);
  const publicDiscount=(await response.json()).data;check(publicDiscount.discountAmount,0);check(publicDiscount.totalAmount,303.8);
  check(await stockNow(),near(stockStart-0.045));
  // Editing an order replaces its lines and moves stock by the difference, at any stage until it is cancelled.
  const edit=(items,extra={})=>({customerName:'Table 7',orderType:'takeout',paymentMethod:'cash',discountAmount:items.reduce((sum,i)=>sum+(i.discountAmount||0),0),items,...extra});
  response=await panelRequest(`/api/orders/${discounted.id}`,edit([matchaLine(1,10)]),staffCookie,'PUT');check(response.status,200);
  let edited=(await response.json()).data;
  check([edited.order.customerName,edited.order.orderType,edited.order.paymentMethod,edited.order.status],['Table 7','takeout','cash','pending']);
  check([edited.order.subtotal,edited.order.discountAmount,edited.order.totalAmount],[280,10,292.95]);
  check(edited.items.map(i=>[i.quantity,i.discountAmount,i.itemTotal]),[[1,10,270]]);
  check(await stockNow(),near(stockStart-0.03));
  check((await request(`/api/orders/${discounted.id}`,edit([matchaLine(1,10)],{discountAmount:5}),true,'PUT')).status,400);
  check((await request(`/api/orders/${discounted.id}`,edit([]),true,'PUT')).status,400);
  check((await request(`/api/orders/${discounted.id}`,edit([matchaLine(1)]))).status,401);
  // Not enough stock refuses the whole change.
  await db.prepare("UPDATE stock_items SET quantity=0.02 WHERE id='stock-1'").run();
  check((await request(`/api/orders/${discounted.id}`,edit([matchaLine(3)]),true,'PUT')).status,409);
  check((await db.prepare('SELECT quantity FROM order_items WHERE order_id=?').bind(discounted.id).first()).quantity,1);
  check(Number((await db.prepare('SELECT total_amount FROM orders WHERE id=?').bind(discounted.id).first()).total_amount),292.95);
  await db.prepare("UPDATE stock_items SET quantity=? WHERE id='stock-1'").bind(stockStart-0.03).run();
  for (const status of ['preparing','ready','completed']) check((await request(`/api/orders/${discounted.id}/status`,{status},true,'PUT')).status,200);
  check((await panelRequest(`/api/orders/${discounted.id}`,edit([matchaLine(2)]),staffCookie,'PUT')).status,403);
  response=await request(`/api/orders/${discounted.id}`,edit([matchaLine(2),{menuItemId:`custom-${crypto.randomUUID()}`,itemName:'Corkage',quantity:1,unitPrice:50,variants:[]}]),true,'PUT');check(response.status,200);
  edited=(await response.json()).data;check([edited.order.status,edited.order.subtotal,edited.items.length],['completed',610,2]);
  check(await stockNow(),near(stockStart-0.045));
  check((await request(`/api/orders/${publicDiscount.id}/status`,{status:'cancelled'},true,'PUT')).status,200);
  check((await request(`/api/orders/${publicDiscount.id}`,edit([matchaLine(1)]),true,'PUT')).status,409);
  for (const id of [discounted.id,publicDiscount.id]) check((await request(`/api/orders/${id}`,undefined,true,'DELETE')).status,200);
  check(await stockNow(),near(stockStart));
  check((await request('/api/inventory-movements')).status,401);
  check((await request('/api/reconciliation?date=2026-10-02')).status,401);
  const date = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  response=await request(`/api/reconciliation?date=${date}&openingCash=50`,undefined,true);check(response.status,200);const totals=(await response.json()).data;check(totals.expectedCash,180.2);check(totals.expectedCard,0);
  check((await request('/api/reconciliation',{date,openingCash:50,actualCash:180.2,actualCard:0,notes:'Balanced'},true)).status,200);
  const saved=await db.prepare('SELECT * FROM reconciliations WHERE date=?').bind(date).first();check(saved.expected_cash,180.2);check(saved.actual_cash,180.2);
  // Staff custom entries and historical sales stay available through authenticated paths.
  const manual={...orderInput(),id:`ord-${crypto.randomUUID()}`,discountAmount:0,createdAt:'2026-01-02T12:00:00Z',status:'completed',items:[{menuItemId:'manual-inc-123',itemName:'Manual income',quantity:1,unitPrice:40,variants:[]}]};
  response=await request('/api/orders',manual,true);check(response.status,200);check((await response.json()).data.createdAt,'2026-01-02T12:00:00.000Z');
  check((await request('/api/orders',{...manual,id:`public-${crypto.randomUUID()}`})).status,409);
  // Server write failures must be reported, not masked by the in-memory store.
  check((await request('/api/staff',{id:'invalid-staff'},true)).status,503);
  const cross=await mf.dispatchFetch('http://localhost/api/settings',{method:'PUT',headers:{Origin:'https://evil.example',Cookie:cookie,'Content-Type':'application/json'},body:'{}'});check(cross.status,403);
  check((await request('/api/auth/logout',{},true)).status,200);check((await request('/api/orders',undefined,true)).status,401);
  console.log(`Passed ${checks} Worker/D1 integration assertions.`);
} finally { await mf.dispose(); }
const timeBundle=await build({entryPoints:['src/utils/openingHours.ts'],bundle:true,format:'esm',write:false});
const { getOpeningStatus }=await import(`data:text/javascript;base64,${Buffer.from(timeBundle.outputFiles[0].text).toString('base64')}`);
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const hours=JSON.stringify(Object.fromEntries(days.map(day=>[day,{open:'07:00',close:'19:00',closed:false}])));
check(getOpeningStatus(hours,new Date('2026-10-02T04:00:00Z'),'Asia/Tehran').isOpen,true);
check(getOpeningStatus(hours,new Date('2026-10-02T03:00:00Z'),'Asia/Tehran').isOpen,false);
check(getOpeningStatus(hours,new Date('2026-10-02T03:00:00Z'),'Asia/Tehran').nextOpening.toISOString(),'2026-10-02T03:30:00.000Z');
const overnight=JSON.stringify(Object.fromEntries(days.map(day=>[day,{open:'22:00',close:'02:00',closed:false}])));
check(getOpeningStatus(overnight,new Date('2026-10-02T21:30:00Z'),'Asia/Tehran').isOpen,true);
check(getOpeningStatus(hours,new Date(),'Bad/Timezone').label,'Hours unavailable');
check(getOpeningStatus('{}').isOpen,false);
console.log(`Passed ${checks} total assertions, including café timezone and overnight hours.`);

const apiBundle = await build({entryPoints:['src/services/api.ts'],bundle:true,format:'esm',write:false});
const { readAPIResponse } = await import(`data:text/javascript;base64,${Buffer.from(apiBundle.outputFiles[0].text).toString('base64')}`);
for (const body of ['', '<html>Frontend page</html>', 'null']) {
  await assert.rejects(readAPIResponse(new Response(body)), /café API is unavailable/); checks++;
}
await assert.rejects(readAPIResponse(new Response(JSON.stringify({ message: 'Incorrect password.' }), { status: 401 })), /Incorrect password/); checks++;
check(await readAPIResponse(new Response(JSON.stringify({success:true}))),{success:true});
const moneyBundle = await build({entryPoints:['src/utils/money.ts'],bundle:true,format:'esm',write:false});
const { formatMoney } = await import(`data:text/javascript;base64,${Buffer.from(moneyBundle.outputFiles[0].text).toString('base64')}`);
check(formatMoney(1284.5,'₹'),'₹1,284.50'); check(formatMoney(-3,'$'),'−$3.00'); check(formatMoney(120,'€',{trimZeros:true}),'€120');
check(formatMoney(120000,'تومان'),'120,000 تومان'); check(formatMoney(85000.6,'تومان'),'85,001 تومان'); check(formatMoney(-0.4,'تومان'),'0 تومان');
check(formatMoney(-2500,'تومان'),'−2,500 تومان'); check(formatMoney(1500,'ریال'),'1,500 ریال');
console.log(`Passed ${checks} assertions, including empty/non-JSON login responses.`);
