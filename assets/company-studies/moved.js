/* The link is the whole fallback, including on an offline review copy.
 * The old address never supplies the destination domain or pathname. */
(() => {
 'use strict';
 const link=document.querySelector('a[data-company-target]');
 if(!link)return;
 const target=new URL(link.href);
 if(target.origin!==location.origin || target.pathname===location.pathname)return;
 if(location.protocol!=='file:' && !/^\/companies\/(intuitive-surgical|universal-robots)\/([a-z-]+\/)?$/.test(target.pathname))return;
 target.search=location.search;
 target.hash=location.hash;
 location.replace(target.href);
})();
