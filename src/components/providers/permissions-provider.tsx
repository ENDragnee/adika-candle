"use client";

import { createContext, useContext } from "react";

// The signed-in user's permission names, from the dashboard layout's
// session. For hiding UI the user can't use (e.g. the Export menu) —
// API routes still check permissions on their own.
const PermissionsContext = createContext<readonly string[]>([]);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: readonly string[];
  children: React.ReactNode;
}) {
  return (
    <PermissionsContext.Provider value={permissions}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function useHasPermission(permission: string): boolean {
  return useContext(PermissionsContext).includes(permission);
}
