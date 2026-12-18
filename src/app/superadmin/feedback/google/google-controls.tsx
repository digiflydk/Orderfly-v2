'use client';
import {useState,useTransition} from 'react';
import {chooseLocation,connectGoogle,runGoogleImport,saveClient,setPublic} from './actions';
type Result={ok:boolean;message:string;url?:string};
function useAction(){
 const [pending,start]=useTransition(),[message,setMessage]=useState('');
 const run=(action:()=>Promise<Result>)=>start(async()=>{try{const result=await action();if(result.url){window.location.assign(result.url);return;}setMessage(result.message);}catch{setMessage('Forbindelsen blev afbrudt. Opdatér siden for at se status.');}});
 return {pending,message,run};
}
const button='rounded border px-4 py-2 disabled:opacity-50';
export function GoogleControls({brandId,locationId,state}:{brandId:string;locationId:string;state:{clientReady:boolean;connected:boolean;parent:string|null;candidates:{parent:string;title:string}[];showPublicly:boolean;hasImport:boolean}}){
 const {pending,message,run}=useAction(),[parent,setParent]=useState(state.parent||'');
 return <div className="space-y-3">
  <div className="flex flex-wrap gap-2">
   <button className={button} disabled={pending||!state.clientReady} onClick={()=>run(()=>connectGoogle(brandId,locationId))}>{state.connected?'Forbind Google-profil igen':'Forbind Google-profil'}</button>
   <button className={button} disabled={pending||!state.parent} onClick={()=>run(()=>runGoogleImport(brandId,locationId))}>{pending?'Arbejder…':'Hent Google-anmeldelser nu'}</button>
  </div>
  {state.candidates.length>1&&<div className="flex flex-wrap items-end gap-2"><label className="block">Google-lokation<select className="block rounded border p-2" value={parent} onChange={e=>setParent(e.target.value)}><option value="">Vælg lokation</option>{state.candidates.map(c=><option key={c.parent} value={c.parent}>{c.title||c.parent}</option>)}</select></label><button className={button} disabled={pending||!parent||parent===state.parent} onClick={()=>run(()=>chooseLocation(brandId,locationId,parent))}>Brug denne lokation</button></div>}
  <label className="flex gap-2"><input type="checkbox" checked={state.showPublicly} disabled={pending||!state.hasImport} onChange={e=>run(()=>setPublic(brandId,locationId,e.target.checked))}/>Vis danske femstjernede Google-anmeldelser på hjemmesiden</label>
  <p role="status" className="text-sm">{message}</p>
 </div>;
}
export function GoogleClientForm({clientReady,redirectUri}:{clientReady:boolean;redirectUri:string}){
 const {pending,message,run}=useAction(),[clientId,setClientId]=useState(''),[clientSecret,setClientSecret]=useState('');
 return <details className="space-y-3 rounded border p-3" open={!clientReady}><summary>Google OAuth-klient (platform) · {clientReady?'gemt':'mangler'}</summary>
  <p>Opret en OAuth-klient af typen Webapplikation i Google Cloud med denne godkendte omdirigerings-URI: <code className="break-all">{redirectUri}</code>. Hemmeligheden gemmes krypteret og vises aldrig igen.</p>
  <label className="block">Klient-id<input className="block w-full rounded border p-2" value={clientId} onChange={e=>setClientId(e.target.value)} autoComplete="off"/></label>
  <label className="block">Klienthemmelighed<input type="password" className="block w-full rounded border p-2" value={clientSecret} onChange={e=>setClientSecret(e.target.value)} autoComplete="new-password"/></label>
  <button className="rounded bg-black px-4 py-2 text-white disabled:opacity-50" disabled={pending||!clientId||!clientSecret} onClick={()=>run(async()=>{const result=await saveClient(clientId,clientSecret);if(result.ok)setClientSecret('');return result;})}>Gem klient</button>
  <p role="status" className="text-sm">{message}</p>
 </details>;
}
