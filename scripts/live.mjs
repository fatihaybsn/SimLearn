import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createGateway,createRPC } from './live-bridge.mjs';

const port=Number(process.env.SIMLEARN_PORT??'3471');
if(!Number.isInteger(port)||port<1||port>65535)throw new RangeError('SIMLEARN_PORT 1–65535 aralığında olmalı.');
const pool=createServer().listen(0,'127.0.0.1');
await once(pool,'listening');
const internal=pool.address().port;
await new Promise(resolve=>pool.close(resolve));
const scenie=fileURLToPath(new URL('./scenie.mjs',import.meta.url));
const child=spawn(process.execPath,[scenie,'show','scenes/simlearn-cnn','--no-open'],{
  stdio:'inherit',env:{...process.env,SIMLEARN_PORT:String(internal)},
});
const rpc=createRPC(process.env.SIMLEARN_PYTHON??'python3');
const gateway=createGateway(rpc,internal);
gateway.listen(port,'127.0.0.1');
let stopping=false;
async function stop(code=0){
  if(stopping)return;
  stopping=true;
  gateway.close();
  gateway.closeAllConnections();
  child.kill('SIGTERM');
  await rpc.close();
  process.exitCode=code;
}
gateway.on('error',error=>{console.error(error.message);void stop(1);});
child.once('exit',code=>void stop(code??0));
process.on('SIGINT',()=>void stop());
process.on('SIGTERM',()=>void stop());
await once(gateway,'listening');
console.log('SimLearn CPU · http://127.0.0.1:'+port+'/?scene=simlearn-cnn&mode=live');
