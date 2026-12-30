// Light / dark / system theme. The user's saved choice (or the sf_theme cookie before sign-in)
// is written into <html data-theme-pref>; THEME_BOOT runs before first paint, falls back to
// localStorage, resolves "system" with prefers-color-scheme and sets the `dark` class.
export const THEMES = ["system", "light", "dark"];
export const THEME_COOKIE = "sf_theme";

export function pickTheme(value) {
  return THEMES.includes(value) ? value : null;
}

export const THEME_BOOT = `<script>(function(){var d=document.documentElement,k='sf_theme',p=d.getAttribute('data-theme-pref');
try{if(p)localStorage.setItem(k,p);else p=localStorage.getItem(k);}catch(e){}
if(p!=='light'&&p!=='dark')p='system';var m=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)');
function a(){var dark=p==='dark'||(p==='system'&&m&&m.matches);d.classList.toggle('dark',dark);d.style.colorScheme=dark?'dark':'light';
var t=document.querySelector('meta[name=theme-color]');if(t)t.setAttribute('content',dark?'#0B0D10':'#F4F5F7');}
a();if(m&&m.addEventListener)m.addEventListener('change',function(){if(p==='system')a();});
window.sfTheme={get:function(){return p;},set:function(v){p=v==='light'||v==='dark'?v:'system';try{localStorage.setItem(k,p);}catch(e){}
document.cookie=k+'='+p+';path=/;max-age=31536000;samesite=lax';a();return fetch('/api/theme',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({theme:p})}).catch(function(){});}};})();</script>`;

export const THEME_HEAD = `<meta name="theme-color" content="#F4F5F7" />
  <link rel="stylesheet" href="/public/theme.css" />
  ${THEME_BOOT}`;

export const TAILWIND_HEAD = `<script src="https://cdn.tailwindcss.com"></script>
  <script src="/public/tw-config.js"></script>`;
