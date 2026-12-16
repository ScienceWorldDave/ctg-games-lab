const port=Number(process.argv[2]??8080);
try {
  const response=await fetch('http://127.0.0.1:'+port+'/__ctg/stop',{
    method:'POST',
    headers:{'X-CTG-Command':'stop'},
    signal:AbortSignal.timeout(5000)
  });
  if(!response.ok)throw Error('This server does not support the Stop launcher. Use Ctrl+C in its server window.');
  console.log((await response.text()).trim());
} catch(error) {
  if(error.cause?.code==='ECONNREFUSED'){
    console.log('The CTG gallery server is already stopped.');
  } else {
    console.error(error.message);
    process.exitCode=1;
  }
}
