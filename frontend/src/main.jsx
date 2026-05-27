import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ChakraProvider } from "@chakra-ui/react";
import { QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import App from './App.jsx';
import { AuthProvider } from './contexts/AuthContext';
import BootLoader from './components/BootLoader';
import SCMSToaster from './components/SCMSToaster';
import theme from './theme';
import { queryClient } from './lib/queryClient';
import { persistor, store } from './store';
import './lib/apiClient';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ChakraProvider value={theme}>
      <QueryClientProvider client={queryClient}>
        <Provider store={store}>
          <PersistGate loading={<BootLoader />} persistor={persistor}>
            <BrowserRouter>
              <AuthProvider>
                <App />
                <SCMSToaster />
              </AuthProvider>
            </BrowserRouter>
          </PersistGate>
        </Provider>
      </QueryClientProvider>
    </ChakraProvider>
  </StrictMode>
);
