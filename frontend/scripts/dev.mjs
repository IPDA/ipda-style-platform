import {spawn} from 'node:child_process';
process.env.PORT='8787';
const api=spawn(process.execPath,['--env-file-if-exists=.env','server.mjs'],{stdio:'inherit',env:process.env});
const vite=spawn(process.execPath,['node_modules/vite/bin/vite.js'],{stdio:'inherit'});
function close(){api.kill();vite.kill();}
process.on('SIGINT',close);process.on('SIGTERM',close);
api.on('exit',()=>vite.kill());vite.on('exit',()=>api.kill());
