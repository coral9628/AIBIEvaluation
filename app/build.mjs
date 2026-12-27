import {build} from 'esbuild'
import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('public',{recursive:true})
await build({entryPoints:['client/app.ts'],bundle:true,format:'iife',minify:true,target:'es2021',outfile:'public/app.js',alias:{vue:'vue/dist/vue.esm-bundler.js'},define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',__VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'}})
for(const s of ['index.html','app.css'])copyFileSync('client/'+s,'public/'+s)
