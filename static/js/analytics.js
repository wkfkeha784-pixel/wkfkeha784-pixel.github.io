(() => {
  'use strict';
  const id = 'G-6T1QGL4J20';
  if (location.origin !== 'https://wkfkeha784-pixel.github.io') return;
  const panel = document.getElementById('analytics-choice');
  const settings = document.getElementById('analytics-settings');
  const allow = document.getElementById('analytics-allow');
  const deny = document.getElementById('analytics-deny');
  if (!panel || !settings || !allow || !deny) return;
  const key = 'jaradom-analytics-consent-v1';
  const disabled = 'ga-disable-' + id;
  let started = false;
  let openedFromSettings = false;
  function readChoice() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function saveChoice(choice) {
    try { localStorage.setItem(key, choice); return readChoice() === choice; }
    catch { return false; }
  }
  function cleanReferrer() {
    try {
      const url = new URL(document.referrer);
      return ['https:', 'http:'].includes(url.protocol) ? url.origin + '/' : '';
    } catch { return ''; }
  }
  function start() {
    if (started || readChoice() !== 'granted') return;
    started = true;
    window[disabled] = false;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    const denied = {ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'};
    gtag('consent','default',denied);
    gtag('consent','update',{...denied,analytics_storage:'granted'});
    gtag('js',new Date());
    gtag('set',{allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:location.origin+location.pathname,page_referrer:cleanReferrer()});
    gtag('config',id,{send_page_view:true});
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.append(script);
  }
  function removeCookies() {
    const names = ['_ga','_ga_' + id.slice(2)];
    for (const name of names) {
      document.cookie = name + '=; Max-Age=0; path=/; Secure; SameSite=Lax';
      document.cookie = name + '=; Max-Age=0; path=/; domain=' + location.hostname + '; Secure; SameSite=Lax';
    }
  }
  function dismiss() {
    panel.hidden = true;
    if (openedFromSettings) {
      // Return to the explicit settings trigger, not the initial reading position.
      settings.focus();
    } else {
      // Move focus out of the hidden panel without jumping to the footer.
      (document.getElementById('main') || settings).focus({preventScroll: true});
    }
    openedFromSettings = false;
  }
  function revoke() {
    window[disabled] = true;
    if (!saveChoice('denied')) { try { localStorage.removeItem(key); } catch {} }
    if (started) {
      removeCookies();
      location.reload();
    } else {
      dismiss();
    }
  }
  settings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    openedFromSettings = !panel.hidden;
    if (!panel.hidden) { panel.scrollIntoView({block:'nearest'}); deny.focus(); }
  });
  allow.addEventListener('click', () => {
    if (!saveChoice('granted')) { dismiss(); return; }
    start();
    dismiss();
  });
  deny.addEventListener('click', revoke);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      if (readChoice() !== 'granted' && started) {
        window[disabled] = true;
        removeCookies();
        location.reload();
      }
    }
  });
  settings.hidden = false;
  const choice = readChoice();
  if (choice === 'granted') start();
  else if (choice !== 'denied') panel.hidden = false;
})();
