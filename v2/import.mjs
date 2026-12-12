import {makeObject,encodeMask,LIMITS} from './model.mjs';
import {autoMask,applyMask} from './background.mjs';
export function importPes(bytes,name,E){if(bytes.byteLength>LIMITS.bytes)throw Error('file-size');const d=E.readPES(bytes);if(!d.stitches)throw Error('empty');let x=Infinity,y=Infinity;for(const c of d.cmds){x=Math.min(x,c[0]);y=Math.min(y,c[1]);}return [makeObject('stitches',{threads:d.threads,cmds:d.cmds.filter(c=>c[2]!==E.END).map(c=>[(c[0]-x)/10,(c[1]-y)/10,c[2]])},{name,transform:{x:5,y:5}})];}
export async function importBitmap(file,E,skipBackground,separate=true,recover=true){
 if(file.size>LIMITS.bytes)throw Error('file-size');const im=await createImageBitmap(file);try{
 const cv=document.createElement('canvas'),ctx=cv.getContext('2d'),f=Math.min(4,320/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*f)),h=Math.max(1,Math.round(im.height*f));cv.width=w;cv.height=h;
 // Remove at a higher resolution BEFORE resampling, so thin outlines remain barriers.
 if(skipBackground){const s=Math.min(1,1600/Math.max(im.width,im.height)),a=document.createElement('canvas');a.width=Math.max(1,Math.round(im.width*s));a.height=Math.max(1,Math.round(im.height*s));const ac=a.getContext('2d');ac.drawImage(im,0,0,a.width,a.height);const raw=ac.getImageData(0,0,a.width,a.height);ac.putImageData(new ImageData(applyMask(raw.data,autoMask(raw.data,a.width,a.height)),a.width,a.height),0,0);ctx.drawImage(a,0,0,w,h);}else ctx.drawImage(im,0,0,w,h);
 const rgba=ctx.getImageData(0,0,w,h).data;if(!rgba.some((v,i)=>i%4===3&&v>=128))throw Error('empty-artwork');
 const an=E.analyzeColors(rgba,w,h,8),centers=an.results[an.suggested].centers;
 const mmpx=Math.max(.04,Math.min(1,80/Math.max(w,h))),labels=E._int.labelImage(rgba,w,h,mmpx,centers,0,null,{fabric:centers.map(()=>false)});
 if(recover){for(let k=0;k<labels.length;k++){if(rgba[k*4+3]<128)continue;let j=-1,d=Infinity;for(let c=0;c<centers.length;c++){const p=centers[c],v=Math.hypot(rgba[k*4]-p[0],rgba[k*4+1]-p[1],rgba[k*4+2]-p[2]);if(v<d){d=v;j=c;}}if(d<18)labels[k]=j;}}
 // Explicitly honor transparency even if palette cleanup assigned a neighbor.
 for(let k=0;k<labels.length;k++)if(rgba[k*4+3]<128)labels[k]=-1;
 const objects=[];const visited=new Uint8Array(w*h);
 const region=(pixels,j)=>{let x0=w,y0=h,x1=-1,y1=-1;for(const k of pixels){const x=k%w,y=Math.floor(k/w);x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}if(x1<0)return;
 const W=x1-x0+1,H=y1-y0+1,a=new Uint8Array(W*H);for(const k of pixels)a[(Math.floor(k/w)-y0)*W+(k%w-x0)]=1;
 const c=centers[j],color=c.map(v=>Math.max(0,Math.min(255,Math.round(v)))).reduce((a,b)=>(a<<8)|b,0);
 objects.push(makeObject('mask',{w:W,h:H,mmPerPixel:mmpx,runs:encodeMask(a)},{name:'#'+color.toString(16).padStart(6,'0'),color,transform:{x:10+x0*mmpx,y:10+y0*mmpx}}));};
 centers.forEach((c,j)=>{const all=[];for(let k=0;k<labels.length;k++)if(labels[k]===j)all.push(k);if(!separate){region(all,j);return;}
 const components=[];for(const start of all){if(visited[start])continue;const q=[start];visited[start]=1;for(let i=0;i<q.length;i++){const k=q[i],x=k%w,y=Math.floor(k/w);for(const n of [x>0?k-1:-1,x<w-1?k+1:-1,y>0?k-w:-1,y<h-1?k+w:-1])if(n>=0&&!visited[n]&&labels[n]===j){visited[n]=1;q.push(n);}}components.push(q);}
 components.sort((a,b)=>b.length-a.length);const major=components.slice(0,Math.max(1,Math.floor(120/centers.length)-1)).filter(a=>a.length*mmpx*mmpx>=1);const included=new Set(major);for(const a of major)region(a,j);const small=components.filter(a=>!included.has(a)).flat();if(small.length)region(small,j);
 });return objects.map(o=>({o,n:o.geometry.runs.reduce((sum,v,i)=>sum+(i%2?v:0),0)})).sort((a,b)=>b.n-a.n).map(x=>x.o);
 }finally{im.close();}}
export function importSvg(text,name){
 if(text.length>1000000)throw Error('file-size');const root=new DOMParser().parseFromString(text,'image/svg+xml').documentElement;if(root.localName!=='svg')throw Error('svg');
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),vb=root.getAttribute('viewBox')||'0 0 '+(parseFloat(root.getAttribute('width'))||100)+' '+(parseFloat(root.getAttribute('height'))||100),a=vb.trim().split(/[ ,]+/).map(Number);if(a.length!==4||!a.every(Number.isFinite)||a[2]<=0||a[3]<=0||Math.max(a[2],a[3])>100000)throw Error('viewbox');
 svg.setAttribute('viewBox',vb);svg.setAttribute('width',a[2]);svg.setAttribute('height',a[3]);svg.style.cssText='position:absolute;left:-100000px;top:0;visibility:hidden';const els=[];
 function walk(node,parent,depth=0){if(depth>30)throw Error('complexity');for(const child of node.children){const tag=child.localName;if(!['g','path','line','polyline','polygon','rect','circle','ellipse'].includes(tag))continue;
 const el=document.createElementNS(ns,tag);for(const attr of ['d','points','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','width','height','transform'])if(child.hasAttribute(attr))el.setAttribute(attr,child.getAttribute(attr));for(const attr of ['fill','stroke','fill-rule'])if(child.hasAttribute(attr)){const value=child.getAttribute(attr);if(/url\s*\(|@import|javascript:|https?:/i.test(value))throw Error('external-svg-resource');el.setAttribute(attr,value);}parent.append(el);if(tag==='g')walk(child,el,depth+1);else els.push(el);if(els.length>150)throw Error('complexity');}}
 walk(root,svg);document.body.append(svg);try{const scale=80/Math.max(a[2],a[3]),out=[];let points=0;
 const paint=(value,fallback)=>{if(value==='none')return null;if(/^#[0-9a-f]{6}$/i.test(value))return parseInt(value.slice(1),16);if(/^#[0-9a-f]{3}$/i.test(value))return parseInt(value.slice(1).split('').map(c=>c+c).join(''),16);const m=value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);return m?((+m[1]<<16)|(+m[2]<<8)|+m[3]):fallback;};
 for(const el of els){const mat=el.getCTM();if(!mat)continue;const tag=el.localName,source=el.getAttribute('d')||'',sub=tag==='path'?source.match(/[mM][^mM]*/g)||[]:null;
 if(sub&&sub.length>1&&sub.slice(1).some(x=>x[0]==='m'))throw Error('relative-compound-svg');
 const parts=sub&&sub.length>1?sub.map(d=>{const q=document.createElementNS(ns,'path');q.setAttribute('d',d);return q;}):[el],paths=[];let allClosed=true;
 for(const part of parts){const len=part.getTotalLength();if(!Number.isFinite(len)||len<=0)continue;const n=Math.max(2,Math.min(4000,Math.ceil(len*scale/.25)));points+=n;if(points>50000)throw Error('complexity');const p=[];for(let k=0;k<=n;k++){const q=part.getPointAtLength(len*k/n).matrixTransform(mat);p.push([q.x*scale,q.y*scale]);}const closed=['rect','circle','ellipse','polygon'].includes(tag)||(tag==='path'&&/[zZ]\s*$/.test(part.getAttribute('d')||source));allClosed=allClosed&&closed;if(closed&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<.001)p.pop();paths.push(p);}
 if(!paths.length)continue;const style=getComputedStyle(el),fill=paint(el.getAttribute('fill')||style.fill,0x172554),stroke=paint(el.getAttribute('stroke')||style.stroke,0x172554);
 if(allClosed&&fill!==null){if(paths.length>1&&(el.getAttribute('fill-rule')||style.fillRule)!=='evenodd')throw Error('compound-nonzero-svg');out.push(makeObject('shape',{paths},{name:name.slice(0,85)+' '+(out.length+1),color:fill,transform:{x:10,y:10}}));}
 if(!allClosed||stroke!==null){out.push(makeObject('path',{paths:paths.map(p=>allClosed?[...p,p[0]]:p)},{name:name.slice(0,85)+' '+(out.length+1),color:stroke??fill??0x172554,transform:{x:10,y:10},settings:{mode:'running'}}));}}
 return out;}finally{svg.remove();}
}
