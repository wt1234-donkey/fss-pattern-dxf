/* Validate untrusted, locally imported project data before changing the workspace. */
(function(root){
'use strict';
function validate(p){
 if(!p||p.format!=='fss-pattern-lab-project'||p.version!==2)throw Error('工程格式或版本不支持。');
 if(typeof p.sourcePng!=='string'||p.sourcePng.length>140000000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.sourcePng))throw Error('工程原图不是有效 PNG 数据。');
 if(p.svgText!==null&&p.svgText!==undefined&&(typeof p.svgText!=='string'||p.svgText.length>3000000))throw Error('工程 SVG 过大或无效。');
 if(!p.settings||typeof p.settings!=='object'||Array.isArray(p.settings))throw Error('工程设置无效。');
 if(!p.cleanup||p.cleanup.version!==1||!Array.isArray(p.cleanup.operations)||p.cleanup.operations.length>10000)throw Error('工程清理记录无效。');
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
const api={validate};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FSSProject=api;
})(typeof self!=='undefined'?self:globalThis);
