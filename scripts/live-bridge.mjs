import { spawn } from 'node:child_process';
import { createServer, request as forward } from 'node:http';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const workdir=fileURLToPath(new URL('../',import.meta.url));
const runtime=fileURLToPath(new URL('../backend/runtime.py',import.meta.url));
const actions=new Set(['health','transfer_health','phase_two','open','image','ready','status','prepare','commit','seal','test','save','restore','close']);

export function createRPC(executable,{timeout=45000}={}){
  const processHandle=spawn(executable,['-u',runtime],{cwd:workdir,stdio:['pipe','pipe','inherit'],
    env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
  const lines=createInterface({input:processHandle.stdout});
  const waiting=new Map();
  const completed=new Promise(resolve=>processHandle.once('close',resolve));
  let id=0,stopped=null;
  function fail(error){
    stopped=error;
    for(const item of waiting.values())item.finish(error);
  }
  lines.on('line',line=>{
    try{
      const data=JSON.parse(line),item=waiting.get(data.id);
      item?.finish(data.error?new Error(data.error):null,data.result);
    }catch(err){fail(err);}
  });
  processHandle.once('error',fail);
  processHandle.stdin.on('error',fail);
  processHandle.once('exit',code=>fail(new Error('PyTorch CPU süreci kapandı ('+code+').')));
  function call(args,{signal,timeoutMs=timeout}={}){
    if(stopped)return Promise.reject(stopped);
    if(signal?.aborted)return Promise.reject(new Error('Canlı istek iptal edildi.'));
    const requestId=++id;
    return new Promise((resolve,reject)=>{
      const abort=()=>finish(new Error('Canlı istek iptal edildi.'));
      const timer=setTimeout(()=>finish(new Error('PyTorch yanıtı zaman aşımına uğradı.')),timeoutMs);
      function finish(error,result){
        clearTimeout(timer);signal?.removeEventListener('abort',abort);waiting.delete(requestId);
        if(error)reject(error);else resolve(result);
      }
      waiting.set(requestId,{finish});
      signal?.addEventListener('abort',abort,{once:true});
      processHandle.stdin.write(JSON.stringify({id:requestId,args})+'\n',error=>{if(error)finish(error);});
    });
  }
  function close(){
    fail(new Error('Canlı köprü kapandı.'));
    lines.close();
    processHandle.stdin.end();
    return completed;
  }
  return {call,close};
}

function reply(response,code,data){
  if(response.destroyed)return;
  response.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  response.end(JSON.stringify(data));
}

export function createGateway(rpc,sceniePort){
  return createServer(async (req,res)=>{
    if(req.url!=='/simlearn-api'){
      const upstream=forward({host:'127.0.0.1',port:sceniePort,path:req.url,method:req.method,headers:req.headers},
        answer=>{res.writeHead(answer.statusCode,answer.headers);answer.pipe(res);});
      upstream.on('error',()=>reply(res,503,{error:'Scenie başlatılıyor.'}));
      req.on('aborted',()=>upstream.destroy());
      req.pipe(upstream);
      return;
    }
    const origin=req.headers.origin;
    if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json')||
      (origin&&!['http://'+req.headers.host,'https://'+req.headers.host].includes(origin))){
      reply(res,405,{error:'Canlı köprü aynı-origin JSON POST bekler.'});return;
    }
    const controller=new AbortController();
    res.on('close',()=>{if(!res.writableEnded)controller.abort();});
    try{
      let total=0;
      const chunks=[];
      for await (const chunk of req){
        total+=chunk.length;
        if(total>256*1024*1024){reply(res,413,{error:'Canlı isteğin boyutu 256 MiB sınırını aştı.'});return;}
        chunks.push(chunk);
      }
      const args=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!actions.has(args?.action)){reply(res,400,{error:'Bilinmeyen canlı işlem.'});return;}
      const result=await rpc.call(args,{signal:controller.signal});
      reply(res,200,{result});
    }catch(error){reply(res,400,{error:error.message});}
  });
}
