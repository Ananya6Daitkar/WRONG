import {build} from 'esbuild';
import {copyFileSync} from 'node:fs';
for(const [from,to] of Object.entries({
 '@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2':'inter.woff2',
 '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2':'plex.woff2',
 '@fontsource-variable/inter-tight/LICENSE':'OFL-Inter.txt',
 '@fontsource/ibm-plex-mono/LICENSE':'OFL-Plex.txt'
}))copyFileSync('node_modules/'+from,'app/story/'+to);
await build({entryPoints:['src/story.jsx'],bundle:true,minify:true,jsx:'automatic',target:['es2020'],outfile:'app/story/launch.js',legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}});
import {compile} from 'tailwindcss';
import {readFileSync,writeFileSync} from 'node:fs';
const compiler=await compile('@theme {--spacing: .25rem;} @tailwind utilities;');
const utilities=compiler.build(['flex','grid','flex-wrap','inline-flex','items-center','grid-cols-2','justify-between','gap-2','gap-3','gap-4','gap-5']);
writeFileSync('app/story/launch.css',utilities+'\n'+readFileSync('src/style.css','utf8')+'\n'+readFileSync('src/responsive.css','utf8'));
