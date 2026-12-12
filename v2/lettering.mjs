import {stitchBlocks} from './professional.mjs';
// Native stroke glyphs use the existing authored alphabet; accents are explicit
// needle paths. Arc placement rotates each glyph without rasterizing letters.
export function nativeText(g,scale,color,E){
 const text=g.text.toUpperCase(),h=g.height*scale,arc=(g.arc||0)*Math.PI/180;
 const total=Math.max(h*.8,text.length*h*5/6),radius=Math.abs(arc)<.001?0:total/arc;
 const paths=[];let cursor=0;
 for(const ch of text){if(ch===' '){cursor+=h/2;continue;}const plain=ch.normalize('NFD')[0],marks=ch.normalize('NFD').slice(1),r=E.nativeLettering(plain,h,color,g.style);
 if(!r)continue;const center=cursor+h/3,theta=radius?(center-total/2)/radius:0,tx=radius?total/2+radius*Math.sin(theta):center,ty=radius?radius*(1-Math.cos(theta)):0;
 const map=p=>[tx+(p[0]-h/3)*Math.cos(theta)-p[1]*Math.sin(theta),ty+(p[0]-h/3)*Math.sin(theta)+p[1]*Math.cos(theta)];
 let run=[];const flush=()=>{if(run.length>1)paths.push({kind:g.style==='single'?'run':'run',pts:run});run=[];};
 for(const c of r.cmds){const p=map([c[0]/10+r.offset[0],c[1]/10+r.offset[1]]);if(c[2]===E.JUMP){flush();run=[p];}else if(c[2]===E.STITCH)run.push(p);else if(c[2]===E.TRIM||c[2]===E.END)flush();}flush();
 const mark=(p)=>paths.push({kind:'run',pts:p.map(q=>map(q.map(v=>v*h)))});
 if(marks.includes('\u0301'))mark([[.28,-.16],[.47,-.35]]);
 if(marks.includes('\u0308')){mark([[.22,-.2],[.23,-.21],[.22,-.2]]);mark([[.48,-.2],[.49,-.21],[.48,-.2]]);}
 if(marks.includes('\u0303'))mark([[.16,-.17],[.27,-.28],[.4,-.17],[.52,-.28]]);
 cursor+=h*5/6;
 }return stitchBlocks([{color,paths}],E);
}
