window_tailwind_config = {
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)"],
        serif: ["var(--font-serif)"],
        mono: ["var(--font-mono)"],
      },
      /* The build replaces the next line with the colours in css/theme.css. */
      colors: /* __THEME_COLORS__ */ {},
    },
  },
};
