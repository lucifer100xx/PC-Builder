#!/usr/bin/env python3
"""Import explicitly approved, exact-model photo records into independent manifest.
Input JSON: {"images": [{"component_id": ..., "name": exact_catalog_name,
  "url": "https://...", "source": "https://...", "credit": "...",
  "license": "https://...", "approved": true, "changes": "Unmodified"}]}
No network requests; verify rights and exact model before setting approved=true.
By default dry-run. --write changes the photo manifest only.
"""
import argparse,collections,json,pathlib,urllib.parse
ROOT=pathlib.Path(__file__).resolve().parent.parent
def https(s):
    try:
        v=urllib.parse.urlsplit(s);return v.scheme=='https' and bool(v.hostname) and not v.username and not v.password
    except (ValueError,TypeError):return False
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('input',type=pathlib.Path);p.add_argument('--data',type=pathlib.Path,default=ROOT/'data');p.add_argument('--write',action='store_true');a=p.parse_args()
    catalog=json.loads((a.data/'components.json').read_text())['components'];by=collections.defaultdict(list)
    for c in catalog:by[c['id']].append(c)
    target=a.data/'product-images.json';manifest=json.loads(target.read_text()) if target.exists() else {'version':1,'images':{}}
    records=json.loads(a.input.read_text())['images'];accepted=0
    for r in records:
        id=r.get('component_id');cs=by.get(id,[])
        if len(cs)!=1 or r.get('name')!=cs[0]['name'] or r.get('approved') is not True or not r.get('credit') or not all(https(r.get(k)) for k in ('url','source','license')):
            print('SKIP',id,'(unapproved, ambiguous/mismatched model, or invalid attribution)');continue
        manifest['images'][id]={k:r[k] for k in ('component_id','url','source','credit','license','approved')};manifest['images'][id]['changes']=r.get('changes','Unmodified');accepted+=1
    if a.write:
        tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n');tmp.replace(target)
    print(f'{accepted} approved records {"written" if a.write else "would be written"}; existing catalog/price/history unchanged.')
if __name__=='__main__':main()
