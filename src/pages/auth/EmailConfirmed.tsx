import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AuthPageHeader } from "@/components/auth/AuthPageHeader";
import { useTranslation } from "@/contexts/LanguageContext";

const EmailConfirmed: React.FC = () => {
  const { emailConfirmed: t } = useTranslation();

  useEffect(() => {
    // SEO: Title, description, canonical
    document.title = t.pageTitle;

    let descTag = document.querySelector('meta[name="description"]');
    if (!descTag) {
      descTag = document.createElement("meta");
      descTag.setAttribute("name", "description");
      document.head.appendChild(descTag);
    }
    descTag.setAttribute("content", t.description);

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", `${window.location.origin}/email-confirmed`);
  }, [t]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <AuthPageHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-8">
        <Card className="shadow-md">
          <CardHeader className="text-center pt-8">
            <div className="mx-auto mb-4 rounded-full bg-primary/10 p-3 text-primary">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold text-foreground">{t.title}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {t.message}
            </p>
          </CardHeader>
          <CardContent className="pb-8 pt-2">
            <div className="mt-6">
              <Button asChild className="w-full">
                <Link to="/auth/login">{t.goToLogin}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default EmailConfirmed;
