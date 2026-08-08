import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#12141A",
        paper: "#F4F5F7",
        panel: "#FFFFFF",
        line: "#DEE1E6",
        slate: {
          DEFAULT: "#5B6270",
          light: "#8A909C",
        },
        signal: {
          pass: "#1F9D63",
          warn: "#D98C1F",
          fail: "#D64545",
        },
        accent: {
          DEFAULT: "#3557E8",
          dim: "#EEF1FD",
          hover: "#2B45C4",
        },
      },
      fontFamily: {
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(18, 20, 26, 0.04), 0 1px 12px rgba(18, 20, 26, 0.05)",
        pop: "0 8px 30px rgba(18, 20, 26, 0.12)",
      },
      borderRadius: {
        card: "10px",
      },
      keyframes: {
        rise: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        tick: {
          "0%": { transform: "scaleY(0)" },
          "100%": { transform: "scaleY(1)" },
        },
      },
      animation: {
        rise: "rise 0.35s ease-out both",
        tick: "tick 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
