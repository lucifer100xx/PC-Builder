#!/usr/bin/env python3
"""Read-only owner QA report. Does not edit prices, requests or scrape shops."""
import argparse,collections,json,pathlib,datetime,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parent.parent
def main():
    p=argparse.ArgumentParser();p.add_argument('--data',type=pathlib.Path,default=ROOT/'data');p.add_argument('--json',action='store_true');a=p.parse_args()
    catalog=json.loads((a.data/'components.json').read_text());photos=json.loads((a.data/'product-images.json').read_text()).get('images',{})
    items=catalog['components'];today=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=6))).date()
    dup=collections.Counter(c['id'] for c in items);shops=collections.Counter();stale=collections.Counter();unknown=collections.Counter();bad=[]
    for c in items:
        for o in c['offers']:
            shop=o['shop'];shops[shop]+=1
            try:
                age=(today-datetime.date.fromisoformat(str(o.get('checked_at'))[:10])).days
                if age>3 or age<0:stale[shop]+=1
            except (ValueError,TypeError):stale[shop]+=1
            if o.get('stock_label') not in ('in','out'):unknown[shop]+=1
            if urllib.parse.urlparse(o.get('url') or '').scheme not in ('http','https') or not isinstance(o.get('price'),(int,float)) or o['price']<=0:bad.append([c['id'],shop])
    covered=[c['id'] for c in items if photos.get(c['id'],{}).get('approved') is True and photos[c['id']].get('component_id')==c['id']]
    report={'generated_at':catalog.get('generated_at'),'components':len(items),'offers':sum(shops.values()),'shops':dict(shops),'stale_offers_by_shop':dict(stale),'unknown_stock_by_shop':dict(unknown),'duplicate_ids':[k for k,v in dup.items() if v>1],'bad_offer_links_or_prices':bad,'approved_photo_count':len(covered),'missing_photo_count':len(items)-len(covered)}
    print(json.dumps(report,indent=2,ensure_ascii=False))
if __name__=='__main__':main()
