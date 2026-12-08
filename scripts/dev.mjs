import {spawn} from 'node:child_process';
const env={...process.env};
// The managed preview forwards a distinct, fixed loopback origin. Production is unchanged.
if(env.SITES_MANAGED_LINUX_CONTAINER==='1') env.PULSO_CORS_ORIGIN=[env.PULSO_CORS_ORIGIN,'http://127.0.0.1:4173'].filter(Boolean).join(',');
const backend=spawn(process.execPath,['server/index.mjs'],{stdio:'inherit',env});
const frontend=spawn(process.execPath,['node_modules/vite/bin/vite.js',...process.argv.slice(2)],{stdio:'inherit'});
let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;backend.kill('SIGTERM');frontend.kill('SIGTERM');process.exit(code);}
backend.on('exit',code=>stop(code || 0));frontend.on('exit',code=>stop(code || 0));
process.on('SIGTERM',()=>stop());process.on('SIGINT',()=>stop());
