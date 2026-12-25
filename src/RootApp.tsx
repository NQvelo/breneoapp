import React from "react";
import { ThemeProvider } from "next-themes";
import App from "./App";
import { PwaThemeColorSync } from "@/components/common/PwaThemeColorSync";

const appTree = (
  <ThemeProvider
    attribute="class"
    defaultTheme="light"
    enableSystem={true}
    disableTransitionOnChange
  >
    <PwaThemeColorSync />
    <div suppressHydrationWarning>
      <App />
    </div>
  </ThemeProvider>
);

export function RootApp() {
  return appTree;
}
