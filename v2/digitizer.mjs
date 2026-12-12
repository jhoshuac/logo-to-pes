import {validateProject,LIMITS,transformPoint} from './model.mjs';
import {polygonRaster,maskRaster} from './geometry.mjs';
// Existing engine stays intact behind an independently testable adapter.
export function digitizeObject(o,E,fabric='cotton'){
 const g=o.geometry,t=o.transform,s=o.settings;let r,ox=0,oy=0;
 if(o.kind==='stitches')return {kind:'layer',name:o.name,id:o.id,threads:g.threads.slice(),cmds:g.cmds.map(c=>[...transformPoint(c,t),c[2],c[3]])};
 if(o.kind==='text')r=E.nativeLettering(g.text,g.height*t.scale,o.color,g.style);
 else if(o.kind==='applique')r=E.appliqueRect(g.width*t.scale,g.height*t.scale,o.color,g.border*t.scale);
 else if(o.kind==='path'||(o.kind==='shape'&&['running','bean'].includes(s.mode)))r=E.pathObject(g.paths.map(p=>(o.kind==='shape'?[...p,p[0]]:p).map(q=>q.map(v=>v*t.scale))),o.color,s.mode==='bean');
 else{if(o.kind==='mask'&&s.mode==='running')throw Error('mask-running-unsupported');const a=o.kind==='mask'?maskRaster(g,t.scale):polygonRaster(g.paths,t.scale);ox=a.ox;oy=a.oy;
 const c={rgb:[o.color>>16&255,o.color>>8&255,o.color&255],thread:o.color,stitch:true,mode:s.mode,pattern:s.pattern,density:s.spacing,angle:s.angle,underlay:s.underlay};
 r=E.digitize({...a,colors:[c],order:[0],angle:s.angle,bean:s.mode==='bean',satinMax:s.mode==='fill'?0:4.5,density:s.spacing,satinSpacing:s.spacing,pull:s.pull,fillPull:s.pull,underlay:s.underlay,fine:true});}
 if(!r||!r.stitches)return null;const T={...t,scale:1};
 return {kind:'object',name:o.name,id:o.id,threads:r.threads.slice(),cmds:r.cmds.filter(c=>c[2]!==E.END).map(c=>[...transformPoint([c[0]/10+r.offset[0]+ox,c[1]/10+r.offset[1]+oy],T),c[2],c[3]])};
}
export function createCompiler(E){const cache=new Map();return (input,progress=()=>{})=>{
 const p=validateProject(input),parts=[],omitted=[],active=p.objects.filter(o=>o.visible);let n=0;
 for(let k=0;k<active.length;k++){const o=active[k],key=JSON.stringify([o,p.fabric]);progress(k,active.length,o.name);let item=cache.get(o.id);if(!item||item.key!==key){item={key,part:digitizeObject(o,E,p.fabric)};cache.set(o.id,item);}if(item.part){n+=item.part.cmds.length;if(n>LIMITS.commands)throw Error('complexity');parts.push(item.part);}else omitted.push(o.id);}
 for(const id of cache.keys())if(!active.some(o=>o.id===id))cache.delete(id);return {result:E.mergeDesigns(parts,{}),parts,omitted};};}
