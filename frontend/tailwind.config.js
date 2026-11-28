/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#f2fcf2",
        parchment: "#F8F8F4",
        "surface-lowest": "#ffffff",
        "surface-low": "#ecf6ed",
        "surface-container": "#e6f1e7",
        "surface-high": "#e1ebe1",
        "surface-highest": "#dbe5dc",
        primary: "#04432f",
        "primary-container": "#245b45",
        "primary-deep": "#173C30",
        secondary: "#236b49",
        "secondary-container": "#a7efc5",
        "secondary-fixed": "#aaf2c7",
        tertiary: "#63290d",
        "tertiary-container": "#803f21",
        "tertiary-fixed": "#ffdbcd",
        udhaar: "#BD704E",
        "on-surface": "#151e18",
        "on-surface-variant": "#404944",
        "outline-variant": "#c0c9c2",
      },
      fontFamily: {
        display: [
          '"Manrope"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          "system-ui",
          "sans-serif",
        ],
        sans: [
          '"Noto Sans"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          "system-ui",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
