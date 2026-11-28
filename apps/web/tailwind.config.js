/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0B0D0E",
        surface: "#0B0D0E",
        panel: "#151819",
        border: "#303436",
        foreground: "#F0F1ED",
        muted: "#929799",
        accent: "#D3E8AD",
        focus: "#008CFF",
      },
    },
  },
  plugins: [],
};
