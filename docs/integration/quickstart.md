# Integrating the Babelii public catalogue

See [contract guide](catalogue-contract.md) and [partner guide](../partners/README.md). These examples perform a single explicit read-only GET when run, never an order or H2H authentication. No automatic polling.

```bash
curl --fail --max-time 20 -H 'Accept: application/json' 'https://babelii.diofis.net/public-api/v1/catalogue/ibp?available=1&sort=rate_asc'
```

```js
const r = await fetch("https://babelii.diofis.net/public-api/v1/catalogue/ibp", {
  headers: { Accept: "application/json" },
  credentials: "omit", redirect: "error",
  signal: AbortSignal.timeout(20000)
});
if (!r.ok) throw new Error("HTTP " + r.status);
const body = await r.json();
if (!Array.isArray(body.data) || body.meta?.total !== body.data.length)
  throw new Error("Incomplete catalogue");
console.log(body.meta.total);
```

```python
import json, urllib.request
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
req = urllib.request.Request(
    "https://babelii.diofis.net/public-api/v1/catalogue/ibp",
    headers={"Accept": "application/json"})
with urllib.request.build_opener(NoRedirect()).open(req, timeout=20) as r:
    body = json.load(r)
if not isinstance(body.get("data"), list) or body.get("meta", {}).get("total") != len(body["data"]):
    raise ValueError("Incomplete catalogue")
print(body["meta"]["total"])
```

```php
// Laravel HTTP client
$response = \Illuminate\Support\Facades\Http::acceptJson()
    ->timeout(20)->withoutRedirecting()
    ->get('https://babelii.diofis.net/public-api/v1/catalogue/ibp')->throw();
if (!$response->successful()) throw new \RuntimeException('HTTP error');
$body = $response->json();
if (!is_array($body['data'] ?? null) ||
    ($body['meta']['total'] ?? null) !== count($body['data']))
    throw new \RuntimeException('Incomplete catalogue');
echo $body['meta']['total'];
```

Production clients should additionally validate unique identity, field types, finite prices and nullable semantics, bound timeout/retries, respect Retry-After and preserve the last valid snapshot. Cache body and ETag together; a 304 requires an existing validated body. Never put partner credentials in a browser or APK. Use the public catalogue for discovery only; discuss transaction integration separately. Bli.ic's isolated fixture tests provide examples of those additional controls. Illustrative snippets, not supported SDKs or live validation.
