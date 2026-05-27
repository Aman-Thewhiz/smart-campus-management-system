import { Box } from "@chakra-ui/react";
import { Outlet } from 'react-router-dom';

function RootLayout() {
  return (
    <Box
      minH="100vh"
      bgGradient="linear(to-br, scms.pastelPink 0%, scms.white 48%, scms.pastelGreen 100%)"
    >
      <Outlet />
    </Box>
  );
}

export default RootLayout;
