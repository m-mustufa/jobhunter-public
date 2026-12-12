// Makes Clerk's form match the app (dark navy, amber accent) instead of its default card.
export const clerkAppearance = {
  variables: {
    colorPrimary: "#f2b13c",
    colorBackground: "#111827",
    colorInputBackground: "#0a0f1c",
    colorInputText: "#e8edf7",
    colorText: "#e8edf7",
    colorTextSecondary: "#8b98b4",
    colorTextOnPrimaryBackground: "#0a0f1c",
    colorNeutral: "#e8edf7",
    colorDanger: "#e5748a",
    borderRadius: "0.6rem",
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
  },
  elements: {
    rootBox: "w-full max-w-[400px]",
    card: "bg-surface border border-line shadow-2xl shadow-black/40",
    headerTitle: "font-display",
    formButtonPrimary: "font-semibold normal-case",
    footerActionLink: "text-beacon hover:text-beacon",
    socialButtonsBlockButton: "border-line bg-ink hover:bg-raised",
    formFieldInput: "border-line",
  },
} as const;
