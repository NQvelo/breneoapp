import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ProfileViewSwitcher } from "@/components/profile/ProfileViewSwitcher";
import { Switchbar } from "./switchbar";

const theme = vi.hoisted(() => ({ resolvedTheme: "light" }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));

describe("Switchbar", () => {
  it.each([
    ["light", "bg-[#fff]", "text-[#111827]"],
    ["dark", "bg-[#242424]", "text-white"],
  ])("renders one lens on an opaque %s track", (mode, background, selectedText) => {
    theme.resolvedTheme = mode;
    const markup = renderToStaticMarkup(
      <Switchbar
        placement="inline"
        label="Appearance"
        value="dark"
        options={[
          { value: "light", label: "Light", icon: <svg /> },
          { value: "dark", label: "Dark" },
          { value: "system", label: "Auto" },
        ]}
        onValueChange={() => {}}
      />,
    );
    expect(markup).not.toContain("mobile-attached-switcher");
    expect(markup).toContain(`max-w-full ${background}"`);
    expect(markup).toContain('aria-label="Appearance"');
    expect(markup.match(/class="glass-surface__lens"/g)).toHaveLength(1);
    const buttons = markup.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toContain("<svg");
    expect(buttons[1]).toContain('aria-pressed="true"');
    expect(buttons[1]).toContain(selectedText);
    expect(buttons[1]).toContain("Dark");
  });

  it("keeps the profile management shortcut and its expanded choices", () => {
    const actions = { onProfile() {}, onJobs() {}, onCourses() {} };
    const profile = ProfileViewSwitcher({ ...actions, activeView: "profile" });
    const jobs = ProfileViewSwitcher({ ...actions, activeView: "jobs" });
    expect(profile.props.animateOptions).toBe(true);
    expect(jobs.props.animateOptions).toBe(true);
    expect(profile.props.options).toEqual([
      { value: "profile", label: "Profile" },
      { value: "jobs", label: "Management" },
    ]);
    expect(jobs.props.options).toEqual([
      { value: "profile", label: "Profile" },
      { value: "jobs", label: "Jobs" },
      { value: "courses", label: "Courses" },
    ]);
  });
});
