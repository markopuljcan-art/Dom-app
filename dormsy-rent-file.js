/* Dormsy 2.9.0.3 · Shared private PDF verification for staff drafts and student copies. */
(()=>{
 'use strict';
 const project=window.DOM_AUTH_CONFIG?.url,apiKey=window.DOM_AUTH_CONFIG?.key;
 const pathPattern=/^igk\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.pdf$/;
 const validPath=(path,id)=>typeof path==='string'&&pathPattern.test(path)&&path==='igk/'+id+'.pdf';
 const fail=code=>{throw new Error(code);};
 // Never echo server messages, object names, tokens or response bodies to the UI.
 const codes=new Map();
 for(const [tag,names] of Object.entries({
  NO_SUCH_BUCKET:['NoSuchBucket','BucketNotFound','Bucket not found'],
  NO_SUCH_KEY:['NoSuchKey','ObjectNotFound','Object not found','The resource was not found'],
  BAD_TOKEN:['InvalidJWT','JWT expired','JWT malformed','InvalidToken','ExpiredToken','Invalid JWT'],
  NO_ACCESS:['AccessDenied','Unauthorized','Forbidden','Permission denied','Not authorized'],
  BAD_KEY:['InvalidKey','Invalid key'],BAD_BUCKET:['InvalidBucketName'],
  BAD_REQUEST:['InvalidRequest','InvalidParameter','InvalidInput'],
  DB_ERROR:['DatabaseError','DatabaseTimeout'],BACKEND:['InternalError','S3Error','TenantNotFound'],
  BUSY:['SlowDown','TooManyRequests'],MISSING:['not_found','not found','NotFound'],
  API_KEY:['Invalid API key','No API key found in request']
 })){
  for(const name of names)codes.set(name.toLowerCase(),tag);
 }
 async function boundedBody(response,limit){
  if(!response.body)return new Uint8Array();
  const stream=response.body.getReader(),blocks=[];
  let size=0;
  try{
   for(;;){
    const {value,done}=await stream.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit){void stream.cancel().catch(()=>{});return null;}
    blocks.push(value);
   }
  }finally{stream.releaseLock();}
  const bytes=new Uint8Array(size);
  let pos=0;
  for(const block of blocks){bytes.set(block,pos);pos+=block.byteLength;}
  return bytes;
 }
 function httpFailure(status,body){
  let code='PDF_HTTP_'+status;
  try{
   const detail=JSON.parse(new TextDecoder().decode(body));
   const nested=String(detail.statusCode||detail.status||'');
   if(/^[45]\d{2}$/.test(nested)&&nested!==String(status))code+='_'+nested;
   const lookup=v=>typeof v==='string'?codes.get(v.trim().toLowerCase()):null;
   const kind=lookup(detail.code)||lookup(detail.message)||lookup(detail.error);
   if(kind)code+='_'+kind;
  }catch{}
  return code;
 }
 async function download({client,uid,file,active,timed}){
  if(!validPath(file.path,file.id))fail('PDF_META');
  if(typeof project!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(project)||!apiKey)fail('PDF_CONFIG');
  const url=new URL('/storage/v1/object/authenticated/dormsy-igk-rent/'+file.path,project);
  if(!uid||!await active())fail('PDF_SESSION');
  let session;
  try{
   const r=await timed(()=>client.auth.getSession(),12000);
   if(!r.error)session=r.data?.session;
  }catch{fail('PDF_SESSION');}
  if(!session?.access_token||session.user?.id!==uid||!await active())fail('PDF_SESSION');
  // Use only the configured project. Never put tokens in URLs or follow redirects.
  const controller=new AbortController();
  let response,bytes;
  try{
   await timed(async()=>{
    response=await fetch(url.href,{
     method:'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
     headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token},signal:controller.signal
    });
    bytes=await boundedBody(response,response.status===200?5242880:16384);
   },45000,()=>controller.abort());
  }catch{fail(controller.signal.aborted?'PDF_TIMEOUT':'PDF_NETWORK');}
  if(!await active())fail('PDF_SESSION');
  if(response.status!==200)fail(httpFailure(response.status,bytes));
  if(!bytes||bytes.byteLength<100)fail('PDF_LENGTH');
  return bytes;
 }
 function checkHeader(bytes){
  if(String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')fail('PDF_HEADER');
 }
 // Draft history does not include the original hash. This check is read-only and
 // deliberately returns no file. A successful check never authorizes publication.
 async function probe({client,uid,id,active,timed}){
  const file={id,path:'igk/'+id+'.pdf'};
  checkHeader(await download({client,uid,file,active,timed}));
  return true;
 }
 async function read({client,uid,file,active,timed}){
  if(!Number.isSafeInteger(file.bytes)||file.bytes<100||file.bytes>5242880||
      typeof file.digest!=='string'||!/^[a-f0-9]{64}$/.test(file.digest))fail('PDF_META');
  const bytes=await download({client,uid,file,active,timed});
  if(bytes.byteLength!==file.bytes)fail('PDF_LENGTH');
  checkHeader(bytes);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==file.digest)fail('PDF_MISMATCH');
  if(!await active())fail('PDF_SESSION');
  return bytes;
 }
 function explain(error,L){
  const code=error?.message;
  let label;
  switch(code){
   case 'PDF_CONFIG': case 'PDF_META':
    label=L('Provjeri postavke i podatke računa.','Check configuration and invoice details.');break;
   case 'PDF_SESSION': case 'PDF_HTTP_401':
    label=L('Provjeri prijavu pa pokušaj ponovno.','Check your session and try again.');break;
   case 'PDF_TIMEOUT': case 'PDF_NETWORK':
    label=L('Preuzimanje je prekinuto. Provjeri vezu.','Download interrupted. Check your connection.');break;
   case 'PDF_LENGTH':
    label=L('Veličina spremljenog PDF-a ne odgovara izvorniku.','The stored PDF size differs from the original.');break;
   case 'PDF_HEADER':
    label=L('Preuzeta datoteka nema PDF zaglavlje.','The downloaded file has no PDF header.');break;
   case 'PDF_MISMATCH':
    label=L('Sadržaj preuzetog PDF-a razlikuje se od izvornika.','The downloaded PDF differs from the original.');break;
   default:
    if(!/^PDF_HTTP_\d{3}(?:_[45]\d{2})?(?:_[A-Z_]{1,24})?$/.test(code))return '';
    if(/_BAD_TOKEN$|_401\b/.test(code))label=L('Provjeri prijavu.','Check your session.');
    else if(/_NO_ACCESS$|_403\b/.test(code))label=L('Spremište je odbilo pristup.','Storage denied access.');
    else if(/_NO_SUCH_BUCKET$/.test(code))label=L('Spremište računa nije dostupno.','Invoice bucket unavailable.');
    else if(/_NO_SUCH_KEY$|_MISSING$|_404\b/.test(code))label=L('PDF nije pronađen ili je pristup ograničen.','PDF missing or access restricted.');
    else label=L('Spremište nije vratilo PDF.','Storage did not return the PDF.');
  }
  return label+' ['+code+']';
 }
 window.DormsyRentFile=Object.freeze({read,probe,explain,validPath});
})();
