#!/usr/bin/env python3
"""Read-only local bridge to public SCRI menus. No student data or credentials."""
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo
import json, re, threading, time

HOST, PORT = '127.0.0.1', 8765
SOURCE = 'https://app.scri.hr/dnevnimeni/'
RESTAURANTS = {41:'Restoran Index',42:'Restoran Kampus',43:'Restoran Mini',44:'Bistro Mul',45:'Bistro Pravri',46:'Bistro Riteh',47:'Bistro Pomorac'}
DATE_RE = re.compile(r'PONUDA\s+NA\s+DAN\s+(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})', re.I)
MEAL_RE = re.compile(r'\b(RUČAK|VEČERA|DORUČAK)\b', re.I)
BREAKS = {'p','div','br','li','ul','ol','h1','h2','h3','h4','h5','h6'}
TTL = 900
FAIL_TTL = 60
CACHE = {}
LOCKS = {i:threading.Lock() for i in RESTAURANTS}

class TextOnly(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.parts=[]; self.ignore=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'): self.ignore+=1
        elif not self.ignore and tag in BREAKS: self.parts.append('\n')
    def handle_endtag(self,tag):
        if tag in ('script','style'): self.ignore=max(0,self.ignore-1)
        elif not self.ignore and tag in BREAKS: self.parts.append('\n')
    def handle_data(self,data):
        if not self.ignore: self.parts.append(data)

def clean_lines(value):
    value=unescape(value)
    if re.search(r'<\s*/?\s*(?:p|span|div|br|li|strong|b|em|ul|ol)\b',value,re.I):
        p=TextOnly(); p.feed(value); p.close(); value=''.join(p.parts)
    return [s for l in value.splitlines() if (s:=' '.join(l.split()))]

def context(text):
    matches=list(DATE_RE.finditer(text))
    if not matches: return None
    m=matches[-1]; meals=list(MEAL_RE.finditer(text[m.end():]))
    if not meals: return None
    try: day=datetime(int(m[3]),int(m[2]),int(m[1])).date().isoformat()
    except ValueError: return None
    return day,meals[-1][1].upper()

class MenuParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out=[]; self.tables=[]; self.depth=0; self.ignore=0; self.rows=[]; self.row=None; self.cell=None; self.ctx=None
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','template'): self.ignore+=1; return
        if self.ignore: return
        if tag=='table':
            if not self.depth:
                self.rows=[]; self.ctx=context(' '.join(self.out)); self.row=None; self.cell=None
            self.depth+=1; return
        if self.depth==1:
            if tag=='tr': self.row=[]
            elif tag in ('td','th') and self.row is not None: self.cell=[]
            elif self.cell is not None and tag in BREAKS: self.cell.append('\n')
    def handle_endtag(self,tag):
        if tag in ('script','style','template'): self.ignore=max(0,self.ignore-1); return
        if self.ignore: return
        if self.depth==1:
            if tag in ('td','th') and self.cell is not None and self.row is not None:
                self.row.append(clean_lines(''.join(self.cell))); self.cell=None
            elif tag=='tr' and self.row is not None:
                self.rows.append(self.row); self.row=None
            elif self.cell is not None and tag in BREAKS: self.cell.append('\n')
        if tag=='table' and self.depth:
            self.depth-=1
            if not self.depth: self.tables.append((self.ctx,self.rows)); self.cell=None; self.row=None
    def handle_data(self,data):
        if self.ignore: return
        if self.depth and self.cell is not None: self.cell.append(data)
        elif not self.depth and data.strip(): self.out.append(data.strip())

def parse_menu(raw):
    p=MenuParser(); p.feed(raw); p.close()
    sections={}
    for ctx,rows in p.tables:
        if not ctx: continue
        # Accept the source's named columns rather than unrelated tables.
        found_header=False; entries=[]
        for row in rows:
            if len(row)<2: continue
            name=' '.join(row[0]); desc=row[1]
            if name.casefold()=='naziv' and ' '.join(desc).casefold()=='opis': found_header=True; continue
            if found_header and name and desc:
                entries.append({'name':name[:120],'items':[x[:400] for x in desc[:50]]})
        if entries: sections.setdefault(ctx,[]).extend(entries)
    # The source also explicitly states when a meal has not been published.
    text=' '.join(p.out)
    dates=list(DATE_RE.finditer(text))
    for i,m in enumerate(dates):
        chunk=text[m.start():dates[i+1].start() if i+1<len(dates) else len(text)]
        c=context(chunk)
        if c and re.search(r'meniji\s+za\s+ovaj\s+dan\s+još\s+nisu\s+kreirani',chunk,re.I): sections.setdefault(c,[])
    if not sections: raise ValueError('Unrecognized SCRI menu layout or unpublished response')
    return [{'date':day,'meal':meal,'entries':entries} for (day,meal),entries in sorted(sections.items(),key=lambda x:(x[0][0],{'DORUČAK':0,'RUČAK':1,'VEČERA':2}.get(x[0][1],3)))]

def retrieve(i):
    with LOCKS[i]:
        old=CACHE.get(i); now=time.monotonic()
        if old and now-old[0] < (FAIL_TTL if old[1].get('error') else TTL): return old[1]
        try:
            req=Request(SOURCE+str(i),headers={'User-Agent':'DomApp-MenuPrototype/1.0','Accept':'text/html','Accept-Language':'hr'})
            with urlopen(req, timeout=12) as res:
                final=urlparse(res.geturl())
                if final.scheme!='https' or final.hostname!='app.scri.hr': raise ValueError('Unexpected source redirect')
                raw=res.read(2_000_001)
                if len(raw)>2_000_000: raise ValueError('Response too large')
                html=raw.decode(res.headers.get_content_charset() or 'utf-8',errors='replace')
            data={'id':i,'name':RESTAURANTS[i],'source':SOURCE+str(i),'fetched_at':datetime.now(ZoneInfo('Europe/Zagreb')).isoformat(),'sections':parse_menu(html),'error':False}
        except Exception as e:
            print('SCRI:',i,type(e).__name__,str(e)[:160],flush=True)
            if old and old[1].get('sections'): data={**old[1],'error':True}
            else: data={'id':i,'name':RESTAURANTS[i],'source':SOURCE+str(i),'fetched_at':None,'sections':[],'error':True}
        CACHE[i]=(time.monotonic(),data)
        return data

class Handler(BaseHTTPRequestHandler):
    @staticmethod
    def allowed_origin(origin):
        return bool(re.fullmatch(r'http://(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d{1,5})?',origin))
    def do_OPTIONS(self):
        origin=self.headers.get('Origin','')
        if urlparse(self.path).path!='/api/menu' or not self.allowed_origin(origin): self.send_error(403); return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Access-Control-Allow-Methods','GET, OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network','true')
        self.send_header('Vary','Origin'); self.end_headers()
    def do_GET(self):
        url=urlparse(self.path); origin=self.headers.get('Origin','')
        # Only local development frontends may read this loopback service.
        allowed=self.allowed_origin(origin)
        if origin and not allowed: self.send_error(403); return
        if url.path!='/api/menu': self.send_error(404); return
        ids=parse_qs(url.query).get('id',[])
        if len(ids)!=1 or not ids[0].isdigit() or int(ids[0]) not in RESTAURANTS: self.send_error(400); return
        data=retrieve(int(ids[0])); payload=json.dumps(data,ensure_ascii=False).encode('utf-8')
        self.send_response(200)
        if allowed: self.send_header('Access-Control-Allow-Origin',origin)
        self.send_header('Vary','Origin'); self.send_header('Cache-Control','no-store'); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Content-Length',str(len(payload))); self.end_headers(); self.wfile.write(payload)

if __name__=='__main__':
    print(f'Dom App | Menza servis: http://{HOST}:{PORT}/api/menu?id=42\nOstavi ovaj terminal otvoren dok testiras aplikaciju. Ctrl+C za izlaz.',flush=True)
    try: ThreadingHTTPServer((HOST,PORT),Handler).serve_forever()
    except KeyboardInterrupt: pass
