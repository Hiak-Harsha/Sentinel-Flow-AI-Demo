import React, { useEffect } from "react";
import { Navigate, useLocation, Outlet } from "react-router-dom";
import { useAuthStore, UserRole } from "./authStore";
import { Skeleton } from "@/design/components/Skeleton";

interface RequireRoleProps {
  allowedRoles: UserRole[];
  children?: React.ReactNode;
}

export function RequireRole({ allowedRoles, children }: RequireRoleProps) {
  const { role, authenticated, isLoading, initialize } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (isLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto space-y-4">
        <Skeleton height={28} width="40%" />
        <Skeleton height={14} width="70%" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
          <Skeleton height={100} />
          <Skeleton height={100} />
          <Skeleton height={100} />
        </div>
        <Skeleton height={260} className="mt-4 rounded-xl" />
      </div>
    );
  }

  // Check if role is allowed
  const hasAccess = authenticated && allowedRoles.includes(role);

  if (!hasAccess) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

