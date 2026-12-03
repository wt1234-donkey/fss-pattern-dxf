/* Physical calibration and sampled checks of the exported geometry. */
(function(root){
'use strict';
function calibrate(a,b,length,crop,box){
 if(!Array.isArray(a)||!Array.isArray(b)||!Array.isArray(box)||!Number.isFinite(length)||length<=0)throw Error('请输入有效的两点和实际长度。');
 const distance=Math.hypot(a[0]-b[0],a[1]-b[1]);
 if(!Number.isFinite(distance)||distance<2)throw Error('标定两点至少相距 2 个原图像素。');
 if(![...a,...b].every(Number.isFinite)||[a,b].some(p=>p[0]<crop.x||p[0]>crop.x+crop.w||p[1]<crop.y||p[1]>crop.y+crop.h))throw Error('标定点必须位于当前裁切范围。');
 const width=length/distance*box[0],height=length/distance*box[1];
 return {distance,mmPerPixel:length/distance,width,height,relativeUncertainty:Math.min(1,Math.SQRT2/distance),points:[a,b],knownLength:length};
}
function raster(g,max=384){
 if(!g||!g.width||!g.height||g.loops.some(l=>l.open))throw Error('需要有效闭合轮廓。');
 const n=Math.max(32,Math.min(512,Math.floor(max))),w=Math.max(8,Math.round(n*g.width/Math.max(g.width,g.height))),h=Math.max(8,Math.round(n*g.height/Math.max(g.width,g.height)));
 if(w*h>262144)throw Error('检查网格过大。');
 const cells=new Uint8Array(w*h),dx=g.width/w,dy=g.height/h;
 for(let y=0;y<h;y++){
  const yy=(y+.5)*dy-g.oy,cross=[];
  for(const loop of g.loops){const p=loop.points;for(let k=0;k<p.length;k++){
   const a=p[k],b=p[(k+1)%p.length];if((a[1]<=yy&&yy<b[1])||(b[1]<=yy&&yy<a[1]))cross.push(a[0]+(yy-a[1])*(b[0]-a[0])/(b[1]-a[1]));
  }}
  cross.sort((a,b)=>a-b);
  for(let k=0;k+1<cross.length;k+=2){const start=Math.max(0,Math.ceil((cross[k]+g.ox)/dx-.5)),end=Math.min(w,Math.ceil((cross[k+1]+g.ox)/dx-.5));for(let x=start;x<end;x++)cells[y*w+x]=1;}
 }
 return {cells,w,h,dx,dy};
}
function audit(g,threshold=0.2){
 const r=raster(g),{cells,w,h,dx,dy}=r;
 const apertures=g.loops.filter(l=>l.hole).map((l,index)=>{
  const p=l.points,box=p.reduce((b,v)=>[Math.min(b[0],v[0]),Math.min(b[1],v[1]),Math.max(b[2],v[0]),Math.max(b[3],v[1])],[Infinity,Infinity,-Infinity,-Infinity]);
  return {index,width_mm:box[2]-box[0],height_mm:box[3]-box[1],center_mm:[(box[0]+box[2])/2,(box[1]+box[3])/2],method:'hole bounding box; not the narrowest neck'};
 });
 const features=[];
 function scan(line,step,axis,unit){
  let last=-1,start=0;
  for(let j=0;j<=line.length;j++){
   const value=j<line.length?line[j]:-1;
   if(value!==last){if(last>=0&&j>start){
    const physical=(j-start)*unit,at=axis==='x'?[((start+j)/2)*dx-g.ox,(step+.5)*dy-g.oy]:[(step+.5)*dx-g.ox,((start+j)/2)*dy-g.oy];
    // Ignore gaps clipped by the cell border; they cannot be distinguished from the outside.
    if(last===1||(start>0&&j<line.length))features.push({type:last===1?'metal':'gap',mm:physical,at,axis});
   }start=j;last=value;}
  }
 }
 for(let y=0;y<h;y++)scan(cells.subarray(y*w,(y+1)*w),y,'x',dx);
 for(let x=0;x<w;x++){const col=new Uint8Array(h);for(let y=0;y<h;y++)col[y]=cells[y*w+x];scan(col,x,'y',dy);}
 const minimum={metal:null,gap:null};for(const f of features)if(!minimum[f.type]||f.mm<minimum[f.type].mm)minimum[f.type]=f;
 let left=0,right=0,top=0,bottom=0,edgeDisagreements=0;
 for(let y=0;y<h;y++){left+=cells[y*w];right+=cells[y*w+w-1];edgeDisagreements+=cells[y*w]!==cells[y*w+w-1];}
 for(let x=0;x<w;x++){top+=cells[x];bottom+=cells[(h-1)*w+x];edgeDisagreements+=cells[x]!==cells[(h-1)*w+x];}
 const seam={left,right,top,bottom,edgeDisagreements,compatible:edgeDisagreements===0};
 const issues=['metal','gap'].filter(type=>minimum[type]&&minimum[type].mm+Math.max(dx,dy)<threshold).map(type=>({type,feature:minimum[type]}));
 if(!seam.compatible)issues.push({type:'seam',count:edgeDisagreements});
 return {resolution:[w,h],cell_mm:[dx,dy],threshold,minimum,apertures,seam,issues,method:'final DXF loop coordinates sampled at cell centers; widths are directional estimates ± one cell'};
}
const api={calibrate,raster,audit};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FSSEngineering=api;
})(typeof self!=='undefined'?self:globalThis);
