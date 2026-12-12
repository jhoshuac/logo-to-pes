import {decodeMask,encodeMask,makeObject} from './model.mjs';
// Local image editing: rasterize a selected bitmap group at a fixed 0.125 mm
// sampling resolution. The original objects remain independently editable.
export function maskSurface(objects,w=800,h=800,mm=.125){
 const labels=new Int32Array(w*h).fill(-1);
 for(let n=0;n<objects.length;n++){const o=objects[n];if(!o.visible||o.kind!=='mask')continue;const g=o.geometry,m=decodeMask(g),t=o.transform,a=t.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(x+.5)*mm-t.x,dy=(y+.5)*mm-t.y,u=Math.floor((dx*c+dy*s)/(t.scale*g.mmPerPixel)),v=Math.floor((-dx*s+dy*c)/(t.scale*g.mmPerPixel));if(u>=0&&v>=0&&u<g.w&&v<g.h&&m[v*g.w+u])labels[y*w+x]=n;}}
 return labels;
}
export function floodRegion(labels,w,h,start,objects){
 const mask=new Uint8Array(w*h);if(start<0||start>=mask.length)return {mask,count:0,edge:false};const target=labels[start]<0?-1:objects[labels[start]].color,queue=new Int32Array(w*h);let head=0,tail=0,edge=false;
 const offer=i=>{if(mask[i])return;const value=labels[i]<0?-1:objects[labels[i]].color;if(value!==target)return;mask[i]=1;queue[tail++]=i;};offer(start);
 while(head<tail){const i=queue[head++],x=i%w;if(x===0||x===w-1||i<w||i>=w*(h-1))edge=true;if(x>0)offer(i-1);if(x<w-1)offer(i+1);if(i>=w)offer(i-w);if(i<w*(h-1))offer(i+w);}
 return {mask,count:tail,edge};
}
export function cropPaint(mask,w,h,mm,color,group,name){let x0=w,y0=h,x1=-1,y1=-1;for(let i=0;i<mask.length;i++)if(mask[i]){const x=i%w,y=Math.floor(i/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}if(x1<0)return null;const W=x1-x0+3,H=y1-y0+3,a=new Uint8Array(W*H);for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)a[(y-y0+1)*W+x-x0+1]=mask[y*w+x];const o=makeObject('mask',{w:W,h:H,mmPerPixel:mm,runs:encodeMask(a)},{color,name,transform:{x:(x0-1)*mm,y:(y0-1)*mm}});if(group)o.group=group;return o;}
export function eraseStroke(o,points,width){const t=o.transform,g=o.geometry,m=decodeMask(g),r=width/2,ang=-t.rotation*Math.PI/180,c=Math.cos(ang),s=Math.sin(ang),step=g.mmPerPixel*t.scale,local=points.map(([x,y])=>{x-=t.x;y-=t.y;return [(x*c-y*s)/step-.5,(x*s+y*c)/step-.5];}),radius=r/step;
 const stamp=([x,y])=>{for(let yy=Math.max(0,Math.floor(y-radius));yy<=Math.min(g.h-1,Math.ceil(y+radius));yy++)for(let xx=Math.max(0,Math.floor(x-radius));xx<=Math.min(g.w-1,Math.ceil(x+radius));xx++)if((xx-x)**2+(yy-y)**2<=radius**2)m[yy*g.w+xx]=0;};stamp(local[0]);for(let i=1;i<local.length;i++){const a=local[i-1],b=local[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/Math.max(.5,radius/2)));for(let j=1;j<=n;j++)stamp([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]);}g.runs=encodeMask(m);return g.runs.length>0;
}
