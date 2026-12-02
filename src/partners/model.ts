import type {IbpItem} from "../api/ibp.ts";
export const PUBLIC_BASE="https://babelii.diofis.net/public-api/v1";
export const CONTACT_URL="https://babelii.diofis.net/contact";
export const REPO_URL="https://github.com/hendoriku/bliic";
export const CATALOGUES=["ibp","data-voucher","electric-quota","data-package"] as const;
export type Catalogue=typeof CATALOGUES[number];
export const SORTS=["","price_asc","price_desc","rate_asc"] as const;
export type Query={catalogue:Catalogue;brand:string;available:boolean;sort:typeof SORTS[number]};
export type Language="curl"|"javascript"|"python"|"php";
export function publicQuery(q:Query):string|null{
  if(!CATALOGUES.includes(q.catalogue)||!SORTS.includes(q.sort)||typeof q.brand!=="string"||q.brand.length>128||typeof q.available!=="boolean")return null;
  const u=new URL(PUBLIC_BASE+"/catalogue/"+q.catalogue);
  if(q.brand.trim())u.searchParams.set("brand",q.brand.trim());
  if(q.available)u.searchParams.set("available","1");
  if(q.sort)u.searchParams.set("sort",q.sort);
  return u.href;
}
export function requestExample(q:Query,language:Language):string|null{
  const url=publicQuery(q);if(!url)return null;
  const literal=JSON.stringify(url);
  if(language==="curl")return "curl --fail --max-time 20 -H 'Accept: application/json' '"+url+"'";
  if(language==="javascript")return [
    "const r = await fetch("+literal+", {",
    '  headers: { Accept: "application/json" },',
    '  credentials: "omit", redirect: "error",',
    "  signal: AbortSignal.timeout(20000)","});",
    'if (!r.ok) throw new Error("HTTP " + r.status);',
    "const body = await r.json();",
    "if (!Array.isArray(body.data) || body.meta?.total !== body.data.length)",
    '  throw new Error("Incomplete catalogue");',"console.log(body.meta.total);"
  ].join("\n");
  if(language==="python")return [
    "import json, urllib.request",
    "class NoRedirect(urllib.request.HTTPRedirectHandler):",
    "    def redirect_request(self, *args, **kwargs):","        return None",
    "opener = urllib.request.build_opener(NoRedirect())",
    "req = urllib.request.Request("+literal+",",
    '    headers={"Accept": "application/json"})',
    "with opener.open(req, timeout=20) as response:","    body = json.load(response)",
    'if not isinstance(body.get("data"), list) or body.get("meta", {}).get("total") != len(body["data"]):',
    '    raise ValueError("Incomplete catalogue")','print(body["meta"]["total"])'
  ].join("\n");
  if(language==="php")return [
    "// Laravel HTTP client; server-side",
    "$response = \\Illuminate\\Support\\Facades\\Http::acceptJson()",
    "    ->timeout(20)->withoutRedirecting()",
    "    ->get('"+url+"')->throw();",
    "if (!$response->successful()) throw new \\RuntimeException('HTTP error');",
    "$body = $response->json();",
    "if (!is_array($body['data'] ?? null) || ($body['meta']['total'] ?? null) !== count($body['data']))",
    "    throw new \\RuntimeException('Incomplete catalogue');",
    "echo $body['meta']['total'];"
  ].join("\n");
  return null;
}
export function catalogueSummary(items:readonly IbpItem[]){
  const operators=new Map<string,{count:number;available:number}>();
  const categories=new Map<string,number>();
  const codes=new Set<string>();
  let available=0,volume=0,validity=0,both=0,min=Infinity,max=-Infinity,priced=0;
  for(const i of items){
    codes.add(i.code);
    const name=i.operator.trim()||"-";
    const row=operators.get(name)??{count:0,available:0};
    row.count++;if(i.available){row.available++;available++;}
    operators.set(name,row);
    categories.set(i.catalogue,(categories.get(i.catalogue)??0)+1);
    const v=i.volumeGb!==null&&Number.isFinite(i.volumeGb)&&i.volumeGb>0;
    const d=i.validityDays!==null&&Number.isFinite(i.validityDays)&&i.validityDays>0;
    if(v)volume++;if(d)validity++;if(v&&d)both++;
    if(i.currency==="IDR"&&i.priceType==="fixed"&&Number.isFinite(i.price)&&i.price>0){
      priced++;min=Math.min(min,i.price);max=Math.max(max,i.price);
    }
  }
  const byCount=(a:{name:string;count:number},b:{name:string;count:number})=>b.count-a.count||a.name.localeCompare(b.name);
  return {count:items.length,unique:codes.size,available,volume,validity,both,priced,min:priced?min:null,max:priced?max:null,
    operators:[...operators].map(([name,v])=>({name,...v})).sort(byCount),
    categories:[...categories].map(([name,count])=>({name,count})).sort(byCount)};
}
export function publicSample(item:IbpItem){
  return {code:item.code,name:item.name,catalogue:item.catalogue,operator:item.operator,price:item.price,price_type:item.priceType,currency:item.currency,available:item.available,volume_gb:item.volumeGb,validity_days:item.validityDays};
}
