import {hoopField,clone,makeObject,decodeMask,encodeMask,rectangle,validateProject} from './model.mjs';
import {bounds} from './object-ops.mjs';
import {outlines} from './geometry.mjs';
import {traceMask} from './professional.mjs';
import {localWidth} from './fidelity.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const filled=o=>o.visible&&['shape','mask'].includes(o.kind)&&['auto','fill','satin'].includes(o.settings.mode)&&['normal','brick','diamond'].includes(o.settings.pattern);
const movable=o=>filled(o)||o.visible&&['path','bezier','text','satin'].includes(o.kind);
const overlap=(a,b,m=1)=>a.x0<=b.x1+m&&a.x1>=b.x0-m&&a.y0<=b.y1+m&&a.y1>=b.y0-m;
const rgb=c=>[c>>16&255,c>>8&255,c&255];
const colorDistance=(a,b)=>Math.hypot(...rgb(a).map((x,i)=>x-rgb(b)[i]));
export const FABRIC_GUIDE={
 cotton:{spacing:.35,pull:.18,underlay:'normal',stabilizer:'cutaway or tearaway',needle:'75/11 embroidery',thread:'40 wt'},
 tshirt:{spacing:.40,pull:.30,underlay:'heavy',stabilizer:'cutaway',needle:'75/11 ballpoint embroidery',thread:'40 wt'},
 polo:{spacing:.40,pull:.30,underlay:'heavy',stabilizer:'cutaway; optional water-soluble topper',needle:'75/11 ballpoint embroidery',thread:'40 wt'},
 denim:{spacing:.38,pull:.15,underlay:'normal',stabilizer:'tearaway or cutaway',needle:'80/12 embroidery',thread:'40 wt'},
 towel:{spacing:.38,pull:.28,underlay:'heavy',stabilizer:'cutaway plus water-soluble topper',needle:'75/11 embroidery',thread:'40 wt'},
 fleece:{spacing:.40,pull:.28,underlay:'heavy',stabilizer:'cutaway plus water-soluble topper',needle:'75/11 embroidery',thread:'40 wt'}
};
export function regionStats(o){
 let pts=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,area=0;
 const add=(x,y,w=1)=>{pts+=w;sx+=x*w;sy+=y*w;sxx+=x*x*w;syy+=y*y*w;sxy+=x*y*w;};
 if(o.kind==='mask'){const g=o.geometry,m=decodeMask(g);for(let i=0;i<m.length;i++)if(m[i])add((i%g.w+.5)*g.mmPerPixel,(Math.floor(i/g.w)+.5)*g.mmPerPixel);area=pts*g.mmPerPixel**2;}
 else if(o.kind==='shape'){for(const ring of o.geometry.paths){let a=0;for(let i=0,j=ring.length-1;i<ring.length;j=i++){a+=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1];add(...ring[i]);}area+=Math.abs(a)/2;}}else return null;
 if(!pts)return null;const x=sxx/pts-(sx/pts)**2,y=syy/pts-(sy/pts)**2,z=sxy/pts-sx*sy/pts**2,axis=.5*Math.atan2(2*z,x-y)*180/Math.PI;
 const root=Math.hypot(x-y,2*z),long=Math.sqrt(Math.max(0,(x+y+root)/2))*Math.sqrt(12),short=Math.sqrt(Math.max(0,(x+y-root)/2))*Math.sqrt(12);
 return {area:area*o.transform.scale**2,long:long*o.transform.scale,short:short*o.transform.scale,angle:((axis+90)%180+180)%180};
}
export function smartSettings(project,level='balanced'){
 const p=clone(project),f=FABRIC_GUIDE[p.fabric];for(const o of p.objects){if(!filled(o))continue;const a=regionStats(o);if(!a)continue;const s=o.settings;s.angle=Math.round(a.angle)%180;s.spacing=clamp(f.spacing+(level==='economy'?.09:level==='detail'?-.05:0)+(a.area>400?.025:0),.30,.60);s.pull=f.pull;s.underlay=a.short<1.4?'light':f.underlay;const width=o.kind==='mask'?localWidth(decodeMask(o.geometry),o.geometry.w,o.geometry.h,o.geometry.mmPerPixel)*o.transform.scale:a.short;s.mode=s.fineSatin||s.preserveLines||width<2.5||a.short<5||a.area<14?'auto':'fill';if(width<.65&&a.short<.65&&!s.fineSatin)s.mode='bean';if(s.preserveLines)s.underlay='light';}
 return validateProject(p);
}
// Safe precedence: do not reorder overlapping objects or cross explicit stops.
// Select the closest eligible next object, preferring matching thread colors.
export function routeObjects(project){
 const p=clone(project),out=[];let start=0;
 while(start<p.objects.length){if(!movable(p.objects[start])){out.push(p.objects[start++]);continue;}let end=start;while(end<p.objects.length&&movable(p.objects[end]))end++;
 const batch=p.objects.slice(start,end),bb=batch.map(bounds),pending=new Set(batch.map((_,i)=>i));let prev=out.at(-1),last=prev?bounds(prev):{cx:0,cy:0};
 while(pending.size){let best=-1,cost=Infinity;for(const i of pending){if([...pending].some(j=>j<i&&overlap(bb[i],bb[j])))continue;const d=Math.hypot(bb[i].cx-last.cx,bb[i].cy-last.cy)+(prev&&prev.color!==batch[i].color?100:0);if(d<cost){cost=d;best=i;}}if(best<0)throw Error('route');pending.delete(best);prev=batch[best];last=bb[best];out.push(prev);}
 start=end;}p.objects=out;return validateProject(p);
}
export function variant(project,level){
 let p=smartSettings(project,level);if(level==='economy'){const palette=[];for(const o of p.objects){if(!filled(o))continue;const nearest=palette.find(c=>colorDistance(c,o.color)<38);if(nearest!==undefined)o.color=nearest;else palette.push(o.color);}p=routeObjects(p);}return p;
}
export function fitProject(project,margin=3){
 const p=clone(project),a=p.objects.filter(o=>o.visible);if(!a.length)return p;const boxes=a.map(bounds),x0=Math.min(...boxes.map(b=>b.x0)),x1=Math.max(...boxes.map(b=>b.x1)),y0=Math.min(...boxes.map(b=>b.y0)),y1=Math.max(...boxes.map(b=>b.y1));const field=hoopField(p),m=Math.min(margin,field.height/5),f=Math.min(1,(field.width-2*m)/Math.max(.01,x1-x0),(field.height-2*m)/Math.max(.01,y1-y0));
 for(const o of a){o.transform.x=50+(o.transform.x-(x0+x1)/2)*f;o.transform.y=50+(o.transform.y-(y0+y1)/2)*f;o.transform.scale*=f;}return validateProject(p);
}
export function correction(project,kind){const p=clone(project);if(kind==='fit')return fitProject(p);if(kind==='route')return routeObjects(p);if(kind==='density'){for(const o of p.objects)if(filled(o))o.settings.spacing=clamp(o.settings.spacing+.05,.25,.65);}else if(kind==='gaps'){for(const o of p.objects)if(filled(o))o.settings.pull=clamp(o.settings.pull+.05,0,.8);}else if(kind==='smart')return smartSettings(p);else throw Error('correction');return validateProject(p);}
function contains(o,x,y){const t=o.transform,a=t.rotation*Math.PI/180,dx=x-t.x,dy=y-t.y,u=(dx*Math.cos(a)+dy*Math.sin(a))/t.scale,v=(-dx*Math.sin(a)+dy*Math.cos(a))/t.scale;if(o.kind==='mask'){const g=o.geometry,xx=Math.floor(u/g.mmPerPixel),yy=Math.floor(v/g.mmPerPixel);return xx>=0&&xx<g.w&&yy>=0&&yy<g.h&&o._mask[yy*g.w+xx];}let hit=false;for(const ring of o.geometry.paths)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>v)!==(b[1]>v)&&u<(b[0]-a[0])*(v-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
// Explicit destructive operation, performed on a copy. Only opaque filled
// shapes qualify; retain an overlap margin and never remove a whole object.
export function removeCovered(project,margin=.7){const p=clone(project),eligible=p.objects.map(o=>filled(o));for(const o of p.objects)if(o.kind==='mask')o._mask=decodeMask(o.geometry);
 for(let i=0;i<p.objects.length;i++){const o=p.objects[i];if(!eligible[i])continue;const candidates=p.objects.slice(i+1).filter((q,j)=>eligible[i+1+j]&&q.color!==o.color&&overlap(bounds(o),bounds(q),0));if(!candidates.length)continue;
 const b=bounds(o),step=.25,w=Math.ceil((b.x1-b.x0)/step)+2,h=Math.ceil((b.y1-b.y0)/step)+2;if(w*h>180000)continue;const mask=new Uint8Array(w*h);let old=0,now=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const xx=b.x0+(x-.5)*step,yy=b.y0+(y-.5)*step;if(!contains(o,xx,yy))continue;old++;if(candidates.some(q=>[[0,0],[margin,0],[-margin,0],[0,margin],[0,-margin]].every(([dx,dy])=>contains(q,xx+dx,yy+dy))))continue;mask[y*w+x]=1;now++;}
 if(now&&now<old){o.kind='mask';o.geometry={w,h,mmPerPixel:step,runs:encodeMask(mask)};o.transform={x:b.x0-step,y:b.y0-step,rotation:0,scale:1};o._mask=mask;}}
 for(const o of p.objects)delete o._mask;return validateProject(p);}
export function smoothTrace(ring,tolerance=.15){if(ring.length<5)return ring;const dist=(p,a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/Math.max(1e-12,x*x+y*y),0,1);return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y);};let out=ring.slice();for(let pass=0;pass<2;pass++){const keep=out.filter((p,i)=>dist(p,out[(i+out.length-1)%out.length],out[(i+1)%out.length])>tolerance||i%2===0);if(keep.length>=3)out=keep;}return out;}
export function mirrorObject(o,axis){const p=clone(o),b=bounds(p);if(!['shape','path','satin','appliqueShape'].includes(p.kind))throw Error('mirror-kind');const paths=outlines(p).map(r=>r.map(([x,y])=>axis==='x'?[b.x0+b.x1-x,y]:[x,b.y0+b.y1-y]));p.geometry.paths=paths;p.transform={x:0,y:0,rotation:0,scale:1};if(p.kind==='appliqueShape')p.geometry.border*=o.transform.scale;return p;}
export function addBorder(project,id,kind='border'){const p=clone(project),o=p.objects.find(o=>o.id===id);if(!o||!filled(o))throw Error('border-kind');const paths=o.kind==='mask'?traceMask(decodeMask(o.geometry),o.geometry.w,o.geometry.h,o.geometry.mmPerPixel):o.geometry.paths;
 const b=makeObject('path',{paths:paths.map(r=>[...r,r[0]])},{id:crypto.randomUUID(),name:kind,color:o.color,transform:clone(o.transform),settings:{mode:kind==='basting'?'running':'bean'}});p.objects.splice(p.objects.indexOf(o)+1,0,b);return validateProject(p);}
