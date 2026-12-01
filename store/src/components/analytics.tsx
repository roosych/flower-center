import Script from "next/script";
import type { Site } from "@/lib/types";

/**
 * The counters the owner set in the panel (Settings → Analytics). Only ids come from the API, each checked again
 * against its shape here before it goes into a script: no code of anyone's own runs on the site. Page changes in
 * the app (no reload) are counted by the services themselves: GA4's enhanced measurement, Metrika and the Meta pixel
 * follow the browser history. The site's CSP (next.config.ts) lets in exactly these services.
 */
export function Analytics({ tracking }: { tracking: Site["tracking"] }) {
  const ga = only(tracking?.google_analytics, /^G-[A-Z0-9]{4,15}$/);
  const gtm = only(tracking?.google_tag_manager, /^GTM-[A-Z0-9]{4,12}$/);
  const metrika = only(tracking?.yandex_metrika, /^\d{5,12}$/);
  const pixel = only(tracking?.meta_pixel, /^\d{10,20}$/);

  return (
    <>
      {ga && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga}');`}
          </Script>
        </>
      )}
      {gtm && (
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}
        </Script>
      )}
      {metrika && (
        <Script id="metrika" strategy="afterInteractive">
          {`(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();for(var j=0;j<document.scripts.length;j++){if(document.scripts[j].src===r){return;}}k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})(window,document,'script','https://mc.yandex.ru/metrika/tag.js?id=${metrika}','ym');ym(${metrika},'init',{ssr:true,webvisor:true,clickmap:true,accurateTrackBounce:true,trackLinks:true});`}
        </Script>
      )}
      {pixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}

function only(value: string | undefined, shape: RegExp): string | null {
  return value && shape.test(value) ? value : null;
}
