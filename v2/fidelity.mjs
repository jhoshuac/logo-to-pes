// Preserve source-backed outline pixels before any physical stitch simplification.
export function classifyArtwork(rgba,w,h,centers,E,mmpx,recover=true){
 const n=w*h,nearest=new Int16Array(n).fill(-1);let opaque=0,confident=0;
 const dark=centers.findIndex(c=>Math.max(...c)<95&&Math.max(...c)-Math.min(...c)<45);
 const light=centers.some(c=>Math.min(...c)>210);
 for(let i=0;i<n;i++){const j=i*4;if(rgba[j+3]<128)continue;opaque++;let best=-1,d=Infinity;
 for(let k=0;k<centers.length;k++){const c=centers[k],v=(rgba[j]-c[0])**2+(rgba[j+1]-c[1])**2+(rgba[j+2]-c[2])**2;if(v<d){d=v;best=k;}}nearest[i]=best;if(d<=32**2)confident++;}
 // Clean artwork needs no morphological opening or minimum component size.
 const flat=recover&&opaque>0&&confident/opaque>=.82;
 const labels=flat?nearest.slice():E._int.labelImage(rgba,w,h,mmpx,centers,0,null,{fabric:centers.map(()=>false)});
 const lum=i=>.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];
 for(let i=0;i<n;i++){if(nearest[i]<0){labels[i]=-1;continue;}if(!recover)continue;const j=i*4,c=centers[nearest[i]],d=(rgba[j]-c[0])**2+(rgba[j+1]-c[1])**2+(rgba[j+2]-c[2])**2;
 if(d<=18**2)labels[i]=nearest[i];
 if(dark>=0&&light&&nearest[i]===dark)labels[i]=dark;
 // Restore a faint antialiased dark ridge only when supported by original pixels
 // on both sides, rather than joining arbitrary disconnected strokes.
 if(flat&&dark>=0&&light&&labels[i]!==dark&&Math.max(rgba[j],rgba[j+1],rgba[j+2])-Math.min(rgba[j],rgba[j+1],rgba[j+2])<=45&&lum(i)<190){
 const x=i%w,y=Math.floor(i/w),v=lum(i);for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){let hit=false;for(const r of [1,2]){const ax=x-dx*r,ay=y-dy*r,bx=x+dx*r,by=y+dy*r;if(ax<0||ay<0||bx<0||by<0||ax>=w||bx>=w||ay>=h||by>=h)continue;const a=ay*w+ax,b=by*w+bx;if(rgba[a*4+3]<128||rgba[b*4+3]<128)continue;if(lum(a)>v+38&&lum(b)>v+38){hit=true;break;}}if(hit){labels[i]=dark;break;}}
 }
 }
 return {labels,flat,dark};
}
export function localWidth(mask,w,h,mm){let area=0,perimeter=0;for(let i=0;i<mask.length;i++)if(mask[i]){area++;const x=i%w;perimeter+=+(x===0||!mask[i-1])+ +(x===w-1||!mask[i+1])+ +(i<w||!mask[i-w])+ +(i>=w*(h-1)||!mask[i+w]);}return perimeter?2*area/perimeter*mm:0;}
