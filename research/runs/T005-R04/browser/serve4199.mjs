import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const port=Number(process.argv[2]??4199)
const page=readFileSync('dist/Case.html')
createServer((req,res)=>{
 const url=new URL(req.url??'/','http://127.0.0.1')
 if(url.pathname==='/favicon.ico')return res.writeHead(204).end()
 if(!['/','/Case.html'].includes(url.pathname))return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(page)
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
