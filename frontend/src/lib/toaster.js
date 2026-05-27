import { createToaster } from '@chakra-ui/react';

const toaster = createToaster({
  placement: 'bottom-end',
  overlap: false,
  pauseOnPageIdle: true,
});

export default toaster;
