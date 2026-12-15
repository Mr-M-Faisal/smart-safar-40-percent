import { siteOrigin } from "../lib/seo";
export default function robots() {
 const origin=siteOrigin();
 return {rules:{userAgent:"*",allow:"/",disallow:["/api/","/driver/","/admin/","/profile","/settings"]},...(origin ? {sitemap:origin+"/sitemap.xml"} : {})};
}
