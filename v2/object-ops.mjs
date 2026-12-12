import {makeObject,decodeMask,transformPoint,clone} from './model.mjs';
import {outlines} from './geometry.mjs';
import {traceMask} from './professional.mjs';
export function bounds(o){let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of outlines(o))for(const q of p){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}return {x0,y0,x1,y1,cx:(x0+x1)/2,cy:(y0+y1)/2};}
export function alignObjects(objects,axis,mode){
 if(objects.length<2)return;const boxes=objects.map(bounds),k=axis==='x'?'x':'y',lo=k+'0',hi=k+'1',mid='c'+k;
 if(mode==='distribute'){if(objects.length<3)return;const order=objects.map((o,i)=>({o,b:boxes[i]})).sort((a,b)=>a.b[mid]-b.b[mid]);const step=(order.at(-1).b[mid]-order[0].b[mid])/(order.length-1);order.forEach(({o,b},i)=>o.transform[k]+=order[0].b[mid]+i*step-b[mid]);return;}
 const target=mode==='start'?Math.min(...boxes.map(b=>b[lo])):mode==='end'?Math.max(...boxes.map(b=>b[hi])):(Math.min(...boxes.map(b=>b[lo]))+Math.max(...boxes.map(b=>b[hi])))/2;
 objects.forEach((o,i)=>{o.transform[k]+=target-boxes[i][mode==='start'?lo:mode==='end'?hi:mid];});
}
function inside(p,rings){let yes=false;for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
export function booleanShapes(objects,mode,id){
 if(objects.length<2||objects.some(o=>o.kind!=='shape'&&!(o.kind==='bezier'&&o.geometry.closed)))throw Error('boolean-shapes');
 const rings=objects.map(outlines),bb=objects.map(bounds),x0=Math.min(...bb.map(b=>b.x0)),y0=Math.min(...bb.map(b=>b.y0)),x1=Math.max(...bb.map(b=>b.x1)),y1=Math.max(...bb.map(b=>b.y1)),step=Math.max(.12,Math.sqrt((x1-x0)*(y1-y0)/350000)),w=Math.ceil((x1-x0)/step)+2,h=Math.ceil((y1-y0)/step)+2;
 if(w*h>450000)throw Error('complexity');const mask=new Uint8Array(w*h);
 // Raster Boolean tolerance is explicit. Scan lines once per contour set.
 for(let y=0;y<h;y++){const yy=y0+(y-.5)*step;let counts=new Uint16Array(w),first=new Uint8Array(w);
 for(let k=0;k<rings.length;k++){const xs=[];for(const p of rings[k])for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>yy)!==(b[1]>yy))xs.push(a[0]+(yy-a[1])*(b[0]-a[0])/(b[1]-a[1]));}xs.sort((a,b)=>a-b);
 for(let i=0;i+1<xs.length;i+=2){const a=Math.max(0,Math.ceil((xs[i]-x0)/step+.5)),b=Math.min(w,Math.ceil((xs[i+1]-x0)/step+.5));for(let x=a;x<b;x++){counts[x]++;if(k===0)first[x]=1;}}}
 for(let x=0;x<w;x++)mask[y*w+x]=mode==='union'?+(counts[x]>0):mode==='intersect'?+(counts[x]===rings.length):+(first[x]&&counts[x]===1);}
 const paths=traceMask(mask,w,h,step);if(!paths.length)throw Error('empty-boolean');return makeObject('shape',{paths},{id,name:mode,color:objects[0].color,settings:clone(objects[0].settings),transform:{x:x0-step,y:y0-step}});
}

export function selectionBounds(objects){if(!objects.length)return null;const a=objects.map(bounds),x0=Math.min(...a.map(b=>b.x0)),x1=Math.max(...a.map(b=>b.x1)),y0=Math.min(...a.map(b=>b.y0)),y1=Math.max(...a.map(b=>b.y1));return {x0,x1,y0,y1,cx:(x0+x1)/2,cy:(y0+y1)/2};}
export function resizeObjects(objects,factor,anchor){if(!Number.isFinite(factor)||factor<=0||!anchor.every(Number.isFinite))throw Error('resize');for(const o of objects){const s=o.transform.scale*factor,lo=o.kind==='stitches'?.8:.1,hi=o.kind==='stitches'?1.2:4;if(s<lo-1e-8||s>hi+1e-8)throw Error('resize-range');}for(const o of objects){const t=o.transform;t.x=anchor[0]+(t.x-anchor[0])*factor;t.y=anchor[1]+(t.y-anchor[1])*factor;t.scale=Math.max(o.kind==='stitches'?.8:.1,Math.min(o.kind==='stitches'?1.2:4,t.scale*factor));}}
export function rotateObjects(objects,degrees,anchor){if(!Number.isFinite(degrees))throw Error('rotation');const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);for(const o of objects){const t=o.transform,x=t.x-anchor[0],y=t.y-anchor[1];t.x=anchor[0]+x*c-y*s;t.y=anchor[1]+x*s+y*c;t.rotation=((t.rotation+degrees+180)%360+360)%360-180;}}
