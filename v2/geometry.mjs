import {decodeMask,transformPoint,rectangle} from './model.mjs';
import {flattenBezier} from './professional.mjs';
// Even-odd scan conversion preserves holes. A one-mm margin permits underlay/pull.
export function polygonRaster(paths,scale=1){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of paths)for(const q of p){x0=Math.min(x0,q[0]*scale);x1=Math.max(x1,q[0]*scale);y0=Math.min(y0,q[1]*scale);y1=Math.max(y1,q[1]*scale);}
 const mmpx=Math.max(.1,Math.sqrt(Math.max(1,(x1-x0+2)*(y1-y0+2))/450000)),ox=x0-1,oy=y0-1,W=Math.ceil((x1-ox+1)/mmpx),H=Math.ceil((y1-oy+1)/mmpx);
 if(W*H>600000)throw Error('raster-size');
 const labels=new Int16Array(W*H).fill(-1),scaled=paths.map(p=>p.map(q=>[q[0]*scale,q[1]*scale]));
 for(let y=0;y<H;y++){const yy=oy+(y+.5)*mmpx,xx=[];for(const p of scaled)for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>yy)!==(b[1]>yy))xx.push(a[0]+(yy-a[1])*(b[0]-a[0])/(b[1]-a[1]));}xx.sort((a,b)=>a-b);
 for(let j=0;j+1<xx.length;j+=2){const a=Math.max(0,Math.ceil((xx[j]-ox)/mmpx-.5)),b=Math.min(W,Math.ceil((xx[j+1]-ox)/mmpx-.5));if(b>a)labels.fill(0,y*W+a,y*W+b);}}
 return {labels,W,H,mmpx,ox,oy};
}
export function maskRaster(g,scale){const a=decodeMask(g),labels=new Int16Array(a.length).fill(-1);for(let k=0;k<a.length;k++)if(a[k])labels[k]=0;return {labels,W:g.w,H:g.h,mmpx:g.mmPerPixel*scale,ox:0,oy:0};}
export function outlines(o){const g=o.geometry;let p;
 if(['shape','path','satin','appliqueShape'].includes(o.kind))p=g.paths;
 else if(o.kind==='bezier')p=[flattenBezier(g.nodes,g.closed)];
 else if(o.kind==='mask')p=[rectangle(g.w*g.mmPerPixel,g.h*g.mmPerPixel)];
 else if(o.kind==='text')p=[rectangle(g.text.length*g.height*.84,g.height)];
 else if(o.kind==='applique')p=[rectangle(g.width,g.height)];
 else{let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const q of g.cmds){a=Math.min(a,q[0]);b=Math.min(b,q[1]);c=Math.max(c,q[0]);d=Math.max(d,q[1]);}p=[[[a,b],[c,b],[c,d],[a,d]]];}
 return p.map(path=>path.map(q=>transformPoint(q,o.transform)));}
