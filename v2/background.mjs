// Background masks are separate from palette classification. Four-connected
// flood fill preserves enclosed colors even if identical to the background.
export function edgeColor(rgba,w,h){
 const bins=new Map();let total=0,transparent=0;
 const add=k=>{total++;const i=k*4;if(rgba[i+3]<128){transparent++;return;}const r=rgba[i],g=rgba[i+1],b=rgba[i+2],key=(r>>4)*256+(g>>4)*16+(b>>4);let a=bins.get(key);if(!a)bins.set(key,a=[0,0,0,0]);a[0]++;a[1]+=r;a[2]+=g;a[3]+=b;};
 for(let x=0;x<w;x++){add(x);if(h>1)add((h-1)*w+x);}for(let y=1;y<h-1;y++){add(y*w);if(w>1)add(y*w+w-1);}
 if(transparent>=total*.1)return null;
 const a=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];if(!a||a[0]<total*.3)return null;
 return a.slice(1).map(v=>Math.round(v/a[0]));
}
export function floodMask(rgba,w,h,color,tolerance=14,seeds=null){
 if(rgba.length!==w*h*4||!color||color.length!==3||!Number.isFinite(tolerance))throw Error('background-input');
 const n=w*h,mask=new Uint8Array(n),q=new Int32Array(n);let head=0,tail=0;
 const offer=k=>{if(mask[k])return;const i=k*4;if(rgba[i+3]<128||Math.max(Math.abs(rgba[i]-color[0]),Math.abs(rgba[i+1]-color[1]),Math.abs(rgba[i+2]-color[2]))<=tolerance){mask[k]=1;q[tail++]=k;}};
 if(seeds){for(const k of seeds)if(Number.isInteger(k)&&k>=0&&k<n)offer(k);}else{for(let x=0;x<w;x++){offer(x);offer((h-1)*w+x);}for(let y=1;y<h-1;y++){offer(y*w);offer(y*w+w-1);}}
 while(head<tail){const k=q[head++],x=k%w;if(x>0)offer(k-1);if(x<w-1)offer(k+1);if(k>=w)offer(k-w);if(k<n-w)offer(k+w);}
 return mask;
}
export function autoMask(rgba,w,h,tolerance=14){const color=edgeColor(rgba,w,h);return color?floodMask(rgba,w,h,color,tolerance):new Uint8Array(w*h);}
export function applyMask(rgba,mask){if(rgba.length!==mask.length*4)throw Error('mask-size');const out=new Uint8ClampedArray(rgba);for(let k=0;k<mask.length;k++)if(mask[k])out[k*4+3]=0;return out;}
export function brushMask(mask,w,h,x,y,r,remove){const x0=Math.max(0,Math.floor(x-r)),x1=Math.min(w-1,Math.ceil(x+r)),y0=Math.max(0,Math.floor(y-r)),y1=Math.min(h-1,Math.ceil(y+r));for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if((xx-x)**2+(yy-y)**2<=r*r)mask[yy*w+xx]=remove?1:0;}
