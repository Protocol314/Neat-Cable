/**
 * Google Analytics 4 bootstrap (measurement ID G-22R90BEVZT).
 * Kept external so the site's CSP needs no 'unsafe-inline' for scripts.
 * Only runs on the production host — localhost / preview sessions never
 * pollute the analytics property.
 */
(function () {
  if (location.hostname !== 'jtech-co.github.io') return;
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', 'G-22R90BEVZT');
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=G-22R90BEVZT';
  document.head.appendChild(s);
})();
