import React from "react";
import { useTheme } from "next-themes";
import { Check, Globe, Moon, Sun } from "@/components/icons";
import { Button as GlisseButton } from "glisse";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useMobile } from "@/hooks/use-mobile";
import { useLanguage, type Language } from "@/contexts/LanguageContext";

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "ka", label: "ქართული" },
];

export function AuthHeaderControls() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const isMobile = useMobile();
  const [languageModalOpen, setLanguageModalOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const themeAttr = resolvedTheme === "dark" ? "dark" : "light";

  React.useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div
      className="flex items-center gap-2"
      data-theme={themeAttr}
      style={
        themeAttr === "light"
          ? ({ "--lg-edge": "rgb(0 0 0 / 0.16)" } as React.CSSProperties)
          : undefined
      }
    >
      <GlisseButton
        type="button"
        variant="glass"
        onClick={() => setLanguageModalOpen(true)}
        aria-label={language === "ka" ? "ენის შეცვლა" : "Change language"}
        className="!h-10 min-w-0 !px-3 text-sm font-medium flex items-center gap-2"
      >
        <Globe className="h-4 w-4" />
        <span>{language.toUpperCase()}</span>
      </GlisseButton>

      <GlisseButton
        type="button"
        variant="glass"
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="!h-10 !w-10 !p-0"
      >
        {mounted && theme === "dark" ? (
          <Moon className="h-5 w-5" />
        ) : (
          <Sun className="h-5 w-5" />
        )}
        <span className="sr-only">Toggle theme</span>
      </GlisseButton>

      {isMobile ? (
        <Drawer open={languageModalOpen} onOpenChange={setLanguageModalOpen}>
          <DrawerContent className="border-none bg-white dark:bg-[#242424]">
            <DrawerHeader className="pb-2">
              <DrawerTitle className="text-center text-xl font-bold text-foreground">
                {language === "ka" ? "აირჩიეთ ენა" : "Choose language"}
              </DrawerTitle>
            </DrawerHeader>
            <div className="space-y-2 px-5 pb-6 pt-2">
              {LANGUAGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setLanguage(option.value);
                    setLanguageModalOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-border/60 px-4 py-4 text-left text-base font-medium transition-colors hover:bg-muted/60"
                >
                  <span>{option.label}</span>
                  {language === option.value ? <Check className="h-5 w-5 text-primary" /> : null}
                </button>
              ))}
            </div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={languageModalOpen} onOpenChange={setLanguageModalOpen}>
          <DialogContent className="max-w-sm rounded-3xl border-none bg-white p-6 dark:bg-[#242424]">
            <DialogHeader>
              <DialogTitle className="text-center text-xl font-bold text-foreground">
                {language === "ka" ? "აირჩიეთ ენა" : "Choose language"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-2 pt-3">
              {LANGUAGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setLanguage(option.value);
                    setLanguageModalOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-border/60 px-4 py-4 text-left text-base font-medium transition-colors hover:bg-muted/60"
                >
                  <span>{option.label}</span>
                  {language === option.value ? <Check className="h-5 w-5 text-primary" /> : null}
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
