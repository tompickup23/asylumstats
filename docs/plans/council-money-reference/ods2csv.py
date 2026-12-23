import sys,zipfile,csv,os,re
import xml.etree.ElementTree as ET
T='{urn:oasis:names:tc:opendocument:xmlns:table:1.0}'; X='{urn:oasis:names:tc:opendocument:xmlns:text:1.0}'; O='{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'
src,outdir=sys.argv[1],sys.argv[2]
z=zipfile.ZipFile(src); f=z.open('content.xml')
w=None;fh=None;name=None;n=0
def celltext(c):
    v=c.get(O+'value')
    if v is not None and c.get(O+'value-type') in('float','currency','percentage'): return v
    return ' '.join(''.join(p.itertext()) for p in c.iter(X+'p'))
for ev,el in ET.iterparse(f,events=('start','end')):
    if ev=='start' and el.tag==T+'table':
        name=el.get(T+'name'); fn=re.sub(r'[^A-Za-z0-9_-]+','_',name)[:60]
        fh=open(os.path.join(outdir,fn+'.csv'),'w',newline=''); w=csv.writer(fh); n=0
    elif ev=='end' and el.tag==T+'table-row':
        row=[]
        for c in el:
            if c.tag not in (T+'table-cell',T+'covered-table-cell'): continue
            rep=int(c.get(T+'number-columns-repeated','1')); t=celltext(c)
            if rep>50 and t=='': rep=1
            row+= [t]*rep
        while row and row[-1]=='': row.pop()
        rr=int(el.get(T+'number-rows-repeated','1'))
        if row and w:
            for _ in range(min(rr,3)): w.writerow(row); n+=1
        el.clear()
    elif ev=='end' and el.tag==T+'table':
        fh.close(); print(name,n,file=sys.stderr); el.clear()
