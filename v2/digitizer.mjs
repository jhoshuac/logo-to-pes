import {validateProject,LIMITS,transformPoint} from './model.mjs';
import {polygonRaster,maskRaster} from './geometry.mjs';
import {nativeText} from './lettering.mjs';
import {localWidth} from './fidelity.mjs';
import {decodeMask} from './model.mjs';
import {satinRails,stitchBlocks,appliqueContours,flattenBezier,traceMask,optimizeParts,decorativePaths} from './professional.mjs';
// Existing engine stays intact behind an independently testable adapter.
export function digitizeObject(o,E,fabric='cotton'){
 let g=o.geometry;const t=o.transform,s=o.settings;let r,ox=0,oy=0;
 if(o.kind==='bezier')return digitizeObject({...o,kind:g.closed?'shape':'path',geometry:{paths:[flattenBezier(g.nodes,g.closed)]}},E,fabric);
 const direct=(b)=>({kind:'object',name:o.name,id:o.id,threads:b.threads,cmds:b.cmds.map(c=>[...transformPoint(c,t),c[2],c[3]])});
 if(o.kind==='satin'){const paths=g.paths.map(p=>p.map(q=>q.map(v=>v*t.scale)));const b=stitchBlocks([{color:o.color,paths:satinRails(paths[0],paths[1],s.spacing,s.pull,s.underlay)}],E);return {...direct(b),cmds:b.cmds.map(c=>[...transformPoint(c,{...t,scale:1}),c[2],c[3]]),mergeable:true};}
 if(o.kind==='appliqueShape'){const paths=g.paths.map(p=>p.map(q=>q.map(v=>v*t.scale))),b=appliqueContours(paths,g.border,s.spacing,o.color,E);return {...direct(b),cmds:b.cmds.map(c=>[...transformPoint(c,{...t,scale:1}),c[2],c[3]])};}
 if(o.kind==='mask'&&s.pattern==='contour'){const a=maskRaster(g,1),paths=traceMask(a.labels.map(v=>v===0?1:0),g.w,g.h,g.mmPerPixel);return digitizeObject({...o,kind:'shape',geometry:{paths}},E,fabric);}
 if(o.kind==='mask'&&s.preserveLines&&!s.fineSatin&&s.mode==='auto'&&s.pattern==='normal'){const m=decodeMask(g),mm=g.mmPerPixel*t.scale;if(localWidth(m,g.w,g.h,mm)<.65){const D=E._int.distIn(m,g.w,g.h),sk=E._int.thin(m,g.w,g.h);let max=0;for(let i=0;i<m.length;i++)if(m[i])max=Math.max(max,D[i]*mm);if(max<=.65){const graph=E._int.skeletonGraph(sk,g.w,g.h),paths=graph.edges.map(e=>e[2]).filter(a=>a.length>1).map(a=>a.map(i=>[(i%g.w+.5)*mm,(Math.floor(i/g.w)+.5)*mm]));if(paths.length&&paths.length<=1000){const r=E.pathObject(paths,o.color,true);if(r?.stitches)return {kind:'object',name:o.name,id:o.id,mergeable:true,threads:r.threads.slice(),cmds:r.cmds.filter(c=>c[2]!==E.END).map(c=>[...transformPoint([c[0]/10+r.offset[0],c[1]/10+r.offset[1]],{...t,scale:1}),c[2],c[3]])};}}}}
 if(o.kind==='stitches')return {kind:'layer',name:o.name,id:o.id,threads:g.threads.slice(),cmds:g.cmds.map(c=>[...transformPoint(c,t),c[2],c[3]])};
 if(o.kind==='text'&&((g.arc||0)!==0||g.baseline||g.font||/[^A-Z0-9 .!?-]/.test(g.text))){const b=nativeText(g,t.scale,o.color,E);return {...direct(b),cmds:b.cmds.map(c=>[...transformPoint(c,{...t,scale:1}),c[2],c[3]]),mergeable:true};}
 if(o.kind==='text')r=E.nativeLettering(g.text,g.height*t.scale,o.color,g.style);
 else if(o.kind==='applique')r=E.appliqueRect(g.width*t.scale,g.height*t.scale,o.color,g.border*t.scale);
 else if(o.kind==='path'||(o.kind==='shape'&&['running','bean'].includes(s.mode)))r=E.pathObject(g.paths.map(p=>(o.kind==='shape'?[...p,p[0]]:p).map(q=>q.map(v=>v*t.scale))),o.color,s.mode==='bean');
 else{if(o.kind==='mask'&&s.mode==='running')throw Error('mask-running-unsupported');const a=o.kind==='mask'?maskRaster(g,t.scale):polygonRaster(g.paths,t.scale);ox=a.ox;oy=a.oy;
 if(['radial','spiral','motif','gradient'].includes(s.pattern)){const b=stitchBlocks([{color:o.color,paths:decorativePaths(a,s.pattern,s.spacing)}],E);return b.cmds.length?{...direct(b),cmds:b.cmds.map(c=>[...transformPoint(c,{...t,scale:1}),c[2],c[3]]),mergeable:true}:null;}
 if(s.pattern==='contour'){let mask=Uint8Array.from(a.labels,v=>v===0?1:0),rings=[];const stride=Math.max(1,Math.round(s.spacing/a.mmpx));for(let i=0;i<250;i++){const next=E._int.erode(mask,a.W,a.H,stride);const contours=traceMask(mask,a.W,a.H,a.mmpx);if(!contours.length)break;for(const p of contours)rings.push(p.map(q=>[q[0]+ox,q[1]+oy]));mask=next;if(rings.length>2000)throw Error('contour-complexity');}r=E.pathObject(rings.map(p=>[...p,p[0]]),o.color,false);ox=oy=0;}

 const c={rgb:[o.color>>16&255,o.color>>8&255,o.color&255],thread:o.color,stitch:true,mode:s.mode,satinMax:s.mode==='fill'||s.pattern==='crosshatch'?0:(s.satinMax??(s.mode==='satin'?7:4.5)),pattern:s.pattern,density:s.pattern==='crosshatch'?s.spacing*2:s.spacing,angle:s.angle,underlay:s.underlay};
 if(!r)r=E.digitize({...a,colors:[c],order:[0],angle:s.angle,bean:s.mode==='bean',satinMax:s.mode==='fill'||s.pattern==='crosshatch'?0:(s.satinMax??4.5),fineSatin:!!s.fineSatin,density:s.pattern==='crosshatch'?s.spacing*2:s.spacing,satinSpacing:s.spacing,pull:s.pull,fillPull:s.pull,underlay:s.underlay,fine:true});}
 if(s.pattern==='crosshatch'&&['shape','mask'].includes(o.kind)&&r?.stitches){const a=o.kind==='mask'?maskRaster(g,t.scale):polygonRaster(g.paths,t.scale),angle=(s.angle+90)%180,c={rgb:[o.color>>16&255,o.color>>8&255,o.color&255],thread:o.color,stitch:true,mode:'fill',density:s.spacing*2,angle,pattern:'normal'};const second=E.digitize({...a,colors:[c],order:[0],angle,density:s.spacing*2,satinMax:0,satinSpacing:.4,pull:s.pull,fillPull:s.pull,underlay:'light',fine:true});if(second.stitches){const raw=x=>x.cmds.filter(c=>c[2]!==E.END).map(c=>[c[0]/10+x.offset[0],c[1]/10+x.offset[1],c[2],c[3]]);const first=raw(r),next=raw(second),end=first.at(-1);first.push([end[0],end[1],E.TRIM]);if(next[0][2]!==E.JUMP)first.push([next[0][0],next[0][1],E.JUMP]);first.push(...next);r=E.mergeDesigns([{cmds:first,threads:[o.color],kind:'object'}],{});}}
 if(!r||!r.stitches)return null;const T={...t,scale:1};
 return {kind:'object',name:o.name,id:o.id,mergeable:['shape','path','mask','text'].includes(o.kind),threads:r.threads.slice(),cmds:r.cmds.filter(c=>c[2]!==E.END).map(c=>[...transformPoint([c[0]/10+r.offset[0]+ox,c[1]/10+r.offset[1]+oy],T),c[2],c[3]])};
}
export function createCompiler(E){const cache=new Map();return (input,progress=()=>{})=>{
 const p=validateProject(input),parts=[],omitted=[],active=p.objects.filter(o=>o.visible);let n=0;
 for(let k=0;k<active.length;k++){const o=active[k],key=JSON.stringify([o,p.fabric]);progress(k,active.length,o.name);let item=cache.get(o.id);if(!item||item.key!==key){item={key,part:digitizeObject(o,E,p.fabric)};cache.set(o.id,item);}if(item.part){n+=item.part.cmds.length;if(n>LIMITS.commands)throw Error('complexity');parts.push(item.part);}else omitted.push(o.id);}
 for(const id of cache.keys())if(!active.some(o=>o.id===id))cache.delete(id);return {result:E.mergeDesigns(optimizeParts(parts,E),{}),parts,omitted,hoop:p.hoop||'100x100'};};}
