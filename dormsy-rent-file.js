/* Dormsy 2.9.0.2 · Shared private PDF verification for staff drafts and student copies. */
(()=>{
 'use strict';
 const project=window.DOM_AUTH_CONFIG?.url,apiKey=window.DOM_AUTH_CONFIG?.key;
 const pathPattern=/^igk\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.pdf$/;
 const validPath=(path,id)=>typeof path==='string'&&pathPattern.test(path)&&path==='igk/'+id+'.pdf';
 const fail=code=>{throw new Error(code);};
 async function read({client,uid,file,active,timed}){
  if(!validPath(file.path,file.id)||!Number.isSafeInteger(file.bytes)||file.bytes<100||file.bytes>5242880||
      typeof file.digest!=='string'||!/^[a-f0-9]{64}$/.test(file.digest))fail('PDF_META');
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
  let response,buf;
  try{
   await timed(async()=>{
    response=await fetch(url.href,{
     method:'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
     headers:{apikey:apiKey,Authorization:'Bearer '+session.access_token},signal:controller.signal
    });
    if(response.status!==200){controller.abort();return;}
    if(Number(response.headers.get('content-length'))>5242880&&!response.headers.has('content-encoding')){
     controller.abort();return;
    }
    buf=await response.arrayBuffer();
   },45000,()=>controller.abort());
  }catch{fail(controller.signal.aborted?'PDF_TIMEOUT':'PDF_NETWORK');}
  if(response.status!==200)fail('PDF_HTTP_'+response.status);
  if(!await active())fail('PDF_SESSION');
  if(buf?.byteLength!==file.bytes)fail('PDF_LENGTH');
  const bytes=new Uint8Array(buf);
  if(String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')fail('PDF_HEADER');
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
    if(!/^PDF_HTTP_\d{3}$/.test(code))return '';
    label=L('Spremište nije vratilo PDF. Provjeri pristup i dostupnost računa.','Storage did not return the PDF. Check access and invoice availability.');
  }
  return label+' ['+code+']';
 }
 window.DormsyRentFile=Object.freeze({read,explain,validPath});
})();
