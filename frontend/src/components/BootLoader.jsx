import { Center, Spinner } from '@chakra-ui/react';

function BootLoader() {
  return (
    <Center minH="100vh">
      <Spinner size="lg" color="scms.navActive" />
    </Center>
  );
}

export default BootLoader;
