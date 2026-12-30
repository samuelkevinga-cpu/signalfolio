// Tailwind (CDN) palette backed by the CSS variables in /public/theme.css.
(() => {
  const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
  const scale = (name) => Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((s) => [s, v(`${name}-${s}`)]));
  tailwind.config = {
    darkMode: 'class',
    theme: {
      extend: {
        fontFamily: {
          sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
          mono: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        },
        colors: {
          white: v('c-white'),
          black: v('c-black'),
          canvas: v('c-canvas'),
          backdrop: v('c-backdrop'),
          zinc: scale('zinc'),
          emerald: scale('emerald'),
          rose: scale('rose'),
          amber: scale('amber'),
          sky: scale('sky'),
          violet: scale('violet'),
        },
      },
    },
  };
})();
