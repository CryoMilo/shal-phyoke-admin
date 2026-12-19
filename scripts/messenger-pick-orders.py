# Splits exported Messenger chats into orders (each ends at the shop's "ORDER DETAILS" receipt, which is the right answer),
# keeps one per customer, each basket at most twice and at most 15 orders at ฿20 delivery, and saves the 100 most varied.
# Usage: python3 -I scripts/messenger-pick-orders.py exports/messenger-<date>-21d.json exports/messenger-100-orders.json
import json,sys,re,collections
src,dst=sys.argv[1],sys.argv[2]
ch=json.load(open(src))['chats']
NOISE=re.compile(r'^(Messenger automatically|Auto-label|Lead stage|Scan$|Track my current)')
def truth(t):
    items=[]
    body=t.split('Subtotal:')[0]
    for blk in re.split(r'\n\s*\d+\.\s+(?=\*)',body)[1:]:
        q=re.search(r'(\d+)\s*x\s*฿([\d.]+)',blk)
        if not q: continue
        lines=[l.strip() for l in blk.split('\n') if l.strip()]
        name=lines[0].strip('* ').strip()
        eng=next((l[1:-1] for l in lines[1:] if l.startswith('(') and l.endswith(')')),'')
        note=[l for l in lines[1:] if not (l.startswith('(') and l.endswith(')')) and not re.search(r'\d+\s*x\s*฿',l) and not l.startswith('-')]
        items.append({'name':name,'english':eng,'qty':int(q[1]),'price':float(q[2]),'note':' '.join(note) or None})
    typ=re.search(r'Type:\*\s*(\w+)',t); fee=re.search(r'Delivery Fee: \+฿([\d.]+)',t); tot=re.search(r'TOTAL: ฿([\d.]+)',t); dis=re.search(r'Discount: -฿([\d.]+)',t)
    return {'discount':float(dis[1]) if dis else 0,'type':typ[1].lower() if typ else None,'items':items,'fee':float(fee[1]) if fee else 0,'total':float(tot[1]) if tot else None}
eps=[]
for ci,c in enumerate(ch):
    turns=[]
    for m in c['messages']:
        if m['role']=='shop' and m['text'].startswith('📦 *ORDER DETAILS*'):
            cust=[x for x in turns if x['role']=='customer']
            typed=' '.join(x['text'] for x in cust if x['text'] and not x['text'].startswith('['))
            if typed.strip():
                eps.append({'customer':c['customer'] or f'chat{ci}','turns':turns,'truth':truth(m['text']),'typed':typed})
            turns=[]; continue
        if m['role']=='shop' and NOISE.match(m['text']): continue
        text=m['text'] or ' '.join('[image]' if a.startswith('image') else '[attachment]' for a in m['attachments'])
        if text: turns.append({'role':m['role'],'text':re.sub(r'\b0\d{8,9}\b','<phone>',text),'at':m['at']})
total=len(eps)
# one per customer: keep their most involved order
best={}
for e in eps:
    k=e['customer']; s=len(e['typed'])+20*len(e['truth']['items'])
    if k not in best or s>best[k][0]: best[k]=(s,e)
pool=[e for _,e in best.values() if e['truth']['items']]
def score(e):
    t=e['truth']; s=len({i['name'] for i in t['items']})*3+min(len(e['typed']),300)/30
    s+=sum(1 for x in e['turns'] if x['role']=='customer')  # back-and-forth
    if t['type']!='delivery': s+=6           # pickup / takeaway is rarer
    if t['fee'] not in (0,20): s+=4           # Bolt-priced trips
    if re.search(r'မထည့်|မပါ|နည်းနည်း|များများ|သီးသန့်|no |less|extra',e['typed'],re.I): s+=5  # notes
    return s
pool.sort(key=score,reverse=True)
seen=collections.Counter(); out=[]; twenty=0
for e in pool:
    sig=tuple(sorted(i['name'] for i in e['truth']['items']))
    if seen[sig]>=2: continue
    if e['truth']['fee']==20:
        if twenty>=15: continue
        twenty+=1
    seen[sig]+=1; out.append(e)
    if len(out)==100: break
for i,e in enumerate(out):
    e['id']=i+1; del e['customer']; del e['typed']
json.dump({'from':src,'orders':out},open(dst,'w'),ensure_ascii=False,indent=1)
t=[e['truth'] for e in out]
print(f"{total} orders with typed text -> {len(pool)} after one per customer -> {len(out)} picked")
print("type", dict(collections.Counter(x['type'] for x in t)))
print("fee", dict(collections.Counter(int(x['fee']) for x in t).most_common(8)))
print("items per order", dict(sorted(collections.Counter(min(len(x['items']),5) for x in t).items())))
print("parsed totals ok", sum(1 for x in t if x['total'] and abs(sum(i['qty']*i['price'] for i in x['items'])+x['fee']-x['discount']-x['total'])<1), "/", len(t))
print("customer turns median", sorted(sum(1 for y in e['turns'] if y['role']=='customer') for e in out)[50])
