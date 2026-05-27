import { Center, Spinner } from "@chakra-ui/react";
import { Navigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Center minH="100vh">
        <Spinner size="lg" color="scms.navActive" />
      </Center>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default PublicOnlyRoute;
