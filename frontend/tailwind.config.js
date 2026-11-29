/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#f6f7f6",
        parchment: "#fafbf9",
        "surface-lowest": "#ffffff",
        "surface-low": "#f1f3f2",
        "surface-container": "#e8ecea",
        "surface-high": "#dfe4e1",
        "surface-highest": "#d5dbd7",
        primary: "#04432f",
        "primary-container": "#0f543d",
        "primary-deep": "#08291e",
        secondary: "#0d7a4b",
        "secondary-container": "#e6f4ec",
        "secondary-fixed": "#d1ecdd",
        tertiary: "#7c2d12",
        "tertiary-container": "#9a3412",
        "tertiary-fixed": "#fef3ec",
        udhaar: "#b45309",
        "on-surface": "#111814",
        "on-surface-variant": "#525d56",
        "outline-variant": "#dce1dd",
      },
      fontFamily: {
        display: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          "system-ui",
          "sans-serif",
        ],
        sans: [
          '"Inter"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Telugu"',
          "system-ui",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 24, 20, 0.04)",
      },
    },
  },
  plugins: [],
};
