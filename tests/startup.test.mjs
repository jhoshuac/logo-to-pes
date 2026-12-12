// Link the actual browser ES module graph without executing DOM-dependent code.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SourceTextModule} from 'node:vm';
for(const entry of ['../v2/app.mjs','../v2/quick/quick.mjs','../v2/production/center.mjs','../v2/worker.mjs']){
 const cache=new Map();
 async function get(url){if(!cache.has(url.href))cache.set(url.href,(async()=>new SourceTextModule(await readFile(url,'utf8'),{identifier:url.href}))());return cache.get(url.href);}
 const root=await get(new URL(entry,import.meta.url));
 await root.link((specifier,ref)=>get(new URL(specifier,ref.identifier)));
 assert.equal(root.status,'linked',entry);
 console.log('Browser module graph linked:',entry);
}
