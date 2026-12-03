/* Validate untrusted, locally imported project data before changing the workspace. */
(function(root){
'use strict';
function validate(p){
 if(!p||p.format!=='fss-pattern-lab-project'||p.version!==2)throw Error('工程格式或版本不支持。');
 if(typeof p.sourcePng!=='string'||p.sourcePng.length>140000000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.sourcePng))throw Error('工程原图不是有效 PNG 数据。');
 if(p.svgText!==null&&p.svgText!==undefined&&(typeof p.svgText!=='string'||p.svgText.length>3000000))throw Error('工程 SVG 过大或无效。');
 if(!p.settings||typeof p.settings!=='object'||Array.isArray(p.settings))throw Error('工程设置无效。');
 if(!p.cleanup||p.cleanup.version!==1||!Array.isArray(p.cleanup.operations)||p.cleanup.operations.length>10000)throw Error('工程清理记录无效。');
 for(const a of p.cleanup.operations){
  if(!a||!['exclude','protect','metal','restore'].includes(a.mode)||!['rect','runs','stroke'].includes(a.kind))throw Error('工程清理操作无效。');
  const box=b=>Array.isArray(b)&&b.length===4&&b.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000000)&&b[0]<=b[2]&&b[1]<=b[3];
  if(a.kind==='rect'&&!box(a.box))throw Error('工程清理矩形无效。');
  if(a.kind==='runs'&&(!Array.isArray(a.boxes)||a.boxes.length>200000||!a.boxes.every(box)))throw Error('工程清理区域无效。');
  if(a.kind==='stroke'&&(!Array.isArray(a.points)||!a.points.length||a.points.length>200000||a.points.some(v=>!Array.isArray(v)||v.length!==2||v.some(n=>!Number.isFinite(n)||Math.abs(n)>100000000))||!Array.isArray(a.radius)||a.radius.length!==2||a.radius.some(n=>!Number.isFinite(n)||n<=0||n>100000000)))throw Error('工程清理画笔无效。');
 }
 if(!Array.isArray(p.processing)||p.processing.length!==2||p.processing.some(n=>!Number.isInteger(n)||n<1||n>2048)||p.processing[0]*p.processing[1]>4194304)throw Error('处理分辨率无效。');
 if(!Array.isArray(p.loops)||!p.loops.length||p.loops.length>1200)throw Error('工程轮廓数量无效。');
 let total=0;
 for(const l of p.loops){
  if(typeof l.hole!=='boolean'||l.open||!Array.isArray(l.points)||l.points.length<3||l.points.length>15000)throw Error('工程轮廓未闭合或格式无效。');
  total+=l.points.length;if(total>200000)throw Error('工程轮廓顶点过多。');
  for(const v of l.points)if(!Array.isArray(v)||v.length!==2||v.some(n=>!Number.isFinite(n)||Math.abs(n)>1000000))throw Error('工程顶点坐标无效。');
  if(l.curves!==undefined){
   if(!Array.isArray(l.curves)||l.curves.length>15000)throw Error('工程曲线数量无效。');
   for(const c of l.curves)if(!['line','arc'].includes(c.kind)||!Array.isArray(c.start)||!Array.isArray(c.end)||c.start.length!==2||c.end.length!==2||[...c.start,...c.end,...(c.center||[])].some(n=>!Number.isFinite(n))||(c.kind==='arc'&&!Number.isFinite(c.sweep)))throw Error('工程曲线参数无效。');
  }
 }
 return p;
}
function validateImage(p,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>40000000)throw Error('工程原图尺寸无效。');
 const s=p.settings||{},v=['cropX','cropY','cropW','cropH'].map(k=>Number(s[k]));
 if(v.some(n=>!Number.isInteger(n))||v[0]<0||v[1]<0||v[2]<1||v[3]<1||v[0]+v[2]>width||v[1]+v[3]>height)throw Error('工程裁切范围超出原图。');
 const max=Number(s.resolution);
 if(![512,1024,2048].includes(max))throw Error('工程处理分辨率无效。');
 const scale=Math.min(1,max/Math.max(v[2],v[3]));
 if(p.processing[0]!==Math.max(1,Math.round(v[2]*scale))||p.processing[1]!==Math.max(1,Math.round(v[3]*scale)))throw Error('工程处理分辨率与裁切设置不一致。');
 if(!['image','pattern'].includes(s.reference)||!['center','corner'].includes(s.origin))throw Error('工程尺寸设置无效。');
 for(const k of ['width','height'])if(!(Number(s[k])>=.000001&&Number(s[k])<=1000000))throw Error('工程实际尺寸无效。');
 validateSettings(s);
 return p;
}
const settingsOptions={
 polarity:['dark','light'],boundaryMode:['unified-region','region','stroke-center'],materialMode:['gray','color'],resolution:['512','1024','2048'],
 vectorMode:['ransac','potrace','marching','sdf','cadsvg','hybrid','fit','exact'],fitTolerance:['0.8','1.25','1.5','2'],
 symmetryMode:['auto','observe','off'],reference:['image','pattern'],origin:['center','corner'],entity:['LWPOLYLINE','LINE'],
 dimensionStep:['1','0.1','0.01','0.001','0.0001','0.00001','0.000001'],
 codeKind:['pypssfss','dxf','step'],codeGrid:['32','64','128','256','512'],dimensionMode:['selected','all','none']
};
const settingsNumbers={cropX:[0,40000000,true],cropY:[0,40000000,true],cropW:[1,40000000,true],cropH:[1,40000000,true],
 threshold:[0,255,true],drawingStrokeWidth:[1,20,false],colorTolerance:[0,255,true],minPixels:[1,1000000,true],
 sdfSmoothing:[0,70,true],symmetryThreshold:[85,99,true],width:[.000001,1000000,false],height:[.000001,1000000,false],
 qaThreshold:[.000001,1000000,false],calLength:[.000001,1000000,false],stepThickness:[.001,1000,false]};
const settingsBooleans=['lock','guide'];
function validateSettings(s){
 for(const [key,value] of Object.entries(s)){
  if(Object.prototype.hasOwnProperty.call(settingsOptions,key)){if(!settingsOptions[key].includes(String(value)))throw Error('工程设置选项无效：'+key);}
  else if(Object.prototype.hasOwnProperty.call(settingsNumbers,key)){const [min,max,integer]=settingsNumbers[key],n=Number(value);if(!['string','number'].includes(typeof value)||value===''||!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error('工程设置数值无效：'+key);}
  else if(settingsBooleans.includes(key)){if(typeof value!=='boolean')throw Error('工程开关设置无效：'+key);}
  else if(key==='metalColor'){if(typeof value!=='string'||!/^#[0-9a-fA-F]{6}$/.test(value))throw Error('工程取色值无效。');}
  else throw Error('工程包含未知设置：'+key);
 }
}
function reconcile(p,result,core,advanced,redraw){
 if(p.processing[0]!==result.w||p.processing[1]!==result.h)throw Error('处理分辨率变化');
 const loops=core.cloneLoops(p.loops);
 if(!loops.length||loops.some(l=>l.open||l.points.length<3||l.points.length>15000)||!core.checkPixelOverrides(loops,result))throw Error('轮廓不满足闭合或清理约束');
 const mask=advanced.rasterize(loops,result.w,result.h);
 if(!mask||String(advanced.maskTopology(mask,result.w,result.h))!==String(advanced.maskTopology(result.mask,result.w,result.h)))throw Error('金属连通或孔洞数量与当前识别不符');
 return {...result,loops,bounds:redraw.bounds(loops),redraw:p.redraw};
}
const api={validate,validateImage,validateSettings,reconcile};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FSSProject=api;
})(typeof self!=='undefined'?self:globalThis);
