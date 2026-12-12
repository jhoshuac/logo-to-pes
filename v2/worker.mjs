import '../src/engine.js';
import {createCompiler} from './digitizer.mjs';
import {inspect,exportPES} from './quality.mjs';
import {coverageMap} from './coverage.mjs';
const E=globalThis.Emb,compile=createCompiler(E);
self.onmessage=({data:m})=>{try{if(m.type==='compile'){const compiled=compile(m.project,(done,total,name)=>self.postMessage({type:'progress',id:m.id,done,total,name}));const quality=inspect(compiled,E);quality.coverage=coverageMap(m.project,compiled.result,E);if(quality.coverage&&quality.coverage.ratio<.85)quality.warnings.push('coverageWarning');const pes=quality.ok?exportPES(compiled,E,m.project.name):null;self.postMessage({type:'done',id:m.id,compiled,quality,pes},pes?[pes.buffer]:[]);}}catch(e){self.postMessage({type:'error',id:m.id,message:String(e.message||e)});}};
