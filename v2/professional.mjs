// Geometry-first embroidery algorithms. Coordinates and distances are millimetres.
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function samplePath(path,step=.4,closed=false){
 const p=closed?[...path,path[0]]:path,ds=[0];for(let i=1;i<p.length;i++)ds.push(ds.at(-1)+distance(p[i-1],p[i]));
 const len=ds.at(-1);if(len<.001)return [p[0]];const n=Math.max(1,Math.ceil(len/step));if(n>50000)throw Error('path-complexity');
 let j=1;return Array.from({length:n+1},(_,i)=>{const x=len*i/n;while(j<ds.length-1&&ds[j]<x)j++;return lerp(p[j-1],p[j],(x-ds[j-1])/Math.max(1e-9,ds[j]-ds[j-1]));});
}
function normalizedRail(p){const ds=[0];for(let i=1;i<p.length;i++)ds.push(ds.at(-1)+distance(p[i-1],p[i]));const len=ds.at(-1);if(len<.1)throw Error('rail-length');return {len,at(t){const x=t*len;let a=1,b=ds.length-1;while(a<b){const m=(a+b)>>1;if(ds[m]<x)a=m+1;else b=m;}return lerp(p[a-1],p[a],(x-ds[a-1])/Math.max(1e-9,ds[a]-ds[a-1]));}};}
export function satinRails(left,right,spacing=.38,pull=.1,underlay='normal'){
 const a=normalizedRail(left),b=normalizedRail(right),n=Math.max(2,Math.ceil(Math.max(a.len,b.len)/spacing));if(n>25000)throw Error('rail-complexity');
 let widest=0;for(let i=0;i<=n;i++){const w=distance(a.at(i/n),b.at(i/n));if(w<.25||w>30)throw Error('rail-width');widest=Math.max(widest,w);}
 // Wide columns are split into overlapping lanes, not long unsafe needle throws.
 const lanes=Math.ceil((widest+2*pull)/6),paths=[];
 const rail=(t,f)=>{const x=a.at(t),y=b.at(t),w=distance(x,y),z=f+(f===0?-pull/w:f===1?pull/w:0);return lerp(x,y,z);};
 const center=Array.from({length:n+1},(_,i)=>rail(i/n,.5));paths.push({kind:'underlay',pts:samplePath(center,2)});
 if(underlay!=='light'){for(const f of [.12,.88])paths.push({kind:'underlay',pts:samplePath(Array.from({length:n+1},(_,i)=>rail(i/n,f)),2)});}
 if(underlay==='heavy'){const pts=[];for(let i=0;i<=n;i+=4){pts.push(rail(i/n,.18),rail(Math.min(1,(i+2)/n),.82));}paths.push({kind:'underlay',pts});}
 for(let lane=0;lane<lanes;lane++){const pts=[],lo=lane/lanes,hi=(lane+1)/lanes;for(let i=0;i<n;i++){const t=lane%2?1-i/n:i/n,u=lane%2?1-(i+.5)/n:(i+.5)/n;pts.push(rail(t,lo),rail(u,hi));}pts.push(rail(lane%2?0:1,lo));paths.push({kind:'satin',pts});}
 return paths;
}
export function contourRails(ring,width){
 // Mitered rails with a bounded corner extension to avoid pathological spikes.
 const a=[],b=[],half=width/2;for(let i=0;i<ring.length;i++){const prev=ring[(i+ring.length-1)%ring.length],p=ring[i],next=ring[(i+1)%ring.length];
 const d=distance(prev,p),e=distance(p,next);if(d<.001||e<.001)throw Error('duplicate-node');
 const n=[-(p[1]-prev[1])/d,(p[0]-prev[0])/d],m=[-(next[1]-p[1])/e,(next[0]-p[0])/e],den=1+n[0]*m[0]+n[1]*m[1];if(den<.05)throw Error('sharp-reversal');
 let x=(n[0]+m[0])*half/den,y=(n[1]+m[1])*half/den;const k=Math.min(1,half*2/Math.hypot(x,y));x*=k;y*=k;a.push([p[0]+x,p[1]+y]);b.push([p[0]-x,p[1]-y]);}
 return [[...a,a[0]],[...b,b[0]]];
}
// Build explicit color blocks, with a jump and short anchoring stitches per path.
export function stitchBlocks(blocks,E){
 const cmds=[],threads=[];let last=null;for(const block of blocks){const paths=block.paths.filter(p=>p.pts.length>1);if(!paths.length)continue;
 if(last)cmds.push([...last,E.TRIM],[...last,E.COLOR_CHANGE]);threads.push(block.color);
 for(const path of paths){const p=path.pts,first=p[0],second=p.find(q=>distance(first,q)>.15)||p[1],anchor=lerp(first,second,Math.min(1,.6/Math.max(.001,distance(first,second))));
 if(last)cmds.push([...last,E.TRIM]);cmds.push([...first,E.JUMP],[...first,E.STITCH,'tie'],[...anchor,E.STITCH,'tie'],[...first,E.STITCH,'tie']);
 let prev=first;for(const q of p.slice(1)){const n=Math.max(1,Math.ceil(distance(prev,q)/7));for(let i=1;i<=n;i++)cmds.push([...lerp(prev,q,i/n),E.STITCH,path.kind]);prev=q;}
 const end=p.at(-1),before=p.at(-2),lock=lerp(end,before,Math.min(1,.6/Math.max(.001,distance(end,before))));cmds.push([...lock,E.STITCH,'tie'],[...end,E.STITCH,'tie']);last=end;}
 }return {cmds,threads};
}
export function appliqueContours(rings,width,spacing,color,E){
 const place=rings.map(p=>({kind:'basting',pts:samplePath(p,2.5,true)})),tack=rings.map(p=>({kind:'run',pts:samplePath(p,1.7,true)})),border=[];
 for(const p of rings){const [a,b]=contourRails(p,width);border.push(...satinRails(a,b,spacing,0,'light').filter(q=>q.kind==='satin'));}
 return stitchBlocks([{color:0xa8a8a8,paths:place},{color:0xa8a8a8,paths:tack},{color,paths:border}],E);
}
// Trace pixel boundaries into editable compound contours; 4-connected components,
// diagonal contacts kept separate using right-turn priority.
export function traceMask(mask,w,h,mm=1){
 const edges=new Map(),key=(x,y)=>y*(w+1)+x,xy=k=>[k%(w+1),Math.floor(k/(w+1))],add=(x,y,a,b)=>{const k=key(x,y),v=key(a,b);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(v);};
 const at=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&mask[y*w+x];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(at(x,y)){if(!at(x,y-1))add(x,y,x+1,y);if(!at(x+1,y))add(x+1,y,x+1,y+1);if(!at(x,y+1))add(x+1,y+1,x,y+1);if(!at(x-1,y))add(x,y+1,x,y);}
 const dir=(a,b)=>{const p=xy(a),q=xy(b);return q[0]>p[0]?0:q[1]>p[1]?1:q[0]<p[0]?2:3;},rings=[];let total=0;
 while(edges.size){const start=edges.keys().next().value;let curr=start,prev=-1,ring=[];do{ring.push(xy(curr));const next=edges.get(curr);if(!next?.length)throw Error('open-boundary');let i=0;if(prev>=0&&next.length>1){const d=dir(prev,curr),order=[1,0,3,2];i=next.map(v=>order.indexOf((dir(curr,v)-d+4)%4)).reduce((best,v,k,a)=>v<a[best]?k:best,0);}const n=next.splice(i,1)[0];if(!next.length)edges.delete(curr);prev=curr;curr=n;if(++total>400000)throw Error('trace-complexity');}while(curr!==start);
 const simple=ring.filter((p,i)=>{const a=ring[(i+ring.length-1)%ring.length],b=ring[(i+1)%ring.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
 if(simple.length>=3)rings.push(simple.map(q=>q.map(v=>v*mm)));}
 return rings;
}
export function cubic(a,b,c,d,t){const u=1-t;return [0,1].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]);}
export function flattenBezier(nodes,closed=false,tolerance=.12){
 const result=[nodes[0].p];const n=closed?nodes.length:nodes.length-1;for(let i=0;i<n;i++){const a=nodes[i],b=nodes[(i+1)%nodes.length],c=a.out||a.p,d=b.in||b.p;
 const flat=(p,q,r,s,depth)=>{const chord=distance(p,s),poly=distance(p,q)+distance(q,r)+distance(r,s);if(depth>=12||poly-chord<tolerance){result.push(s);return;}const pq=lerp(p,q,.5),qr=lerp(q,r,.5),rs=lerp(r,s,.5),l=lerp(pq,qr,.5),m=lerp(qr,rs,.5),mid=lerp(l,m,.5);flat(p,pq,l,mid,depth+1);flat(mid,m,rs,s,depth+1);};flat(a.p,c,d,b.p,0);}
 if(closed)result.pop();return result;
}
// Coalesce only adjacent single-color ordinary objects. Never reorder objects,
// never merge explicit appliqué stops or imported thread sequences.
export function optimizeParts(parts,E){const out=[];for(const p of parts){const prev=out.at(-1);if(prev&&p.mergeable&&prev.mergeable&&p.threads.length===1&&prev.threads.length===1&&p.threads[0]===prev.threads[0]){const last=prev.cmds.at(-1);prev.cmds.push([last[0],last[1],E.TRIM]);if(p.cmds[0][2]!==E.JUMP)prev.cmds.push([p.cmds[0][0],p.cmds[0][1],E.JUMP]);prev.cmds.push(...p.cmds);prev.name+=' + '+p.name;}else out.push({...p,cmds:p.cmds.slice(),threads:p.threads.slice()});}return out;}

// Decorative paths are clipped against a raster of the intended fill.
// Radial and spiral are decorative strokes, not solid coverage guarantees.
export function decorativePaths(a,pattern,spacing){
 const {labels,W,H,mmpx,ox,oy}=a,center=[ox+W*mmpx/2,oy+H*mmpx/2],r=Math.hypot(W,H)*mmpx/2,paths=[];
 const inside=p=>{const x=Math.floor((p[0]-ox)/mmpx),y=Math.floor((p[1]-oy)/mmpx);return x>=0&&x<W&&y>=0&&y<H&&labels[y*W+x]===0;};
 const clip=pts=>{let run=[];for(const p of pts){if(inside(p))run.push(p);else{if(run.length>1)paths.push({kind:'fill',pts:run});run=[];}}if(run.length>1)paths.push({kind:'fill',pts:run});};
 const step=Math.max(.15,mmpx),gap=Math.max(.7,spacing*3);let total=0;const sample=(n,f)=>{total+=n;if(total>300000)throw Error('decorative-complexity');clip(Array.from({length:n+1},(_,k)=>f(k/n)));};
 if(pattern==='radial'){const n=Math.min(360,Math.max(12,Math.ceil(2*Math.PI*r/gap)));for(let i=0;i<n;i++){const ang=i*2*Math.PI/n;sample(Math.ceil(r/step),t=>[center[0]+t*r*Math.cos(ang),center[1]+t*r*Math.sin(ang)]);}}
 if(pattern==='spiral'){const turns=r/gap,n=Math.ceil(Math.PI*r*turns/step);sample(n,t=>[center[0]+r*t*Math.cos(t*turns*2*Math.PI),center[1]+r*t*Math.sin(t*turns*2*Math.PI)]);}
 if(pattern==='motif'){for(let y=oy;y<oy+H*mmpx;y+=gap*2)for(let x=ox;x<ox+W*mmpx;x+=gap*2){sample(24,t=>[x+gap*.7*Math.cos(t*2*Math.PI),y+gap*.7*Math.sin(t*2*Math.PI)]);}}
 if(pattern==='gradient'){let y=oy,i=0;while(y<oy+H*mmpx){const yy=y;sample(Math.ceil(W*mmpx/step),t=>[ox+W*mmpx*(i%2?1-t:t),yy]);y+=spacing*(.9+1.2*(y-oy)/(H*mmpx));i++;}}
 // Reduce oversampling: points are approximately 1.5 mm apart.
 return paths.map(p=>({kind:p.kind,pts:samplePath(p.pts,1.5)})).filter(p=>p.pts.length>1);
}
