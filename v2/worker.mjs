import '../src/engine.js';
import {createCompiler} from './digitizer.mjs';
import {inspect,exportPES} from './quality.mjs';
const E=globalThis.Emb,compile=createCompiler(E);
self.onmessage=({data:m})=>{try{if(m.type==='compile'){const compiled=compile(m.project,(done,total,name)=>self.postMessage({type:'progress',id:m.id,done,total,name}));const quality=inspect(compiled,E),pes=quality.ok?exportPES(compiled,E,m.project.name):null;self.postMessage({type:'done',id:m.id,compiled,quality,pes},pes?[pes.buffer]:[]);}}catch(e){self.postMessage({type:'error',id:m.id,message:String(e.message||e)});}};
