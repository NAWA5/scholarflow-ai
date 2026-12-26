import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import handler from '../netlify/functions/gemini.js'
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.txt':'text/plain'}
const port=Number(process.env.PORT || 8888)
createServer(async (req,res)=>{
  try {
    const path=req.url.split('?')[0]
    if(path==='/.netlify/functions/gemini'){
      const {method,headers}=req
      const response=await handler(new Request('http://localhost'+path,{method,headers,...(method==='POST'?{body:req,duplex:'half'}:{})}))
      res.writeHead(response.status,Object.fromEntries(response.headers))
      return res.end(Buffer.from(await response.arrayBuffer()))
    }
    const file=path==='/'?'/index.html':path
    if(!/^\/(assets\/)?[\w.-]+$/.test(file) || !types[extname(file)]) return res.writeHead(404).end()
    const data=await readFile('dist'+file)
    res.setHeader('Content-Type',types[extname(file)])
    res.end(data)
  }catch(e){res.writeHead(e.code==='ENOENT'?404:500).end()}
}).listen(port,'127.0.0.1',()=>console.log('ScholarFlow listening on port '+port))
