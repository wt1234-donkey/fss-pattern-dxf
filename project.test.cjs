const assert=require('node:assert/strict');
const {validate}=require('./project.js');
const sourcePng='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/BlcAAAAASUVORK5CYII=';
const p={format:'fss-pattern-lab-project',version:2,imageName:'ring',sourcePng,svgText:null,settings:{width:'20',height:'20'},cleanup:{version:1,enabled:true,operations:[]},processing:[100,100],loops:[{hole:false,points:[[0,0],[100,0],[100,100],[0,100]]},{hole:true,points:[[20,20],[20,80],[80,80],[80,20]]}],redraw:null};
assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),p);
for(const [field,value] of [['version',3],['sourcePng','data:text/html;base64,QQ=='],['processing',[5000,1]],['loops',[{hole:false,open:true,points:[[0,0],[1,0],[0,1]]}]]])assert.throws(()=>validate({...p,[field]:value}));
assert.throws(()=>validate({...p,loops:[{hole:false,points:[[0,0],[Infinity,0],[0,1]]}]}),/顶点/);
console.log('Project schema, cleanup, source type and final geometry validation passed');
