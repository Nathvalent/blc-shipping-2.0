import { useContext } from "react";
import { Navigate } from "react-router-dom";
import { AppContext } from "../context/AppContext";
import Login from "../pages/Login";

/**
 * FIX BUG #1 & #2
 * - Waits for the auth check (isLoadingAuth) before deciding, so a page refresh
 *   no longer throws a logged-in user back to the Login form.
 * - Enforces role-based access: allowedRoles={["admin"]} only lets users with a
 *   truthy is_admin (true / 1) through; others are redirected to their home.
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, token, isLoadingAuth } = useContext(AppContext);

  // token present but user not fetched yet => still resolving auth
  if (isLoadingAuth || (token && !user)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-sm text-gray-600">Checking authentication...</p>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (allowedRoles) {
    const role = user.is_admin ? "admin" : "user";
    if (!allowedRoles.includes(role)) {
      return <Navigate to={role === "admin" ? "/admin-home" : "/user-home"} replace />;
    }
  }

  return children;
}
