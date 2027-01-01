import fs from 'node:fs';
const read=f=>fs.readFileSync('app/'+f,'utf8');
const matrix='export const matrix='+read('examples/rescue-matrix.json')+';';
fs.writeFileSync('app/rescue-matrix.js',matrix);
const code=[matrix,read('rescue.js'),read('rescue-ui.js')].join('\n').replace(/^import .*;$/gm,'').replace(/^export /gm,'');
new Function(code);
const page=read('rescue.html')
.replace('<link rel="stylesheet" href="rescue.css">',()=>'<style>'+read('rescue.css')+'</style>')
.replace('class="buttons" id="service"','style="display:none" id="service"')
.replace('<script type="module" src="rescue-ui.js"></script>',()=>'<script>\n(()=>{\n'+code+'\n})();\n</script>');
fs.writeFileSync(process.argv[2]||'WrongGate-Rehearsal.html',page);
console.log('Offline demonstration ready. '+page.length+' characters.');
