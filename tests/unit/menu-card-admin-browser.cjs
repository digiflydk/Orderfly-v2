const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {execFileSync}=require('node:child_process'),{chromium}=require('@playwright/test');
const webpackModule=require('next/dist/compiled/webpack/webpack');webpackModule.init();
let dir,browser,server,origin;const root=process.cwd();
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'menu-card-admin-'));
 const write=(name,body)=>{const file=path.join(dir,name);fs.writeFileSync(file,body);return file;};
 // Intercepted server actions: fixture data only, every call is recorded.
 const actions=write('actions.js',`
 const query=()=>new URLSearchParams(location.search);
 const record=(name,value)=>{window.__calls=(window.__calls||[]).concat([[name,value]]);};
 const product=(id,name,extra={})=>({id,name,description:'',price:95,menuCardPrice:95,imageUrl:null,categoryId:'pizza',visible:true,...extra});
 export const editor=()=>({brandId:'b1',locationId:'l1',locationName:'Amager',card:null,
  products:[product('p1','Margherita',{description:'Tomat og ost',imageUrl:'data:image/gif;base64,R0lGODlhAQABAAAAACw='}),product('p2','Pepperoni'),product('p3','Gammel pizza',{visible:false}),product('p4','Cola',{categoryId:'drinks',price:30,menuCardPrice:25})],
  combos:[{id:'m1',name:'Pizzamenu',price:149,imageUrl:null,visible:true},{id:'m2',name:'Frokostmenu',price:89,imageUrl:'data:image/gif;base64,R0lGODlhAQABAAAAACw=',visible:true},{id:'m3',name:'Udløbet menu',price:99,imageUrl:null,visible:false}],
  categories:[{id:'pizza',name:'Pizza'},{id:'drinks',name:'Drikkevarer'}],publicUrl:'https://esmeralda.orderfly.dk/menukort/amager',previewPath:'/esmeralda/menukort/amager?preview=1',
  canEdit:!query().has('viewer'),canCreateQr:!query().has('viewer')});
 export async function saveMenuCardAction(value){record('save',value);
  if(query().has('foreign-menu'))return {ok:false,error:'En valgt menu findes ikke længere eller sælges ikke i denne afdeling. Genindlæs menukortet.'};
  if(query().has('conflict'))return {ok:false,error:'Menukortet er ændret af en anden, siden du åbnede det. Genindlæs for at se den nyeste version.'};
  return {ok:true,value:{...value.card,revision:value.revision+1}};}`);
 // The overview's server reads, auth errors and redirect: fixture rows chosen by the query string.
 const authority=write('authority.js',`export class AuthorityError extends Error{constructor(code,status=403){super(code);this.status=status;}}`);
 write('overview.js',`import{AuthorityError}from'@/lib/access/authority';
 export async function readMenuCardOverview(){const q=new URLSearchParams(location.search);
  if(q.has('login'))throw new AuthorityError('unauthenticated',401);if(q.has('denied'))throw new AuthorityError('forbidden');if(q.has('broken'))throw Error('firestore down');if(q.has('empty'))return [];
  return [{brandId:'b1',brandName:'Esmeralda',locationId:'l1',locationName:'Amager',status:'published',dishes:3,updatedAt:'2026-12-14T10:00:00.000Z'},
   {brandId:'b1',brandName:'Esmeralda',locationId:'øst/1',locationName:'Østerbro',status:'draft',dishes:1,updatedAt:null},
   {brandId:'b 2',brandName:'Andet',locationId:'l4',locationName:'Ny',status:'missing',dishes:0,updatedAt:null}];}`);
 const navigation=write('navigation.js',`export function redirect(url){window.__redirect=url;throw Error('NEXT_REDIRECT');}`);
 const entry=write('entry.js',`import React from 'react';import{createRoot}from'react-dom/client';
 import{MenuCardEditorPage}from ${JSON.stringify(path.join(root,'src/app/superadmin/menu-cards/client-page'))};
 import MenuCardsPage from ${JSON.stringify(path.join(root,'src/app/superadmin/menu-cards/page'))};
 import{editor}from ${JSON.stringify(path.join(dir,'actions.js'))};
 const view=createRoot(document.getElementById('root'));
 if(location.pathname==='/overview')MenuCardsPage().then(page=>view.render(page),()=>{});
 else view.render(React.createElement(MenuCardEditorPage,{initial:editor()}));`);
 const link=write('link.js',`import React from'react';export default function Link(props){return React.createElement('a',props);}export const useLinkStatus=()=>({pending:false});`);
 const loader=write('loader.js',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
 await new Promise((resolve,reject)=>webpackModule.webpack({mode:'development',devtool:false,entry,output:{path:dir,filename:'bundle.js'},resolve:{alias:{'./actions$':actions,'next/link$':link,'next/navigation$':navigation,'@/lib/access/authority$':authority,'@/lib/menu-card/admin$':path.join(dir,'overview.js'),'@':path.join(root,'src'),'react$':require.resolve('next/dist/compiled/react'),'react/jsx-runtime$':require.resolve('next/dist/compiled/react/jsx-runtime'),'react-dom$':require.resolve('next/dist/compiled/react-dom'),'react-dom/client$':require.resolve('next/dist/compiled/react-dom/client')},extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:[loader]},{test:/menu-card-admin-.*[\\/](entry|actions|link|authority|overview|navigation)\.js$/,use:[loader]}]}}).run((error,stats)=>error?reject(error):stats.hasErrors()?reject(Error(stats.toString({all:false,errors:true}))):resolve()));
 execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-c',path.join(root,'tailwind.config.ts'),'-i',path.join(root,'src/app/globals.css'),'-o',path.join(dir,'styles.css'),'--minify'],{stdio:'pipe'});
 server=http.createServer((req,res)=>{
  if(req.url==='/bundle.js'){res.setHeader('content-type','application/javascript');return res.end(fs.readFileSync(path.join(dir,'bundle.js')));}
  if(req.url==='/styles.css'){res.setHeader('content-type','text/css');return res.end(fs.readFileSync(path.join(dir,'styles.css'))+fs.readFileSync(path.join(root,'src/styles/admin-ui.css')));}
  res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root" class="admin-shell" style="padding:16px"></div><script src="/bundle.js"></script></body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CART_CHROMIUM_PATH,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?.close(resolve));if(dir)fs.rmSync(dir,{recursive:true,force:true});});
const calls=(page,name)=>page.evaluate(name=>(window.__calls||[]).filter(([n])=>n===name).map(([,v])=>v),name);
async function open(width,search='',route='/'){
 const page=await browser.newPage({viewport:{width,height:1000}});page.setDefaultTimeout(5000);
 page.on('pageerror',error=>console.error('PAGE ERROR',error.message));
 await page.goto(origin+route+search);return page;
}
const section=(page,name)=>page.getByRole('article',{name:`Kategori ${name}`});
const names=list=>list.locator('li').evaluateAll(items=>items.map(item=>item.innerText.split('\n')[0]));
const productNames=(page,name)=>names(section(page,name));

for(const width of [390,1440])test(`the overview is a table with one row per location, its status and an editor link at ${width}px`,async()=>{
 const page=await open(width,'','/overview');
 try{
  const table=page.getByRole('table',{name:'Afdelinger'});
  await table.waitFor();
  assert.deepEqual(await table.locator('thead th').allInnerTexts(),['Afdeling','Brand','Status','Retter','Sidst gemt','Handlinger'],'one shared column header row');
  const rows=table.locator('tbody tr');
  assert.equal(await rows.count(),3,'one row per location');
  const cells=await rows.evaluateAll(trs=>trs.map(tr=>[...tr.cells].slice(0,5).map(td=>td.innerText.trim().split(/\n+/).join(' | '))));
  assert.match(cells[0][4],/^14\.12\.2026,? 11\.00$/,'last save in Copenhagen time (ICU may add a comma)');cells[0][4]='SAVED';
  assert.deepEqual(cells,[
   ['Amager','Esmeralda','Udgivet | Gæsterne kan åbne kortet med QR-koden.','3','SAVED'],
   ['Østerbro','Esmeralda','Ikke udgivet | QR-koden viser "siden findes ikke", indtil kortet udgives.','1','–'],
   ['Ny','Andet','Ikke oprettet | Der er intet menukort for afdelingen endnu.','–','–'],
  ],'status with its hint, dish count and last save in Copenhagen time');
  assert.equal(await page.getByRole('link',{name:'Åbn menukortet for Amager'}).getAttribute('href'),'/superadmin/menu-cards/b1/l1');
  assert.equal(await page.getByRole('link',{name:'Åbn menukortet for Østerbro'}).getAttribute('href'),'/superadmin/menu-cards/b1/%C3%B8st%2F1','ids are URL-encoded');
  assert.equal(await page.getByRole('link',{name:'Åbn menukortet for Ny'}).getAttribute('href'),'/superadmin/menu-cards/b%202/l4');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  assert.ok(overflow<=1,`the table scrolls inside its card, not the page (${overflow}px)`);
  if(process.env.MENU_CARD_SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.MENU_CARD_SCREENSHOT_DIR,`menu-card-overview-${width}.png`),fullPage:true});
 }finally{await page.close();}
});

test('the overview shows the empty state, access denied, the login redirect and a read error',async()=>{
 for(const [search,check] of [
  ['?empty',async page=>{await page.getByRole('cell',{name:'Du har ikke adgang til nogen aktive afdelinger.'}).waitFor();assert.equal(await page.getByRole('link',{name:/^Åbn menukortet/}).count(),0);}],
  ['?denied',async page=>{await page.getByText('Access Denied').waitFor();assert.equal(await page.getByRole('table').count(),0);}],
  ['?login',async page=>{await page.waitForFunction(()=>window.__redirect);assert.equal(await page.evaluate(()=>window.__redirect),'/admin-login');}],
  ['?broken',async page=>{await page.getByRole('alert').filter({hasText:'QR-menukort er midlertidigt utilgængeligt'}).waitFor();assert.equal(await page.getByRole('table').count(),0);}],
 ]){const page=await open(1280,search,'/overview');try{await check(page);}finally{await page.close();}}
});

for(const width of [390,1440])test(`create a card from a category, edit dishes, publish and save explicitly at ${width}px`,async()=>{
 const page=await open(width);
 try{
  await page.getByRole('heading',{name:'Intet menukort for denne afdeling endnu'}).waitFor();
  await page.getByRole('button',{name:'Opret menukort'}).click();
  await page.getByLabel('Kategori fra kataloget').selectOption('pizza');
  await page.getByRole('button',{name:'Tilføj hel kategori'}).click();
  assert.deepEqual(await productNames(page,'Pizza'),['Margherita','Pepperoni'],'only visible products of the category, in catalogue order');
  await page.getByRole('button',{name:'Flyt Pepperoni op'}).click();
  assert.deepEqual(await productNames(page,'Pizza'),['Pepperoni','Margherita']);
  await page.getByRole('button',{name:'Fjern Pepperoni'}).click();
  await section(page,'Pizza').getByRole('button',{name:'Tilføj retter'}).click();
  const picker=page.getByRole('list',{name:'Retter du kan tilføje'});
  assert.deepEqual(await names(picker),['Pepperoni','Cola'],'dishes on the card and hidden dishes are not offered');
  await page.getByLabel('Søg efter ret').fill('col');
  await page.getByRole('button',{name:'Tilføj Cola'}).click();
  assert.deepEqual(await productNames(page,'Pizza'),['Margherita','Cola']);
  await page.getByRole('button',{name:'Luk'}).click();
  await page.getByLabel('Ny kategori (dansk)').fill('Desserter');
  await page.getByRole('button',{name:'Tilføj kategori',exact:true}).click();
  await page.getByRole('button',{name:'Flyt Desserter op'}).click();
  await page.getByRole('switch',{name:'Publicér menukortet'}).click();
  const photos=page.getByRole('switch',{name:'Vis billeder af retterne'});
  assert.equal(await photos.isChecked(),true,'a new card shows dish photos');
  assert.equal(await photos.getAttribute('aria-describedby').then(id=>page.locator(`#${id}`).innerText()),'Slå fra for et klassisk menukort uden billeder. Forsidebilledet vises stadig.');
  await page.getByLabel('Forsidebillede').selectOption('p:p1');
  assert.equal((await calls(page,'save')).length,0,'nothing is saved before the user presses save');
  // A client-side link like the admin sidebar's Next.js Link: it navigates with pushState, so beforeunload never fires.
  await page.evaluate(()=>{const a=document.createElement('a');a.href='/superadmin/products';a.textContent='Produkter';
   a.addEventListener('click',event=>{if(event.defaultPrevented)return;event.preventDefault();history.pushState(null,'',a.href);});document.body.append(a);});
  const asked=[];page.once('dialog',dialog=>{asked.push(dialog.type());void dialog.dismiss();});
  const before=page.url();await page.getByRole('link',{name:'Produkter'}).click();
  assert.deepEqual(asked,['confirm'],'an in-app link asks before unsaved changes are discarded');
  assert.equal(page.url(),before,'cancelling keeps the editor and its changes');
  assert.equal(await page.getByRole('link',{name:'Åbn forhåndsvisning'}).getAttribute('href'),'/esmeralda/menukort/amager?preview=1');
  assert.equal(await page.getByRole('button',{name:'Lav QR-kode'}).isDisabled(),true,'a QR code is made only for a saved card');
  await page.getByRole('status').filter({hasText:'Ændringerne er ikke gemt.'}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Alle menukort'}).getAttribute('href'),'/superadmin/menu-cards');
  await page.getByRole('button',{name:'Gem menukort'}).click();
  await page.getByRole('status').filter({hasText:'Menukortet er gemt.'}).waitFor();
  await page.getByRole('status').filter({hasText:'Udgivet: gæsterne kan åbne kortet med QR-koden.'}).waitFor();
  const qr=new URL(await page.getByRole('link',{name:'Lav QR-kode'}).getAttribute('href'),origin);
  assert.equal(qr.pathname,'/superadmin/qr-codes');
  assert.deepEqual(Object.fromEntries(qr.searchParams),{brandId:'b1',locationId:'l1',destination:'https://esmeralda.orderfly.dk/menukort/amager',name:'QR-menukort Amager'});
  const [saved]=await calls(page,'save');
  assert.deepEqual({...saved,card:{...saved.card,sections:saved.card.sections.map(({id,...rest})=>(assert.match(id,/^[a-z0-9-]{1,40}$/),rest))}},{brandId:'b1',locationId:'l1',revision:0,card:{published:true,showImages:true,coverProductId:'p1',coverComboId:null,sections:[
   {title:{da:'Desserter'},productIds:[],comboIds:[]},{title:{da:'Pizza'},productIds:['p1','p4'],comboIds:[]}]}});
  assert.equal(await page.getByRole('button',{name:'Gem menukort'}).isDisabled(),true);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  assert.ok(overflow<=1,`no horizontal page overflow (${overflow}px)`);
 }finally{await page.close();}
});

for(const width of [390,1440])test(`menus are added from the location's Combo Deals, moved, removed and used as the cover at ${width}px`,async()=>{
 const page=await open(width);
 try{
  await page.getByRole('button',{name:'Opret menukort'}).click();
  await page.getByLabel('Ny kategori (dansk)').fill('Menuer');
  await page.getByRole('button',{name:'Tilføj kategori',exact:true}).click();
  await section(page,'Menuer').getByRole('button',{name:'Tilføj menuer'}).click();
  const picker=page.getByRole('list',{name:'Menuer du kan tilføje'});
  assert.deepEqual(await names(picker),['Pizzamenu','Frokostmenu'],'hidden (expired or inactive) menus are not offered');
  assert.match(await picker.locator('li').first().innerText(),/Afhentning 149\s*kr\./,'the pickup price is shown');
  await page.getByLabel('Søg efter menu').fill('pizza');
  assert.deepEqual(await names(picker),['Pizzamenu']);
  await page.getByRole('button',{name:'Tilføj Pizzamenu'}).click();
  await page.getByLabel('Søg efter menu').fill('');
  assert.deepEqual(await names(picker),['Frokostmenu'],'a menu stands only once on the card');
  await page.getByRole('button',{name:'Tilføj Frokostmenu'}).click();
  await page.getByRole('button',{name:'Luk'}).click();
  const menus=page.getByRole('list',{name:'Menuer i Menuer'});
  assert.deepEqual(await names(menus),['Pizzamenu','Frokostmenu']);
  await page.getByRole('button',{name:'Flyt Frokostmenu op'}).click();
  assert.deepEqual(await names(menus),['Frokostmenu','Pizzamenu']);
  await page.getByRole('button',{name:'Fjern Frokostmenu'}).click();
  assert.deepEqual(await names(menus),['Pizzamenu']);
  const gaps=page.getByRole('region',{name:'Mangler'});
  assert.match(await gaps.innerText(),/Pizzamenu: billede/,'a menu without an image is listed as missing one');
  await page.getByRole('switch',{name:'Vis billeder af retterne'}).click();
  assert.doesNotMatch(await gaps.innerText(),/billede/,'a card without photos does not ask for photos');
  await page.getByLabel('Forsidebillede').selectOption('c:m1');
  await page.getByRole('button',{name:'Gem menukort'}).click();
  await page.getByRole('status').filter({hasText:'Menukortet er gemt.'}).waitFor();
  const [saved]=await calls(page,'save');
  assert.deepEqual({...saved.card,sections:saved.card.sections.map(({id,...rest})=>rest)},{published:false,showImages:false,coverProductId:null,coverComboId:'m1',sections:[{title:{da:'Menuer'},productIds:[],comboIds:['m1']}]});
  assert.equal(await page.getByRole('switch',{name:'Vis billeder af retterne'}).isChecked(),false,'the saved setting stays off');
  await page.getByLabel('Forsidebillede').selectOption('');
  await page.getByLabel('Forsidebillede').selectOption('c:m1');
  assert.equal(await page.getByRole('button',{name:'Gem menukort'}).isDisabled(),true,'choosing the same cover again is not a change');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  assert.ok(overflow<=1,`no horizontal page overflow (${overflow}px)`);
 }finally{await page.close();}
});

test('a menu the server rejects keeps the draft and shows the Danish error',async()=>{
 const page=await open(1280,'?foreign-menu');
 try{
  await page.getByRole('button',{name:'Opret menukort'}).click();
  await page.getByLabel('Ny kategori (dansk)').fill('Menuer');
  await page.getByRole('button',{name:'Tilføj kategori',exact:true}).click();
  await section(page,'Menuer').getByRole('button',{name:'Tilføj menuer'}).click();
  await page.getByRole('button',{name:'Tilføj Pizzamenu'}).click();
  await page.getByRole('button',{name:'Gem menukort'}).click();
  await page.getByRole('alert').filter({hasText:'En valgt menu findes ikke længere eller sælges ikke i denne afdeling.'}).waitFor();
  assert.deepEqual(await names(page.getByRole('list',{name:'Menuer i Menuer'})),['Pizzamenu']);
  assert.equal(await page.getByRole('button',{name:'Gem menukort'}).isEnabled(),true);
 }finally{await page.close();}
});

test('the editor has no translation step: no translation buttons, English gaps or automatic-translation wording',async()=>{
 const page=await open(1280);
 try{
  await page.getByRole('button',{name:'Opret menukort'}).click();
  await page.getByLabel('Kategori fra kataloget').selectOption('pizza');
  await page.getByRole('button',{name:'Tilføj hel kategori'}).click();
  const gaps=page.getByRole('region',{name:'Mangler'});
  assert.match(await gaps.innerText(),/Pepperoni: billede/);assert.doesNotMatch(await gaps.innerText(),/engelsk/i);
  assert.equal(await gaps.getByRole('button').count(),0,'no translation buttons');
  assert.doesNotMatch(await page.locator('body').innerText(),/automatisk/i,'nothing claims automatic translation');
  assert.equal(await page.getByLabel('Engelsk titel').first().getAttribute('placeholder'),'Valgfri');
 }finally{await page.close();}
});

test('a save conflict keeps the draft and a viewer gets no edit controls',async()=>{
 const page=await open(1280,'?conflict');
 try{
  await page.getByRole('button',{name:'Opret menukort'}).click();
  await page.getByLabel('Ny kategori (dansk)').fill('Pizza');
  await page.getByRole('button',{name:'Tilføj kategori',exact:true}).click();
  await page.getByRole('button',{name:'Gem menukort'}).click();
  await page.getByRole('alert').filter({hasText:'ændret af en anden'}).waitFor();
  assert.equal(await section(page,'Pizza').count(),1);
  assert.equal(await page.getByRole('button',{name:'Gem menukort'}).isEnabled(),true);
 }finally{await page.close();}
 const viewer=await open(1280,'?viewer');
 try{
  await viewer.getByRole('heading',{name:'Intet menukort for denne afdeling endnu'}).waitFor();
  for(const name of ['Opret menukort','Gem menukort'])assert.equal(await viewer.getByRole('button',{name}).count(),0);
  assert.equal(await viewer.getByRole('link',{name:'Lav QR-kode'}).count(),0);
 }finally{await viewer.close();}
});
