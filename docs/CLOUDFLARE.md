# Publicar gratis en Cloudflare Pages

FirmarGratis es un sitio estático: no necesita servidor propio. Cloudflare Pages lo aloja gratis, con tráfico ilimitado, HTTPS y protección DDoS. Cada `git push` a `main` lo publica automáticamente.

**Costo:** 0 USD. Solo pagas el dominio, unos 10–15 USD al año.

## 1. Crear el proyecto en Cloudflare

Cloudflare ofrece dos caminos y el proyecto funciona con ambos:

- **Workers**: es el que el panel muestra por defecto y el recomendado. Usa `wrangler.jsonc` y `worker/index.js`.
- **Pages**: es el clásico. Usa `functions/compartir.js`.

En los dos, los archivos se sirven gratis e ilimitados y `dist/_headers` aplica las cabeceras de seguridad.

### Opción A: Workers (la del botón «Create»)

1. Ve a **Workers & Pages → Create → Import a repository**.
2. Elige **EstebanAdso/FirmarGratis**.
3. Llena los campos así:

   | Campo | Valor |
   |---|---|
   | Project name | `firmargratis`. Debe coincidir con `"name"` en `wrangler.jsonc` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |
   | Preview command | `npx wrangler preview` (el valor que trae el panel) |
   | Enable Preview builds | Activado: cada rama o PR tendrá su URL de prueba |
   | Protect with Cloudflare Access | Desactivado: el sitio es público |
   | Path (Advanced) | `/` |
   | API token | «Create new token»: Cloudflare lo crea solo; no hay que copiar nada |
   | Variable name / value (Advanced) | `NODE_VERSION` / `22` (opcional, porque el repo ya trae `.node-version`) |

4. Pulsa **Deploy**. El sitio queda en `https://firmargratis.<tu-cuenta>.workers.dev`.

### Opción B: Pages

1. En **Workers & Pages → Create**, busca el enlace *«Looking to deploy Pages? Get started»*.
2. Elige **Connect to Git** y luego el repositorio.
3. Configura:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Variable de entorno: `NODE_VERSION` = `22`

## 2. Conectar el dominio firmargratis.com

**Opción más simple:** compra el dominio en **Cloudflare Registrar** (Domain Registration → Register). Lo vende a precio de costo y queda configurado solo.

**Si ya lo compraste en otro lado** (GoDaddy, Namecheap, Hostinger…):

1. En Cloudflare: **Add a domain → firmargratis.com → plan Free**.
2. Cloudflare te dará dos *nameservers*. Ponlos en el panel de tu registrador, reemplazando los que hay.
3. El cambio tarda entre minutos y 24 h. Cloudflare te avisa por correo cuando está activo.

**Luego, en ambos casos:**

1. Abre **Workers & Pages → tu proyecto → Custom domains → Set up a custom domain**.
2. Agrega `firmargratis.com` y luego `www.firmargratis.com`.

   En Workers la ruta es: **tu Worker → Settings → Domains & Routes → Add → Custom domain**.
3. Cloudflare crea el certificado HTTPS automáticamente.

## 3. Protección (todo gratis)

En el panel del dominio:

| Dónde | Qué activar |
|---|---|
| **SSL/TLS → Edge Certificates** | Always Use HTTPS: **On**. Minimum TLS Version: **1.2**. Automatic HTTPS Rewrites: **On** |
| **Security → Bots** | Bot Fight Mode: **On** |
| **Security → WAF → Managed rules** | Activa el conjunto gratuito *Cloudflare Free Managed Ruleset* |
| **Security → WAF → Rate limiting rules** | Crea 1 regla (el plan gratis permite una) |
| **Security → Settings** | Security Level: **Medium**. Browser Integrity Check: **On** |
| **Rules → Redirect Rules** | Redirige `www.firmargratis.com/*` a `https://firmargratis.com/${1}` con un 301 |

**Regla de rate limiting sugerida:**

- Nombre: `Limite por IP`.
- Condición: *URI Path* **does not start with** `/_astro/`.
- Límite: **100 peticiones cada 10 segundos** por IP.
- Acción: **Block** durante 10 segundos.

**¿Y el rate limit del servidor Fastify?** En Cloudflare Pages no hay servidor que proteger. Cloudflare absorbe los ataques antes de que lleguen y los archivos se sirven desde su red mundial. El servidor Fastify sigue en el proyecto por si algún día usas un VPS (ver [DESPLIEGUE.md](DESPLIEGUE.md)).

## 4. Verificar después de publicar

1. **Cabeceras de seguridad:** analiza el dominio en <https://securityheaders.com>. Debería dar **A+**.
2. **Rendimiento:** prueba en <https://pagespeed.web.dev> la portada y `/firmar`, en modo celular.
3. **Prueba real:** desde tu celular, firma un PDF, instala la app y prueba el modo avión.
4. **Pruebas automáticas contra la URL publicada:**

   ```powershell
   $env:E2E_BASE_URL="https://firmargratis.pages.dev"; npx playwright test; Remove-Item Env:E2E_BASE_URL
   ```

5. **Google Search Console** (<https://search.google.com/search-console>):
   - agrega el dominio;
   - verifícalo con el registro DNS TXT (en Cloudflare: DNS → Add record);
   - envía `https://firmargratis.com/sitemap-index.xml`.
6. **Bing Webmaster Tools:** puedes importar la configuración directamente desde Search Console.

## 5. Probar localmente igual que en Cloudflare

```powershell
npm run build
npx wrangler dev                          # emula Workers (http://127.0.0.1:8787)
npx wrangler pages dev dist --port 8788   # emula Pages
```

Abre <http://127.0.0.1:8788>. Ahí funcionan las URLs limpias, `_headers`, `404.html` y la función `/compartir`, igual que en producción.

## Límites del plan gratuito (de sobra para este proyecto)

| Recurso | Límite gratis | Uso de FirmarGratis |
|---|---|---|
| Tráfico | Ilimitado | — |
| Builds | 500 al mes | Uno por cada push |
| Archivos | 20.000 | ~500 |
| Tamaño por archivo | 25 MB | El mayor pesa ~0,6 MB |
| Functions | 100.000 peticiones al día | Solo `/compartir`, y solo en la primera visita |
