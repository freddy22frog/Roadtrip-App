// The emulator's way out: passes everything to the session's proxy, except the free map place servers,
// so testing never uses up their shared limit.
const net=require('net');const up=new URL(process.env.HTTPS_PROXY);
net.createServer(c=>{c.once('data',d=>{const l=d.toString('latin1').split('\r\n')[0];if(/overpass/.test(l))return c.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
 const s=net.connect(+up.port,up.hostname,()=>{s.write(d);c.pipe(s).pipe(c)});s.on('error',()=>c.destroy())});c.on('error',()=>{})}).listen(18080,'127.0.0.1');
