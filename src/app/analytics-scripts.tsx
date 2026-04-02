import Script from "next/script";

const FB_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
const TIKTOK_PIXEL_ID = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID?.trim();
const GTAG_ID = process.env.NEXT_PUBLIC_GTAG_ID?.trim();

function isPlaceholderAnalyticsId(id: string | undefined): boolean {
  if (!id) return true;
  const t = id.trim();
  if (t === "null") return true;
  if (t.startsWith("YOUR_")) return true;
  if (t.includes("XXXX")) return true;
  return false;
}

const fbOk = !isPlaceholderAnalyticsId(FB_PIXEL_ID);
const tiktokOk = !isPlaceholderAnalyticsId(TIKTOK_PIXEL_ID);
const gtagOk = !isPlaceholderAnalyticsId(GTAG_ID);

/**
 * Pixel / tag solo se gli ID in env sono reali (evita "Invalid PixelID: null" in console).
 */
export function AnalyticsScripts() {
  return (
    <>
      {fbOk && FB_PIXEL_ID ? (
        <Script
          id="fb-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
!function(f,b,e,v,n,t,s){
if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];
t=b.createElement(e);t.async=!0;
t.src=v;
s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)
}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${FB_PIXEL_ID}');
fbq('track', 'PageView');
`,
          }}
        />
      ) : null}
      {tiktokOk && TIKTOK_PIXEL_ID ? (
        <Script
          id="tiktok-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
!function (w, d, t) {
w.TiktokAnalyticsObject=t;
var ttq=w[t]=w[t]||[];
ttq.methods=["page","track","identify"];
ttq.setAndDefer=function(t,e){
t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}
};
for(var i=0;i<ttq.methods.length;i++){
ttq.setAndDefer(ttq,ttq.methods[i]);
}
ttq.load('${TIKTOK_PIXEL_ID}');
ttq.page();
}(window, document, 'ttq');
`,
          }}
        />
      ) : null}
      {gtagOk && GTAG_ID ? (
        <>
          <Script
            async
            src={`https://www.googletagmanager.com/gtag/js?id=${GTAG_ID}`}
            strategy="afterInteractive"
          />
          <Script
            id="gtag-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GTAG_ID}');
`,
            }}
          />
        </>
      ) : null}
    </>
  );
}
