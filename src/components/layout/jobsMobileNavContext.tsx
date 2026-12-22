import React from "react";

export interface JobsMobilePageHandlers {
  onSearch?: (term: string) => void;
  onOpenFilters?: () => void;
}

interface JobsMobileNavContextValue {
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  pageHandlers: JobsMobilePageHandlers;
  registerPageHandlers: (handlers: JobsMobilePageHandlers) => () => void;
}

const JobsMobileNavContext =
  React.createContext<JobsMobileNavContextValue | null>(null);

export function JobsMobileNavProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [pageHandlers, setPageHandlers] =
    React.useState<JobsMobilePageHandlers>({});

  const registerPageHandlers = React.useCallback(
    (handlers: JobsMobilePageHandlers) => {
      setPageHandlers(handlers);
      return () => setPageHandlers({});
    },
    [],
  );

  const value = React.useMemo(
    () => ({
      searchTerm,
      setSearchTerm,
      pageHandlers,
      registerPageHandlers,
    }),
    [searchTerm, pageHandlers, registerPageHandlers],
  );

  return (
    <JobsMobileNavContext.Provider value={value}>
      {children}
    </JobsMobileNavContext.Provider>
  );
}

export function useJobsMobileNav() {
  return React.useContext(JobsMobileNavContext);
}
