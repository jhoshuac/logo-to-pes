import {autoMask,floodMask,applyMask,brushMask} from './background.mjs';
import {LIMITS} from './model.mjs';
const strings={
 title:['Remove background','Eliminar fondo'],intro:['Automatic removal affects only matching areas connected to the image edges. Click a region or use the brushes to adjust the mask.','La eliminación automática afecta solo áreas similares conectadas al borde de la imagen. Toca una región o usa los pinceles para ajustar la máscara.'],
 original:['Original','Original'],preview:['Transparent preview','Vista transparente'],auto:['Auto remove edges','Eliminar fondo exterior'],tolerance:['Color tolerance','Tolerancia de color'],region:['Remove connected region','Eliminar región conectada'],erase:['Remove brush','Pincel eliminar'],keep:['Restore brush','Pincel restaurar'],size:['Brush diameter (pixels)','Diámetro del pincel (píxeles)'],undo:['Undo','Deshacer'],reset:['Reset mask','Reiniciar máscara'],use:['Use cleaned image','Usar imagen limpia'],unchanged:['Use original','Usar original'],cancel:['Cancel','Cancelar'],png:['Download transparent PNG','Descargar PNG transparente'],warn:['Some designs have open outlines. Review the preview and restore important areas before importing.','Algunos diseños tienen contornos abiertos. Revisa la vista y restaura las zonas importantes antes de importar.'],empty:['Nothing visible remains. Restore some artwork first.','No queda imagen visible. Restaura parte del diseño.'],scaled:['Large images are edited at a maximum of 1600 pixels on the longest side.','Las imágenes grandes se editan a un máximo de 1600 píxeles en el lado más largo.']};
export async function editBackground(file,lang='en'){
 if(file.size>LIMITS.bytes)throw Error('file-size');const im=await createImageBitmap(file),f=Math.min(1,1600/Math.max(im.width,im.height)),w=Math.max(1,Math.round(im.width*f)),h=Math.max(1,Math.round(im.height*f));
 const source=document.createElement('canvas');source.width=w;source.height=h;const ctx=source.getContext('2d');ctx.drawImage(im,0,0,w,h);im.close();const rgba=ctx.getImageData(0,0,w,h).data;
 const t=k=>strings[k][lang==='es'?1:0],d=document.createElement('dialog');d.id='backgroundEditor';d.style.cssText='width:min(960px,96vw);max-height:94vh;overflow:auto';
 const el=(tag,text,parent=d)=>{const e=document.createElement(tag);if(text)e.textContent=text;parent.append(e);return e;},button=(id,k,parent,fn)=>{const b=el('button',t(k),parent);b.type='button';b.id=id;b.onclick=fn;return b;};
 el('h2',t('title'));el('p',t('intro'));const previews=el('div','');previews.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px';
 const canvas=(key,id)=>{const panel=el('div','',previews);el('strong',t(key),panel);const cv=el('canvas','',panel);cv.id=id;cv.width=w;cv.height=h;cv.style.cssText='width:100%;height:auto;max-width:100%;box-shadow:none;touch-action:none;background:conic-gradient(#ddd 25%,white 0 50%,#ddd 0 75%,white 0) 0 0/16px 16px';return cv;};
 const original=canvas('original','bgOriginal'),preview=canvas('preview','bgPreview');original.getContext('2d').drawImage(source,0,0);
 const controls=el('div','');controls.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0';
 function range(key,id,min,max,value){const l=el('label',t(key),controls),r=el('input','',l);r.type='range';r.id=id;r.min=min;r.max=max;r.value=value;const out=el('output',String(value),l);r.oninput=()=>out.textContent=r.value;return r;}
 const tol=range('tolerance','bgTolerance',0,80,14),size=range('size','bgBrushSize',2,100,24);
 let mask=autoMask(rgba,w,h,14),history=[],mode='region',drag=null,dirty=false;
 function draw(){preview.getContext('2d').putImageData(new ImageData(applyMask(rgba,mask),w,h),0,0);undo.disabled=!history.length;}
 function remember(){history.push(mask.slice());if(history.length>12)history.shift();}
 button('bgAuto','auto',controls,()=>{remember();mask=autoMask(rgba,w,h,+tol.value);draw();});
 const modes=['region','erase','keep'].map(k=>button('bgMode'+k,k,controls,()=>{mode=k;modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(['region','erase','keep'][i]===mode)));}));modes[0].setAttribute('aria-pressed','true');
 const undo=button('bgUndo','undo',controls,()=>{if(history.length)mask=history.pop();draw();});
 button('bgReset','reset',controls,()=>{remember();mask.fill(0);draw();});
 el('p',t('warn')).className='fine';if(f<1)el('p',t('scaled')).className='fine';const message=el('p','');message.setAttribute('role','status');
 const pos=(e,cv)=>{const b=cv.getBoundingClientRect();return [Math.max(0,Math.min(w-1,Math.floor((e.clientX-b.left)*w/b.width))),Math.max(0,Math.min(h-1,Math.floor((e.clientY-b.top)*h/b.height)))];};
 function down(e){if(e.button!==0)return;e.preventDefault();const cv=e.currentTarget,[x,y]=pos(e,cv),k=y*w+x;remember();
 if(mode==='region'){const i=k*4;if(rgba[i+3]<128)return;const part=floodMask(rgba,w,h,[rgba[i],rgba[i+1],rgba[i+2]],+tol.value,[k]);for(let j=0;j<mask.length;j++)if(part[j])mask[j]=1;draw();return;}
 drag=[x,y];cv.setPointerCapture(e.pointerId);brushMask(mask,w,h,x,y,+size.value/2,mode==='erase');draw();}
 function move(e){if(!drag)return;const [x,y]=pos(e,e.currentTarget),[a,b]=drag,r=+size.value/2,n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)/Math.max(1,r*.5)));for(let i=1;i<=n;i++)brushMask(mask,w,h,a+(x-a)*i/n,b+(y-b)*i/n,r,mode==='erase');drag=[x,y];draw();}
 for(const cv of [original,preview]){cv.onpointerdown=down;cv.onpointermove=move;cv.onpointerup=cv.onpointercancel=()=>{drag=null;};}
 const actions=el('div','');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
 const blob=()=>new Promise((resolve,reject)=>preview.toBlob(b=>b?resolve(b):reject(Error('png')),'image/png'));
 function visible(){for(let k=0;k<mask.length;k++)if(!mask[k]&&rgba[k*4+3]>=128)return true;message.textContent=t('empty');return false;}
 return new Promise(resolve=>{let finished=false;const finish=value=>{if(finished)return;finished=true;d.close();d.remove();resolve(value);};
 button('bgUse','use',actions,async()=>{if(!visible())return;try{finish(new File([await blob()],file.name.replace(/\.[^.]+$/,'')+'-clean.png',{type:'image/png'}));}catch(e){message.textContent=e.message;}}).className='primary';
 button('bgOriginalUse','unchanged',actions,()=>finish(file));button('bgCancel','cancel',actions,()=>finish(null));
 button('bgDownload','png',actions,async()=>{if(!visible())return;try{const u=URL.createObjectURL(await blob()),a=document.createElement('a');a.href=u;a.download='cleaned-artwork.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){message.textContent=e.message;}});
 d.addEventListener('cancel',e=>{e.preventDefault();finish(null);});document.body.append(d);draw();d.showModal();});
}
