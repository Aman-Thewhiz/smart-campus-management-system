import { Center, Spinner } from "@chakra-ui/react";
import { Navigate, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

const ROLE_LABELS = {
  student: 'students',
  faculty: 'faculty',
  admin: 'admins',
};

function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <Center minH="100vh">
        <Spinner size="lg" color="scms.navActive" />
      </Center>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles?.length && !allowedRoles.includes(user?.role)) {
    const roleLabel = allowedRoles
      .map((role) => ROLE_LABELS[role] || role)
      .join(', ');

    return (
      <Navigate
        to="/dashboard"
        replace
        state={{
          accessDenied: true,
          message: `This page is only available to ${roleLabel}.`,
          from: location.pathname,
        }}
      />
    );
  }

  return children;
}

export default ProtectedRoute;
