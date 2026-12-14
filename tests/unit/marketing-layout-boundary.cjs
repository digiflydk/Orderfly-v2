const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const {loadTs}=require('../helpers/load-ts.cjs');

test('native brand layout fetches only its brand and never forwards global marketing settings',async()=>{
 const brand={id:'brand-a',slug:'fixture',name:'Fixture'},reads=[];
 const mocks={
  // Browser-only styles and request/presentation dependencies are explicit;
  // unexpected data dependencies must still fail this boundary test.
  '@/styles/storefront-v2-checkout.css':{},
  'next/headers':{headers:async()=>new Headers({host:'fixture.orderfly.dk'})},
  '@/lib/esmeralda-v2-host':{...loadTs('src/lib/esmeralda-v2-host.ts'),isEsmeraldaV2Host:()=>assert.fail('V2 host check must not run for another brand')},
  '@/lib/storefront-home-screen':loadTs('src/lib/storefront-home-screen.ts'),
  '@/lib/server/public-cookie-texts':{getPublicCookieTexts:()=>assert.fail('Cookie texts must not be fetched for a non-V2 brand')},
  '@/lib/cookie-texts':{STOREFRONT_COOKIE_LANGUAGE:'da'},
  '@/lib/cookie-banner-state':{shouldShowCookieBanner:()=>assert.fail('Cookie banner must not be evaluated for a non-V2 brand')},
  '@/context/storefront-v2-context':{StorefrontV2Provider:'StorefrontV2'},
  'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},
  'next/navigation':{notFound:()=>{throw Error('not found');}},
  '@/lib/data/brand-location':{getBrandBySlug:async slug=>{reads.push(slug);return slug==='fixture'?brand:null;}},
  '@/context/cart-context':{CartProvider:'Cart'},
  '@/context/analytics-context':{AnalyticsProvider:'Analytics'},
  './deliverymodalhost':{default:'Delivery'},
  '@/lib/next/resolve-props':{resolveParams:async p=>p},
  './layout-client':{BrandLayoutClient:'BrandLayoutClient'},
  '@/lib/runtime':{isAdminReady:()=>true},
  '@/components/brand-tracking':{BrandTracking:'Tracking'},
 };
 const code=ts.transpileModule(fs.readFileSync('src/app/[brandSlug]/layout.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod={exports:{}};
 new Function('require','module','exports',code)(name=>{assert.ok(name in mocks,`unexpected layout dependency: ${name}`);return mocks[name];},mod,mod.exports);
 const layout=mod.exports.default;
 const tree=await layout({params:Promise.resolve({brandSlug:'fixture'}),children:'content'});
 assert.equal(tree.type,'StorefrontV2');
 assert.equal(tree.props.enabled,false);
 function find(node){if(node?.type==='BrandLayoutClient')return node;const children=node?.props?.children;for(const child of Array.isArray(children)?children:[children]){if(child&&typeof child==='object'){const found=find(child);if(found)return found;}}}
 assert.deepEqual(find(tree).props,{brand,cookieBanner:undefined,children:'content'});
 assert.deepEqual(reads,['fixture']);
 await assert.rejects(layout({params:Promise.resolve({brandSlug:'unknown'}),children:'content'}),/not found/);
});
