import React, { useState, useEffect, useRef } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "@/components/icons";
import type { ProfilePayload } from "@/api/profile/types";

export interface EditPersonalInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone_number?: string;
    country_region?: string;
    city?: string;
    about_me?: string | null;
    social_links?: Record<string, string>;
  };
  onSave: (payload: ProfilePayload) => Promise<void>;
}

export function EditPersonalInfoModal({
  open,
  onOpenChange,
  initial,
  onSave,
}: EditPersonalInfoModalProps) {
  const [first_name, setFirst_name] = useState(initial.first_name ?? "");
  const [last_name, setLast_name] = useState(initial.last_name ?? "");
  const [email, setEmail] = useState(initial.email ?? "");
  const [phone_number, setPhone_number] = useState(initial.phone_number ?? "");
  const [country_region, setCountry_region] = useState(
    initial.country_region ?? "",
  );
  const [city, setCity] = useState(initial.city ?? "");
  const [github, setGithub] = useState(initial.social_links?.github ?? "");
  const [linkedin, setLinkedin] = useState(
    initial.social_links?.linkedin ?? "",
  );
  const [facebook, setFacebook] = useState(
    initial.social_links?.facebook ?? "",
  );
  const [instagram, setInstagram] = useState(
    initial.social_links?.instagram ?? "",
  );
  const [dribbble, setDribbble] = useState(
    initial.social_links?.dribbble ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizeUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  // Parent passes a fresh `initial` object every render; only reseed when the sheet opens.
  const initialRef = useRef(initial);
  initialRef.current = initial;

  useEffect(() => {
    if (open) {
      const initial = initialRef.current;
      setFirst_name(initial.first_name ?? "");
      setLast_name(initial.last_name ?? "");
      setEmail(initial.email ?? "");
      setPhone_number(initial.phone_number ?? "");
      setCountry_region(initial.country_region ?? "");
      setCity(initial.city ?? "");
      setGithub(initial.social_links?.github ?? "");
      setLinkedin(initial.social_links?.linkedin ?? "");
      setFacebook(initial.social_links?.facebook ?? "");
      setInstagram(initial.social_links?.instagram ?? "");
      setDribbble(initial.social_links?.dribbble ?? "");
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      // Cleared optional fields are sent as "" so the backend actually removes them.
      const social_links: Record<string, string> = {
        ...(initial.social_links ?? {}),
        github: normalizeUrl(github),
        linkedin: normalizeUrl(linkedin),
        facebook: normalizeUrl(facebook),
        instagram: normalizeUrl(instagram),
        dribbble: normalizeUrl(dribbble),
      };
      await onSave({
        first_name: first_name.trim() || undefined,
        last_name: last_name.trim() || undefined,
        email: email.trim() || undefined,
        phone_number: phone_number.trim() || undefined,
        country_region: country_region.trim(),
        city: city.trim(),
        social_links,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not save";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="rightProfile"
        overlayClassName="backdrop-blur-sm bg-black/20 dark:bg-black/40"
        className="flex flex-col h-full overflow-hidden p-0 gap-0 bg-white dark:bg-[#181818]"
      >
        <SheetHeader className="pointer-events-none absolute inset-x-0 top-0 z-20 px-4 pt-3 pb-7 md:px-6 md:pt-3.5 md:pb-8 bg-gradient-to-b from-white from-45% via-white/85 via-75% to-transparent dark:from-[#181818] dark:from-45% dark:via-[#181818]/85 dark:via-75% dark:to-transparent">
          <SheetTitle className="pointer-events-auto flex-1 min-w-0">
            Edit personal information
          </SheetTitle>
          <div className="pointer-events-auto flex items-center gap-2 shrink-0 ml-auto">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              aria-label="Close"
            >
              <X className="h-5 w-5 text-black dark:text-white" />
            </Button>
          </div>
        </SheetHeader>
        <form
          id="edit-personal-info-form"
          onSubmit={handleSubmit}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-20 pb-4 md:px-6 md:pt-20 space-y-4">
            {error && (
              <p className="text-sm text-destructive font-medium">{error}</p>
            )}
            <div className="space-y-4">
              <div className="space-y-3 rounded-lg bg-gray-100 p-4 dark:bg-[#242424]">
                <p className="text-sm font-medium">Basic information</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="first_name">First name</Label>
                    <Input
                      id="first_name"
                      value={first_name}
                      onChange={(e) => setFirst_name(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="last_name">Last name</Label>
                    <Input
                      id="last_name"
                      value={last_name}
                      onChange={(e) => setLast_name(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-lg bg-gray-100 p-4 dark:bg-[#242424]">
                <p className="text-sm font-medium">Contact</p>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone_number">Phone number</Label>
                    <Input
                      id="phone_number"
                      value={phone_number}
                      onChange={(e) => setPhone_number(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-lg bg-gray-100 p-4 dark:bg-[#242424]">
                <p className="text-sm font-medium">Location</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="country_region">Country / Region</Label>
                    <Input
                      id="country_region"
                      value={country_region}
                      onChange={(e) => setCountry_region(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input
                      id="city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-lg bg-gray-100 p-4 dark:bg-[#242424]">
                <p className="text-sm font-medium">Social links (optional)</p>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="github">GitHub</Label>
                    <Input
                      id="github"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://github.com/username"
                      value={github}
                      onChange={(e) => setGithub(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="linkedin">LinkedIn</Label>
                    <Input
                      id="linkedin"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://linkedin.com/in/username"
                      value={linkedin}
                      onChange={(e) => setLinkedin(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="facebook">Facebook</Label>
                    <Input
                      id="facebook"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://facebook.com/username"
                      value={facebook}
                      onChange={(e) => setFacebook(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="instagram">Instagram</Label>
                    <Input
                      id="instagram"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://instagram.com/username"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dribbble">Dribbble</Label>
                    <Input
                      id="dribbble"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      placeholder="https://dribbble.com/username"
                      value={dribbble}
                      onChange={(e) => setDribbble(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="shrink-0 px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-6 md:pt-3 md:pb-3.5 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#181818]">
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="edit-personal-info-form"
                size="sm"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save"
                )}
              </Button>
            </div>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
